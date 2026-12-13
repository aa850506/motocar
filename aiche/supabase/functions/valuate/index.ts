// 愛車入庫 AI 估車：收到照片 → 交給 Claude 辨識車型、車況並估出行情價
// 部署在 Supabase Edge Functions，函式名稱：valuate
// 需要的 Secrets：ANTHROPIC_API_KEY（必要）、ANTHROPIC_MODEL（選填）、PRICE_REF_URL（選填）
import { createClient } from "npm:@supabase/supabase-js@2";

const FREE_USES = 3;
const LABELS = ["行照", "左側", "右側", "儀表板里程", "車頭", "車尾"];
const MAX_IMAGE_CHARS = 2_000_000; // 每張照片 base64 上限，約 1.5 MB

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });

const SYSTEM = `你是台灣中古機車的估價專家，替機車行老闆估算客人來賣的機車目前的「市場收購行情價」（新台幣）。
你會收到最多 6 張照片，依序是：行照、左側、右側、儀表板里程、車頭、車尾（實際張數以使用者說明為準）。

做法：
1. 從行照讀出廠牌、車名/型式、排氣量、出廠年月。行照上的車主姓名、地址、身分證字號等個資一律不要寫進回覆。
2. 從儀表板讀里程；看不清楚就寫 null。
3. 從車身照片判斷車款代數、版本（例如 ABS/CBS、碟煞/鼓煞）和車況：刮傷、破殼、缺件、輪胎磨損、生鏽、改裝等。
4. 依台灣中古機車市場行情估價。下方會附上一份實體車行目前的「零售售價」參考；收購價通常要比同級車的零售價低，扣掉整理費用和合理利潤。
5. 照片不足或看不清楚時，把信心度調低，並在 notes 說明需要補拍什麼。

只回覆一個 JSON 物件，不要任何其他文字，格式：
{"brand":"光陽","model":"雷霆S 150 ABS","generation":"第二代","year":2019,"month":5,"cc":150,"mileage":18650,
 "issues":["左側車殼刮傷","後輪胎紋偏低"],"refurbish_cost":2800,
 "price":34500,"price_low":33000,"price_high":36000,"confidence":85,"notes":"一句話補充"}
價格都是整數新台幣；confidence 是 0 到 100 的整數。`;

async function priceReference(): Promise<string> {
  const url = Deno.env.get("PRICE_REF_URL") ?? "https://aa850506.github.io/motocar/bikes.json";
  try {
    const r = await fetch(url);
    if (!r.ok) return "";
    const bikes = await r.json();
    if (!Array.isArray(bikes)) return "";
    return bikes
      .filter((b) => b && b.price && b.title)
      .slice(0, 120)
      .map((b) => `${b.title}｜${b.year ?? ""}年｜${b.mileage ?? "?"}km｜${b.cc ?? ""}｜零售 ${b.price}`)
      .join("\n");
  } catch {
    return "";
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  let payload: { images?: unknown; labels?: unknown; device_id?: unknown };
  try {
    payload = await req.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const images = Array.isArray(payload.images) ? payload.images : [];
  const deviceId = typeof payload.device_id === "string" ? payload.device_id.slice(0, 64) : "";
  if (!deviceId || images.length < 1 || images.length > 6 ||
      images.some((d) => typeof d !== "string" || d.length > MAX_IMAGE_CHARS)) {
    return json({ error: "bad_request" }, 400);
  }
  const labels = Array.isArray(payload.labels)
    ? payload.labels.map((l) => String(l).slice(0, 20)).slice(0, images.length)
    : LABELS.slice(0, images.length);

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return json({ error: "not_configured" }, 500);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // 誰在用：已登入且有開通店家 → 不限次數；否則每台裝置免費 3 次
  let userId: string | null = null;
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (token) {
    const { data } = await admin.auth.getUser(token);
    userId = data?.user?.id ?? null;
  }
  let hasShop = false;
  if (userId) {
    const { count } = await admin.from("shops").select("id", { count: "exact", head: true }).eq("owner_id", userId);
    hasShop = (count ?? 0) > 0;
  }
  let used = 0;
  if (!hasShop) {
    const { count } = await admin.from("valuations").select("id", { count: "exact", head: true }).eq("device_id", deviceId);
    used = count ?? 0;
    if (used >= FREE_USES) return json({ error: "trial_used", remaining: 0, logged_in: !!userId }, 402);
  }

  const ref = await priceReference();
  const content: unknown[] = images.map((data) => ({
    type: "image",
    source: { type: "base64", media_type: "image/jpeg", data },
  }));
  content.push({ type: "text", text: `照片依序是：${labels.join("、")}。請估價並只回覆 JSON。` });

  const started = Date.now();
  const ai = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: Deno.env.get("ANTHROPIC_MODEL") ?? "claude-sonnet-5-5",
      max_tokens: 1200,
      system: SYSTEM + (ref ? `\n\n實體車行目前零售售價參考：\n${ref}` : ""),
      messages: [{ role: "user", content }],
    }),
  });
  if (!ai.ok) {
    console.error("anthropic error", ai.status, await ai.text());
    return json({ error: "ai_failed" }, 502);
  }
  const out = await ai.json();
  const text: string = (out.content ?? []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("");
  let result: Record<string, unknown>;
  try {
    const m = text.match(/\{[\s\S]*\}/);
    result = JSON.parse(m ? m[0] : text);
  } catch {
    console.error("unparseable", text);
    return json({ error: "ai_failed" }, 502);
  }
  result.seconds = Math.round((Date.now() - started) / 100) / 10;

  const { data: row } = await admin.from("valuations")
    .insert({ user_id: userId, device_id: deviceId, result })
    .select("id").single();

  return json({ id: row?.id ?? null, result, remaining: hasShop ? null : FREE_USES - used - 1 });
});

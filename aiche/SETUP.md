# 愛車入庫 上線教學

網址：`https://aa850506.github.io/motocar/aiche/`

網站分成三部分：

| 部分 | 放在哪 | 費用 |
|---|---|---|
| 網頁（客人版、老闆版） | GitHub Pages（就是這個 repo 的 `aiche/` 資料夾） | 免費 |
| 資料庫、老闆登入 | Supabase | 免費方案即可起步 |
| AI 估車 | Supabase 後台函式 + Claude API | 依估價次數付費 |

`aiche/config.js` 還沒填的時候，網站是「示範模式」：畫面都能操作，但用的是假資料。照下面步驟做完就變成正式版。

> **目前狀態（內部測試版）**：已接上免費的 Supabase（第 1～4 步完成），登入用 Email 登入連結。`config.js` 裡 `aiEnabled: false`，AI 估車先顯示範例結果；`google: false`，Google 登入按鈕先隱藏。要正式估價時做第 5 步，再把 `aiEnabled` 改成 `true`；開好 Google 登入後把 `google` 改成 `true`。
>
> 免費方案注意：Supabase 內建寄信每小時只能寄少量登入信；專案一週沒人使用會自動暫停，到 Supabase 後台按 Resume 就會恢復。

---

## 第 1 步：建立 Supabase 專案

1. 到 <https://supabase.com> 用 GitHub 帳號註冊。
2. 按 **New project**，名稱填 `aiche`，地區選 **Northeast Asia (Tokyo)** 或 **Southeast Asia (Singapore)**，設定一組資料庫密碼（自己記好）。
3. 等專案建立好（約 2 分鐘）。

## 第 2 步：建立資料表

1. 左邊選 **SQL Editor** → **New query**。
2. 打開本資料夾的 `supabase/schema.sql`，整份複製貼上，按 **Run**。
3. 看到 `Success` 就完成了。左邊 **Table Editor** 會出現 `shops`、`bookings`、`requests`、`valuations` 四張表。

## 第 3 步：把網站接上 Supabase

1. 左邊 **Project Settings → API**（或 **API Keys**）。
2. 複製 **Project URL** 和 **anon public**（或 **publishable**）金鑰。
3. 在 GitHub 打開 `aiche/config.js`，按鉛筆圖示編輯，貼到對應的位置，按 **Commit changes**：

```js
window.AICHE_CONFIG = {
  supabaseUrl: "https://你的專案代碼.supabase.co",
  supabaseAnonKey: "貼上 anon public 金鑰",
};
```

> anon / publishable 金鑰本來就是給網頁用的，放在網頁上沒關係。**service_role / secret 金鑰絕對不能放進網頁或 GitHub。**

## 第 4 步：設定老闆登入

1. 左邊 **Authentication → URL Configuration**：
   - **Site URL** 填 `https://aa850506.github.io/motocar/aiche/`
   - **Redirect URLs** 也加入同一個網址。
2. **Email 驗證碼登入**（預設就開著）：到 **Authentication → Emails（Email Templates）→ Magic Link**，在信件內容裡加一行 `驗證碼：{{ .Token }}`，老闆就能收到 6 位數驗證碼。
   - Supabase 內建的寄信服務每小時只能寄幾封，正式上線前建議在 **Authentication → SMTP Settings** 接上自己的寄信服務（例如 Resend、Gmail SMTP）。
3. **Google 登入**（選用，建議開）：到 **Authentication → Providers → Google** 照畫面說明，到 Google Cloud 建一組 OAuth 用戶端，把 Client ID 和 Secret 貼回來。沒開的話，老闆按 Google 登入會提示改用 Email。

## 第 5 步：開啟 AI 估車

1. 到 <https://console.anthropic.com> 註冊，**Billing** 綁信用卡、先儲值一點金額，**API Keys** 建立一組金鑰（`sk-ant-` 開頭）。
2. 回到 Supabase，左邊 **Edge Functions → Secrets**，新增：
   - `ANTHROPIC_API_KEY` = 剛剛的金鑰
   - （選填）`ANTHROPIC_MODEL` = 想用的 Claude 模型，不填就用預設值
   - （選填）`PRICE_REF_URL` = 行情參考資料，不填就用車輛寶庫網站的 `bikes.json`
3. **Edge Functions → Deploy a new function → Via Editor**，函式名稱填 **`valuate`**，把 `supabase/functions/valuate/index.ts` 整份貼上，按 **Deploy**。
4. 部署後進到函式設定，把 **Enforce JWT Verification（驗證 JWT）關掉**。函式自己會判斷是不是登入的老闆，關掉才能讓沒登入的老闆免費試用 3 次。

> 會用指令的話，也可以裝 Supabase CLI，執行 `supabase functions deploy valuate --no-verify-jwt`。

## 第 6 步：匯入雙北車行名單

1. 到政府資料開放平臺下載 CSV（免費）：
   - 「公司登記(依營業項目別)-機車零售業」
   - 「商業登記(依營業項目別)-汽、機車零件配備零售業」
2. 在電腦上執行：`python3 aiche/tools/import_shops.py 下載的檔案.csv`，會產生 `shops.csv`（只留台北市、新北市，且還在營業的店家）。
3. Supabase → **Table Editor → shops → Insert → Import data from CSV**，選 `shops.csv` 匯入。

也可以不匯入，讓老闆自己在「我的店家」新增。

## 第 7 步：測試

1. 打開 `https://aa850506.github.io/motocar/aiche/`，頁尾不再出現「示範模式」字樣就代表接上了。
2. 客人版：點一間店 → 留下需求或預約。
3. 老闆版：我的店家 → 登入 → 搜尋店名開通 → 看到預約。
4. AI 估車：拍 6 張照送出，看估價結果。

---

## 日常管理

- 所有資料都在 Supabase 的 **Table Editor**，可以直接看、改、刪。
- **有人冒名開通別人的店**：在 `shops` 表把那一列的 `owner_id` 清空，店家就回到「尚未開通」。
- **老闆回填的實際成交價**在 `valuations` 表的 `actual_price` 欄位，之後可以拿來調整 AI 的估價。
- **AI 費用**：在 Anthropic Console 的 **Usage** 可以看到用量，建議在 **Limits** 設每月上限，避免意外花費。

## 還沒做、之後可以加的

- 新預約進來時，用 LINE 或簡訊通知老闆（目前老闆要打開「我的店家」才看得到）。
- 開通店家時核對統一編號或電話，避免冒名開通。
- LINE 登入。

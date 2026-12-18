/* 愛車入庫 前端程式
   - config.js 填好 Supabase 時：真的存資料、真的登入、真的用 AI 估價（正式模式）
   - 沒填時：用假資料跑（示範模式），方便先看畫面 */
(() => {
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => (Number.isFinite(+n) && n !== null && n !== '' ? 'NT$ ' + Math.round(+n).toLocaleString('en-US') : '—');
const when = (t) => { const d = new Date(t); return isNaN(d) ? '' : `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const store = { get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} } };

const CFG = window.AICHE_CONFIG || {};
const LIVE = !!(CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase && window.supabase.createClient);
const sb = LIVE ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey) : null;
const FREE = 3;
const AREAS = ['板橋', '中和', '永和', '三重', '新莊', '新店', '土城', '蘆洲', '樹林', '汐止', '大安', '中山', '萬華', '內湖', '信義', '士林', '北投', '松山', '文山', '大同', '中正', '南港'];
const BRANDS = ['三陽', '光陽', '山葉', '台鈴', 'PGO', '宏佳騰', 'Gogoro', '其他'];
const SLOTS = ['行照', '左側', '右側', '儀表板里程', '車頭', '車尾'];
const deviceId = (() => { let d = store.get('aiche_device'); if (!d) { d = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); store.set('aiche_device', d); } return d; })();
const SAMPLE_RESULT = { brand: '光陽', model: '雷霆S 150 ABS', generation: '第二代', year: 2019, month: 5, cc: 150, mileage: 18650, issues: ['左側車殼刮傷', '後輪胎紋偏低'], refurbish_cost: 2800, price: 34500, price_low: 33000, price_high: 36000, confidence: 92, notes: '', seconds: 2.6 };

/* ---------- 資料層：示範模式 ---------- */
function demoApi() {
  const shops = [
    ['順發機車行', '板橋', '文化路一段 188 號', ['光陽', '三陽'], 1, 412, 0], ['宏昌車業', '板橋', '中山路二段 55 號', ['山葉', '光陽'], 0, 233, 6],
    ['大眾機車', '中和', '景平路 301 號', ['三陽'], 1, 318, 0], ['永興車行', '中和', '中山路三段 12 號', ['光陽', 'PGO'], 0, 187, 4],
    ['金得利機車', '永和', '永和路二段 98 號', ['山葉', '三陽', '光陽'], 1, 276, 0], ['阿全機車行', '永和', '竹林路 45 號', ['光陽'], 0, 142, 3],
    ['三重聯發', '三重', '重新路四段 210 號', ['三陽', '宏佳騰'], 0, 265, 7], ['大同車業', '三重', '正義北路 77 號', ['光陽', '山葉'], 1, 301, 0],
    ['新莊旺來機車', '新莊', '中正路 520 號', ['山葉', 'PGO'], 0, 198, 5], ['佳佳車行', '新莊', '幸福路 33 號', ['三陽', '光陽'], 1, 224, 0],
    ['碧潭機車', '新店', '北新路二段 66 號', ['光陽', 'Gogoro'], 0, 121, 2], ['安和機車行', '大安', '和平東路二段 140 號', ['三陽', '山葉', 'Gogoro'], 1, 389, 0],
    ['中山老李車行', '中山', '林森北路 402 號', ['光陽'], 0, 176, 4], ['萬華福記', '萬華', '西園路一段 81 號', ['三陽', '光陽', 'PGO'], 0, 158, 3],
    ['內湖捷順', '內湖', '成功路四段 19 號', ['山葉', '宏佳騰'], 1, 207, 0], ['德利機車', '板橋', '四川路一段 260 號', ['光陽', 'Gogoro'], 0, 134, 2],
  ].map((r, i) => ({ id: 'd' + i, name: r[0], area: r[1], address: r[2], brands: r[3], phone: '', owner_id: r[4] ? 'someone' : null, views: r[5], waiting: r[6] }));
  let user = null, used = 0;
  const bookings = [], requests = [], vals = [], listeners = [];
  const fire = () => listeners.forEach((f) => f(user));
  const mine = () => (user ? shops.find((s) => s.owner_id === user.id) : null);
  return {
    live: false,
    async shops() { return shops.map((s) => ({ ...s })); },
    async view(id) { const s = shops.find((x) => x.id === id); if (s) s.views++; },
    async book(id, b) { bookings.push({ id: 'b' + bookings.length, shop_id: id, service: b.service, want_date: b.date, phone: b.phone, status: '新預約', created_at: new Date().toISOString() }); },
    async notify(id, phone) { requests.push({ shop_id: id, phone, created_at: new Date().toISOString() }); const s = shops.find((x) => x.id === id); if (s) s.waiting++; },
    user: () => user,
    onAuth(fn) { listeners.push(fn); },
    async loginGoogle() { user = { id: 'me', email: '示範帳號' }; fire(); },
    async sendCode() {},
    async verifyCode(email) { user = { id: 'me', email }; fire(); },
    async logout() { user = null; fire(); },
    async myShop() { const s = mine(); return s ? { ...s } : null; },
    async claim(id) {
      if (!user) throw new Error('請先登入');
      if (mine()) throw new Error('這個帳號已經開通過一間店');
      const s = shops.find((x) => x.id === id);
      if (!s || s.owner_id) throw new Error('這間店已經被開通');
      s.owner_id = user.id;
    },
    async addShop(d) { const s = { ...d, id: 'd' + shops.length, owner_id: user.id, views: 0, waiting: 0 }; shops.push(s); return s; },
    async updateShop(id, d) { Object.assign(shops.find((x) => x.id === id), d); },
    async bookings(id) { return bookings.filter((b) => b.shop_id === id).reverse(); },
    async setBookingStatus(bid, st) { const b = bookings.find((x) => x.id === bid); if (b) b.status = st; },
    async requests(id) { return requests.filter((r) => r.shop_id === id).reverse(); },
    async valuations() { return vals.slice().reverse(); },
    async setActual(vid, p) { const v = vals.find((x) => x.id === vid); if (v) v.actual_price = p; },
    async valuate() {
      const member = !!mine();
      if (!member && used >= FREE) return { error: 'trial_used', remaining: 0 };
      await new Promise((r) => setTimeout(r, 1700));
      if (!member) used++;
      const v = { id: 'v' + vals.length, result: { ...SAMPLE_RESULT }, actual_price: null, created_at: new Date().toISOString() };
      if (user) vals.push(v);
      return { id: v.id, result: v.result, remaining: member ? null : FREE - used };
    },
  };
}

/* ---------- 資料層：正式模式（Supabase） ---------- */
function liveApi() {
  let user = null;
  const listeners = [];
  const fire = () => listeners.forEach((f) => f(user));
  const chk = ({ data, error }) => { if (error) throw new Error(error.message || '連線失敗'); return data; };
  sb.auth.getSession().then(({ data }) => { user = data.session?.user || null; fire(); });
  sb.auth.onAuthStateChange((_e, session) => {
    const u = session?.user || null;
    if ((u && u.id) !== (user && user.id)) { user = u; fire(); }
  });
  const back = () => location.origin + location.pathname;
  return {
    live: true,
    async shops() { return chk(await sb.from('shops').select('id,name,area,address,brands,phone,owner_id,views,waiting').order('name').limit(5000)); },
    async view(id) { await sb.rpc('view_shop', { p_shop: id }); },
    async book(id, b) { chk(await sb.from('bookings').insert({ shop_id: id, service: b.service, want_date: b.date || null, phone: b.phone })); },
    async notify(id, phone) { chk(await sb.from('requests').insert({ shop_id: id, phone: phone || null })); },
    user: () => user,
    onAuth(fn) { listeners.push(fn); },
    async loginGoogle() { chk(await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: back() } })); },
    async sendCode(email) { chk(await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: back() } })); },
    async verifyCode(email, token) { chk(await sb.auth.verifyOtp({ email, token, type: 'email' })); },
    async logout() { await sb.auth.signOut(); },
    async myShop() { if (!user) return null; return chk(await sb.from('shops').select('*').eq('owner_id', user.id).maybeSingle()); },
    async claim(id) { const ok = chk(await sb.rpc('claim_shop', { p_shop: id })); if (!ok) throw new Error('這間店已經被開通'); },
    async addShop(d) { return chk(await sb.from('shops').insert({ ...d, owner_id: user.id }).select().single()); },
    async updateShop(id, d) { chk(await sb.from('shops').update(d).eq('id', id)); },
    async bookings(id) { return chk(await sb.from('bookings').select('*').eq('shop_id', id).order('created_at', { ascending: false }).limit(100)); },
    async setBookingStatus(bid, st) { chk(await sb.from('bookings').update({ status: st }).eq('id', bid)); },
    async requests(id) { return chk(await sb.from('requests').select('*').eq('shop_id', id).order('created_at', { ascending: false }).limit(100)); },
    async valuations() { if (!user) return []; return chk(await sb.from('valuations').select('id,result,actual_price,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(50)); },
    async setActual(vid, p) { chk(await sb.from('valuations').update({ actual_price: p }).eq('id', vid)); },
    async valuate(images, labels) {
      if (!CFG.aiEnabled) {
        // AI 尚未開通：用範例結果走完整流程（試用次數、登入門檻都照常）
        const member = !!(user && myShopCache);
        const used = parseInt(store.get('aiche_test_used') || '0', 10) || 0;
        if (!member && used >= FREE) return { error: 'trial_used', remaining: 0 };
        await new Promise((r) => setTimeout(r, 1500));
        if (!member) store.set('aiche_test_used', String(used + 1));
        return { id: null, result: { ...SAMPLE_RESULT, notes: '測試版：AI 估價尚未開通，這是範例結果。' }, remaining: member ? null : FREE - used - 1 };
      }
      const { data } = await sb.auth.getSession();
      const tok = data.session?.access_token || CFG.supabaseAnonKey;
      let r;
      try {
        r = await fetch(CFG.supabaseUrl.replace(/\/$/, '') + '/functions/v1/valuate', {
          method: 'POST',
          headers: { 'content-type': 'application/json', apikey: CFG.supabaseAnonKey, Authorization: 'Bearer ' + tok },
          body: JSON.stringify({ images, labels, device_id: deviceId }),
        });
      } catch (_) { return { error: 'network' }; }
      let j = {};
      try { j = await r.json(); } catch (_) {}
      return r.ok ? j : { error: j.error || 'ai_failed', remaining: j.remaining };
    },
  };
}

const api = LIVE ? liveApi() : demoApi();
if (!LIVE) $('#demoNote').hidden = false;

/* ---------- 共用：對話框 ---------- */
const dlg = $('#dlg'), sheet = $('#sheet');
function open(html) { sheet.innerHTML = '<button class="x" aria-label="關閉" data-close>×</button>' + html; dlg.classList.add('open'); sheet.querySelector('input,button:not(.x)')?.focus(); }
function close() { dlg.classList.remove('open'); }
dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-close]')) close(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
const phoneOk = (p) => /^09\d{2}-?\d{3}-?\d{3}$/.test(p.trim());

/* ---------- 客人版：找車行 ---------- */
let SHOPS = [];
const pick = new Set();
$('#brands').innerHTML = BRANDS.map((b) => `<button type="button" class="chip" aria-pressed="false" data-b="${b}">${b}</button>`).join('');
function fillAreas() {
  const extra = [...new Set(SHOPS.map((s) => s.area).filter((a) => a && !AREAS.includes(a)))];
  const cur = $('#area').value;
  $('#area').innerHTML = ['全部地區', ...AREAS, ...extra].map((a) => `<option>${esc(a)}</option>`).join('');
  if (cur) $('#area').value = cur;
}
async function loadShops() {
  $('#count').textContent = '載入中⋯';
  try { SHOPS = await api.shops(); }
  catch (e) { $('#count').textContent = '車行資料載入失敗，請重新整理'; return; }
  fillAreas(); render();
}
function render() {
  const q = $('#q').value.trim(), a = $('#area').value || '全部地區';
  const r = SHOPS.filter((s) => (a === '全部地區' || s.area === a) && (!q || (s.name || '').includes(q) || (s.address || '').includes(q)) && (!pick.size || !(s.brands || []).length || s.brands.some((b) => pick.has(b))))
    .sort((x, y) => !!y.owner_id - !!x.owner_id);
  $('#count').textContent = r.length > 300 ? `找到 ${r.length} 間車行（先顯示 300 間，可用地區或店名縮小範圍）` : `找到 ${r.length} 間車行`;
  $('#list').innerHTML = r.length ? r.slice(0, 300).map((s) => `<button class="shop" data-id="${esc(s.id)}">
    <div style="display:flex;justify-content:space-between;gap:8px;width:100%;align-items:center"><h3>${esc(s.name)}</h3>${s.owner_id ? '<span class="tag ok">✓ 認證店</span>' : '<span class="tag no">尚未開通</span>'}</div>
    <div class="addr">${esc(s.area)}${s.area && s.address ? '・' : ''}${esc(s.address)}</div>
    <div class="bl">${(s.brands || []).length ? s.brands.map((b) => `<span>${esc(b)}</span>`).join('') : '<span style="opacity:.7">品牌待店家補充</span>'}</div>
    <div style="font-size:14px;color:${s.owner_id ? 'var(--ok)' : 'var(--mute)'};font-weight:700">${s.owner_id ? '可線上預約保養' : '僅顯示基本資料'}</div>
  </button>`).join('') : `<div class="empty">${SHOPS.length ? '這個條件下找不到車行，試試換個地區或品牌。' : '目前還沒有車行資料。'}</div>`;
}
$('#sForm').addEventListener('submit', (e) => { e.preventDefault(); render(); });
$('#area').addEventListener('change', render);
$('#q').addEventListener('input', render);
$('#brands').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b) return; const k = b.dataset.b; pick.has(k) ? pick.delete(k) : pick.add(k); b.setAttribute('aria-pressed', pick.has(k)); render(); });
const byId = (id) => SHOPS.find((s) => String(s.id) === String(id));

function shopSheet(s) {
  api.view(s.id).catch(() => {});
  const head = `<h3>${esc(s.name)}</h3>${s.owner_id ? '<span class="tag ok" style="justify-self:start">✓ 認證店</span>' : '<span class="tag no" style="justify-self:start">尚未開通線上預約</span>'}
    <div class="addr">${esc(s.area)}${s.area && s.address ? '・' : ''}${esc(s.address)}</div>
    <div class="bl">${(s.brands || []).map((b) => `<span>${esc(b)}</span>`).join('')}</div>`;
  if (s.owner_id) {
    open(head + `<form id="bk" style="display:grid;gap:10px">
      <div class="field"><label for="bkT">想做什麼</label><select id="bkT"><option>定期保養</option><option>換輪胎</option><option>車子有異音</option><option>估價賣車</option><option>詢問二手車</option></select></div>
      <div class="row2"><div class="field"><label for="bkD">希望日期</label><input id="bkD" type="date"></div><div class="field"><label for="bkP">手機</label><input id="bkP" inputmode="tel" autocomplete="tel" placeholder="09xx-xxx-xxx" required></div></div>
      <p class="err" id="bkE" hidden></p>
      <button class="btn" type="submit">送出預約</button></form>`);
    $('#bk').addEventListener('submit', async (e) => {
      e.preventDefault();
      const p = $('#bkP').value, err = $('#bkE');
      if (!phoneOk(p)) { err.textContent = '請填正確的手機號碼，例如 0912-345-678'; err.hidden = false; $('#bkP').focus(); return; }
      const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = '送出中⋯';
      try {
        await api.book(s.id, { service: $('#bkT').value, date: $('#bkD').value, phone: p.trim() });
        sheet.innerHTML = '<button class="x" aria-label="關閉" data-close>×</button><h3>預約已送出</h3><p style="margin:0">店家看到後，會用電話跟你聯絡確認時間。</p>';
      } catch (er) { err.textContent = '送出失敗，請稍後再試。'; err.hidden = false; btn.disabled = false; btn.textContent = '送出預約'; }
    });
  } else {
    const near = SHOPS.filter((x) => x.owner_id && x.area === s.area && x.id !== s.id).slice(0, 2);
    open(head + `<div class="warnbox">這間店目前還沒開通線上預約。留下需求，店家開通後就會看到。已有 <b id="wN">${+s.waiting || 0}</b> 位客人留下需求。</div>
      <div class="field"><label for="nP">手機（選填，店家開通後可以聯絡你）</label><input id="nP" inputmode="tel" autocomplete="tel" placeholder="09xx-xxx-xxx"></div>
      <p class="err" id="nE" hidden></p>
      <button class="btn ghost" id="nudge">通知店家：我想在這裡預約</button>
      ${near.length ? `<div><b>附近可線上預約的車行</b>${near.map((n) => `<div class="mini"><span>${esc(n.name)}<br><small class="addr">${esc(n.address)}</small></span><button class="btn" data-go="${esc(n.id)}">預約</button></div>`).join('')}</div>` : ''}
      <button class="btn yel" data-claim="${esc(s.id)}">我是這間店的老闆，免費開通</button>`);
    $('#nudge').addEventListener('click', async (e) => {
      const p = $('#nP').value.trim(), err = $('#nE');
      if (p && !phoneOk(p)) { err.textContent = '手機號碼格式不對，也可以留空'; err.hidden = false; return; }
      e.target.disabled = true;
      try { await api.notify(s.id, p); s.waiting = (+s.waiting || 0) + 1; $('#wN').textContent = s.waiting; e.target.textContent = '已通知，店家開通後會看到你的需求'; err.hidden = true; }
      catch (_) { e.target.disabled = false; err.textContent = '送出失敗，請稍後再試。'; err.hidden = false; }
    });
  }
}
$('#list').addEventListener('click', (e) => { const c = e.target.closest('.shop'); if (c) { const s = byId(c.dataset.id); if (s) shopSheet(s); } });
sheet.addEventListener('click', (e) => {
  const g = e.target.closest('[data-go]'); if (g) { const s = byId(g.dataset.go); if (s) shopSheet(s); return; }
  const c = e.target.closest('[data-claim]'); if (c) { const s = byId(c.dataset.claim); close(); setView('O'); if (s) ownerPreview(s); }
});

/* ---------- 切換畫面 ---------- */
function setView(v) {
  for (const k of ['C', 'O', 'S']) $('#view' + k).style.display = v === k ? 'block' : 'none';
  $('#tabC').setAttribute('aria-pressed', v === 'C'); $('#tabO').setAttribute('aria-pressed', v !== 'C');
  $('#onav').style.display = v === 'C' ? 'none' : 'flex';
  $('#tabS').setAttribute('aria-pressed', v === 'S'); $('#tabM').setAttribute('aria-pressed', v === 'O');
  store.set('chView', v);
  window.scrollTo(0, 0);
}
$('#tabC').addEventListener('click', () => setView('C'));
$('#tabO').addEventListener('click', () => setView('S'));
$('#tabS').addEventListener('click', () => setView('S'));
$('#tabM').addEventListener('click', () => { setView('O'); renderOwner(); });

/* ---------- 老闆登入 ---------- */
let afterLogin = null;
function openLogin(then) {
  afterLogin = then || null;
  open(`<h3>店家登入</h3><p style="margin:0">登入後就能開通店家、收客人預約，AI 估車不限次數。</p>
    ${(CFG.google || !LIVE) ? `<button class="btn" id="lgG">用 Google 帳號登入</button>
    <div style="display:flex;align-items:center;gap:10px;color:var(--mute);font-size:14px"><span style="flex:1;height:1px;background:var(--line)"></span>或用 Email 登入<span style="flex:1;height:1px;background:var(--line)"></span></div>` : ''}
    <form id="lgE" style="display:grid;gap:10px">
      <div class="field"><label for="lgM">Email</label><input id="lgM" type="email" autocomplete="email" required placeholder="you@example.com"></div>
      <button class="btn ghost" type="submit">寄登入連結給我</button></form>
    <form id="lgV" style="display:none;gap:10px">
      <div class="field"><label for="lgC">信箱收到的 6 位數驗證碼</label><input id="lgC" inputmode="numeric" autocomplete="one-time-code" required></div>
      <button class="btn yel" type="submit">登入</button><span class="note" style="margin:0">也可以直接點信裡的登入連結。</span></form>
    <p class="note" id="lgSent" hidden style="margin:0">信件可能要等一兩分鐘，也請看一下垃圾郵件匣。請用這台裝置打開信裡的連結。</p>
    <p class="err" id="lgErr" hidden></p>`);
  const err = (m) => { $('#lgErr').textContent = m; $('#lgErr').hidden = false; };
  $('#lgG')?.addEventListener('click', async () => {
    if (afterLogin && afterLogin.claimId) store.set('aiche_pending_claim', afterLogin.claimId);
    try { await api.loginGoogle(); } catch (e) { err('Google 登入暫時無法使用，請改用 Email 驗證碼。'); }
  });
  $('#lgE').addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = e.target.querySelector('button'); b.disabled = true; b.textContent = '寄送中⋯';
    try { await api.sendCode($('#lgM').value.trim()); if (CFG.emailCode) { $('#lgV').style.display = 'grid'; $('#lgC').focus(); } b.textContent = '已寄出，請到信箱點登入連結'; $('#lgSent').hidden = false; }
    catch (er) { b.disabled = false; b.textContent = '寄登入連結給我'; err('寄送失敗，請確認 Email，或稍後再試（同一個信箱短時間內不能一直寄）。'); }
  });
  $('#lgV').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await api.verifyCode($('#lgM').value.trim(), $('#lgC').value.trim()); }
    catch (er) { err('驗證碼不正確或已過期。'); }
  });
}
let myShopCache = null;
api.onAuth(async (u) => {
  myShopCache = u ? await api.myShop().catch(() => null) : null;
  if (u && dlg.classList.contains('open') && $('#lgErr')) close();
  const pending = store.get('aiche_pending_claim');
  const next = afterLogin; afterLogin = null;
  if (u && (next || pending)) {
    store.set('aiche_pending_claim', '');
    const id = (next && next.claimId) || pending;
    if (id) await doClaim(byId(id) || { id });
    else if (typeof next === 'function') next();
  }
  trialText();
  if ($('#viewO').style.display === 'block') renderOwner();
});

/* ---------- 老闆版：我的店家 ---------- */
function perksHtml() {
  return `<h2 style="font-size:26px;margin:24px 0 14px">開通後你會得到什麼（全部免費）</h2>
  <div class="perks">
    <div class="perk"><h3>客人預約直接進來</h3><p>保養、換胎、估價賣車，客人在線上送單，你在這裡看得到。</p></div>
    <div class="perk"><h3>認證店標章</h3><p>搜尋結果優先顯示，客人一眼就看到你可以直接預約。</p></div>
    <div class="perk"><h3>AI 估車不限次數</h3><p>客人來估車，拍 6 張照，幾秒拿到市場行情價和車況扣分。</p></div>
    <div class="perk"><h3>估價紀錄幫你存</h3><p>每一筆估價都留著，成交後回填價格，之後估得更準。</p></div>
  </div>`;
}
$('#oq').addEventListener('input', (e) => {
  const v = e.target.value.trim();
  const r = v ? SHOPS.filter((s) => (s.name || '').includes(v)).slice(0, 6) : [];
  $('#sugg').innerHTML = r.map((s) => `<button data-o="${esc(s.id)}">${esc(s.name)} <small>・${esc(s.area)} ${esc(s.address)}${s.owner_id ? '（已開通）' : ''}</small></button>`).join('')
    || (v ? '<button data-add="1">找不到你的店？點這裡新增</button>' : '');
});
$('#sugg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-o]'); if (b) { const s = byId(b.dataset.o); if (s) ownerPreview(s); return; }
  if (e.target.closest('[data-add]')) { $('#sugg').innerHTML = ''; if (!api.user()) openLogin(() => renderOwner()); else renderOwner(); }
});

function ownerPreview(s) {
  $('#oq').value = s.name || ''; $('#sugg').innerHTML = '';
  const same = SHOPS.filter((x) => x.owner_id && x.area === s.area).length;
  $('#ownerBody').innerHTML = `<div class="board">
    <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"><h2 style="font-size:26px">${esc(s.name)}</h2>${s.owner_id ? '<span class="tag ok">✓ 已開通</span>' : '<span class="tag no">尚未開通</span>'}</div>
    <div class="addr">${esc(s.area)}${s.area && s.address ? '・' : ''}${esc(s.address)}</div>
    <div class="stats">
      <div class="stat"><b>${+s.views || 0}</b><span>看過你店家頁面的人</span></div>
      <div class="stat warn"><b>${+s.waiting || 0}</b><span>位客人留下需求，等你開通</span></div>
      <div class="stat"><b>${same}</b><span>同區已開通的店家</span></div>
    </div>
    ${s.owner_id ? '<p style="margin:0">這間店已經開通了。如果你是老闆卻沒有開通過，請聯絡我們處理。</p>'
      : `<p style="margin:0">登入後一鍵開通，免費。</p><button class="btn yel" id="doClaim">開通這間店</button><p class="err" id="clErr" hidden></p>`}
  </div>`;
  const b = $('#doClaim');
  if (b) b.addEventListener('click', () => { if (!api.user()) openLogin({ claimId: s.id }); else doClaim(s); });
}
async function doClaim(s) {
  try {
    await api.claim(s.id);
    await loadShops();
    myShopCache = await api.myShop();
    trialText();
    setView('O'); renderOwner();
  } catch (e) {
    setView('O');
    if (s.name) ownerPreview(s); else renderOwner();
    const er = $('#clErr'); if (er) { er.textContent = e.message || '開通失敗'; er.hidden = false; }
  }
}

async function renderOwner() {
  const body = $('#ownerBody');
  const u = api.user();
  if (!u) {
    body.innerHTML = `<div class="board"><h2 style="font-size:24px">店家登入</h2><p style="margin:0">已經開通過的老闆請登入；還沒開通的，在上方搜尋你的店名。</p><button class="btn" id="goLogin" style="justify-self:start">登入</button></div>` + perksHtml();
    $('#goLogin').addEventListener('click', () => openLogin(() => renderOwner()));
    return;
  }
  body.innerHTML = '<p>載入中⋯</p>';
  let shop = null;
  try { shop = await api.myShop(); } catch (_) {}
  myShopCache = shop; trialText();
  if (!shop) return noShop(u);
  dashboard(shop, u);
}
const brandBoxes = (sel) => BRANDS.map((b) => `<label style="display:inline-flex;gap:6px;align-items:center;margin:0 12px 6px 0"><input type="checkbox" name="br" value="${b}" ${sel.includes(b) ? 'checked' : ''} style="width:18px;height:18px">${b}</label>`).join('');
const shopForm = (s, btn) => `<div class="field"><label for="fN">店名</label><input id="fN" required value="${esc(s.name)}"></div>
  <div class="row2"><div class="field"><label for="fA">地區</label><select id="fA">${AREAS.map((a) => `<option ${a === s.area ? 'selected' : ''}>${a}</option>`).join('')}</select></div>
  <div class="field"><label for="fP">店家電話</label><input id="fP" inputmode="tel" value="${esc(s.phone)}"></div></div>
  <div class="field"><label for="fD">地址</label><input id="fD" value="${esc(s.address)}"></div>
  <div class="field"><label>維修品牌</label><div>${brandBoxes(s.brands || [])}</div></div>
  <p class="err" id="fErr" hidden></p><button class="btn yel" type="submit" style="justify-self:start">${btn}</button>`;
const readForm = () => ({ name: $('#fN').value.trim(), area: $('#fA').value, phone: $('#fP').value.trim(), address: $('#fD').value.trim(), brands: [...document.querySelectorAll('input[name=br]:checked')].map((i) => i.value) });

function noShop(u) {
  $('#ownerBody').innerHTML = `<div class="board"><h2 style="font-size:24px">你已登入，還沒開通店家</h2>
    <p style="margin:0">先在上方搜尋你的店名，找到就按「開通這間店」。找不到的話，在下面新增。</p>
    <form id="addF" style="display:grid;gap:10px"><h3 style="font-size:19px">新增我的店</h3>${shopForm({ brands: [] }, '新增並開通')}</form>
    <button class="btn ghost" id="lo" style="justify-self:start">登出（${esc(u.email || '')}）</button></div>` + perksHtml();
  $('#lo').addEventListener('click', () => api.logout());
  $('#addF').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = readForm();
    if (!d.name) { $('#fErr').textContent = '請填店名'; $('#fErr').hidden = false; return; }
    try { await api.addShop(d); await loadShops(); renderOwner(); }
    catch (er) { $('#fErr').textContent = '新增失敗：' + er.message; $('#fErr').hidden = false; }
  });
}

async function dashboard(shop, u) {
  const [bks, reqs, vals] = await Promise.all([api.bookings(shop.id).catch(() => []), api.requests(shop.id).catch(() => []), api.valuations().catch(() => [])]);
  const STAT = ['新預約', '已聯絡', '已完成', '取消'];
  $('#ownerBody').innerHTML = `<div class="board">
    <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"><h2 style="font-size:26px">${esc(shop.name)}</h2><span class="tag ok">✓ 已開通</span></div>
    <div class="stats">
      <div class="stat"><b>${+shop.views || 0}</b><span>看過你店家頁面的人</span></div>
      <div class="stat warn"><b>${bks.filter((b) => b.status === '新預約').length}</b><span>筆新預約</span></div>
      <div class="stat"><b>${vals.length}</b><span>筆 AI 估價紀錄</span></div>
    </div>
    <h3 style="font-size:19px">客人預約</h3>
    <div class="rows">${bks.length ? bks.map((b) => `<div class="rowi"><span><b>${esc(b.service)}</b>　${esc(b.want_date || '日期未定')}<br><small>${esc(b.phone)}・${when(b.created_at)}</small></span>
      <select data-bk="${esc(b.id)}" aria-label="預約狀態" style="min-height:40px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink);padding:0 8px">${STAT.map((t) => `<option ${t === b.status ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`).join('') : '<div class="empty" style="padding:18px">還沒有預約。客人搜尋到你的店就能直接預約。</div>'}</div>
    ${reqs.length ? `<h3 style="font-size:19px">開通前留下需求的客人</h3><div class="rows">${reqs.map((r) => `<div class="rowi"><span>${esc(r.phone || '未留電話')}</span><small>${when(r.created_at)}</small></div>`).join('')}</div>` : ''}
    <h3 style="font-size:19px">我的估價紀錄</h3>
    <div class="rows">${vals.length ? vals.map((v) => { const r = v.result || {}; return `<div class="rowi"><span><b>${esc([r.brand, r.model].filter(Boolean).join(' ') || '未辨識車型')}</b>　${money(r.price)}<br><small>${when(v.created_at)}</small></span>
      <span style="display:flex;gap:6px;align-items:center"><input data-v="${esc(v.id)}" inputmode="numeric" placeholder="實際成交價" value="${v.actual_price ?? ''}" aria-label="實際成交價"><button class="btn ghost" data-vs="${esc(v.id)}" style="min-height:40px;padding:0 12px">存</button></span></div>`; }).join('') : '<div class="empty" style="padding:18px">還沒有估價紀錄。到「AI 估車」拍照估一台試試。</div>'}</div>
    <span class="note" style="margin:0">成交後回填實際價格，AI 之後會估得更準。</span>
    <form id="edF" style="display:grid;gap:10px;margin-top:8px"><h3 style="font-size:19px">店家資料</h3>${shopForm(shop, '儲存')}</form>
    <button class="btn ghost" id="lo" style="justify-self:start">登出（${esc(u.email || '')}）</button>
  </div>`;
  $('#lo').addEventListener('click', () => api.logout());
  $('#ownerBody').querySelectorAll('[data-bk]').forEach((sel) => sel.addEventListener('change', () => api.setBookingStatus(sel.dataset.bk, sel.value).catch(() => alertRow(sel))));
  $('#ownerBody').querySelectorAll('[data-vs]').forEach((b) => b.addEventListener('click', async () => {
    const inp = $('#ownerBody').querySelector(`[data-v="${CSS.escape(b.dataset.vs)}"]`);
    const n = parseInt(inp.value.replace(/[^\d]/g, ''), 10);
    if (!n) { inp.focus(); return; }
    try { await api.setActual(b.dataset.vs, n); b.textContent = '已存'; } catch (_) { b.textContent = '失敗'; }
  }));
  $('#edF').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = readForm(), btn = e.target.querySelector('button[type=submit]');
    try { await api.updateShop(shop.id, d); btn.textContent = '已儲存'; loadShops(); } catch (er) { $('#fErr').textContent = '儲存失敗：' + er.message; $('#fErr').hidden = false; }
  });
}
function alertRow(el) { el.style.borderColor = 'var(--red)'; }

/* ---------- 老闆版：AI 估車 ---------- */
const ICON = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3"><rect x="6" y="13" width="36" height="26" rx="5"/><circle cx="24" cy="26" r="7"/><path d="M17 13l3-5h8l3 5"/></svg>';
const files = new Array(SLOTS.length).fill(null);
$('#shots').innerHTML = SLOTS.map((n, i) => `<label class="slot" id="slot${i}">${ICON}<span style="position:absolute;bottom:6px;left:0;right:0">${n}</span><input type="file" accept="image/*" data-i="${i}" aria-label="上傳${n}照片"></label>`).join('');
function setSlot(i, file) {
  const el = $('#slot' + i); files[i] = file;
  el.classList.toggle('done', !!file);
  let im = el.querySelector('img');
  if (file) { if (!im) { im = document.createElement('img'); im.alt = SLOTS[i]; el.prepend(im); } im.src = URL.createObjectURL(file); }
  else if (im) im.remove();
  $('#sGo').disabled = !files.every(Boolean);
}
$('#shots').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) setSlot(+e.target.dataset.i, f); });
$('#sDemo').addEventListener('click', () => showResult(SAMPLE_RESULT, { example: true }));

const member = () => !!(api.user() && myShopCache);
let memRemaining = FREE;
const setRemaining = (n) => { if (LIVE) store.set('aiche_remaining', String(n)); else memRemaining = n; };
function remaining() { if (!LIVE) return memRemaining; const r = parseInt(store.get('aiche_remaining') ?? '', 10); return Number.isFinite(r) ? r : FREE; }
function trialText() {
  const t = $('#trial'); if (!t) return;
  t.textContent = member() ? '已登入店家帳號，AI 估車不限次數。' : (remaining() > 0 ? `免費試用剩 ${remaining()} 次，不用註冊。` : '免費試用已用完，登入店家即可繼續使用。');
}
function gate() {
  open(`<h3>免費試用已用完</h3>
    <p style="margin:0">登入並開通你的店家，就能繼續免費使用 AI 估車，估價紀錄也會幫你存起來。</p>
    <button class="btn yel" id="gNew">免費開通我的店家</button>
    <button class="btn ghost" id="gLogin">已經開通，登入</button>`);
  $('#gNew').addEventListener('click', () => { close(); setView('O'); renderOwner(); $('#oq').focus(); });
  $('#gLogin').addEventListener('click', () => openLogin(() => { trialText(); setView('S'); }));
}
async function toJpeg(file) {
  let src, w, h;
  try { src = await createImageBitmap(file); w = src.width; h = src.height; }
  catch (_) { src = new Image(); src.src = URL.createObjectURL(file); await src.decode(); w = src.naturalWidth; h = src.naturalHeight; }
  const k = Math.min(1, 1280 / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82).split(',')[1];
}
const guide = $('#sRes').lastElementChild;
function stage(html) { const res = $('#sRes'); res.innerHTML = html; res.appendChild(guide); }
$('#sGo').addEventListener('click', async () => {
  if (!member() && remaining() <= 0) { gate(); return; }
  const go = $('#sGo'); go.disabled = true;
  stage(`<div class="stage"><h3><span class="spin"></span>AI 估價中⋯</h3><div class="bar"><i id="pb" style="width:5%"></i></div><span class="note" style="margin:0" id="pt">整理照片</span></div>`);
  $('#sRes').scrollIntoView({ behavior: 'smooth' });
  const steps = [['讀取行照', 30], ['辨識車型與年份', 55], ['檢查車況', 75], ['比對行情', 90]];
  const timers = steps.map(([t, w], k) => setTimeout(() => { const pb = $('#pb'); if (pb) { pb.style.width = w + '%'; $('#pt').textContent = t; } }, 900 * k + 400));
  let out;
  try {
    const images = await Promise.all(files.map(toJpeg));
    out = await api.valuate(images, SLOTS);
  } catch (_) { out = { error: 'photo' }; }
  timers.forEach(clearTimeout);
  go.disabled = !files.every(Boolean);
  if (out.error === 'trial_used') { setRemaining(0); trialText(); stage(''); gate(); return; }
  if (out.error) {
    const msg = { photo: '照片讀取失敗，請重新拍攝或換一張。', network: '網路連線失敗，請檢查網路後再試。', not_configured: 'AI 估價尚未設定完成。' }[out.error] || '估價暫時失敗，請稍後再試。';
    stage(`<div class="stage"><h3>估價沒有成功</h3><p class="err">${esc(msg)}</p></div>`); return;
  }
  if (out.remaining !== null && out.remaining !== undefined) setRemaining(out.remaining);
  trialText();
  showResult(out.result || {}, { remaining: out.remaining });
});
function resetScan() { SLOTS.forEach((_, i) => { setSlot(i, null); $('#slot' + i).querySelector('input').value = ''; }); $('#viewS').scrollIntoView({ behavior: 'smooth' }); }
function showResult(r, opt) {
  const conf = Math.max(0, Math.min(100, parseInt(r.confidence, 10) || 0));
  const model = [r.brand, r.model, r.generation ? `（${r.generation}）` : ''].filter(Boolean).join(' ');
  const year = r.year ? `${r.year} 年${r.month ? ' ' + r.month + ' 月' : ''}` : '看不清楚';
  const issues = Array.isArray(r.issues) && r.issues.length ? r.issues.join('、') : '無明顯扣分';
  let foot;
  if (opt.example) foot = '這是範例結果。照著格子拍你自己的車，就能拿到真正的估價。';
  else if (member()) foot = '已存到「我的店家」的估價紀錄。成交後回填實際價格，之後會估得更準。';
  else foot = opt.remaining > 0 ? `免費試用剩 ${opt.remaining} 次，開通店家即可持續使用。` : '免費試用已用完，開通店家即可持續使用。';
  stage(`<div class="stage"><h3>市場行情價 <span class="pill ai">${opt.example ? '範例' : 'AI 估價' + (r.seconds ? `・${esc(r.seconds)} 秒` : '')}</span></h3>
    <div class="price">${money(r.price)}</div>
    <div style="font-size:15px;color:var(--mute)">合理區間 ${money(r.price_low)}～${money(r.price_high)}</div>
    <div><div style="display:flex;justify-content:space-between;font-size:14px"><span>估價信心度</span><b>${conf}%</b></div><div class="bar"><i style="width:${conf}%"></i></div></div>
    <dl class="kv"><dt>車型</dt><dd>${esc(model || '看不清楚')}</dd><dt>出廠</dt><dd>${esc(year)}</dd><dt>里程</dt><dd>${r.mileage ? esc(Number(r.mileage).toLocaleString('en-US')) + ' km' : '看不清楚'}</dd><dt>車況扣分</dt><dd>${esc(issues)}</dd><dt>預估整理</dt><dd>${r.refurbish_cost ? '約 ' + money(r.refurbish_cost) : '—'}</dd></dl>
    ${r.notes ? `<div class="fix">${esc(r.notes)}</div>` : ''}
    <div class="acts" style="margin-top:4px"><button class="btn" id="again">再估一台</button></div>
    <span class="note" style="margin:0">${esc(foot)}</span>
    <span class="note" style="margin:0">實際價格以現場驗車為準。</span></div>`);
  $('#again').addEventListener('click', resetScan);
  $('#sRes').scrollIntoView({ behavior: 'smooth' });
}

/* ---------- 啟動 ---------- */
fillAreas(); loadShops(); trialText();
const v = store.get('chView'); if (v === 'O' || v === 'S') { setView(v); if (v === 'O') renderOwner(); }
})();

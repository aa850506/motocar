// 愛車入庫 設定檔
// 照 SETUP.md 申請好 Supabase 後，把下面兩個值貼上去。
// 兩個都空白時，網站會以「示範模式」運作（假資料，不會真的存檔或估價）。
window.AICHE_CONFIG = {
  supabaseUrl: "https://erhkqnvifnkrtsyxwhlc.supabase.co",
  supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVyaGtxbnZpZm5rcnRzeXh3aGxjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkxMzU4NzgsImV4cCI6MjEwNDcxMTg3OH0.9KYz0WujaSXEKxTkcFwxrAwLy1PEyaJ0WilGh5lHpU8", // anon public key（可以公開，不是秘密金鑰）
  google: false,        // 在 Supabase 開好 Google 登入後改成 true
  aiEnabled: false,     // 部署好 valuate 函式並設定 ANTHROPIC_API_KEY 後改成 true
};

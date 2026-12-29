# 雙人互動年曆（DuoCalendar PWA）

免開 iPhone 開發者模式、免 7 天續簽、免付費 Apple Developer 帳號的純 **PWA（Progressive Web App）** 手繪風雙人互動年曆。  
採 **React + Vite + TypeScript + vite-plugin-pwa + Supabase + Gemini 多圖參考生圖** 架構，在 iPhone Safari 打開網址點「加入主畫面」即可像原生 App 一樣全螢幕秒開，並支援與另一半即時雙向同步。

## 完整保留與升級功能

- **今日手繪年曆卡**：陽曆大日期、農曆（2020–2040 離線轉換）、清松手寫體 2 號今日語錄（溫暖激勵／可愛諧音梗／節日限定）、節日與里程碑（7／30／100／365 天）自動換膚、自訂背景色與 WCAG 自動墨水對比。
- **即時雙人連動**：6 碼房間邀請碼建立／加入（`pair-join`）、零斷簽懲罰的純累計連動天數、即時狀態切換（2 小時自動恢復）、點角色「戳一下」互動、Supabase Realtime 即時更新。
- **AI 劇情前處理工作室**：依今日語錄＋節日標籤呼叫 Supabase Edge Function（Gemini）生成專屬劇情插畫，並於瀏覽器端執行外圍白底 Flood-Fill 透明去背（保留角色內部白填色）後一鍵套用到雙方年曆；亦支援從相簿匯入圖片測試去背。
- **專屬手繪角色設定**：上傳照片與特徵備註，呼叫 `generate-character-sheet` 生成固定畫風的雙視角角色設定圖。
- **打氣 & 手繪便利貼**：支援觸控／Apple Pencil 的平滑貝茲曲線塗鴉畫布，匯出透明 PNG 上傳並貼在對方的年曆頁上。
- **今日完成小事 & 心情小記**：支援每筆獨立切換「雙方可見（`pair`）」或「僅自己可見（`private`）」，對應 Supabase RLS 隱私隔離。
- **單機預覽模式**：尚未填寫環境變數也能先直接點「單機預覽模式」體驗全部互動功能。

## 專案結構

- `src/core/`：離線核心引擎（農曆、連動天數、WCAG 對比、節日規則、外圍 Flood-Fill 透明去背與 Vitest 單元測試）
- `src/components/`：登入頁、安裝引導、今日年曆、AI 工作室、打氣便利貼、雙人設定
- `src/services/`：Supabase 客戶端、雲端同步與單機 `localStorage` 預覽服務
- `public/fonts/`：清松手寫體 2 號（`HandwrittenTC-Regular.ttf`，SIL OFL 1.1）
- `backend/supabase/`：PostgreSQL Migrations（`0001`–`0004`）、RLS 隱私隔離、語錄／節日種子資料與 Edge Functions
- `vercel.json` / `public/_redirects` / `public/_headers`：Vercel 與 Cloudflare Pages 零設定部署檔

## 本機開發與測試

```bash
cp .env.example .env.local
# 填入 VITE_SUPABASE_URL 與 VITE_SUPABASE_ANON_KEY（不填也可使用單機預覽模式）

npm install
npm test      # 執行核心引擎單元測試
npm run dev   # 啟動本機開發伺服器
npm run build # 建置正式版 PWA（含 Service Worker 與 Manifest）
```

## 免費部署上線（Vercel 或 Cloudflare Pages）

### 1. 部署前端
- **Vercel**：匯入此 GitHub 倉庫 → Framework 選 `Vite`（自動讀取 `vercel.json`）→ 在 Environment Variables 加入 `VITE_SUPABASE_URL` 與 `VITE_SUPABASE_ANON_KEY` → Deploy。
- **Cloudflare Pages**：連結此 GitHub 倉庫 → Build command 填 `npm run build`、Output directory 填 `dist`（自動讀取 `public/_redirects` 與 `public/_headers`）→ 加入同樣兩個環境變數 → Deploy。

### 2. 設定 Supabase Google OAuth 導回網址
上線取得網址（例如 `https://duo-calendar.vercel.app` 或 `https://duo-calendar.pages.dev`）後：
1. 到 Supabase Dashboard → **Authentication → URL Configuration**。
2. 將你的正式網址加入 **Site URL** 與 **Redirect URLs**。
3. 確認 **Database → Replication** 已對 `interactions`、`profiles`、`daily_illustrations`、`daily_tasks`、`rooms` 開啟 Realtime（可享即時同步）。

### 3. iPhone 加入主畫面（免開開發者模式！）
1. 用 **Safari** 開啟部署好的網址。
2. 點底部工具列的 **分享按鈕（向上箭頭）** → 選 **「加入主畫面」**。
3. 另一半也打開同一個網址加入主畫面，登入 Google 後在「雙人設定」輸入 6 碼邀請碼即可開始雙向同步！

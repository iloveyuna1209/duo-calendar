# 雙人互動年曆（DuoCalendar Widget）

iOS 優先（未來擴充 Android）的手繪風雙人互動年曆小工具。
採 **Flutter Host App + 原生 WidgetKit Extension + Supabase + Gemini 原生多圖參考生圖** 架構，支援在 Windows 本機完成主要開發並透過 Codemagic 雲端編譯上 TestFlight。

## 專案結構

- `app/`：Flutter Host App（離線引擎、14 天手寫 Alpha Template PNG 預繪、外圍 Flood-Fill 去背、AI 前處理工作室、手繪便利貼）
- `app/ios/`：iOS 原生層（`VisionCutoutPlugin`、`DuoCalendarWidget`、`NotificationServiceExt`）
- `backend/supabase/`：PostgreSQL Schema、RLS 隱私隔離、溫馨激勵與節日種子資料、5 支 Edge Functions（含 Gemini 與 APNs HTTP/2 推播）
- `codemagic.yaml`：無 Mac 環境的 iOS 雲端建置與 TestFlight 自動發佈設定

## Windows 本機啟動步驟

> **重要提醒**：Windows 版的 Flutter 工具在含中文字元的路徑（`桌面\雙人互動年曆`）會卡住，本機已建立免搬檔的純英文路徑對應 `C:\src\duo-calendar`，日後執行任何 `flutter` 指令請都在 `C:\src\duo-calendar\app` 底下執行。

1. **已安裝項目**：Flutter 3.50.4（`C:\src\flutter`）、清松手寫體 2 號（`app/assets/fonts/HandwrittenTC-Regular.ttf`，SIL OFL 1.1）及 iOS/Android 平台專案殼均已就緒。
2. **本機測試指令**：
   ```powershell
   cd C:\src\duo-calendar\app
   flutter pub get
   flutter test
   ```
3. **設定 Supabase 與 Gemini**：
   - 依 `.env.example` 設定 Supabase Secrets（`GEMINI_API_KEY`、`GEMINI_IMAGE_MODEL=gemini-nano-banana-3`、`GEMINI_DIRECTOR_MODEL=gemini-3.8-flash`、`GEMINI_SHEET_MODEL=gemini-3-pro-image`）。
   - 依序套用 `backend/supabase/migrations/0001_init_schema.sql`、`0002_rls_policies.sql`，並匯入 `seed/quotes_warm.json` 與 `seed/holiday_themes.json`。
4. **無 Mac 上 iPhone 實機**：推上 GitHub 後在 [Codemagic](https://codemagic.io/) 綁定 `codemagic.yaml` 與 Apple Developer 帳號，即可自動編譯推送至 TestFlight。

# TOEIC-400 Sprint（個人多益搶分讀書庫 PWA）

## 1. 定位與快速啟動
- **用途**：專為多益 350~500 分搶分打造的離線 PWA，含高頻單字刷詞機、Part 5 遮罩秒殺、Part 7 短文掃描反黃與 P2P 跨裝置進度同步。
- **部署網址**：`https://tyjerryhsu1011-droid.github.io/toeic-sprint/`（倉庫：`tyjerryhsu1011-droid/toeic-sprint`）
- **本機開發／建置**：`npm.cmd run dev` ／ `npm.cmd run build`（Windows PowerShell 請用 `npm.cmd` 避開 ExecutionPolicy）。

## 2. 結構地圖
- `public/data/`：靜態多益教材 JSON（`vocab.json`、`part5.json`、`part7.json`）與 PWA 圖示資源。
- `src/components/`：五大介面模組（儀表板、單字刷詞機、Part 5 特訓、Part 7 掃描器、P2P 同步中心）。
- `src/lib/`：教材載入（以 `import.meta.env.BASE_URL` 拼接）、Web Speech 發音與簡化 SM-2 排程計算。
- `src/db.ts`：Dexie（IndexedDB）封裝、Last-Write-Wins 雙向合併演算法與 JSON 手動備份匯出入。
- `.github/workflows/deploy.yml`：推送至 `main` 後自動執行 `npm ci`、`npm run build` 並部署至 GitHub Pages。

## 3. 目前狀態
- 第一、二、三階段皆已完成並部署上線：主程式 PWA、`vocab.json`（600 個不重複高頻單字）、`part5.json`（150 題詞性與文法秒殺題）、`part7.json`（15 篇短文／30 題）。
- 已通過 `tsc -b && vite build` 零錯誤編譯與 GitHub Actions 自動部署驗證。
- GitHub 公開倉庫 `toeic-sprint` 與 GitHub Pages（`GitHub Actions` 來源）運作正常。

## 4. 紅線與已知的坑
- **子路徑部署**：`vite.config.ts` 必須維持 `base: '/toeic-sprint/'`，所有 `public/data/*.json` 讀取一律經由 `import.meta.env.BASE_URL` 拼接，禁止寫死 `/data/...`。
- **Part 7 證據高亮**：`part7.json` 內每題的 `evidenceText` 必須是對應 `content` 的原文子字串，否則「高亮關鍵字」無法命中反黃。
- **隱私隔離**：個人學習紀錄僅存於瀏覽器 IndexedDB，嚴禁寫入公開倉庫；本機規劃筆記 `1.txt`～`3.txt` 已列入 `.gitignore`。
- **Windows PowerShell**：執行 npm 請使用 `npm.cmd`，避免觸發 `npm.ps1` 執行原則阻擋。

## 5. 下一步
- 依實際刷題體感持續擴充 Part 7 短文題庫或微調單字複習排程。

## 6. 近期變更
- 2026-12-09：完成第二、三階段題庫擴充（600 個核心單字、150 題 Part 5 秒殺題）並自動部署更新。
- 2026-12-09：完成 GitHub 倉庫與 Pages（GitHub Actions）設定，建置 TOEIC-400 Sprint 第一階段 PWA 主程式與初始題庫。

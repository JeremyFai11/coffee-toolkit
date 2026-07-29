# Coffee Lab — 封閉 Beta

Coffee Lab 是一個繁體中文、mobile-first、local-first 的咖啡沖煮記錄 PWA。完整咖啡豆、配方、沖煮、杯測及文字備註只保存在使用者的瀏覽器；封閉 Beta 只會在明確同意後傳送嚴格限制的匿名產品事件。

目前版本：`0.5.3-beta.1`

## 主要功能

- 咖啡豆、烘焙程度、器材組合、手沖配方、沖煮味道及杯測紀錄
- 1–5 段主注水、配方連動計時器、聲音及震動提示
- 66 款港／台／日常見磨豆機選項、磨豆機優先的安全研磨建議、−／＋ 按鈕與拖動刻度
- 同豆 2–5 次並排比較及原生 Canvas 風味趨勢
- 正方形及 9:16 PNG 配方卡下載／系統分享
- 咖啡參考庫（含香港、台灣、日本市售咖啡）、JSON 備份／遷移、CSV 匯出
- 可安裝 PWA 及離線使用
- 首次私隱同意、固定意見按鈕、第三次沖煮滿意度問卷
- 只在開發者模式顯示的 Beta 管理頁

## 技術與版本要求

- Node.js `20.19` 或以上
- pnpm `11.9.0`
- Vite
- Vercel
- PostHog Web SDK（只有取得相應同意及 production analytics 開關啟用後才載入）

## 本機開發

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

本機開發預設 `VITE_ANALYTICS_ENABLED=false`，即使勾選同意亦不會載入 PostHog 或傳送事件。

完整品質檢查：

```bash
pnpm check
```

分項指令：

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm verify:build
pnpm preview
```

`pnpm preview` 會用 production build 啟動本機預覽；PWA service worker 只在非 Vite development 模式註冊。

`pnpm-workspace.yaml` 明確審核 dependency lifecycle scripts。`core-js` 的 post-install script 並非 App 運作所需，因此設定為不執行，避免 pnpm 11 在 Vercel 的非互動式 frozen install 因未審核 script 而停止。

## 研磨建議安全規則

- 先辨認磨豆機及其刻度系統，再查看同豆同磨豆機紀錄，最後才按烘焙度、處理法、粉量及注水段數作小幅微調。
- 中文豆名、自訂豆名或未收錄咖啡豆不會阻止已支援磨豆機使用官方手沖起點。
- 轉換磨豆機時會先清除上一部機的刻度；例如由 C40 轉到 K-Ultra，不會保留 `25 clicks`。
- 沒有可靠刻度資料的磨豆機只可供選擇及手動記錄，不會顯示或套用數字建議。
- C40 標準軸與 Red Clix、K-Ultra 與舊 K 系列、一般 TIMEMORE C 系列與 C3 ESP 分開辨認，避免相同品牌但不同刻度系統互相套用。

目前有官方數字起點的新增型號包括 Porlex Mini／Tall II、Varia VS3、Acaia Orbit、Niche Zero／Duo Filter Burr 及 Breville／Sage Smart Grinder Pro；HARIO、Kalita、OPTION-O、Eureka、Wilfa、飛馬／楊家 600N 等型號已加入選項，但沒有足夠可靠或跨校正通用的數字時會明確不提供建議。

## 環境變數

先複製 `.env.example`。所有以 `VITE_` 開頭的值都會進入瀏覽器 bundle，因此：

- `VITE_POSTHOG_KEY` 只可放 PostHog Web project token；這是公開 client token，不是 secret。
- 不可把 PostHog Personal API Key、Vercel token 或其他 secret 放入任何 `VITE_` 變數。

| 變數 | Development | Preview | Production | 用途 |
|---|---|---|---|---|
| `VITE_POSTHOG_KEY` | 可留空 | Web project token | Web project token | PostHog 瀏覽器專案 token |
| `VITE_POSTHOG_HOST` | `https://eu.i.posthog.com` 或所屬區域 | 同左 | 同左 | PostHog ingestion host |
| `VITE_ANALYTICS_ENABLED` | `false` | `true` | `true` | deployment 級總開關 |
| `VITE_APP_ENV` | `development` | `preview` | `production` | 除錯資訊中的環境名稱 |
| `VITE_DEVELOPER_MODE` | `true`（可選） | `true`（建議） | `false` | 顯示 Beta 管理頁 |

即使 deployment 開關是 `true`，匿名產品分析仍然預設關閉，只有使用者明確同意後才傳送。初期 Beta 的 Session Replay 及獨立沖煮數據分享在程式層固定停用。亦可在網址加上 `?developer=1`，在該次頁面顯示 Beta 管理頁。

## 連接 GitHub 與 Vercel

1. 把本資料夾提交並推送到 GitHub repository。
2. 登入 Vercel，選擇 **Add New → Project**。
3. 在 **Import Git Repository** 連接 GitHub，選擇 `JeremyFai11/coffee-toolkit`。
4. Framework Preset 選 `Vite`。
5. 確認：
   - Install Command：`pnpm install --frozen-lockfile`
   - Build Command：`pnpm run build`
   - Output Directory：`dist`
6. 在 **Project Settings → Environment Variables** 按上一節加入變數，並分別指定 Preview／Production。
7. Deploy。之後推送主分支會更新 production；其他分支或 pull request 會產生 Preview URL。
8. 在 Vercel 的 Deployment 檢查 `/`、重新整理各主要畫面、`/manifest.webmanifest` 及 `/service-worker.js`。

`vercel.json` 已提供 SPA fallback rewrite，因此直接開啟或重新整理任何前端路徑都會回到 `index.html`，不會出現 GitHub Pages 式 404；同檔亦為 service worker 設定 no-cache 更新策略及基本安全 headers。

## PostHog 設定

1. 在 PostHog 建立 Web project，記下 Web project token 及所屬區域 ingestion host。
2. 將 token 和 host 加到 Vercel Preview／Production 環境變數。
3. 在 PostHog **Settings → Project → General** 關閉 IP address capture。IP 是否保存是 PostHog 專案端設定，不能只靠前端程式保證。
4. 保持一般 autocapture 關閉。本 App 只接受下列自訂事件：
   - `app_opened`
   - `onboarding_started`
   - `onboarding_completed`
   - `equipment_added`
   - `bean_added`
   - `brew_started`
   - `brew_completed`
   - `brew_abandoned`
   - `recipe_saved`
   - `recipe_duplicated`
   - `feedback_opened`
   - `feedback_submitted`
   - `data_exported`
   - `data_imported`
   - `pwa_install_prompt_shown`
   - `pwa_installed`
5. 在 PostHog project 層亦關閉 Session Replay。前端同時固定設定 `disable_session_recording: true`、封鎖 `$snapshot`，而且不提供開啟 Replay 的介面。
6. 以一個測試瀏覽器逐項測試同意／撤回，再在 PostHog Live events 檢查事件及屬性。

統一的 `src/analytics.js` 會封鎖未知事件和未知屬性。容許屬性只有 app 版本、語言、粗略裝置／濾杯／磨豆機類別、onboarding 版本、粗略沖煮階段／時間／滿意度及資料操作類別。PostHog 自動加入的 URL、referrer 等屬性亦會在送出前被移除。姓名、電郵、所有表格內容、URL query、API request／response 內容、自由文字、品飲筆記、完整配方及精確沖煮數值不會傳送。

Session Replay 現階段由同意資料正規化、SDK 初始化設定及送出前攔截三層固定停用。保留的防禦設定仍會遮蔽全部輸入和畫面文字，並清除網絡 request／response body、headers 及 URL query，避免日後誤改單一開關便開始收集。

## 意見與私隱

固定「提供意見」表格的三條自由文字答案只保存在本機。按「儲存並分享」後，App 會開啟系統分享選單，由測試者自行選擇電郵或通訊工具；不支援系統分享時會下載文字檔。PostHog 只會收到 `feedback_submitted` 及意見類別，不會收到答案。

完成第三次計時沖煮後，App 只顯示一次 1–5 分簡短問卷；拒絕、關閉或回答後不會再次彈出。分析只收低／中／高分類。

必要功能儲存包括 coffee records、偏好、同意選擇和離線 cache。初期只有匿名產品分析可以選擇，日後可在「Beta 設定」立即更改；Session Replay 及獨立沖煮數據分享維持停用。

## Beta 管理頁

設定 `VITE_DEVELOPER_MODE=true` 或使用 `?developer=1` 後，可在「Beta 設定」看到：

- App 版本
- Analytics 狀態及 Session Replay「程式層停用」提示
- 本機各類紀錄數量
- 最近 30 個允許事件、匿名屬性及是否實際傳送
- 清除本瀏覽器內的 Beta 咖啡紀錄、診斷及問卷狀態（保留私隱選擇，操作前會確認）
- 匯出不含紀錄內容或自由文字的除錯 JSON

## PWA、離線與資料遷移

Vite production build 會自動產生帶版本的 service worker precache 清單，包含 build 後的 hashed assets、manifest、180×180 iOS 圖示及其他本機資源。導覽在離線時回退至 cached `index.html`。

版本仍會依次讀取 `coffeeLabDataV4`、`coffeeLabDataV3`、`coffeeLabDataV2` 及 `coffeeLabDataV1`，再以現行格式保存。舊版 JSON 備份可繼續匯入。清除網站資料會刪除本機紀錄，所以正式測試前應示範 JSON 備份。

## 市售咖啡參考資料

`reference-data.js` 內置香港、台灣及日本各 5 款代表性市售咖啡，資料於 2026-07-29 以烘焙商官方網店核實。每項保留英文商品名，並加入繁體中文摘要、產地、品種、處理法、烘焙程度、品牌風味描述、供應狀態、查證日期及官方商品連結。

這是可搜尋的市場參考樣本，不是銷量排行榜，亦不會在 App 背景查詢商店或追蹤使用者。季節批次、綜合比例與庫存可變；每次發版前應：

1. 開啟每項「官方商品頁」確認仍可購買或可預訂。
2. 保留已下架但具參考價值的批次時，把供應狀態改為「歷史批次」。
3. 更新 `referenceLibraryMeta.marketVerifiedAt` 及 App 版本。
4. 執行 `pnpm check`，確認三個市場各有 5 項及中英文搜尋仍然通過。

第一輪測試安排見 [BETA_TESTING.md](./BETA_TESTING.md)。

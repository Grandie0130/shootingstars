# 交接紀錄

對話被清空或換新對話時，先讀這份、decisions.md 和 proposal.md 再繼續。以檔案為準，不憑印象。

- 分支：`claude/plan-feed-redesign`（正式網站在 `main`，每日出刊照常跑，不要動）
- 進度頁：claude.ai artifact「SIDEREAL 改版進度」slug d2ab8bc4-3545-4325-b1e7-76d692fb3483，檔案 index.html + data.json（本機 docs/plan/progress/），更新時只重傳 data.json
- 目前階段：開工前（A）。已完成第一輪研究、企劃書草稿、甘特圖草稿。
- 已決定：可以開審核員；英日 C1、越零基礎、波斯約 A1；要有擁有者帳號和主題管理。
- 已定案：只用開放授權圖；拿掉韓文、保留今晚星空。
- 使用者要求先做事前調查（research-plan.md），調查後做「功能勾選頁」再決定規模。越南、伊朗要用當地語言找在地來源（第一輪結論太快，已撤回）。
- 等使用者：在 artifact「SIDEREAL 事前調查」（slug ca3faf5e-e5d8-42ba-ac41-efc73e572048）填答並儲存；用 db_get path answers/owner 讀取。
- 事前調查完成：research-report.md。語言改為英、日、泰（約 A1）、波斯（約 A1，不限伊朗）。
- 環境：這次工作改用個人環境「shootingstars」（env_01PpeMwbaWJep41EKHPwYsxd），Cloudflare 金鑰還在 Default，做登入時要再申請。
- 等使用者：artifact「SIDEREAL 功能勾選」（slug 578dc856-efca-48b1-a7b5-73495f504825），db_get path choices/owner。
- 下一步：讀功能勾選 → 使用者決定 → 定案甘特圖 → 每一步查專家意見寫品質保證（至少 5 條，附來源）→ 審核員角色和退件條件 → 檢查計畫矛盾 → 請使用者確認 → 開工第 1 步。
- 犯過的錯：見 mistakes.md（目前沒有）。


## 2027-01-02 更新
- 功能勾選完成：中型 29 步（decisions.md）。甘特圖在 progress/data.json。
- 品質保證 qa.md、審核員 reviewers.md，等使用者確認。專家來源的原文快取在 scratchpad/exp（會消失，來源連結都在 qa.md）。
- 發音測試要用 Chrome 重做（Claude app 內建瀏覽器沒有 speechSynthesis）。
- 下一步：使用者確認 → 第 1 步資料格式。

## 2027-01-02 第 2 步通過
- 來源清單 config/feed-sources.json、規則 pipeline/lib/rules.mjs（測試 pipeline/test-rules.mjs，75 個）、檢查 pipeline/check-sources.mjs（workflow source-check，只在規劃分支觸發）。
- 第 3 步：pipeline/gather.mjs、pipeline/sample-kept.mjs、workflow gather-test（分支），報告草稿 docs/plan/gather-report.md。
- 卡住：泰文 30 則抽查要累積資料，需要在 main 加每日抓取排程——已問使用者，等回覆。
- 審核員 agent：語言 a7b069f41d5238370、使用者 a58f94a11e7ca926a、程式碼 a038300b21d2a5571（SendMessage 接續）。

## 2027-01-02 第 4 步通過
- 過濾規則全在 config/filter-rules.json；程式 pipeline/lib/{rules,classify,decide,config}.mjs；測試 pipeline/test-filter.mjs（40 則，data/filter-testset.json）、test-rules.mjs（87 個）。
- main 上 .github/workflows/gather-feed.yml：每天 06:23 台灣時間；gather 工作（唯讀＋金鑰）→ save 工作（寫入，不跑程式）→ feed-data 分支。
- 要補驗：條件 3（卡片只談作品）在第 6、7 步；條件 4（不想看這類）在第 5、25 步。
- 記在報告、之後處理：normUrl 改寫連結、扣住超過 maxAgeDays 會漏、check-sources 計數和每日抓取不同、訃聞比例（第 5 步）、feed-data 上 2027-01-02 有過濾前的資料（第 13 步前重新過濾）。
- 下一步：第 5 步多樣性排程；第 3 步泰文 30 則抽查等資料累積。

## 工作規則（使用者要求，最優先）
- 35 步做完前不結束回合；只有方向、合格條件、花費超出預估才問。詳見 mistakes.md 的檢討。

## 2027-01-02 第 5、6 步進行中
- 第 5 步（排程）：第 1 輪語言通過、使用者退件；第 2 輪兩位都通過（部分重審）。下一步：最後一輪完整審（語言、使用者），再給程式碼審核員（a038300b21d2a5571）。報告 docs/plan/schedule-report.md。
- 送審中的故意放錯先記在 scratchpad 的 planted-pending.md，整輪審完才併進 docs/plan/planted-errors.md（審核員看得到 repo）。
- 第 6 步（英日寫卡）：`config/writing.json`（規則）、`pipeline/lib/write.mjs`（模型）、`pipeline/lib/check-card.mjs`（字數、說法、例句語言、數字、抄寫長度、重複句）、`pipeline/write-cards.mjs`、`.github/workflows/write-test.yml`（先重新抓一次再寫 10 英 10 日，再跑 validate-feed）。
  - Dezeen、sorae 網頁擋 GitHub（403），所以材料用 RSS 全文（`body` 欄）和博物館說明（`about` 欄，Met 沒有）；沒有說明的藏品不寫閱讀卡，留給第 8 步看圖題。
  - 舊資料用 `pipeline/lib/recheck.mjs` 以目前規則再篩一次。
- 2027-01-02 使用者要求：卡片不放中文（英英、日日；泰、波斯英日並列），中文只在最新消息和分享圖卡；取消點數換中文。已改 qa.md（第 8、16 步）、format.md、validate-feed.mjs（62 項自我測試）、範例檔、寫卡程式。見 decisions.md。

## 2027-01-02 晚：第 5 步程式碼審核、第 6 步日文來源
- 第 5 步：語言、使用者第 5 輪（完整審）都通過。程式碼審核第 1 輪退件（14 項），已改（commit c86a227），第 2 輪送審中（副本 scratchpad/review/step5code2，故意放的錯記在 scratchpad/planted-pending-code.md）。
- 卡池組法在 pipeline/lib/pool.mjs（第 11 步 app 直接用）。
- 第 6 步：寫卡測試 53279590962 產出 13 張（英 10、日 3），全文在 scratchpad/cards-run.json、cards.md。日文太少 → 加 AXIS、JDN、IMA ONLINE（config/feed-sources.json），User-Agent 改成爬蟲標準格式（sorae 才回應）。重跑 write-test 中。
- 候選來源探測：config/candidate-feeds.json + probe-feeds.yml（run 53280577625）。

## 規則更新（2027-01-02）
- 每步最多審 5 輪（含程式碼審核），第 5 輪完整審；細節見 decisions.md。

## 2027-01-02 第 10 步、第 10B 步（使用者要求重做外觀）
- 使用者：「好醜喔，排版還是參考原本的網頁，以圖片為主啊。還有你的配色也不夠講究」「配色先上網找，提供5組配色讓使用者自己選，要都能對應…要有步驟和品質保證，也要審核」→ 新增第 10B 步（qa.md、reviewers.md 四之 11～14）。
- 成品：site/app/app.css（5 組配色，每組日夜兩版，色值在 site/app/palettes.json）、site/app/main.js（封面故事、縮圖、金框圖版、配色表）、site/index.html（底部分頁、配色按鈕、先套配色的內嵌腳本）。
- 測試：pipeline/test-app.mjs（10 種版本的對比、圖佔卡片一半以上、配色馬上換和記得、離線 /#/、舊日誌字級和點擊範圍）；CI app-test 用真的博物館圖和字型（REAL_IMAGES=1）。CI 截圖下載不了（blob 主機被擋），本機用 pipeline/fixtures 的替代圖。
- 審核：第 10 步第 2 輪（部分）＋第 10B 步第 1 輪（完整），四位：UI a654e0af65257fb83、使用者 a58f94a11e7ca926a、程式碼 a038300b21d2a5571、美術設計教授 a477934976370bcdf（新）。材料 scratchpad/review/step10b-*；故意放的錯在 scratchpad/planted-pending.md。
- 第 10 步第 1 輪已公開（三位都退、都抓到故意放的錯）；舊日誌授權四項列入待使用者決定。
- API 額度仍用完：第 6～9 步寫卡暫停。
- 第 10B 步第 1 輪：四位都退、都抓到故意放的錯；全部改完（commit 9d7a0f2）。第 2 輪（部分）已送出，材料 scratchpad/review/step10b2-*，故意放的錯在 planted-pending.md。第 10 步同時算第 3 輪。每步最多 5 輪。
- 進度頁最新版本 1798893043-db9d。
- 第 10B 步第 2 輪：四位都退、都抓到故意放的錯；全部改完（236 項測試全過）。第 3 輪（部分）已送出，材料 scratchpad/review/step10b3-*。第 10 步同時算第 4 輪；第 10 步的第 5 輪＝第 10B 步第 4 輪，必須完整審，之後照「滿 5 輪改完自動通過」。
- 進度頁最新版本 1798893859-fd39。
- 2027-01-02 21:40（台灣）：API 由使用者在 Console 關掉；實測 5 次都被拒。開發測試改用 MODEL_ANSWERS（手寫答案）。固定規則寫在 CLAUDE.md。
- 未提交：site/app/app.css 一行（寬圖卡連結排一列，未測），等使用者決定保留或撤銷。
- 兩個測試分支 claude/api-probe-1798896249、claude/audit-apikey-1798896361 已清空，從這裡刪不掉，可由使用者在 GitHub 刪除。
- 第 10B 步第 3 輪四位都退件，四份報告在 scratchpad/review/step10b3-*；還沒全部修完、還沒上進度頁。
- 新增第 12B 步：補回 2026-03～12 的內容（見 decisions.md 最後一則）。排在第 12 步之後。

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

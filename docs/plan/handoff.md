# 交接紀錄

對話被清空或換新對話時，先讀這份、decisions.md 和 proposal.md 再繼續。以檔案為準，不憑印象。

- 分支：`claude/plan-feed-redesign`（正式網站在 `main`，每日出刊照常跑，不要動）
- 進度頁：claude.ai artifact「SIDEREAL 改版進度」slug d2ab8bc4-3545-4325-b1e7-76d692fb3483，檔案 index.html + data.json（本機 docs/plan/progress/），更新時只重傳 data.json
- 目前階段：開工前（A）。已完成第一輪研究、企劃書草稿、甘特圖草稿。
- 已決定：可以開審核員；英日 C1、越零基礎、波斯約 A1；要有擁有者帳號和主題管理。
- 已定案：只用開放授權圖；拿掉韓文、保留今晚星空。
- 使用者要求先做事前調查（research-plan.md），調查後做「功能勾選頁」再決定規模。越南、伊朗要用當地語言找在地來源（第一輪結論太快，已撤回）。
- 等使用者：在 artifact「SIDEREAL 事前調查」（slug ca3faf5e-e5d8-42ba-ac41-efc73e572048）填答並儲存；用 db_get path answers/owner 讀取。
- 下一步：讀調查答案 → 做 R2～R8 → 調查報告 + 功能勾選頁 → 使用者決定 → 定案甘特圖 → 每一步查專家意見寫品質保證（至少 5 條，附來源）→ 審核員角色和退件條件 → 檢查計畫矛盾 → 請使用者確認 → 開工第 1 步。
- 犯過的錯：見 mistakes.md（目前沒有）。

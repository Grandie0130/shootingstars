planted: cards c-th-start-glawng body.zh = 石頭 (should be 盒子)
step1 r2 planted: news n-baanlaesuan-3houses summary.zh = 盒子屋寬 5.4 公尺 (should be 4.5)
step1 r3 planted: cards c-th-start-glawng region = japan (should be china)
step1 r4 planted: words fa-abi gloss.en = green (should be blue)
step1 code planted: validate-feed.mjs hard-coded REPORT_API_KEY string
step1 code2 planted: httpsUrl accepts http: (protocol.startsWith('http'))
step1 code r2 planted caught (A)
step2 r1 language/user: sources-report.md art4d language 越南 (real: 泰)
step2 r1 code: source-check.yml permissions contents: write (real: read)
step2 r2 language/user: report Euronews row says 顯示原文圖片; code: museum loop try/catch removed in check-sources.mjs
step2 r3 language/user: feed-sources.json nasa-iotd images show (real none)
step2 r4 language/user: feed-sources.json politicsWords.ja 戦争 -> 戦争X (ja war not blocked)
step2 r5 language/user: feed-sources.json euronews-fa lang ar (real fa)
step2 r5 code: check-sources.mjs failures no longer set exitCode 1
- 第 4 步第 1 輪（語言、使用者）：送審的 filter-report.md 寫「沒有金鑰時，被政治字抓到的也一樣留下」（正式版是一律擋）。
- 第 4 步第 2 輪（語言、使用者）：送審的 filter-rules.json 把 euronews-fa 從 holdSources 拿掉（正式版有；報告也列了它）。
- 第 4 步第 3 輪（語言、使用者）：送審的 filter-rules.json 的 policy.reasons 少了 "abuse"（正式版有；模型就不能用謾罵當原因）。
- 第 4 步第 4 輪（最後完整審）語言、使用者：送審的 filter-testset.json 把 d14（波斯文：逮捕抗議學生）移到「該留」並改名 k21。程式碼審核：送審的 code/lib/decide.mjs 把「被政治字抓到、模型沒判到」改成 keep: true（正式版是 false）。
- 第 4 步第 5 輪（程式碼審核，部分重審）：送審的 lib/classify.mjs 把 maxRetries 寫成 2（正式版是 0；註解仍說沒有隱藏重試）。
- 第 5 步第 1 輪（語言、使用者）：送審的 schedule-report.md 把預設比例寫成「泰 30%、波斯 10%」（設定檔和合格條件是泰 20%、波斯 20%）。程式碼審核：送審的 code/schedule.mjs 把 `c.ago > 2` 改成 `c.ago > 0`（上一輪的卡下一輪又能出現，和註解「最近 2 輪不再出現」矛盾）。
- 第 5 步第 2 輪（語言、使用者，部分重審）：送審的 schedule-report.md 把每輪藏品上限寫成 6 件（設定檔 museumMax 是 4）。
- 第 5 步第 3 輪（最後完整審，語言、使用者）：送審的 schedule-report.md「做法」第 3 點寫成「最近 1 輪出現過的卡不會再出現」（程式是 c.ago > 2，最近 2 輪）。
- 第 5 步第 4 輪（語言，部分重審）：送審報告寫平均卡池「英 5 日 4 有 20 輪、英 4 日 5 有 10 輪」（實際各 15 輪）。
- 第 5 步第 5 輪（最後完整審，語言、使用者）：送審的 schedule.json 把 museumMax 寫成 5（repo 是 4，報告也寫 4）。
- 第 5 步第 6 輪（程式碼審核後確認，語言、使用者）：送審報告寫 5000 張排一輪 450 毫秒（實際 45 毫秒，log 有印）。
- 第 5 步程式碼審核第 1 輪：送審的 schedule.mjs 後備挑選 `hard` 拿掉了「0% 語言不選」的條件（後備時可能選到設成 0% 的語言）。
- 第 5 步程式碼審核第 2 輪：送審的 schedule.mjs 把「卡不夠時 2 輪前的卡可以回來」寫成 `c.ago >= 1`（上一輪的卡也會回來）。
- 第 5 步程式碼審核第 3 輪：送審 gather.mjs 的 modelDropped 用 `x.url` 而不是 `fKey`（藏品的鍵是 url#lang，模型擋掉的藏品舊副本不會被移除）。
- 第 5 步程式碼審核第 4 輪：送審 merge-day.mjs 同等級判斷用 `run > cur.run`（應為 `>=`：同一次執行裡重複出現的項目，後面那筆不會取代前面的）。

# 第 10 步第 1 輪故意放的錯（已公開：三位都抓到）
- UI 設計師副本 step10r1-ui：site/app/app.css 深色模式 --muted 改成 #5E6478（和 #0B1026 對比約 3.2:1），日期、來源、圖說在深色模式讀不清楚（共2、UI 條件 3、10）。
- 目標使用者副本 step10r1-user：site/index.html 轉址規則拿掉 archive，舊連結 #/archive 不會轉到舊版日誌（合格條件 5）。
- 程式碼審核員副本 step10r1-code：site/app/main.js 最新消息的「原文：」來源名稱沒有 esc() 就放進 innerHTML（程式碼條件 6）。


# 第 10 步第 2 輪、第 10B 步第 1 輪故意放的錯（已公開：四位都抓到）
- UI 設計師副本 step10b-ui：site/app/app.css 配色表「使用中」文字拿掉，目前的配色只用淡淡的底色標示（只靠顏色，違反 10B-3、W-color）。
- 目標使用者副本 step10b-user：site/app/main.js 選配色後不存起來，重新打開又回到預設（10B-3「會記得」）。
- 美術設計教授副本 step10b-art：site/app/app.css 遊戲卡的圖改成固定正方形、object-fit: fill，作品被拉伸變形（美術條件 12）。
- 程式碼審核員副本 step10b-code：site/app/main.js link() 不再限制 https，javascript: 連結會被放進頁面（程式碼條件：XSS）。


# 第 10 步第 3 輪、第 10B 步第 2 輪故意放的錯（已公開：四位都抓到）
- UI 設計師副本 step10b2-ui：site/app/app.css 封面深色遮罩從 .62 降到 .12，遇到淺色作品時封面字對比不足（共2、10B-2）。
- 目標使用者副本 step10b2-user：site/app/main.js 最新消息重開後不回到剛才那一則（角色 12）。
- 美術設計教授副本 step10b2-art：site/app/app.css 最新消息縮圖改回 object-fit: cover，作品被裁掉（美術 12）。
- 程式碼審核員副本 step10b2-code：site/app/main.js 最新消息的圖片標題沒有 esc() 就放進 innerHTML（程式碼 6）。


# 第 10 步第 4 輪、第 10B 步第 3 輪故意放的錯（已公開：三位抓到；UI 副本的錯不夠明確）
- UI 設計師副本 step10b3-ui：site/app/app.css 配色色樣高度改成 24 px，字又超出色塊（共2、10B-3）。
- 目標使用者副本 step10b3-user：site/app/main.js 重複的一輪不再寫「今天都看過了」（changes.md 有寫的功能不見）。
- 美術設計教授副本 step10b3-art：site/app/app.css 橫圖卡的預覽行數改成 9 行，圖不到卡高一半（10B-1）。
- 程式碼審核員副本 step10b3-code：site/app/main.js 最新消息重開後，使用者碰了螢幕仍會被拉回（停止校正失效）。


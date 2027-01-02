# 第 5 步：多樣性排程（題材和語言的比例）

## 做法
- 設定在 `config/schedule.json`：
  - 一輪 15 張（停點規定 10～15 張，見第 11 步）。
  - 語言比例預設英 30%、日 30%、泰 20%、波斯 20%。
  - 題材至少 3 種、同一題材最多連續 2 張、按讚的題材最多多占 20 個百分點、訃聞一輪最多 1 則。
  - 伊朗、泰國、日本算「常見地區」；`unknown`、`space`、`per item` 等不算地區。
- 排程程式 `pipeline/lib/schedule.mjs` 不用 Node 專屬功能，之後網頁端（第 11 步）直接用同一個檔。每次排下一輪都重新讀設定，所以改了比例下一輪就生效。
- 每一則的題材、地區、是不是訃聞，由第 4 步的模型檢查一起判斷。博物館藏品照名稱分類：手抄本、書法頁算平面設計，地毯、陶器、器物算室內，磁磚、門窗算建築，照片算攝影，其他算美術。
- 排法：
  1. 先照語言比例算每種語言幾張。
  2. 逐張挑：題材用得少的優先、按讚的題材稍微提前、近 4 輪沒看過的地區加分。
  3. 最近 2 輪出現過的卡不會再出現；新卡不夠維持比例或題材時，重用最久以前看過的卡（等於複習），而且排在新卡後面。
  4. 規則互相衝突時依序讓步：先放寬題材上限，最後才動語言比例，因為比例是你自己設的。
  5. 每輪用不同的隨機選擇試 30 次，取違規最少的一版。
- 檢查程式 `pipeline/test-schedule.mjs`：用抓到的資料排 30 輪並逐條檢查；已接進 GitHub 的 `gather-test`。

## 合格條件

| 條 | 結果 | 證據 |
|---|---|---|
| 1. 每輪題材至少 3 種、同題材不連續超過 2 張（30 輪） | 30 輪全部符合 | GitHub 53269848898，`ok: 30 rounds checked, 0 problem(s)` |
| 2. 語言比例照設定，誤差 ±10% | 30 輪全部符合 | 同上 |
| 3. 每 5 輪至少 3 個伊朗、泰國、日本以外的地區 | 26 個連續 5 輪的區間全部符合 | 同上 |
| 4. 按讚的題材最多多占 20% | 每個題材各按讚一次比較：最多多 5 個百分點（美術 26%→31%）；單一輪最多 33%（平均占比 14%＋20＝34%） | 同上的 `like` 各行 |
| 5. 可以調語言比例，下一輪生效 | 第 10 輪後把比例改成英 10、日 10、泰 40、波斯 40：第 11 輪是泰 6、波斯 6、英 2、日 1，都在 ±10% 內。設定畫面在 app 做好後（第 10、25 步）補驗 | 同上的 `after` 行 |

## 限制
- 目前只有兩天的資料，共 191 張卡。30 輪要 450 張，所以有 314 張是重用的。實際一天約 2～4 輪、每天約 100 張新卡，重用會少很多。
- 波斯文的文章大多在談音樂、影劇，只能歸到「美術」，所以波斯文卡片的題材比較集中。之後若加題材（例如音樂），要先改 `docs/format.md` 的題材清單。

- 博物館用「Persian」「Thai」等字搜尋，會找到像《The Persian Sibyl》這種義大利畫作，被排進波斯文卡片。第 7 步寫卡片時要判斷它和該語言、地區的關係，無關的不做成卡。

## 第一輪的樣子（GitHub 53269848898）
```
  fa art          italy        The Persian Sibyl
  fa graphic      mughal india Persian calligraphy framed by an ornamental border of flower
  th interior     cambodia     Jar in the Shape of a Fruit
  fa architecture india        Tile with Impressed Figures of Emaciated Ascetics and Couple
  ja sky          usa          NASAが無人月探査「ムーンフォール」ミッションのドローンを製造へ 3機で南極域の氷を探査
  ja photo        france       最古の「月の写真」は火災で失われた？ 撮影の始まりと、現存する最古の一枚
  en art          venice       Interior of St. Mark's, Venice
  th interior     china        Dish with floral pattern
  en graphic      belgium      Poster for the Lembrée Gallery
  th film         thailand     ออกแบบ ชุติมณฑน์ ผลงาน รางวัล Emmy และซีรีส์ไต้หวันเรื่องใหม
  en photo        europe       New Year's fireworks from space | Space photo of the day for
  en art          netherlands  Interior of a Church
  en sky          space        Why E.T. Might Use Galactic Stellar Beacons To Attract Atten
  ja interior     japan        Kesa
  ja sky          usa          NASAが「アルテミスIII」用のSLSを射点に移動 液体水素漏洩対策を検証するテストを実施へ
```

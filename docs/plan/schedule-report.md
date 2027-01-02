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
  3. 某種語言的新卡用完時，重用最久以前看過的卡（等於複習），不打破你設定的比例。
  4. 規則互相衝突時依序讓步：先放寬題材上限，最後才動語言比例，因為比例是你自己設的。
  5. 每輪用不同的隨機選擇試 30 次，取違規最少的一版。
- 檢查程式 `pipeline/test-schedule.mjs`：用抓到的資料排 30 輪並逐條檢查；已接進 GitHub 的 `gather-test`。

## 合格條件

| 條 | 結果 | 證據 |
|---|---|---|
| 1. 每輪題材至少 3 種、同題材不連續超過 2 張（30 輪） | 30 輪全部符合 | GitHub 53269450345，`ok: 30 rounds checked, 0 problem(s)` |
| 2. 語言比例照設定，誤差 ±10% | 30 輪全部符合 | 同上 |
| 3. 每 5 輪至少 3 個伊朗、泰國、日本以外的地區 | 26 個連續 5 輪的區間全部符合 | 同上 |
| 4. 按讚的題材最多多占 20% | 每個題材各按讚一次比較：最多多 3 個百分點（天空 19%→22%）；單一輪最多 33%（平均占比 14%＋20＝34%） | 同上的 `like` 各行 |
| 5. 可以調語言比例，下一輪生效 | 第 10 輪後把比例改成英 10、日 10、泰 40、波斯 40：第 11 輪是波斯 6、泰 5、英 3、日 1，都在 ±10% 內。設定畫面在 app 做好後（第 10、25 步）補驗 | 同上的 `after` 行 |

## 限制
- 目前只有兩天的資料，共 192 張卡，30 輪會重複使用。資料累積後重用會變少。
- 波斯文的文章大多在談音樂、影劇，只能歸到「美術」，所以波斯文卡片的題材比較集中。之後若加題材（例如音樂），要先改 `docs/format.md` 的題材清單。

## 第一輪的樣子（GitHub 53269450345）
```
    en interior     netherlands  Interior of a Church
    fa graphic      mughal india Persian calligraphy framed by an ornamental border of flower
    fa architecture india        Tile with Impressed Figures of Emaciated Ascetics and Couple
    th film         usa          The Bear ซีรีส์ครัวเดือดจากร้านแซนด์วิชจริง มีกี่ซีซัน ดูที่
    ja sky          china        中国、2026年のロケット打ち上げが過去最多の99回 商業打ち上げが3分の2
    ja photo        france       最古の「月の写真」は火災で失われた？ 撮影の始まりと、現存する最古の一枚
    th interior     north-central thailand Dish green glazed with floral medallion and foliate rim
    th art          southeast asia Buddha Seated in Meditation
    en graphic      belgium      Poster for the Lembrée Gallery
    en photo        europe       New Year's fireworks from space | Space photo of the day for
    en interior     venice       Interior of St. Mark's, Venice
    en graphic      flanders     Virgin and Child
    ja sky          usa          NASAが無人月探査「ムーンフォール」ミッションのドローンを製造へ 3機で南極域の氷を探査
    ja art          japan        One Hundred Women of Japan (Wakoku hyakujo) 和国百女
  ok: 30 rounds checked, 0 problem(s)
```

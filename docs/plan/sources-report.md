# 第 2 步：來源清單實測報告

- 清單：`config/feed-sources.json`（新的每日內容用；舊網站還在用 `config/sources.json`，上線前不動它）。
- 實測方式：`pipeline/check-sources.mjs` 在 GitHub 的主機上跑（`.github/workflows/source-check.yml`，只在規劃分支觸發，不碰 main）。
- 實測紀錄：2027-01-02 的 GitHub Actions 執行 53243324095（https://github.com/Grandie0130/shootingstars/actions/runs/53243324095），結果也寫在每個來源的 `tested` 欄。

## 文字來源（一律不顯示圖片，只寫摘要加原文連結）

| 來源 | 語言 | 題材 | 實測 | 備註 |
|---|---|---|---|---|
| Dezeen | 英 | 建築、室內、平面 | 成功，50 則，最新 2027-01-01 | |
| Dezeen 室內 | 英 | 室內 | 成功，50 則，最新 2027-01-01 | |
| It's Nice That | 英 | 平面、攝影、藝術 | 成功，20 則，最新 2026-12-14 | 原本的 FeedBurner 網址改成官網的 articles.rss；年底休刊，最新是 12/14 |
| Casa BRUTUS | 日 | 室內、建築、藝術 | 成功，10 則，最新 2027-01-02 | |
| art4d | 泰 | 建築、室內、藝術、平面 | 成功，10 則，最新 2026-12-28 | |
| บ้านและสวน | 泰 | 室內、建築 | 成功，10 則，最新 2026-12-31 | 有 1 則業配（advertorial），程式會排除 |
| The Cloud | 泰 | 室內、建築、藝術、攝影 | 成功，100 則，最新 2026-12-31 | 只取設計、藝術、建築、室內的文章 |
| Radio Farda 文化 | 波斯 | 電影、藝術 | 成功，20 則，最新 2026-12-29 | 仍有政治新聞，要過政治過濾 |
| Radio Farda 伊朗文化 | 波斯 | 電影、藝術 | 成功，7 則，最新 2026-12-29 | 要過政治過濾 |

## 天文來源（今晚星空和天文卡片）

| 來源 | 圖片 | 實測 |
|---|---|---|
| NASA APOD | 每張照片各自標示授權，只顯示標公有領域或 CC 的 | 成功 |
| NASA Image of the Day、NASA Science | 顯示（公有領域） | 成功 |
| ESA | 顯示（CC BY-SA IGO 3.0） | 成功 |
| ESA/Webb、ESA/Hubble、ESO、NOIRLab | 顯示（CC BY） | 成功 |
| Universe Today、Space.com | 不顯示 | 成功 |
| 泛科學 PanSci | 不顯示；中文只當背景資料 | 成功 |
| JAXA、sorae | 不顯示 | 成功 |
| NOAA Kp 指數（今晚看不看得到極光） | 無圖 | 成功，57 筆，最新 Kp 3.33 |

## 博物館（只取 CC0／公有領域）

程式每件作品都打開看它自己的授權欄位，不信搜尋結果的篩選。

| 博物館 | 看了幾件 | 留下 | 留下的作品授權 |
|---|---|---|---|
| The Met | 37 | 30 | 30/30 `isPublicDomain: true`（另外 7 件搜尋說是公有領域，實際不是，已排除） |
| Cleveland | 30 | 30 | 30/30 `share_license_status: CC0` |
| Art Institute of Chicago | 30 | 30 | 30/30 `is_public_domain: true` |

## 不使用的來源和原因

| 來源 | 原因 |
|---|---|
| Honaronline、ISNA、Mehr、TMoCA | 伊朗國內的伺服器，從國外連線會被斷掉 |
| BBC Persian | 首頁幾乎全是戰爭和政治，找不到只有文化的 RSS |
| IranWire、BACC | 拒絕程式讀取（HTTP 403） |
| 8am.media（阿富汗） | RSS 是空的 |
| 韓文天文來源 | 2027-01-01 決定拿掉韓文 |
| TechNews 太空、日本國立天文台 | 2027-01-02 在 GitHub 上抓取失敗（一個 0 則、一個連不上）；JAXA、sorae、泛科學已涵蓋 |

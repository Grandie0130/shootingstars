# 第 2 步：來源清單實測報告

- 清單：`config/feed-sources.json`（新的每日內容用；舊網站上線前還讀 `config/sources.json`，不動它）。
- 實測方式：`pipeline/check-sources.mjs` 在 GitHub 的主機上跑（`.github/workflows/source-check.yml`，推到規劃分支時觸發，不碰 main）。它用和網站一樣的篩選規則（`pipeline/lib/rules.mjs`）算出「最近 7 天留下幾則」。
- 實測紀錄：2027-01-02 GitHub Actions 執行 53244642844（https://github.com/Grandie0130/shootingstars/actions/runs/53244642844，規則改成整個詞比對之後的最新一次）；前幾次是 53243970265、53244107305（多印分類和留下的標題）。
- 規則測試：`node pipeline/test-rules.mjs`，審核員找到的 23 個例子（該留的、該擋的）全部符合，每次在 GitHub 上先跑。

## 篩選規則（程式會執行，不只是說明）

| 規則 | 適用 | 內容 |
|---|---|---|
| 政治、戰爭字詞 `politicsWords` | 所有來源，比對來源本身的語言**和英文**（很多泰文、波斯文來源的分類是英文），看標題、摘要和分類 | 整個詞比對：波斯 جنگ 不會擋到 جنگل（森林）；「軍事」「領袖」「巴哈伊」改成詞組（نیروهای نظامی、رهبر جمهوری اسلامی、بهائیان），不會擋到詩人內扎米、樂團指揮、建築師謝赫巴哈伊。泰文沒有空格，ศาล（法院）另外排除 ศาลา（涼亭）、ศาลเจ้า（廟）。英文 protest 不會擋到 Protestant。新增總統、議會、普丁、澤倫斯基、invasion、junta、political 等。這是第一層；第 4 步再加第二層檢查 |
| 業配字詞 `adWords`、`adPhrases` | 每種語言的所有來源 | 短標記只看標題和分類（英：Dezeen Showroom、sponsored、Promotions；日：PR、提供：、タイアップ；泰：advertorial、ประชาสัมพันธ์、โปรโมชั่น），所以內文順便提到 Dezeen Events Guide 的展覽回顧不會被擋；長句（in partnership with、sponsored by）整篇都看 |
| 分類白名單 `includeCategories` | The Cloud、Radio Farda | The Cloud 只留設計、藝術、建築、室內分類；Farda 只留「فرهنگ و هنر」 |
| 分類黑名單 `excludeCategories` | บ้านและสวน、The Cloud | บ้านและสวน 排除 advertorial、News Update（品牌稿放這裡）；The Cloud 排除彩券、占星、球賽、旅遊、商業、熱門新聞 |
| 個別字詞 `excludeWords` | บ้านและสวน、Casa BRUTUS | บ้านและสวน 的品牌發表稿（TOA、SCG、ตราเพชร、SPC、年度流行色）和擇日、運勢文（ฤกษ์、ดูดวง）；不再用「แบรนด์（品牌）」這種太寬的字。Casa BRUTUS 的精品錶稿 |
| 分類白名單（天文） | 泛科學 | 全站 RSS，只留天文、太空分類 |

2027-01-02 的實際效果（Farda 看全部 20 則）：歐洲歌唱大賽抵制以色列、大學改名抗議、巴哈伊教徒受教權紀錄片、GTA 6 在伊朗被禁，這 4 則都被擋下。Dezeen Showroom 產品稿、Dezeen Awards 報名、Marantz 的 Promotions 稿、「新年快樂」這類文章也被擋下。

## 文字來源（一律不顯示圖片，只寫摘要加原文連結）

| 來源 | 語言 | 題材 | 實測 | 網站抓取的天數內 → 篩選後 |
|---|---|---|---|---|
| Dezeen | 英 | 建築、室內、平面 | 成功，最新 2027-01-01 | 4 天 10 → 9 |
| Dezeen 室內 | 英 | 室內 | 成功 | 4 天 1 → 0 |
| It's Nice That | 英 | 平面、攝影、藝術 | 成功，最新 2026-12-14（年底休刊） | 4 天 0 |
| Casa BRUTUS | 日 | 室內、建築、藝術 | 成功，最新 2027-01-02 | 4 天 10 → 9 |
| art4d | 泰 | 建築、室內、藝術、平面 | 成功，最新 2026-12-28 | 7 天 2 → 2 |
| บ้านและสวน | 泰 | 室內、建築 | 成功，最新 2026-12-31 | 7 天 3 → 2 |
| The Cloud | 泰 | 室內、建築、藝術、攝影 | 成功，最新 2026-12-31 | 7 天 95 → 3 |
| Radio Farda 文化 | 波斯 | 電影、藝術 | 成功，最新 2026-12-29 | 7 天 3 → 2 |
| Radio Farda 伊朗文化 | 波斯 | 電影、藝術 | 成功 | 7 天 1 → 0 |
| Euronews 波斯語（文化頻道）| 波斯 | 藝術、建築、電影 | 成功，最新 2027-01-01 | 7 天 25 → 22 |

量的觀察：波斯語加了 Euronews 文化頻道以後，每週約 20 則，有博物館、考古、建築，也混有跨年煙火這類生活文（第 4 步判斷題材）。泰語每週約 7 則，不夠的部分由博物館作品補（第 3 步量）。平面、攝影在年底靠 Dezeen 和 art4d 撐。

## 天文來源（今晚星空和天文卡片）

| 來源 | 圖片 | 實測 |
|---|---|---|
| NASA APOD | **目前不顯示，只放連結。** 沒有版權行也可能是 ESA、ESO 的 CC BY 圖，要看署名行才能判斷；第 5 步（圖片）做逐張檢查後才開 | 成功（API 的示範金鑰被限流時改讀當天網頁）。每日抓取目前沒有收 APOD，第 5 步一起做 |
| NASA Image of the Day、NASA Science | **目前不顯示，只放連結。** NASA 自己的圖是公有領域，但有第三方的圖；第 5 步逐張看署名後才開 | 成功 |
| ESA | **目前不顯示，只放連結。** 只有標明 CC BY-SA 3.0 IGO 的圖可以顯示，ESA Standard Licence 不行；第 5 步逐張判斷後才開 | 最新一次逾時（其他幾次成功），會在第 3 步看是不是常態 |
| ESA/Webb、ESA/Hubble、ESO、NOIRLab | 顯示（CC BY，附署名） | 成功 |
| Universe Today、Space.com | 不顯示 | 成功 |
| 泛科學 PanSci | 不顯示；中文只當背景資料。全站 RSS，只留天文、太空分類 | 成功；最近 4 天 4 則都不是天文，留下 0 則 |
| JAXA、sorae | 不顯示 | 成功 |
| NOAA Kp 指數 | 無圖；美國政府資料（公有領域），是觀測值不是預報 | 成功，最新 Kp 3.33 |

## 博物館（只取 CC0／公有領域；圖片顯示並附作者、來源、授權）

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
| Etilaatroz（阿富汗） | 一般新聞（塔利班、事故），沒有可以挑出文化的分類 |
| DW 波斯語 | 所有新聞一個 RSS，沒有分類可挑文化 |
| Radio Zamaneh | RSS 最新一則超過 45 天 |
| 韓文天文來源 | 2027-01-01 決定拿掉韓文 |
| 波斯語維基百科分類清單 | 想當常備素材，但 2027-01-02 查到 0 筆；之後另外做，不當每日來源 |
| TechNews 太空、日本國立天文台 | 2027-01-02 在 GitHub 上抓取失敗（一個 0 則、一個連不上）；日文天文由 JAXA、sorae 涵蓋 |

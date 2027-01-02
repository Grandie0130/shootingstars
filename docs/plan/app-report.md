# 第 10 步報告：web app 骨架、加到主畫面

## 做了什麼
- 新的 app 放在網站首頁（`site/index.html`、`site/app/`），兩個分頁：「最新消息」（沒登入的人預設看到）、「遊戲」。第 11、13 步會把兩個分頁做完整；現在先顯示當天 feed 的消息和卡片。
- 可以加到手機主畫面：`site/manifest.webmanifest`（名稱、192 和 512 px 圖示、start_url、standalone）、`site/sw.js`（service worker）。
- 舊的天文日誌搬到 `site/journal/`，資料照舊讀 `site/data/`（每日流程不用改）。舊連結 `#/issue/…`、`#/sky`、`#/topics`、`#/archive` 打開首頁時會自動轉到 `journal/`；`#/` 是新 app 的最新消息。
- 深色、淺色跟著手機設定；字級用 rem，手機調大字會跟著放大。
- 卡片的圖：不裁切（完整顯示作品），圖下有「圖：作品名 · 作者 · 授權」，授權連到原始頁面。
- service worker 只保存 app 本身的檔案和當天的 feed，共 7 筆，不會越存越多。

## 合格條件自查（qa.md 第 10 步）
| 條件 | 結果 | 證據 |
| --- | --- | --- |
| 1. Android Chrome 可以加到主畫面；manifest 有 name、192/512 圖示、start_url、standalone | 通過 | Chrome 的 `Page.getInstallabilityErrors` 回傳空的；`Page.getAppManifest` 沒有錯誤；兩個圖示實際尺寸 192×192、512×512（pipeline/test-app.mjs，app-test 53292580278）。真手機上的「加到主畫面」要你在第 35 步試用時確認。 |
| 2. 全站 HTTPS | 通過 | GitHub 執行 curl：`http://grandie0130.github.io/shootingstars/` → 301 轉到 https；https 回 200（app-test 53292580278）。 |
| 3. 一般 4G 下 3 秒內看到第一張卡 | 通過 | 模擬慢速 4G（Lighthouse 手機設定：來回 150 ms、下載 1.6 Mbps）加 CPU 慢 4 倍，沒有快取：第一則消息 544 ms、第一張卡 526 ms（GitHub）；本機 756 / 715 ms。沒有專家依據，照計畫用 3 秒。 |
| 4. 深色、淺色都能讀，對比符合共 2 | 通過 | 逐一量畫面上每段文字：淺色最低 6.26:1、深色最低 8.2:1（標準 4.5:1）；內文 ≥16 px、其他 ≥14 px；360 px 不用左右滑；字放大 125% 也不用左右滑（14 → 17.5 px）。 |
| 5. 原本的天文網址還能打開 | 通過 | `#/issue/2027-01-02`、`#/archive`、`#/sky`、`#/topics` 都轉到 `journal/` 同一個位置並顯示內容；`journal/` 首頁從 `../data` 讀資料，沒有 404。 |

## 另外檢查的（審核員條件）
- 點分頁到畫面改變：33 ms、13 ms（UI 條件 6：0.1 秒內）。
- 分頁、按鈕至少 44 px（UI 條件 2）。
- 載入中顯示「載入中…」，拿不到資料顯示「今天的內容暫時拿不到」，不會空白（UI 條件 12）。
- 外部文字一律跳脫後才放進畫面，連結只收 https（程式碼條件 6）。
- app-test 的 GitHub 權限只有 contents: read（程式碼條件 11）。

## 還沒做（後面的步驟）
- 泰文、波斯文字型和由右到左排版細節（第 14 步）；卡片版面（第 14 步）；停點（第 11 步）；離線閱讀（第 29 步）。
- 新 app 要到第 34 步上線時才會出現在正式網址；現在只在這個分支。

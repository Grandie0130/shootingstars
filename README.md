# SIDEREAL · 星辰日誌

每天早上六點（台灣時間）自動出刊的天文雜誌。AI 從中、英、日、韓四種語言的來源挑選內容，寫成四語摘要，以圖片為主。每則都附上原文連結，直接連到那篇文章。

## 怎麼運作

```
GitHub Actions（每天約 06:00，另有三次備援）
  ├─ pipeline/build-issue.mjs   抓取 config/sources.json 裡的來源
  ├─ Claude 挑選當天內容並寫中英日韓摘要
  └─ 存到 site/data/issues/日期.json，提交回 repo
GitHub Pages
  └─ site/ 是純靜態網站，讀上面的 JSON 顯示
```

- **今晚星空**：在瀏覽器裡用 astronomy-engine 計算，不需要 API。
- **收藏、往期星座**：存在每個人自己的瀏覽器裡，不需要帳號。
- **新一期通知**：網站開著時每 5 分鐘檢查一次，有新的一期會在頂端提示。

## 第一次設定

1. 在 GitHub 建立一個 **public** repo（免費帳號只有 public repo 能用 GitHub Pages），把這個資料夾推上去。
2. **Settings → Secrets and variables → Actions → New repository secret**：
   - `ANTHROPIC_API_KEY`：在 [Claude Console](https://console.anthropic.com/) 建立的 API 金鑰。
   - `NASA_API_KEY`（建議）：在 [api.nasa.gov](https://api.nasa.gov/) 免費申請，用來抓 NASA 每日一圖。沒有的話會用流量很小的 DEMO_KEY。
3. **Settings → Pages → Build and deployment → Source** 選 **GitHub Actions**。
4. **Actions → Daily issue → Run workflow**，手動出第一期。幾分鐘後網址會出現在該次執行的 deploy 步驟裡。

## 費用

預設用 Claude Haiku 5.5，一期大約十幾次呼叫，每天不到 1 美分。想換模型，在 **Settings → Variables** 新增 `CLAUDE_MODEL`。

## 本機測試

```
npm install
npm run build:dry     # 不用 API 金鑰，抓來源但不翻譯
npm run serve         # http://localhost:8080
```

有金鑰時：`ANTHROPIC_API_KEY=... npm run build:issue`。

## 增加或移除來源

編輯 `config/sources.json`。`images` 欄位決定能不能顯示圖片：

- `"show"`：公有領域或 CC BY 授權的來源（NASA、ESA、ESO、NOIRLab），顯示圖片並標註出處。
- `"none"`：一般媒體，只顯示標題、摘要和原文連結，不轉貼圖片。

NASA 每日一圖若標有個人版權，也只放連結不顯示圖片。

## 接下來（第二版以後）

- 網站上直接新增主題，AI 自動找四語來源，約 3–5 分鐘後所有人都看得到
- AI 每週推薦新的中文、韓文來源
- 分享卡片圖片、國際太空站過境時間

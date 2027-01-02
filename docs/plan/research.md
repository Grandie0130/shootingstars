# 研究紀錄

2027-01-02 第一輪：類似作品和研究方向。以下是搜尋結果的整理；寫各步驟品質保證時，會再打開原文確認，並補上專家姓名、專長和原文重點。標「未開原文」的還沒有打開原文看過，不能直接拿來當品質保證的依據。

## 語言學習
- **98% 認得率、9,000 詞族**：I.S.P. Nation（紐西蘭威靈頓維多利亞大學，字彙習得研究）。[How much input do you need to learn the most frequent 9,000 words?](https://core.ac.uk/download/323110087.pdf)（未開原文）
- **重複 8 次、三個月後約 50% 記得**：Waring & Takaki 的研究，經 Nation 引用。同上來源。（未開原文）
- **分級讀物之後讀什麼**：Jeff McQuillan。[What can readers read after graded readers?](https://core.ac.uk/download/323110125.pdf)（未開原文）
- **Krashen 與 Cobb 對「只靠閱讀學字」的爭論**：見上面兩篇的討論。採用：閱讀加上刻意複習（間隔重複遊戲），不只靠閱讀。
- **點字查詞的產品**：LingQ（[App Store](https://apps.apple.com/us/app/lingq-learn-languages/id379385811)）、Readlang（[Chrome 擴充功能](https://chromewebstore.google.com/detail/readlang-web-reader/odpdkefpnfejbfnmdilmfhephfffmfoh)）。兩者都是點了就給母語翻譯，沒有內建目標語解釋。
- **遊戲化的副作用**：Mogavi 等人，2022，[When Gamification Spoils Your Learning](https://arxiv.org/pdf/2203.16175)（ACM L@S，質性研究）；The Decision Lab 整理 Journal of Consumer Research 的研究：[Streak Creep](https://thedecisionlab.com/insights/consumer-insights/streak-creep-the-perils-of-too-much-gamification)，斷掉連續天數的人更容易整個放棄。（未開原文）
- **Duolingo 自己的說法**：[How Duolingo streak builds habit](https://blog.duolingo.com/how-duolingo-streak-builds-habit)（公司說法，不是獨立研究）。

## 美感
- **慢看**：Shari Tishman（哈佛 Project Zero 研究員），*Slow Looking*（Routledge, 2018）。[KQED MindShift 介紹](https://www.kqed.org/mindshift/55231/how-slow-looking-can-help-students-develop-skills-across-disciplines)（未開原文）
- **慢看的實證**：Igdalova & Chamberlain（2023），[Slow looking at still art](https://eprints-gro.gold.ac.uk/33048/9/Igdalova%20%26%20Chamberlain%20%282023%29%20Slow%20looking%20at%20still%20art.pdf)：加上作品的歷史背景，理解和投入度比較高；作者也說這方面的實證研究還很少。（未開原文）

## 滑動設計
- **無限滑動拿掉停點**：[威爾斯政府教育網站的指南](https://hwb.gov.wales/keeping-safe-online/resources/a-practitioners-guide-to-infinite-scroll)、[SOCIALIZE 研討會論文](https://ceur-ws.org/Vol-3957/SOCIALIZE-paper07.pdf)、[Built In](https://builtin.com/ux-design/infinite-scroll)。採用：一輪約 20 張，結束時給明確停點。（未開原文）

## 素材來源與授權
- **大都會博物館開放資料**：CC0，有 API。[metmuseum.org/openaccess](https://www.metmuseum.org/openaccess)
- **維基百科每日精選（Wikifeeds API）**：`/feed/v1/wikipedia/{lang}/featured/YYYY/MM/DD`，含每日一圖。[mediawiki.org](https://www.mediawiki.org/wiki/Wikifeeds_API)
- **芝加哥藝術博物館、克里夫蘭美術館**：只在大都會的頁面裡看到名字，它們的 API 和授權條件還要另外查。
- **越南文、波斯語的設計類來源**：幾乎都是英文刊物報導越南或伊朗（Dezeen、ArchDaily、The Persian Magazine），找不到穩定的越南文、波斯語 RSS。因此這兩種語言的短文由 AI 根據英文資料寫。

## 發音
- **Web Speech API**：能用哪些聲音，要看作業系統和瀏覽器；有些已經裝好的聲音也不會列出來，Android 的延遲和可用性比較差。[MDN](https://developer.mozilla.org/docs/Web/API/Web_Speech_API)、[Readium 的整理](https://readium.org/speech/docs/WebSpeech.html)
- **雲端備案**：Azure 語音服務支援波斯語（伊朗）和越南語。[Microsoft Learn](https://learn.microsoft.com/azure/ai-services/speech-service/language-support)。要花錢，留到必要時再決定。

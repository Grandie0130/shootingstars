# 每日資料格式（第 1 版）

每天產生一個檔案 `site/data/feed/YYYY-MM-DD.json`。範例：`data/examples/feed.sample.json`（4 則最新消息、16 張卡、18 個生字）。
檢查：`node pipeline/validate-feed.mjs <檔案> [--selftest]`。不符合就列出所有問題並回傳 1；`--selftest` 會故意弄壞副本，確認每種錯都抓得到。

## 最外層
| 欄位 | 說明 |
| --- | --- |
| `version` | 固定 `1`。以後改格式時加 1，舊的學習紀錄照這個號碼轉換。 |
| `date` | 這一期的日期 `YYYY-MM-DD`。 |
| `generatedAt` | 產生時間（ISO 8601）。 |
| `words` | 生字清單（見下）。卡片和消息用 `id` 指到這裡，同一個字只寫一次。 |
| `news` | 「最新消息」分頁的內容，照 `published` 排。 |
| `cards` | 「遊戲」分頁的卡片。 |

## 共同欄位（最新消息和卡片都有）
| 欄位 | 必填 | 說明 |
| --- | --- | --- |
| `id` | ✓ | 全檔不重複。 |
| `type` | ✓ | 消息是 `news`；卡片是 `word`、`read`、`art`、`quiz`、`sky`。 |
| `lang` | ✓ | 這則要學的語言：`en`、`ja`、`th`、`fa`。 |
| `level` | ✓ | 英日只有 `c1`。泰語、波斯語由淺到深：`start`（剛好 1 個字，一定有圖）→ `phrase`（2～4 個字、沒有動詞，可以另外帶數字）→ `sentence`（有動詞或述語的一句，最多 8 個字）→ `short`（短文）。字數以 `words` 裡的生字數計算。 |
| `dir` | 波斯語必填 | 固定 `"rtl"`，畫面用它決定由右到左。其他語言不能有這欄。 |
| `topic` | ✓ | `art`、`interior`、`graphic`、`photo`、`architecture`、`film`、`sky`。 |
| `region` | ✓ | 作品或報導的地區，例如 `iran`、`thailand`、`japan`。多樣性排程和口味地圖用。 |
| `era` | | 年代，口味地圖用。 |
| `words` | ✓ | 用到的生字 `id`。生字的語言要和這則相同（遊戲卡例外）。 |
| `source` | ✓ | `name`、`url`（原文）、`home`，都要 https。每張卡都看得到原文連結。 |
| `text.kind` | ✓ | `summary-link`＝依原文改寫的摘要加連結（版權文字來源）；`original`＝自己寫的（單字卡、博物館作品卡）。不複製原文全文。 |
| `image` | | 有圖才寫。`url`、`title`、`author`、`source`、`license` 五項都要有；`license` 只能是 `cc0`、`public-domain`、`cc-by`、`cc-by-sa`，其他的圖一律不顯示。 |
| `about` | | 背景說明 `{zh}`：作品或報導的補充資訊。`body`、`title`、`summary` 的中文只翻譯外語那一段，多出來的說明一律放這裡，中外文才會一一對應。 |
| `bodyRom`、`titleRom`、`summaryRom` | | 整段拼音（例如波斯語的 ezafe：`kāshi-ye ābi`；人名 `Klint Istvud`），單字拼音看不出連音或句子裡有人名時用。 |
| `series` | | 策展系列：`id`、`ep`（第幾集）、`of`（共幾集，3～7）。 |

## 最新消息（`news`）
另外要有 `published`（發布時間，從原文頁面的發布時間取，不能估），以及 `title`、`summary`，各含 `zh`（瀏覽者看的中文）和這則語言的版本。中文是外語那一段的翻譯；背景放 `about`。清單照 `published` 由新到舊排。泰語、波斯語的消息不受「一張一個新字」限制（生字都可以點），但程度照上面的字數規則。

## 卡片（`cards`）
| 類型 | 說明 | 額外欄位 |
| --- | --- | --- |
| `word` | 起點卡：一個字加圖加發音 | `body`（外語和 `zh`） |
| `read` | 閱讀卡：短語、句子或英日的道地短文 | `body`；可加 `phrases`（值得學的說法和說明） |
| `art` | 作品卡：一定要有開放授權圖 | `body`、`image` |
| `quiz` | 遊戲卡 | `quiz.kind`：`pick-image`（看圖選字，要有圖）、`listen`（聽音選字）、`cloze`（挖空）、`look`（美感題，看的任務）；`quiz.prompt`（`en`、`zh`）；`quiz.options` 剛好 3 個；`quiz.answer` 是 0～2；`quiz.after` 是答完才顯示的說明。看圖和聽音的選項是生字 `id`。 |
| `sky` | 今晚星空 | `body`、`sky.kp` |

`body.zh` 是瀏覽者看的中文版，只翻譯外語那一段；你登入後預設看外語版，中文用點數換。

**所有卡片的規則**
- 遊戲卡的 `level` 表示適合哪個程度的人玩，不受字數規則限制；聽音選字不需要圖。
- 同一題材不連續超過 2 張。
- 外語裡的數字，中文翻譯裡也要有同樣的數字。
- `region` 寫圖片或作品本身的地區，不是這張卡要學的語言的地區。
- 內容只寫原文有的事實，不自己推測。

**泰語、波斯語卡片的順序規則**（檢查程式照 `cards` 的順序檢查）
- 每張卡最多只能出現 1 個之前沒出現過的字。
- 遊戲卡只能考已經出現過的字。
- 泰文照平常的寫法，字和字之間不加空格；要分詞時用 `words`。

## 生字（`words`）
| 欄位 | 說明 |
| --- | --- |
| `id`、`lang`、`text` | 必填。 |
| `rom` | 必填。泰語、波斯語、日文是拼音；英文是 IPA 音標。 |
| `pos` | 詞性。 |
| `tts` | 發音語言代碼，必須對應 `lang`：`en-US`、`ja-JP`、`th-TH`、`fa-IR`。 |
| `gloss.en`、`gloss.ja`、`gloss.zh` | 三種解釋都要有。泰語、波斯語預設顯示英文，可切日文，中文用點數換。 |

## 不能放的東西
資料裡不能有任何看起來像密碼或金鑰的欄位（名稱含 password、secret、token、api key），檢查程式會擋。

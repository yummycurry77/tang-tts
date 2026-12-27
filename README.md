# 長庚大學 AI 互動導師

Windows 初次啟動需要 Python 3.12（64 位元）、Node.js LTS 和 Git LFS。請用 Git 下載含語音模型的完整專案。

```powershell
git lfs install
git clone https://github.com/yummycurry77/tang-tts.git
cd tang-tts
git lfs pull
cd socratesvoice3
npm.cmd run build
.\start_local_windows.bat
```

等待語音模型載入後，開啟 [本機 4173](http://127.0.0.1:4173/)。啟動器首次會安裝 Python 套件。若使用本機 Whisper，首次轉錄也會下載模型。請在網頁設定自己的對話 API 金鑰。更多細節見 [Windows 安裝建置交接手冊](./WINDOWS_安裝建置交接手冊.md)。

## 本機 TTS 專案原始說明

# 湯校長語音（離線版，Mac / Windows / Ubuntu 通用）

輸入中文文字，馬上用長庚大學湯明哲校長的聲音唸出來（AI 合成，經校長本人同意製作）。全部在本機執行，不需要顯示卡，裝好之後也不需要網路。

- 系統：macOS（Apple Silicon M1–M4）、Windows 10/11（64 位元）、Ubuntu 22.04 / 24.04
- 需要：Python 3.10–3.12（第一次安裝套件時需要網路）
- 空間：資料夾約 0.4 GB，加上安裝的套件共約 1 GB
- 速度：在實驗室伺服器 CPU（4 執行緒）實測，一句 3–5 秒的話約 0.7–1 秒生成完。網頁版是逐句播放，第一句好了就先開始唸；預錄句子是立即播放。
- 已實測：Ubuntu 22.04、24.04（全新系統，從安裝到出聲都通過）；Windows 11 + Python 3.12 的 CPU TTS selftest 已通過。Windows 瀏覽器麥克風權限、語音辨識與插話打斷仍需在目標電腦實測。

> 要交給別台電腦上的 AI 助手安裝的話，請它讀 **SETUP_FOR_AI.md**。
> Windows 電腦完整安裝、建置與驗收，另請參考 **WINDOWS_安裝建置交接手冊.md**。

## 啟動（第一次會自動安裝，約 1–5 分鐘）

| 系統 | 怎麼啟動 |
|---|---|
| Windows | 雙擊 `start_windows.bat` |
| Mac | 雙擊 `start_mac.command`（第一次若被擋：按右鍵 →「打開」） |
| Ubuntu | 在終端機執行 `./start_linux.sh` |

啟動後會自動打開瀏覽器（http://127.0.0.1:8766）。打字後按「說話」或 Ctrl/⌘+Enter 就會播放；下方有常用句子，點一下就唸。關掉啟動的那個視窗，程式就停止了。

若要使用完整的語音對話（語音轉寫、朗讀時可被人聲或空白鍵打斷、湯校長 AI 聲音），Windows 請雙擊 `socratesvoice3\start_local_windows.bat`。它會開啟 http://127.0.0.1:4173/；建議使用 Edge 或 Chrome，第一次要允許麥克風。要進行 AI 對話時，請在網頁設定 AI Provider 的 API Key；回覆會送到你選定的模型服務，湯校長 TTS 本身仍在本機 CPU 執行。

在完整語音對話頁面，按右上角的「⚙」開啟設定，先在「供應商金鑰管理」選擇供應商並貼上 API Key，再分別為對話、教材、白板和 Google Search 選擇供應商及模型；每個功能都有讀取模型與測試按鈕。Google 搜尋服務本身另外需要搜尋 API Key 和搜尋引擎 ID（CX），並有獨立的測試按鈕。金鑰可從 [OpenAI](https://platform.openai.com/api-keys) 和 [Google AI Studio](https://aistudio.google.com/app/apikey) 取得；如要關閉頁面後保留金鑰，請勾選「記住此瀏覽器的 Provider Key」。

如果還沒裝 Python：
- Windows：到 https://www.python.org/downloads/windows/ 下載 Python 3.12（64-bit），安裝時勾選「Add python.exe to PATH」。
- Mac：到 https://www.python.org/downloads/macos/ 下載 Python 3.11。
- Ubuntu：`sudo apt install python3 python3-venv`

## 其他用法

在這個資料夾裡，Windows 請固定使用 `py -3.12`：

```bash
# macOS / Ubuntu
python3 launcher.py --selftest
python3 launcher.py --cli
python3 launcher.py --port 8801
python3 launcher.py --no-browser

# Windows
py -3.12 launcher.py --selftest
py -3.12 launcher.py --cli
py -3.12 launcher.py --port 8801
py -3.12 launcher.py --no-browser
```

## 聲音

只有一種聲音（代號 A）：取自〈【2025開箱日】長庚大學介紹 X 湯明哲校長〉影片，正式介紹學校的口氣。
舊版另有一個 B（取自「大學品牌力」專訪影片），因為兩支影片的錄音條件差很多，混在一起訓練會讓聲音不像本人，這一版已經拿掉。

語速：1.0 是原速，數字越小越慢，預設 0.95（跟影片裡校長的語速最接近）。

說話節奏照校長本人在影片裡的講法：有輕重快慢、口氣肯定；逗號前和句尾的最後一個字稍微拉長，把話說完整、不倉促收尾。
另外有一個固定的音色補償（`model/eq.json`），把ㄙ、ㄕ、ㄒ、ㄘ這類子音補到跟原音一樣清楚，不會悶悶的。

## 預錄句子（最清楚的版本）

`cache/` 資料夾裡有 138 句常用的問候、自我介紹、介紹學校的句子，是在伺服器上每句生成多個版本、用語音辨識自動挑出最清楚的一個。
其中「大家好，我是湯校長的AI分身。」「我是湯校長。」等幾句自我介紹，是用伺服器上的大模型錄的，因為「湯校長」三個字連在一起最容易唸糊。
輸入的句子只要跟預錄句子**文字相同**（標點、空白不同沒關係），就會直接播預錄版，畫面上會顯示「預錄版」。其他句子則當場生成。

有固定要說的句子（例如機器人的開場白），把句子（一行一句）交給我們，在實驗室伺服器上執行下面這行就能加入預錄，再把新的 `cache/` 資料夾複製過去即可：

```bash
~/cgu_voice/scripts/prerender_student.sh 句子.txt 6
```

預錄句子的語速是固定的（不受語速滑桿影響）。

## 在自己的程式裡用

```python
from tts_core import TangTTS
tts = TangTTS()                      # 載入約 1 秒，只做一次
audio, sr = tts.synth("歡迎來到長庚大學。", style="A", speed=0.95)   # audio 是 numpy 陣列，sr = 22050
```

也可以用網頁介面的 HTTP 介面：`POST http://127.0.0.1:8766/tts`，內容 `{"text": "...", "style": "A", "speed": 0.95}`，回傳 WAV 音檔。

## 注意

- 這是 AI 合成的湯校長聲音，用校長公開影片中的談話訓練，並經校長本人同意。對外使用時（例如機器人、虛擬人），建議讓聽的人知道這是 AI 合成的聲音。
- 只在本機（127.0.0.1）提供服務，不會連到外部，也不會存任何打過的文字或音檔。
- 數字、日期、時間會自動轉成中文唸法。「AI」會照校長的唸法（ㄟ ㄞ）唸；其他英文字母目前不會唸（會跳過），請改寫成中文。
- 已改成台灣讀音的字：期（星期）、質（品質）、究（研究）、垃圾、暫、液、危、微、企、頭髮的「髮」。要加其他字，改 `tts_core.py` 裡的 `TW_CHAR` / `TW_WORD`。
- 授權：文字轉拼音的程式來自 GPT-SoVITS（MIT 授權，見 LICENSE_GPT-SoVITS.txt）。

## 版本紀錄

- **第 2 版（2026-11-29）**：只用〈2025開箱日〉影片重新訓練（拿掉專訪影片的 B）。
  - 子音（ㄙ、ㄕ、ㄒ、ㄘ）補到跟原音一樣清楚。
  - 節奏改回校長本人的輕重快慢，並避免短字唸糊。
  - 實驗室測試：沒練過的新句子錯字率約 1.6–1.8%（第 1 版約 2.3–3.1%）；跟影片原音的相似度 0.84–0.86（第 1 版 0.82–0.83）。
- 第 1 版（2026-11-28）：兩支影片混合訓練，A 正式致詞／B 親切訪談兩種語氣。

# 給 AI 助手的安裝說明（湯校長語音，離線 TTS）

你（AI 助手）的任務：在這台電腦上把這個資料夾裝到可以使用。也就是使用者打中文字，就會用長庚大學湯明哲校長的聲音唸出來。
請照下面的步驟做。做完用「驗收」一節確認，再把結果回報給使用者。使用者看不太懂英文，回報時請用繁體中文、白話說明。

## 1. 這是什麼

- 中文文字轉語音（TTS）。模型是 ONNX 格式，只用 CPU 執行（onnxruntime），**不需要 GPU、CUDA 或 PyTorch**。
- 裝好之後完全離線；只有第一次安裝 Python 套件時需要網路。
- 介面是本機網頁：`app.py` 開在 `http://127.0.0.1:8766`，只聽本機，不存任何文字或音檔。
- 用途：校長的 AI 虛擬人／服務機器人。這是 AI 合成的湯校長聲音，已取得校長本人同意。

## 2. 資料夾內容

| 路徑 | 說明 |
|---|---|
| `start_windows.bat` / `start_mac.command` / `start_linux.sh` | 一鍵啟動文字轉語音（雙擊或在終端機執行） |
| `socratesvoice3/start_local_windows.bat` | Windows 完整語音對話：語音轉寫、可打斷、湯校長 TTS |
| `launcher.py` | 跨平台啟動器：建立 `.venv`、安裝 `requirements.txt`、啟動網頁。可加 `--selftest`、`--cli`、`--socrates`、`--port N`、`--no-browser` |
| `app.py` | 本機網頁介面（Python 內建 http.server，無其他依賴） |
| `speak.py` | 終端機版：`speak.py "文字"`、`--out a.wav`、或不給文字進入互動模式 |
| `selftest.py` | 自我檢查，成功時最後一行印 `SELFTEST OK`，結束碼 0 |
| `tts_core.py` | 核心程式（`TangTTS` 類別） |
| `model/enc.onnx`（28,667,669 bytes）、`model/dec.onnx`（92,672,549 bytes）、`model/tokens.json`、`model/eq.json`（音色補償） | 語音模型 |
| `text/` | 中文轉拼音前處理（`text/G2PWModel/g2pW.onnx`，159,287,333 bytes） |
| `cache/` | 預錄句子（WAV 檔 + `index.json`） |

**不要**修改、重新下載或替換 `model/`、`text/G2PWModel/`、`cache/` 裡的檔案。檔案大小和上表不同，代表複製不完整，請重新複製。

## 3. 需求

- 64 位元的 Windows 10/11、macOS 13 以上（Apple Silicon）、或 Ubuntu 22.04 / 24.04（x86_64）
- **Python 3.10、3.11 或 3.12**；Windows 版固定使用 3.12。3.9 也許可以；3.13 以上不建議。
- 磁碟約 1 GB；記憶體 2 GB 以上就夠

## 4. 安裝步驟

### 快速方式（建議）

在這個資料夾裡執行自我檢查。第一次會自動建立 `.venv` 並安裝套件（1–5 分鐘）：

- **Ubuntu**
  ```bash
  sudo apt install -y python3 python3-venv     # 沒有 python3-venv 會無法建立環境
  ./start_linux.sh --selftest
  ```
- **macOS**（沒有 Python 就先從 https://www.python.org/downloads/macos/ 安裝 3.11）
  ```bash
  chmod +x start_mac.command start_linux.sh
  ./start_mac.command --selftest
  ```
- **Windows**（PowerShell。沒有 Python 3.12 就從 https://www.python.org/downloads/windows/ 安裝 3.12 64-bit，並勾選「Add python.exe to PATH」）
  ```powershell
  py -3.12 launcher.py --selftest
  ```

完整語音對話請在安裝完成後雙擊 `socratesvoice3\start_local_windows.bat`，或執行：

```powershell
py -3.12 launcher.py --socrates --port 4173
```

請使用 Edge 或 Chrome 開啟本機頁面並允許麥克風。語音辨識使用瀏覽器 Web Speech API，可能由瀏覽器的遠端服務處理；湯校長 TTS 仍由本機 ONNX CPU 模型產生。

看到最後一行 `SELFTEST OK` 就是裝好了。之後平常使用：雙擊啟動檔，或執行 `launcher.py`（不加參數），會自動開瀏覽器。

### 手動方式（快速方式失敗時）

```bash
# Ubuntu / macOS
python3 -m venv .venv
.venv/bin/python -m pip install --upgrade pip
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -X utf8 selftest.py
.venv/bin/python -X utf8 app.py            # 網頁介面
```

```powershell
# Windows
py -3.12 -m venv .venv
.venv\Scripts\python -m pip install --upgrade pip
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -X utf8 selftest.py
.venv\Scripts\python -X utf8 app.py
```

`-X utf8` 很重要，特別是 Windows。少了它，讀取中文設定檔時可能出現 `UnicodeDecodeError`。

### 已實測可用的套件版本

最新版套件裝不起來或執行出錯時，改用下面的固定版本：

| 環境 | 版本 |
|---|---|
| Ubuntu 24.04 + Python 3.12.3（全新系統實測） | onnxruntime 1.32.0、numpy 2.5.5、transformers 5.24.1、tokenizers 0.23.3 |
| Ubuntu 22.04 + Python 3.10.12（全新系統實測） | onnxruntime 1.23.2、numpy 2.2.6、transformers 5.20.2、tokenizers 0.23.3 |
| 兩者共同 | pypinyin 0.55.0、cn2an 0.5.24、jieba 0.42.1、opencc-python-reimplemented 0.1.7、requests 2.34.2 |

例（Python 3.10）：
```bash
.venv/bin/python -m pip install onnxruntime==1.23.2 numpy==2.2.6 transformers==5.20.2 tokenizers==0.23.3 pypinyin==0.55.0 cn2an==0.5.24 jieba==0.42.1 opencc-python-reimplemented==0.1.7 requests
```

## 5. 驗收（全部通過才算完成）

1. `selftest` 最後一行是 `SELFTEST OK`，資料夾裡出現 `selftest.wav`（約 10 秒，兩句話）。
2. 啟動網頁介面（`launcher.py --no-browser` 或 `app.py`），然後用 HTTP 測試：
   - Ubuntu / macOS
     ```bash
     curl -s -X POST -H 'Content-Type: application/json' \
       -d '{"text":"大家好，我是湯校長。","style":"A","speed":0.95}' \
       http://127.0.0.1:8766/tts -o test.wav && ls -l test.wav
     ```
   - Windows（PowerShell）
     ```powershell
     $b = [System.Text.Encoding]::UTF8.GetBytes('{"text":"大家好，我是湯校長。","style":"A","speed":0.95}')
     Invoke-WebRequest -Uri http://127.0.0.1:8766/tts -Method POST -ContentType 'application/json; charset=utf-8' -Body $b -OutFile test.wav
     ```
   `test.wav` 應該大於 50 KB。
3. 請使用者打開瀏覽器 http://127.0.0.1:8766 ，打一句話按「說話」，確認聽得到聲音。

回報給使用者時請說明：作業系統與 Python 版本、selftest 顯示的生成時間，以及之後要怎麼啟動（雙擊哪個檔案）。

## 6. 常見問題

| 狀況 | 解法 |
|---|---|
| Ubuntu：`ensurepip is not available`，或啟動器說建立環境失敗 | `sudo apt install python3.X-venv`（X 換成 Python 版本），刪掉 `.venv` 資料夾再執行一次 |
| `No matching distribution found for onnxruntime` | Python 版本太新、太舊，或是 32 位元。Windows 請改裝 Python 3.12（64-bit） |
| Windows：輸入 `python` 會跳出 Microsoft Store | 這是假的捷徑。請從 python.org 安裝，並改用 `py -3.12` |
| Windows：`UnicodeDecodeError` 或中文變亂碼 | 用 `launcher.py` 啟動（會自動設定 UTF-8），或手動加上 `-X utf8` |
| 模型載入失敗，而且路徑裡有中文或特殊符號（例如桌面、使用者名稱是中文） | 把整個資料夾搬到 `C:\tang_tts`（Mac / Ubuntu 則搬到 `~/tang_tts`）再試 |
| 埠號 8766 被占用 | `launcher.py --port 8801` |
| Mac：「無法打開，因為它來自未識別的開發者」 | 對檔案按右鍵 →「打開」，或執行 `xattr -dr com.apple.quarantine .` |
| Mac：雙擊 `start_mac.command` 沒反應 | 先執行 `chmod +x start_mac.command` |
| Ubuntu：`speak.py` 沒有聲音 | `sudo apt install pulseaudio-utils`（或 `alsa-utils`）；或改用網頁介面 |
| 出現 `onnxruntime is not built with CUDA`、`PyTorch was not found` 之類的訊息 | 不用理會。本程式只用 CPU，也不需要 PyTorch |
| 需要代理伺服器才能上網 | `pip install --proxy http://主機:埠 -r requirements.txt` |
| 目標電腦完全不能上網 | 在一台**相同作業系統、相同 Python 版本**的電腦上執行 `pip download -r requirements.txt -d wheels`，把 `wheels` 資料夾一起複製過去，再執行 `pip install --no-index --find-links wheels -r requirements.txt` |

## 7. 請不要做的事

- 不要安裝 PyTorch、CUDA 或 GPU 版的 onnxruntime。不需要，只會讓安裝變大、變複雜。
- 不要把服務改成對外開放（`0.0.0.0`）或放到公開網路上。若真的要讓同一個區網的其他裝置使用，請先徵得使用者同意，並說明風險。
- 不要更動 `model/`、`text/G2PWModel/`、`cache/`；也不要換成其他語音模型或從網路下載模型。

## 8. 選用：開機自動啟動

- Ubuntu（systemd 使用者服務，把路徑換成實際位置）：
  ```ini
  # ~/.config/systemd/user/tang-tts.service
  [Service]
  WorkingDirectory=/home/使用者/tang_tts
  ExecStart=/home/使用者/tang_tts/.venv/bin/python -X utf8 app.py --no-browser
  Restart=on-failure
  [Install]
  WantedBy=default.target
  ```
  然後執行 `systemctl --user enable --now tang-tts`。
- Windows：把 `start_windows.bat` 的捷徑放到「啟動」資料夾（Win+R 輸入 `shell:startup`）。
- macOS：系統設定 → 一般 → 登入項目，加入 `start_mac.command`。

## 9. 程式介面（給要整合的程式）

```python
import sys; sys.path.insert(0, "這個資料夾的路徑")
from tts_core import TangTTS, to_wav_bytes
tts = TangTTS()                                   # 載入約 1 秒
audio, sr = tts.synth("歡迎來到長庚大學。", style="A", speed=0.95)   # numpy float32, sr=22050
open("out.wav", "wb").write(to_wav_bytes(audio, sr))
```

- `style`：只有 `"A"`（2025 開箱日影片的聲音）。可省略
- `speed`：1.0 原速，預設 0.95
- 跟 `cache/index.json` 裡文字相同的句子會直接用預錄版（`tts.last_cached` 是用到預錄的句數）
- HTTP：`POST /tts`，JSON `{"text", "style", "speed"}`，回傳 `audio/wav`。只接受 Host 為 `127.0.0.1` 或 `localhost` 的請求
- 「AI」會唸成 ㄟ ㄞ；其他英文字母不會唸（會略過）。數字、日期會自動轉成中文唸法

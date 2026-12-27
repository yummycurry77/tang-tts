# Windows 安裝、建置與交接手冊（給 Codex）

本手冊適用於此 `tang_tts` 資料夾的完整交接：離線湯校長語音，以及 `socratesvoice3` 完整語音對話網頁。目標是讓另一台 Windows 電腦上的 Codex 檢查、安裝、建置、驗收，並以繁體中文回報。以下指令均在 **PowerShell** 執行。

## 給接手機器上的 Codex

請先讀完本手冊及專案根目錄的 `README.md`、`SETUP_FOR_AI.md`，再依序執行。實際檢查每一項的結果，不要假設已安裝、不要把命令成功輸入當成驗收通過。遇到失敗先保留錯誤訊息並排除；硬體、瀏覽器權限或外部 API 無法由你驗證時，明確列為待驗證。不要刪除或覆蓋使用者檔案；下面特別標註了會覆蓋輸出的步驟。

本手冊記錄的是目前交付內容；若程式已更新，以實際 `requirements.txt`、`launcher.py`、`socratesvoice3/package.json` 和建置腳本為準。不要把網路上的同名專案當成此完整交付的替代品。

## 1. 複製專案和檢查檔案

1. 把整個 `tang_tts` 專案資料夾複製到目標電腦，例如 `C:\tang_tts`。用實際位置取代下列路徑；保留目錄結構和隱藏檔，包含 `socratesvoice3\.nojekyll`。不要只下載 `socratesvoice3` 的 GitHub 版本：它不包含上層 TTS 模型、預錄音檔及可能尚未提交的修改。
2. **不要搬用舊電腦的 `.venv`、`.python`、`.bootstrap` 或 `__pycache__`**；虛擬環境在新電腦重新建立。來源的 `socratesvoice3/dist` 可由原始碼重新建置；若其中有使用者自行修改的檔案，先備份。`._*` 和 `.DS_Store` 是 macOS 附帶檔案，不是專案依賴。
3. 必須複製完整 `model/`、`text/`（含 `G2PWModel/` 和 `g2pw_tokenizer/`）、`cache/`（含 `cache/A/` WAV），以及 `socratesvoice3/` 原始碼、`avatar/`、`vendor/`、`scripts/`、`tests/`。這些模型與音檔不可用一般的套件安裝取代；不得擅自替換或下載其他聲音模型。

```powershell
Set-Location 'C:\tang_tts'  # 改為實際根目錄
Get-Location
Get-Item launcher.py, requirements.txt, model\enc.onnx, model\dec.onnx, model\tokens.json, model\eq.json, text\G2PWModel\g2pW.onnx, text\g2pw_tokenizer\tokenizer.json, cache\index.json, socratesvoice3\package.json, socratesvoice3\.nojekyll
Get-Item model\enc.onnx, model\dec.onnx, text\G2PWModel\g2pW.onnx | Select-Object FullName, Length
```

本交付版三個主要模型大小依序應為 **28,667,669**、**92,672,549**、**159,287,333** bytes。大小不符或檔案缺少時先重新取得完整的同版檔案，不要繼續宣稱安裝完成。版本更新時請以交付者提供的對應清單確認。程式和測試會用到整份 `cache/`，不是只有 `index.json`。

確認預錄檔索引的每個音檔都在；Python 安裝完成後執行：

```powershell
py -3.12 -X utf8 -c "import json,pathlib; p=pathlib.Path('cache'); d=json.loads((p/'index.json').read_text(encoding='utf-8')); missing=[v for s in d.values() for v in s.values() if not (p/v).is_file()]; print('索引句數:',len(d),'缺少音檔數:',len(missing)); print('\n'.join(missing[:20])); raise SystemExit(bool(missing))"
```

本交付版有 138 句；版本變動可有不同數量，但缺少音檔數應為 0。自我檢查也依賴特定預錄句子。

## 2. 檢查並安裝 Python

Windows 使用 **64 位元 Python 3.12**。啟動器明確要求 3.12；即使電腦有更新的 Python 也要檢查 3.12。建議 Windows 10/11 x64，預留至少數 GB 空間供模型、套件及建置使用。第一次安裝套件需網路。

```powershell
py -0p
py -3.12 -c "import sys,struct; print(sys.executable); print(sys.version); print('bits:',struct.calcsize('P')*8)"
```

須看到 Python 3.12 和 `bits: 64`。若 `py` 不存在、找不到 3.12 或是 32 位元，安裝 [Python 官方 Windows 版](https://www.python.org/downloads/windows/)的 **Python 3.12 x64**，並安裝 Python Launcher、勾選加入 PATH。若有可用的 Windows Package Manager，也可先查詢並安裝：

```powershell
winget search --id Python.Python.3.12 --exact
winget install --id Python.Python.3.12 --exact
```

安裝後重新開啟 PowerShell／Codex 終端機，再重跑上面的 `py -0p` 與 64 位元檢查；必要時依安裝程式提示完成安裝。若環境無法連線或安裝受政策限制，記錄具體原因並請管理員提供安裝方式，不要改用不相容的 Python 版本。

## 3. 建立 Python 環境、安裝並檢查套件

回到專案根目錄。若複製時包含舊 `.venv`，啟動器會在判斷其無法使用時**刪除該資料夾並重建**；先確認裡面沒有需要保留的資料。不要直接複製、信任或手動修改 `.venv\.installed`。

```powershell
Set-Location 'C:\tang_tts'  # 改為實際路徑
py -3.12 launcher.py --selftest
```

啟動器會建立本機 `.venv`，依 `requirements.txt` 安裝 CPU 版套件並執行自我檢查。此指令成功時結束碼為 0，最後顯示 `SELFTEST OK`。**它會覆蓋根目錄既有的 `selftest.wav`**；若該檔有需保留的內容，先另存備份。若套件安裝失敗，保留錯誤並先解決網路、磁碟或 Python 版本問題。

接著檢查套件相依性、實際版本和解譯器：

```powershell
.\.venv\Scripts\python.exe -V
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe -m pip list
.\.venv\Scripts\python.exe -X utf8 -c "import sys,struct,numpy,onnxruntime,pypinyin,cn2an,jieba,opencc,transformers,requests; print('Python:',sys.executable,'bits:',struct.calcsize('P')*8); print('numpy:',numpy.__version__,'onnxruntime:',onnxruntime.__version__,'transformers:',transformers.__version__)"
```

`pip check` 預期顯示 `No broken requirements found.`，匯入不應出錯。套件以專案 `requirements.txt` 為準：`onnxruntime`、`numpy`、`pypinyin`、`cn2an`、`jieba`、`opencc-python-reimplemented`、`transformers`、`requests`，其他必要相依套件由 pip 安裝。依賴未全部鎖版，故不同日期解析出的版本可能不同；請記錄新機實際版本，並以自我檢查為準。

參考基準：此交付電腦為 Windows x64／Python 3.12.10，`onnxruntime 1.32.0`、`numpy 2.5.5`、`transformers 5.24.1`、`tokenizers 0.23.3`、`pypinyin 0.55.0`、`cn2an 0.5.24`、`jieba 0.42.1`、`opencc-python-reimplemented 0.1.7`、`requests 2.34.2`；此處 `pip check` 和現場語音合成通過。這些是排錯參考，並非保證未來仍可下載的鎖版清單。不要安裝 PyTorch、CUDA 或 GPU 版 ONNX Runtime 來完成此 CPU 專案。

## 4. 檢查 Node.js、測試與建置網頁

執行完整語音對話時需要 `dist/`；重新建置與測試需要 Node.js 和 npm。Python TTS 本身不需要 Node.js。建議安裝官方 **64 位元 Node.js LTS**，並使用與 Python 一樣的方式重新開啟終端機後確認：

```powershell
node --version
npm.cmd --version
```

若缺少其中之一，可從 [Node.js 官方網站](https://nodejs.org/)安裝含 npm 的 LTS，或在可用 winget 的環境執行：

```powershell
winget search --id OpenJS.NodeJS.LTS --exact
winget install --id OpenJS.NodeJS.LTS --exact
```

重開終端機並重新確認版本。使用 `npm.cmd` 可避開某些 PowerShell 對 `npm.ps1` 的執行原則限制；不必為此修改全機執行原則。本專案 `package.json` 無外部 npm 相依套件，PDF.js 已放在 `vendor/`，不需要 `npm install`。

```powershell
Set-Location 'C:\tang_tts\socratesvoice3'  # 改為實際路徑
npm.cmd run check
npm.cmd test
```

確認兩者結束碼均為 0、測試沒有失敗；本交付電腦使用 Node.js 24.22.3 直接執行相同 Node 指令，語法檢查與 65 項測試通過。`npm run check` 的 VM experimental 警告不等於失敗。

**建置會先遞迴刪除並重建 `socratesvoice3/dist/`。** 如有人工修改或需保留的輸出，先在該資料夾外備份，再執行：

```powershell
npm.cmd run build
Test-Path .\dist\index.html
Test-Path .\dist\board.html
Test-Path .\dist\avatar\assets\tanggelad
Test-Path .\dist\vendor\pdfjs\pdf.min.mjs
```

建置命令需結束碼 0，四個 `Test-Path` 應為 `True`。應修改來源檔再建置，不要直接修改 `dist/`。

## 5. 啟動與驗收

### A. 基本 TTS

在專案根目錄執行 `py -3.12 launcher.py --selftest`，確認 `SELFTEST OK`、結束碼 0，並聆聽產生的 `selftest.wav`。該測試涵蓋預錄句與現場合成，輸出內含模型載入及生成時間。

在另一個 PowerShell 視窗從根目錄啟動服務，保持視窗開啟：

```powershell
py -3.12 launcher.py --no-browser
```

等到顯示啟動完成後，在另一個 PowerShell 視窗測試 HTTP（不寫入專案檔案）：

```powershell
$body = [Text.Encoding]::UTF8.GetBytes('{"text":"今天天氣不錯，歡迎大家來到校園走走。","style":"A","speed":0.95}')
$r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8766/tts' -Method Post -ContentType 'application/json; charset=utf-8' -Body $body
"HTTP $($r.StatusCode)，音訊 $($r.RawContentLength) bytes，類型 $($r.Headers['Content-Type'])"
```

應為 HTTP 200、`audio/wav` 且音訊非空。開啟 `http://127.0.0.1:8766/`，輸入文字並按「說話」，由有喇叭的使用者確認實際聽到聲音。停止服務可在其視窗按 Ctrl+C。

### B. 完整語音對話網頁

確認第 4 節已產生 `dist/`，在根目錄啟動：

```powershell
py -3.12 launcher.py --socrates --port 4173 --no-browser
```

等待模型載入完成，再以另一個視窗測試網頁和完整模式的語音端點：

```powershell
(Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:4173/').StatusCode
$body = [Text.Encoding]::UTF8.GetBytes('{"text":"今天天氣不錯，歡迎大家來到校園走走。","speed":0.95}')
$r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:4173/api/tang-tts' -Method Post -ContentType 'application/json; charset=utf-8' -Body $body
"HTTP $($r.StatusCode)，音訊 $($r.RawContentLength) bytes，類型 $($r.Headers['Content-Type'])"
```

網頁與端點應回 HTTP 200，後者應回非空 `audio/wav`。在 Edge 或 Chrome 開啟 `http://127.0.0.1:4173/`，在「聊天與語音選單 → 人物角色」選「湯格拉底」，按「試聽湯格拉底」，確認有聲音；此試聽不需 AI Provider 金鑰。測試麥克風權限、語音辨識、人聲／空白鍵打斷；這些項目需在目標電腦及實際瀏覽器驗證。

需要 AI 對話時，請使用者自行在網頁設定 Provider 和 API Key，再測試一次文字對話；不要求使用者在聊天中貼出金鑰，也不要記錄金鑰。Google 搜尋另需搜尋 Key 和 CX。AI 對話與搜尋需要網路且會把相關資料送至所選服務；瀏覽器語音辨識也可能使用遠端服務。湯校長 TTS 模型本身在本機 CPU 執行。

日後啟動：雙擊根目錄 `start_windows.bat` 啟動基本 TTS；雙擊 `socratesvoice3\start_local_windows.bat` 啟動完整對話。保留啟動視窗，關閉視窗或 Ctrl+C 即停止。

## 6. 排錯與交接回報

| 症狀 | 處理 |
|---|---|
| `py` 或 3.12 找不到 | 安裝 Python 3.12 x64 和 Launcher，重開終端機，執行第 2 節檢查。不要使用 Microsoft Store 的 `python` 假捷徑。 |
| `.venv` 無法執行／套件匯入失敗 | 檢查是否從舊機複製、解譯器路徑及 `pip check`；先保留其中有價值資料，再由啟動器重建，重新安裝 `requirements.txt`。 |
| `No matching distribution` 或 DLL 載入失敗 | 確認 64 位元 Python 3.12、安裝器及網路；查看完整 pip 錯誤，缺少 Windows 執行階段時由可信來源安裝對應套件。 |
| `dist\index.html` 找不到 | 檢查 Node.js、npm 和 `.nojekyll`，在 `socratesvoice3` 執行第 4 節建置。 |
| 8766／4173 被占用 | 查 `Get-NetTCPConnection -LocalPort 8766,4173 -State Listen`，確認現有服務；使用 `--port 8801` 或其他空閒埠，並同步修改瀏覽器和測試 URL。 |
| 聽不到聲音／麥克風無作用 | 先確認系統輸出裝置、音量與瀏覽器權限；確認頁面使用本機 HTTP 位址。語音辨識依瀏覽器支援及網路而定。 |
| 模型缺檔或錯誤 | 對照第 1 節，向交付者取得同版完整檔案；不要用其他模型代替。路徑有特殊字元時可複製整份至 `C:\tang_tts` 再重試。 |
| 中文亂碼 | 使用啟動器或 `-X utf8`；檢查檔案是否完整，不要修改原始模型。 |

完成後以繁體中文回報：Windows、Python（含位元數）、Node.js／npm 版本；模型與預錄檔是否完整；套件檢查、自我測試、網頁測試及建置結果；TTS 與完整對話 HTTP 結果；實際試聽、麥克風、打斷及 AI 連線哪些已通過或尚待使用者驗證；以及啟動方式與尚未解決的錯誤。不要將尚未實測的項目寫成通過。

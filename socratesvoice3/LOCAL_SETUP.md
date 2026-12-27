# 本機啟動（Mac / Windows）

在 Finder 雙擊 `start_local_mac.command`，會開啟 http://127.0.0.1:4173/。
保留終端機視窗；按 Ctrl+C 或關閉視窗可停止服務。

這個啟動檔優先使用上層 `tang_tts/.venv` 的 Python，找不到時使用系統的 `python3`。
網站由 `dist/` 提供，僅接受這台 Mac 的連線。

首次進入網站後，在設定中選擇模型 Provider 並填入自己的 API Key。
麥克風與朗讀是否可用，依瀏覽器支援及權限而定。
在「聊天與語音選單 → 人物角色」選擇「湯格拉底」，即可使用上層湯校長 TTS，公仔使用 avatar/assets/tanggelad 的專屬素材。
選好後可按「試聽湯格拉底」，不需要模型 API Key。其他角色使用瀏覽器語音。
本機伺服器會常駐載入模型，逐段產生 WAV 給瀏覽器播放。
停止朗讀、空白鍵插話、重新朗讀與角色切換會取消待播語音；已開始的 CPU 合成可能仍會完成，但結果不再播放。
英文支援有限，預錄句子的語速固定。GitHub Pages 或 Python 靜態伺服器不提供此本機 TTS 介面。

手動啟動：

```bash
cd "/Users/ching/Desktop/codex/tang_tts/socratesvoice3"
../.venv/bin/python -u local_server.py --port 4173
```

Windows 請在專案根目錄雙擊 `socratesvoice3\start_local_windows.bat`。它會自動建立或修復根目錄的 `.venv`、安裝 Python 套件，然後開啟 http://127.0.0.1:4173/。也可以在 PowerShell 執行：

```powershell
py -3.12 launcher.py --socrates --port 4173
```

建議使用 Edge 或 Chrome，第一次進入時允許麥克風。Windows 上的語音辨識使用瀏覽器 Web Speech API；如果瀏覽器不支援，仍可用文字輸入。朗讀中的人聲偵測與空白鍵打斷都會停止目前的湯校長語音，已經開始的 CPU 合成可能會在背景完成，但不會再播放過期結果。

修改原始碼後，使用 Node.js 執行 `npm run check`、`npm test`、`npm run build`，
再重新整理網頁。不要直接修改 `dist/`。

Rocky 使用 `avatar/assets/rocky` 的公仔素材，朗讀使用瀏覽器內建語音；可在「朗讀聲音」選單選擇聲音。

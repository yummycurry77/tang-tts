#!/bin/bash
cd "$(dirname "$0")" || exit 1

PY="../.venv/bin/python"
if [ ! -x "$PY" ]; then PY="$(command -v python3)"; fi
if [ -z "$PY" ]; then
  echo "找不到 Python 3，請先安裝 Python。"
  read -r -p "按 Enter 關閉"
  exit 1
fi
if [ ! -f dist/index.html ]; then
  echo "缺少 dist/index.html，請先執行 npm run build。"
  read -r -p "按 Enter 關閉"
  exit 1
fi

echo "SocratesVoice 本機網址：http://127.0.0.1:4173/"
echo "請保留這個視窗；按 Ctrl+C 可停止網站。"
"$PY" -u local_server.py --port 4173 --open-browser
result=$?
if [ "$result" -ne 0 ]; then
  echo "啟動失敗。若網站已經開著，請直接使用上面的網址。"
  read -r -p "按 Enter 關閉"
fi
exit "$result"

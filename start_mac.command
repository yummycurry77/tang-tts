#!/usr/bin/env bash
# macOS: double-click this file in Finder (first run installs packages, then opens the web page)
cd "$(dirname "$0")" || exit 1
for p in python3.12 python3.11 python3.10 /usr/local/bin/python3 /opt/homebrew/bin/python3 python3; do
  if command -v "$p" >/dev/null 2>&1; then PY="$p"; break; fi
done
if [ -z "$PY" ]; then
  echo "需要 Python 3.10 以上：到 https://www.python.org/downloads/macos/ 下載安裝"; read -r -p "按 Enter 關閉"; exit 1
fi
"$PY" launcher.py "$@"

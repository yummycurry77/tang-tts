#!/usr/bin/env bash
# Ubuntu: ./start_linux.sh   (first run installs packages, then opens the web page)
cd "$(dirname "$0")" || exit 1
for p in python3.12 python3.11 python3.10 python3; do
  if command -v "$p" >/dev/null 2>&1; then PY="$p"; break; fi
done
if [ -z "$PY" ]; then
  echo "需要 Python 3.10 以上：sudo apt install python3 python3-venv"; exit 1
fi
exec "$PY" launcher.py "$@"

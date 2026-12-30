#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -x ".venv/bin/python" ]; then
  echo "Creating virtual environment (.venv) and installing dependencies..."
  python3 -m venv .venv
  .venv/bin/pip install --upgrade pip
  .venv/bin/pip install -r requirements.txt
fi

echo "Starting Head-Tracked 3D Solar System + Local Webcam Bridge..."
echo "  Browser URL:         http://127.0.0.1:8787/"
echo "  Plash Wallpaper URL: http://127.0.0.1:8787/?wallpaper=1"
exec .venv/bin/python server.py

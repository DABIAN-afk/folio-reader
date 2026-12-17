#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
echo "正在启动 纸页 · Folio 纸质书阅读器..."
python3 server.py --open

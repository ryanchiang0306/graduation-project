#!/usr/bin/env bash
# macOS 雙擊啟動(對應 demo-pc1.cmd)
cd "$(dirname "$0")" || exit 1
./start.sh pc1 "$@" || { echo; read -r -p "啟動失敗,按 Enter 關閉…" _; }

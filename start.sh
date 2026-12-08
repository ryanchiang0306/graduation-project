#!/usr/bin/env bash
# 一鍵啟動 demo(macOS / Linux 版,對應 start.ps1)。通常直接雙擊 demo.command / demo-pc1.command / demo-pc2.command 就好。
#
#   ./start.sh             單機全套(一台電腦就能 demo,手機連同一個 Wi-Fi 當 Eve)
#   ./start.sh pc1         兩台電腦的 PC1(Substrate + Channel + Alice)
#   ./start.sh pc2         兩台電腦的 PC2(Bob),會問 PC1 的 IP
#   ./start.sh --rebuild   強制重新建置前端(可和模式一起用)
#
# 會自動:安裝缺的 Python 套件、建置前端(有改才建)、開瀏覽器。
# 只用 bash 3.2 與 macOS 內建指令,不依賴 GNU 版 sed/find。

cd "$(dirname "$0")" || exit 1

say()  { printf '\033[36m==> %s\033[0m\n' "$1"; }
fail() { printf '\033[31m!!  %s\033[0m\n' "$1"; exit 1; }

MODE=local
REBUILD=0
for arg in "$@"; do
    case "$arg" in
        local|pc1|pc2) MODE="$arg" ;;
        --rebuild|-Rebuild|-r) REBUILD=1 ;;
        *) fail "不認得的參數:$arg(可用 local / pc1 / pc2 / --rebuild)" ;;
    esac
done

set_env_value() {  # $1=key $2=value,改寫 .env 裡那一行,沒有就加在最後
    local tmp
    tmp="$(mktemp)"
    awk -v k="$1" -v v="$2" '
        index($0, k "=") == 1 { print k "=" v; found = 1; next }
        { print }
        END { if (!found) print k "=" v }
    ' .env > "$tmp" && mv "$tmp" .env
}

get_env_value() {
    awk -v k="$1" 'index($0, k "=") == 1 { sub(/^[^=]*=/, ""); gsub(/^[ \t]+|[ \t\r]+$/, ""); print; exit }' .env
}

is_listening() {
    if command -v lsof >/dev/null 2>&1; then
        lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1
    else
        (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null
    fi
}

open_url() {
    if command -v open >/dev/null 2>&1; then open "$1"
    elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$1" >/dev/null 2>&1
    else echo "    請手動開啟 $1"
    fi
}

case "$MODE" in
    pc2) PORT=8002; URLS="http://localhost:8002/" ;;
    *)   PORT=8080; URLS="http://localhost:8080/ http://localhost:8001/" ;;
esac

# ---- 已經在跑就只開畫面
if is_listening "$PORT"; then
    say "已經在執行了,直接開畫面(要重開請先關掉原本的視窗)"
    for u in $URLS; do open_url "$u"; done
    exit 0
fi

# ---- Python
PY=""
for c in python3 python; do
    if command -v "$c" >/dev/null 2>&1 && "$c" -c 'import sys; sys.exit(sys.version_info < (3, 12))' 2>/dev/null; then
        PY="$c"; break
    fi
done
[ -n "$PY" ] || fail "找不到 Python 3.12 以上,請先安裝(例如 brew install python@3.12)"

if ! "$PY" -c "import fastapi, uvicorn, websockets, numpy, httpx, dotenv" 2>/dev/null; then
    say "安裝 Python 套件(第一次才會)"
    "$PY" -m pip install -r requirements.txt || fail "pip install 失敗"
fi

# ---- 前端:沒建過或 web/src 有改過才建
DIST="web/dist/index.html"
NEED_BUILD=$REBUILD
if [ "$NEED_BUILD" -eq 0 ]; then
    if [ ! -f "$DIST" ]; then
        NEED_BUILD=1
    elif [ -n "$(find web/src web/index.html web/package.json -type f -newer "$DIST" 2>/dev/null | head -n 1)" ]; then
        NEED_BUILD=1
    fi
fi
if [ "$NEED_BUILD" -eq 1 ]; then
    command -v npm >/dev/null 2>&1 || fail "找不到 npm,請先安裝 Node.js 22 以上"
    say "建置前端"
    (
        cd web || exit 1
        if [ ! -d node_modules ]; then npm ci || exit 1; fi
        npm run build
    ) || fail "前端建置失敗"
fi

# ---- 兩台電腦才需要 .env
if [ "$MODE" != "local" ] && [ ! -f .env ]; then
    cp .env.example .env
    say "已建立 .env(兩台電腦的 token 要一樣:都用預設值,或改完複製到另一台)"
fi
if [ "$MODE" = "pc2" ]; then
    CUR="$(get_env_value CHANNEL_HOST)"
    printf 'PC1 的 IP(PC1 視窗上會印;直接按 Enter 用 %s):' "$CUR"
    read -r IP
    IP="$(printf '%s' "$IP" | tr -d '[:space:]')"
    if [ -n "$IP" ]; then
        for k in CHANNEL_HOST SUBSTRATE_HOST ALICE_HOST; do set_env_value "$k" "$IP"; done
    fi
fi

# ---- 開瀏覽器(等伺服器起來,最多 60 秒)
(
    i=0
    while [ $i -lt 120 ]; do
        if is_listening "$PORT"; then
            for u in $URLS; do open_url "$u"; done
            exit 0
        fi
        sleep 0.5
        i=$((i + 1))
    done
) &

say "啟動中…macOS 跳出「允許傳入連線」請按「允許」(手機才連得到)"
case "$MODE" in
    local) exec "$PY" -m core.runtime all ;;
    pc1)   exec "$PY" -m core.runtime pc1 ;;
    pc2)   exec "$PY" -m core.runtime bob ;;
esac

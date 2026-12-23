#!/bin/bash
# 由 Mac 应用调用。同一版后台已在运行就直接用，旧版就换掉。
cd "$(dirname "$0")/.." || exit 1
URL=http://127.0.0.1:8765
WANT="$(/usr/bin/stat -f %m server.py)" || { echo "读不到画廊文件夹。请到「系统设置 → 隐私与安全性 → 文件与文件夹」允许访问。 / Cannot read the gallery folder. Allow access in System Settings → Privacy & Security → Files & Folders."; exit 1; }
PID="$(/usr/sbin/lsof -tiTCP:8765 -sTCP:LISTEN | head -1)"
if [ -n "$PID" ]; then
    /usr/bin/curl -fsS --noproxy '*' --max-time 3 "$URL/api/version" 2>/dev/null | grep -q "\"$WANT\"" && { echo READY; exit 0; }
    if /bin/ps -p "$PID" -o command= | grep -q "server.py"; then
        kill "$PID"
        for i in 1 2 3 4 5 6 7 8 9 10; do kill -0 "$PID" 2>/dev/null || break; sleep 0.5; done
        kill -0 "$PID" 2>/dev/null && { echo "旧的后台没有关掉，请重启电脑后再试。 / The old server is still running. Restart your Mac and try again."; exit 1; }
    else
        echo "8765 端口被其他程序占用，画廊无法启动 / Port 8765 is used by another program:"; /bin/ps -p "$PID" -o command=; exit 1
    fi
fi
PYTHON=/Library/Frameworks/Python.framework/Versions/3.12/bin/python3
[ -x "$PYTHON" ] || PYTHON="$(command -v python3)"
[ -n "$PYTHON" ] || { echo "没有找到 Python 3。 / Python 3 was not found."; exit 1; }
echo READY
exec "$PYTHON" server.py --app

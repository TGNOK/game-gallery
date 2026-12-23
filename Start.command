#!/bin/bash
cd "$(dirname "$0")"
URL=http://127.0.0.1:8765
WANT="$(/usr/bin/stat -f %m server.py)"
PID="$(/usr/sbin/lsof -tiTCP:8765 -sTCP:LISTEN | head -1)"
if [ -n "$PID" ]; then
    if /usr/bin/curl -fsS --max-time 3 "$URL/api/version" 2>/dev/null | grep -q "\"$WANT\""; then
        /usr/bin/open "$URL/"
        exit 0
    fi
    # 只结束画廊自己的旧程序，不动其他占用端口的程序
    if /bin/ps -p "$PID" -o command= | grep -q "server.py"; then
        echo "正在关闭旧版画廊… / Closing the old version…"
        kill "$PID"
        for i in 1 2 3 4 5 6 7 8 9 10; do
            kill -0 "$PID" 2>/dev/null || break
            sleep 0.5
        done
        kill -0 "$PID" 2>/dev/null && { echo "旧程序没有关掉，请重启电脑后再试。 / The old version is still running. Restart your Mac and try again."; exit 1; }
    else
        echo "8765 端口被其他程序占用，画廊无法启动 / Port 8765 is used by another program:"
        /bin/ps -p "$PID" -o command=
        exit 1
    fi
fi
PYTHON=/Library/Frameworks/Python.framework/Versions/3.12/bin/python3
if [ ! -x "$PYTHON" ]; then PYTHON="$(command -v python3)"; fi
exec "$PYTHON" server.py --open

#!/bin/sh
cd -- "$(dirname "$0")" || exit 1
if ! command -v python3 >/dev/null 2>&1; then
    printf '%s\n' '请先安装 Python 3.9 或以上版本，再启动中文版。' >&2
    exit 1
fi
exec python3 patch/launch_unix.py "$@"

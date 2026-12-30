#!/bin/sh
# 从 design/icon 的矢量图生成各种图标。要有 rsvg-convert、magick 和 macOS 的 iconutil
set -e
cd "$(dirname "$0")/.."; T=$(mktemp -d)/wishfield.iconset; mkdir -p "$T"
png() { [ "$1" -le 32 ] && f=icon-small || f=icon; rsvg-convert -w "$1" -h "$1" "design/icon/$f.svg" -o "$2"; }
for s in 16 32 128 256 512; do png $s "$T/icon_${s}x$s.png"; png $((s * 2)) "$T/icon_${s}x$s@2x.png"; done
iconutil -c icns "$T" -o app/icons/icon.icns
png 512 app/icons/icon.png; png 1024 design/icon/preview.png
# Windows 图标不留白边
set --; for s in 16 24 32 48 64 256; do [ $s -le 32 ] && f=icon-small || f=icon; sed 's/viewBox="0 0 1024 1024"/viewBox="100 100 824 824"/' "design/icon/$f.svg" | rsvg-convert -w $s -h $s -o "$T/w$s.png"; set -- "$@" "$T/w$s.png"; done
magick "$@" app/icons/icon.ico
sed 's/viewBox="0 0 1024 1024"/viewBox="100 100 824 824"/' design/icon/icon.svg > ui/logo.svg

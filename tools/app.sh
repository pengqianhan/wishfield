#!/bin/sh
# 打 Mac 正式版：tools/app.sh → dist/Wishfield.app
# 中间产物和上一版放进 target/app.noindex/：聚焦不搜 .noindex 文件夹，这样只会搜到正式版一个
set -e
cd "$(dirname "$0")/.."; keep=target/app.noindex; new=target/release/bundle/macos/Wishfield.app
if pgrep -xq wishfield; then echo "Wishfield 正开着，先退出再打包"; exit 1; fi
(cd app && nice npx -y @tauri-apps/cli@2 build --bundles app --ci)
codesign --verify --deep --strict "$new"
mkdir -p dist "$keep"; rm -rf "$keep/Wishfield.app"
# 要复制，不能移动：移动的话聚焦会跟着文件走，照样搜到收起来的那份
[ ! -d dist/Wishfield.app ] || { ditto dist/Wishfield.app "$keep/Wishfield.app"; rm -rf dist/Wishfield.app; }
ditto "$new" dist/Wishfield.app; rm -rf "$new"
mdimport dist/Wishfield.app
du -sh dist/Wishfield.app

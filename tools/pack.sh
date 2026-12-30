#!/bin/sh
# 打游戏包：tools/pack.sh 游戏id … → dist/packs/<id>.gamepack
set -e
cd "$(dirname "$0")/.."; mkdir -p dist/packs
for id in "$@"; do
  rm -f "dist/packs/$id.gamepack"
  (cd "games/$id" && zip -qrX "../../dist/packs/$id.gamepack" . -x ".*" "*/.*")
  du -h "dist/packs/$id.gamepack"
done

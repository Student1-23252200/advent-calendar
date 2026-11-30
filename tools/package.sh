#!/bin/zsh
# Builds a clean Chrome Web Store package from extension/ (no dev files, no .DS_Store).
set -e
ROOT=${0:A:h:h}
cd $ROOT
VERSION=$(python3 -c "import json;print(json.load(open('extension/manifest.json'))['version'])")
mkdir -p dist
OUT=dist/advent-calendar-$VERSION.zip
rm -f $OUT
node --test tests/*.test.mjs > /dev/null
cd extension
zip -r -q -X ../$OUT . -x '*.DS_Store' -x '__MACOSX*'
cd ..
SIZE=$(stat -f%z $OUT)
echo "Built $OUT ($((SIZE / 1024)) KB)"
if [ $SIZE -gt 1048576 ]; then echo "WARNING: package exceeds 1 MB"; exit 1; fi

#!/bin/sh
# Baksviðs: one new ?v= on every module link at once (index.html, every js/baksvid module, admin.js),
# whatever version each link had, so a browser never mixes an old cached module with new ones.
# Usage: tools/bump-bak.sh            → ?v=<today><next letter>
cd "$(dirname "$0")/.." || exit 1
FILES="bak/index.html admin/admin.js $(ls js/baksvid/*.js)"
OLD=$(grep -ohE '\?v=[0-9]{8}[a-z]' $FILES | sort -u | tail -1 | cut -c4-)
DAY=$(date +%Y%m%d)
case "$OLD" in "$DAY"?) L=$(printf '%s' "$OLD" | cut -c9); NEXT=$DAY$(printf '%s' "$L" | tr 'a-y' 'b-z') ;; *) NEXT=${DAY}a ;; esac
for f in $FILES; do sed -i '' -E "s/\?v=[0-9]{8}[a-z]/?v=$NEXT/g" "$f"; done
echo "?v=$NEXT"; grep -ohE '\?v=[0-9]{8}[a-z]' $FILES | sort | uniq -c

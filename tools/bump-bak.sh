#!/bin/sh
# Baksviðs: one new ?v= on every module link at once (index.html, every js/baksvid module, admin.js),
# whatever version each link had, so a browser never mixes an old cached module with new ones.
# Usage: tools/bump-bak.sh   → ?v=<today><letters>: a, b … z, za, zb … (always newer than the last)
cd "$(dirname "$0")/.." || exit 1
FILES="bak/index.html admin/admin.js $(ls js/baksvid/*.js)"
NEXT=$(grep -ohE '\?v=[0-9]{8}[a-z]+' $FILES | cut -c4- | python3 -c '
import sys, datetime
day = datetime.date.today().strftime("%Y%m%d")
olds = sorted(set(l.strip() for l in sys.stdin if l.strip()), key=lambda v: (v[:8], len(v), v))
old = olds[-1] if olds else ""
if not old.startswith(day): print(day + "a")
else:
    s = old[8:]
    print(day + (s + "a" if s.endswith("z") else s[:-1] + chr(ord(s[-1]) + 1)))
')
for f in $FILES; do sed -i '' -E "s/\?v=[0-9]{8}[a-z]+/?v=$NEXT/g" "$f"; done
echo "?v=$NEXT"; grep -ohE '\?v=[0-9]{8}[a-z]+' $FILES | sort | uniq -c

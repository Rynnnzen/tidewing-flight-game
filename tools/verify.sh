#!/bin/bash
# Syntax-check every game JS file and make sure our own HTML/CSS/JS contain no http(s) URLs.
cd "$(dirname "$0")/.." || exit 1
fail=0
for f in $(find game/js -name '*.js') ; do node --check "$f" && echo "OK  $f" || { echo "FAIL $f"; fail=1; }; done
if grep -rnE 'https?://' game/index.html game/css game/js; then echo "FAIL: url found"; fail=1; else echo "OK  no http(s) URLs in own files"; fi
exit $fail

#!/usr/bin/env bash
set -uo pipefail

# Final submission gate checker for TIDEWING: Island Air Post.
cd "$(dirname "$0")/.." || exit 1

FAIL=0
pass() { echo "PASS  $1"; }
fail() { echo "FAIL  $1"; FAIL=1; }

# (a) File count in game/ <= 993
FILE_COUNT=$(find game -type f | wc -l)
if [ "$FILE_COUNT" -le 993 ]; then
  pass "(a) game/ file count: $FILE_COUNT <= 993"
else
  fail "(a) game/ file count: $FILE_COUNT > 993"
fi

# (b) Total size of game/ <= 48 MiB (50331648 bytes)
GAME_BYTES=$(du -sb game | awk '{print $1}')
if [ "$GAME_BYTES" -le 50331648 ]; then
  pass "(b) game/ total size: $GAME_BYTES bytes <= 50331648"
else
  fail "(b) game/ total size: $GAME_BYTES bytes > 50331648"
fi

# (c) game/index.html <= 1048576 bytes
HTML_BYTES=$(stat -c '%s' game/index.html 2>/dev/null || echo 99999999)
if [ "$HTML_BYTES" -le 1048576 ]; then
  pass "(c) game/index.html size: $HTML_BYTES bytes <= 1048576"
else
  fail "(c) game/index.html size: $HTML_BYTES bytes > 1048576"
fi

# (d) Every src/href in game/index.html and url() in game/css/*.css exists inside game/
REF_CHECK=$(node -e '
const fs = require("fs");
const path = require("path");
const missing = [];
const html = fs.readFileSync("game/index.html", "utf8");
for (const m of html.matchAll(/(?:src|href)=["'\'']([^"'\'']+)["'\'']/g)) {
  const ref = m[1];
  if (ref.startsWith("#") || ref.startsWith("data:")) continue;
  const full = path.resolve("game", ref);
  if (!full.startsWith(path.resolve("game")) || !fs.existsSync(full)) {
    missing.push("index.html -> " + ref);
  }
}
if (fs.existsSync("game/css")) {
  for (const f of fs.readdirSync("game/css")) {
    if (!f.endsWith(".css")) continue;
    const css = fs.readFileSync(path.join("game/css", f), "utf8");
    for (const m of css.matchAll(/url\(\s*["'\'']?([^"'\'')]+)["'\'']?\s*\)/g)) {
      const ref = m[1];
      if (ref.startsWith("data:")) continue;
      const full = path.resolve("game/css", ref);
      if (!full.startsWith(path.resolve("game")) || !fs.existsSync(full)) {
        missing.push("css/" + f + " -> " + ref);
      }
    }
  }
}
if (missing.length) {
  console.log("MISSING:" + missing.join(", "));
  process.exit(1);
}
console.log("OK");
' 2>&1)
if [ $? -eq 0 ]; then
  pass "(d) all HTML src/href and CSS url() targets exist in game/"
else
  fail "(d) broken asset references: $REF_CHECK"
fi

# (e) No http://, https://, fetch(, or XMLHttpRequest in own HTML/CSS/JS (excluding vendor/three.min.js)
NET_HITS=$(grep -rnE 'https?://|\bfetch\s*\(|XMLHttpRequest' game/index.html game/css game/js 2>/dev/null || true)
if [ -z "$NET_HITS" ]; then
  pass "(e) no http(s)://, fetch(, or XMLHttpRequest in own HTML/CSS/JS"
else
  fail "(e) disallowed network/URL patterns found:"
  echo "$NET_HITS"
fi

# (f) 3-4 screenshots in screenshots/, each <= 262144 bytes, long side <= 1280, short side >= 480
SHOT_CHECK=$(python3 -c '
import glob, os, sys
from PIL import Image

files = sorted([f for f in glob.glob("screenshots/*") if os.path.isfile(f) and f.lower().endswith((".jpg", ".jpeg", ".png"))])
if not (3 <= len(files) <= 4):
    print(f"expected 3-4 screenshots, found {len(files)}")
    sys.exit(1)
errs = []
details = []
for f in files:
    sz = os.path.getsize(f)
    with Image.open(f) as im:
        w, h = im.size
    long_s = max(w, h)
    short_s = min(w, h)
    details.append(f"{os.path.basename(f)}:{w}x{h}:{sz}B")
    if sz > 262144:
        errs.append(f"{f} size {sz} > 262144")
    if long_s > 1280:
        errs.append(f"{f} long side {long_s} > 1280")
    if short_s < 480:
        errs.append(f"{f} short side {short_s} < 480")
if errs:
    print("; ".join(errs))
    sys.exit(1)
print(f"{len(files)} shots OK (" + ", ".join(details) + ")")
' 2>&1)
if [ $? -eq 0 ]; then
  pass "(f) screenshots valid: $SHOT_CHECK"
else
  fail "(f) screenshots invalid: $SHOT_CHECK"
fi

# (g) out/dossier.json exists, valid JSON, and newer than or equal to newest game/ file
DOSSIER_CHECK=$(node -e '
const fs = require("fs");
const path = require("path");
const dossierPath = "out/dossier.json";
if (!fs.existsSync(dossierPath)) {
  console.log("out/dossier.json missing");
  process.exit(1);
}
const data = JSON.parse(fs.readFileSync(dossierPath, "utf8"));
const dMtime = fs.statSync(dossierPath).mtimeMs;
function newestMtime(dir) {
  let max = 0;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) max = Math.max(max, newestMtime(p));
    else max = Math.max(max, fs.statSync(p).mtimeMs);
  }
  return max;
}
const gMtime = newestMtime("game");
if (dMtime + 50 < gMtime) {
  console.log("out/dossier.json is older than game/ files (rebuild dossier)");
  process.exit(1);
}
const sz = fs.statSync(dossierPath).size;
console.log("out/dossier.json valid (" + sz + " bytes, keys=" + Object.keys(data).length + ")");
' 2>&1)
if [ $? -eq 0 ]; then
  pass "(g) $DOSSIER_CHECK"
else
  fail "(g) $DOSSIER_CHECK"
fi

echo "----------------------------------------"
if [ "$FAIL" -eq 0 ]; then
  echo "GATE: PASS"
  exit 0
else
  echo "GATE: FAIL"
  exit 1
fi

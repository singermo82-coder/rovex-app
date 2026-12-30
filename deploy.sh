#!/usr/bin/env bash
# deploy.sh — كل رفعة بتمشي من هنا.
# 1) BUILD = توقيت القاهرة HHMMSS  2) تحديث السطر في sw.js
# 3) تحديث كل ?v= في كل صفحات html (يمنع كاش GitHub Pages للملفات القديمة)
# 4) كوميت + رفع على main
set -euo pipefail
cd "$(dirname "$0")"

B=$(TZ=Africa/Cairo date +%H%M%S)

sed -i "s/^const BUILD = .*/const BUILD = \"$B\";/" sw.js
printf "%s" "$B" > version.txt
sed -i "s/^  var MINE = \"[0-9]*\";/  var MINE = \"$B\";/" login.html

python3 - "$B" <<'PY'
import sys, glob, re
B = sys.argv[1]
n = 0
for f in glob.glob('*.html'):
    s = open(f, encoding='utf-8').read()
    s2 = re.sub(r'((?:href|src)="[^"]+\.(?:css|js))\?v=\d+', lambda m: m.group(1) + '?v=' + B, s)
    if s2 != s:
        open(f, 'w', encoding='utf-8').write(s2)
        n += 1
print(f"versions: {n} صفحات اتحدّثت")
PY

git add -A
# login.html و sw.js بيتكتبوا بالـsed برّه اللوب، وساعات الـindex بيفوتهم (stat cache)
# فبنجبر البلوب الصح يتسجل — من غير كده الكوميت بيفضل على رقم البيلد القديم
for f in login.html sw.js; do
  h=$(git hash-object -w "$f")
  git update-index --cacheinfo 100644,"$h","$f"
done
git commit -q -m "build $B" || echo "مفيش تغيير غير رقم البيلد"
git push -q origin main
echo "BUILD=$B"
git rev-parse --short HEAD

#!/bin/bash
# يشغّل اختبار «مقطع اليوم جلسة واحدة» على GitHub ويطبع النتائج وينزّل الصور إلى /tmp/line-shots.
set -u
REPO=tooooot/wardyat-ios-build; T=$(tr -d '\n ' < /root/env/github_token.txt); R=/root/wardyat-ios-build; DEV="${1:-}"
api() { curl -s -H "Authorization: Bearer $T" -H "Accept: application/vnd.github+json" "$@"; }
trap 'api -X PATCH https://api.github.com/repos/$REPO -d "{\"private\":true}" >/dev/null' EXIT
rsync -a --delete --exclude 'site/audio*' --exclude out --exclude site/models /root/ayah-youm/{server,site,tests} $R/apps/thabat-server/
[ -n "${KID:-}" ] && cp "$KID" $R/apps/thabat-server/site/kid.html   # تجربة نسخة لم تُنشر بعد
rm -f $R/apps/thabat-server/site/shell.js.new; [ -n "${SHELLJS:-}" ] && cp "$SHELLJS" $R/apps/thabat-server/site/shell.js
cd $R && git add -A apps/thabat-server .github/workflows/thabat-line.yml && git commit -qm "ثبات: اختبار مقطع اليوم

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
api -X PATCH https://api.github.com/repos/$REPO -d '{"private":false}' >/dev/null; sleep 3
git push -q "https://x-access-token:$T@github.com/$REPO.git" main 2>&1 | sed "s/$T/…/g" | tail -2
[ ${PIPESTATUS[0]} = 0 ] || { echo "✘ فشل الدفع: لا اختبار"; exit 1; }
PREV=$(api "https://api.github.com/repos/$REPO/actions/workflows/thabat-line.yml/runs?per_page=1" | python3 -c "import json,sys;r=json.load(sys.stdin)['workflow_runs'];print(r[0]['id'] if r else 0)")
sleep 5; api -X POST https://api.github.com/repos/$REPO/actions/workflows/thabat-line.yml/dispatches -d "{\"ref\":\"main\"}"
sleep 15
for i in $(seq 1 28); do
 api "https://api.github.com/repos/$REPO/actions/workflows/thabat-line.yml/runs?per_page=1" | python3 -c "import json,sys;r=json.load(sys.stdin)['workflow_runs'][0];print(r['id'],r['status'],r['conclusion'])" > /tmp/liner.txt
 grep -q completed /tmp/liner.txt && ! grep -q "^$PREV " /tmp/liner.txt && break; sleep 20; done
cat /tmp/liner.txt; RID=$(cut -d' ' -f1 /tmp/liner.txt)
JID=$(api https://api.github.com/repos/$REPO/actions/runs/$RID/jobs | python3 -c "import json,sys;print(json.load(sys.stdin)['jobs'][0]['id'])")
api -L https://api.github.com/repos/$REPO/actions/jobs/$JID/logs -o /tmp/linelog.txt
grep -E "^[0-9T:.Z-]+ (PASS|FAIL) " /tmp/linelog.txt | sed -E "s/^[^ ]+ //" | cut -c1-400

grep -E "Error|Traceback|Timeout" /tmp/linelog.txt | cut -c30-300 | head -12
AID=$(api "https://api.github.com/repos/$REPO/actions/runs/$RID/artifacts" | python3 -c "import json,sys;a=json.load(sys.stdin)['artifacts'];print(a[0]['id'] if a else '')")
rm -rf /tmp/line-shots; mkdir -p /tmp/line-shots
[ -n "$AID" ] && curl -sL -H "Authorization: Bearer $T" -o /tmp/line-shots/a.zip "https://api.github.com/repos/$REPO/actions/artifacts/$AID/zip" && python3 -I -c "import zipfile;zipfile.ZipFile('/tmp/line-shots/a.zip').extractall('/tmp/line-shots')" && ls /tmp/line-shots

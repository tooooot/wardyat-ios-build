#!/bin/bash
# يزامن مصدر ثبات إلى GitHub ويشغّل thabat-devices.yml ويطبع جدول الأجهزة. المستودع يعود خاصاً دائماً.
# الاستعمال: devices_gh.sh ["جهاز1;جهاز2"]   (بلا وسيط = كل الأجهزة)
set -u
REPO=tooooot/wardyat-ios-build; T=$(tr -d '\n ' < /root/env/github_token.txt); R=/root/wardyat-ios-build; DEV="${1:-}"
api() { curl -s -H "Authorization: Bearer $T" -H "Accept: application/vnd.github+json" "$@"; }
trap 'api -X PATCH https://api.github.com/repos/$REPO -d "{\"private\":true}" >/dev/null' EXIT
rsync -a --delete --exclude 'site/audio*' --exclude out /root/ayah-youm/{server,site,tests} $R/apps/thabat-server/
cd $R && git add -A apps/thabat-server .github/workflows/thabat-devices.yml && git commit -qm "ثبات: مزامنة اختبار الأجهزة

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
api -X PATCH https://api.github.com/repos/$REPO -d '{"private":false}' >/dev/null; sleep 3
git push -q "https://x-access-token:$T@github.com/$REPO.git" main 2>&1 | sed "s/$T/…/g" | tail -2
PREV=$(api "https://api.github.com/repos/$REPO/actions/workflows/thabat-devices.yml/runs?per_page=1" | python3 -c "import json,sys;r=json.load(sys.stdin)['workflow_runs'];print(r[0]['id'] if r else 0)")
sleep 5; api -X POST https://api.github.com/repos/$REPO/actions/workflows/thabat-devices.yml/dispatches -d "{\"ref\":\"main\",\"inputs\":{\"devices\":\"$DEV\"}}"
sleep 15
for i in $(seq 1 28); do
 api "https://api.github.com/repos/$REPO/actions/workflows/thabat-devices.yml/runs?per_page=1" | python3 -c "import json,sys;r=json.load(sys.stdin)['workflow_runs'][0];print(r['id'],r['status'],r['conclusion'])" > /tmp/tr2.txt
 grep -q completed /tmp/tr2.txt && ! grep -q "^$PREV " /tmp/tr2.txt && break; sleep 20; done
cat /tmp/tr2.txt; RID=$(cut -d' ' -f1 /tmp/tr2.txt)
JID=$(api https://api.github.com/repos/$REPO/actions/runs/$RID/jobs | python3 -c "import json,sys;print(json.load(sys.stdin)['jobs'][0]['id'])")
api -L https://api.github.com/repos/$REPO/actions/jobs/$JID/logs -o /tmp/devlog.txt
grep -E "^[0-9T:.Z-]+ \| (iPad|iPhone|Galaxy|Pixel)|جهاز اجتاز" /tmp/devlog.txt | sed -E 's/^[^ ]+ //; s/✅/Y/g; s/❌/N/g' | cut -c1-900

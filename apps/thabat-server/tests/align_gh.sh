#!/bin/bash
# يزامن مصدر ثبات إلى GitHub ويشغّل thabat-align.yml ويطبع جدول الأجهزة. المستودع يعود خاصاً دائماً.
# الاستعمال: devices_gh.sh ["جهاز1;جهاز2"]   (بلا وسيط = كل الأجهزة)
set -u
REPO=tooooot/wardyat-ios-build; T=$(tr -d '\n ' < /root/env/github_token.txt); R=/root/wardyat-ios-build; DEV="${1:-}"
api() { curl -s -H "Authorization: Bearer $T" -H "Accept: application/vnd.github+json" "$@"; }
trap 'api -X PATCH https://api.github.com/repos/$REPO -d "{\"private\":true}" >/dev/null' EXIT
rsync -a --delete --exclude 'site/audio*' --exclude out /root/ayah-youm/{server,site,tests} $R/apps/thabat-server/
cd $R && git add -A apps/thabat-server .github/workflows/thabat-align.yml && git commit -qm "ثبات: مزامنة اختبار الأجهزة

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
api -X PATCH https://api.github.com/repos/$REPO -d '{"private":false}' >/dev/null; sleep 3
git push -q "https://x-access-token:$T@github.com/$REPO.git" main 2>&1 | sed "s/$T/…/g" | tail -2
PREV=$(api "https://api.github.com/repos/$REPO/actions/workflows/thabat-align.yml/runs?per_page=1" | python3 -c "import json,sys;r=json.load(sys.stdin)['workflow_runs'];print(r[0]['id'] if r else 0)")
sleep 5; api -X POST https://api.github.com/repos/$REPO/actions/workflows/thabat-align.yml/dispatches -d "{\"ref\":\"main\"}"
sleep 15
for i in $(seq 1 60); do
 api "https://api.github.com/repos/$REPO/actions/workflows/thabat-align.yml/runs?per_page=1" | python3 -c "import json,sys;r=json.load(sys.stdin)['workflow_runs'][0];print(r['id'],r['status'],r['conclusion'])" > /tmp/alignr.txt
 grep -q completed /tmp/alignr.txt && ! grep -q "^$PREV " /tmp/alignr.txt && break; sleep 20; done
cat /tmp/alignr.txt; RID=$(cut -d' ' -f1 /tmp/alignr.txt)
JID=$(api https://api.github.com/repos/$REPO/actions/runs/$RID/jobs | python3 -c "import json,sys;print(json.load(sys.stdin)['jobs'][0]['id'])")
api -L https://api.github.com/repos/$REPO/actions/jobs/$JID/logs -o /tmp/alignlog.txt
grep -E "^[0-9T:.Z-]+ (ROW|OFF|SUMMARY) " /tmp/alignlog.txt | sed -E "s/^[^ ]+ //" | cut -c1-400


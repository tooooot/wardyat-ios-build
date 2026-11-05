#!/bin/bash
# يزامن ثبات + كلماتي + انطلاقة إلى GitHub (بلا ملفات الصوت الكبيرة) ويشغّل thabat-modules.yml ويطبع الجداول. المستودع يعود خاصاً دائماً.
# الاستعمال: modules_gh.sh ["ipad|iphone|android|جهاز1;جهاز2"]   (بلا وسيط = المجموعات الثلاث)
set -u
REPO=tooooot/wardyat-ios-build; T=$(tr -d '\n ' < /root/env/github_token.txt); R=/root/wardyat-ios-build; DEV="${1:-}"
api() { curl -s -H "Authorization: Bearer $T" -H "Accept: application/vnd.github+json" "$@"; }
trap 'api -X PATCH https://api.github.com/repos/$REPO -d "{\"private\":true}" >/dev/null' EXIT
rsync -a --delete --exclude 'site/audio*' --exclude 'site/live' --exclude out /root/ayah-youm/{server,site,tests,tools} $R/apps/thabat-server/
mkdir -p $R/apps/kalimati-server $R/apps/talaqa-server
rsync -a --delete --exclude 'audio' --exclude '*.bak*' /root/kalimati/server /root/kalimati/site $R/apps/kalimati-server/
rsync -a --delete --exclude 'audio' --exclude 'syl' --exclude 'wrd' --exclude 'wrd_en' --exclude '*.bak*' /root/talaqa/server /root/talaqa/site $R/apps/talaqa-server/
cd $R && git add -A apps/thabat-server apps/kalimati-server apps/talaqa-server apps/thabat-app/capacitor.config.json .github/workflows/thabat-modules.yml .github/workflows/thabat-bundle.yml && git commit -qm "ثبات: الحزمة المحلية www: اختبار كل الأجهزة

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
api -X PATCH https://api.github.com/repos/$REPO -d '{"private":false}' >/dev/null; sleep 3
git push -q "https://x-access-token:$T@github.com/$REPO.git" main 2>&1 | sed "s/$T/…/g" | tail -2
WF=thabat-bundle.yml
PREV=$(api "https://api.github.com/repos/$REPO/actions/workflows/$WF/runs?per_page=1" | python3 -c "import json,sys;r=json.load(sys.stdin).get('workflow_runs',[]);print(r[0]['id'] if r else 0)")
sleep 5; api -X POST https://api.github.com/repos/$REPO/actions/workflows/$WF/dispatches -d "{\"ref\":\"main\",\"inputs\":{\"devices\":\"$DEV\"}}"
sleep 15
for i in $(seq 1 90); do
 api "https://api.github.com/repos/$REPO/actions/workflows/$WF/runs?per_page=1" | python3 -c "import json,sys;r=json.load(sys.stdin)['workflow_runs'][0];print(r['id'],r['status'],r['conclusion'])" > /tmp/br.txt
 grep -q completed /tmp/br.txt && ! grep -q "^$PREV " /tmp/br.txt && break; sleep 25; done
cat /tmp/br.txt; RID=$(cut -d' ' -f1 /tmp/br.txt)
api https://api.github.com/repos/$REPO/actions/runs/$RID/jobs | python3 -c "
import json,sys
for j in json.load(sys.stdin)['jobs']: print(j['id'],j['name'],j['conclusion'])" > /tmp/br_jobs.txt; cat /tmp/br_jobs.txt
for JID in $(cut -d' ' -f1 /tmp/br_jobs.txt); do
 api -L https://api.github.com/repos/$REPO/actions/jobs/$JID/logs -o /tmp/brlog_$JID.txt
 echo "== job $JID"; grep -E "^[0-9T:.Z-]+ (PASS|FAIL) |جهاز اجتاز" /tmp/brlog_$JID.txt | sed -E 's/^[^ ]+ //' | cut -c1-700
done

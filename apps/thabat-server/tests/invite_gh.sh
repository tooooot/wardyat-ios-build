#!/bin/bash
# يزامن ثبات إلى GitHub ويشغّل thabat-invite.yml ويطبع النتيجة (المستودع يعود خاصاً دائماً)
set -u
REPO=tooooot/wardyat-ios-build; T=$(tr -d '\n ' < /root/env/github_token.txt); R=/root/wardyat-ios-build
api() { curl -s -H "Authorization: Bearer $T" -H "Accept: application/vnd.github+json" "$@"; }
trap 'api -X PATCH https://api.github.com/repos/$REPO -d "{\"private\":true}" >/dev/null' EXIT
rsync -a --delete --exclude 'site/audio*' --exclude 'site/live' --exclude out /root/ayah-youm/{server,site,tests,tools} $R/apps/thabat-server/
cd $R && git add -A apps/thabat-server .github/workflows && { git diff --cached --quiet || git commit -qm "ثبات: اختبار روابط الدعوة

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"; }
api -X PATCH https://api.github.com/repos/$REPO -d '{"private":false}' >/dev/null; sleep 3
git push -q "https://x-access-token:$T@github.com/$REPO.git" main 2>&1 | sed "s/$T/…/g" | tail -2
WF=thabat-invite.yml
PREV=$(api "https://api.github.com/repos/$REPO/actions/workflows/$WF/runs?per_page=1" | python3 -c "import json,sys;r=json.load(sys.stdin).get('workflow_runs',[]);print(r[0]['id'] if r else 0)")
sleep 4; api -X POST https://api.github.com/repos/$REPO/actions/workflows/$WF/dispatches -d '{"ref":"main"}'
sleep 15
for i in $(seq 1 60); do
 api "https://api.github.com/repos/$REPO/actions/workflows/$WF/runs?per_page=1" | python3 -c "import json,sys;r=json.load(sys.stdin)['workflow_runs'][0];print(r['id'],r['status'],r['conclusion'])" > /tmp/ir.txt
 grep -q completed /tmp/ir.txt && ! grep -q "^$PREV " /tmp/ir.txt && break; sleep 15; done
cat /tmp/ir.txt; RID=$(cut -d' ' -f1 /tmp/ir.txt)
JID=$(api https://api.github.com/repos/$REPO/actions/runs/$RID/jobs | python3 -c "import json,sys;print(json.load(sys.stdin)['jobs'][0]['id'])")
api -L https://api.github.com/repos/$REPO/actions/jobs/$JID/logs -o /tmp/invlog.txt
grep -E "^[0-9T:.Z-]+ (PASS|FAIL) |نجح|Error|error" /tmp/invlog.txt | sed -E 's/^[^ ]+ //' | cut -c1-260 | head -60

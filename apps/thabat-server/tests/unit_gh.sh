#!/bin/bash
# اختبارات الوحدات (node --test) لثبات على GitHub. المستودع يعود خاصاً دائماً.
set -u
REPO=tooooot/wardyat-ios-build; T=$(tr -d '\n ' < /root/env/github_token.txt); R=/root/wardyat-ios-build; WF=thabat-unit.yml
api() { curl -s -H "Authorization: Bearer $T" -H "Accept: application/vnd.github+json" "$@"; }
trap 'api -X PATCH https://api.github.com/repos/$REPO -d "{\"private\":true}" >/dev/null' EXIT
rsync -a --delete --exclude 'site/audio*' --exclude 'site/live' --exclude out /root/ayah-youm/{server,site,tests} $R/apps/thabat-server/
cd $R && git add -A apps/thabat-server .github/workflows/$WF && git commit -qm "ثبات: اختبارات الوحدات (node --test) + نموذج الأعضاء والخطط

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" || true
api -X PATCH https://api.github.com/repos/$REPO -d '{"private":false}' >/dev/null; sleep 3
git push -q "https://x-access-token:$T@github.com/$REPO.git" main 2>&1 | sed "s/$T/…/g" | tail -2
PREV=$(api "https://api.github.com/repos/$REPO/actions/workflows/$WF/runs?per_page=1" | python3 -c "import json,sys;r=json.load(sys.stdin).get('workflow_runs',[]);print(r[0]['id'] if r else 0)")
sleep 5; api -X POST https://api.github.com/repos/$REPO/actions/workflows/$WF/dispatches -d '{"ref":"main"}'
sleep 15
for i in $(seq 1 40); do
 api "https://api.github.com/repos/$REPO/actions/workflows/$WF/runs?per_page=1" | python3 -c "import json,sys;r=json.load(sys.stdin)['workflow_runs'][0];print(r['id'],r['status'],r['conclusion'])" > /tmp/ur.txt
 grep -q completed /tmp/ur.txt && ! grep -q "^$PREV " /tmp/ur.txt && break; sleep 15; done
cat /tmp/ur.txt; RID=$(cut -d' ' -f1 /tmp/ur.txt)
JID=$(api https://api.github.com/repos/$REPO/actions/runs/$RID/jobs | python3 -c "import json,sys;print(json.load(sys.stdin)['jobs'][0]['id'])")
api -L https://api.github.com/repos/$REPO/actions/jobs/$JID/logs -o /tmp/ulog.txt
grep -E "^[0-9T:.Z-]+ +(✔|✖|#|ok|not ok)|# (tests|pass|fail)" /tmp/ulog.txt | sed -E 's/^[^ ]+ //' | cut -c1-200 | tail -60

#!/bin/bash
# يزامن لبن إلى GitHub ويشغّل ardlaban-devices.yml وينزّل اللقطات إلى /root/ardlaban/out/devices. المستودع يعود خاصاً دائماً.
set -u
REPO=tooooot/wardyat-ios-build; T=$(tr -d '\n ' < /root/env/github_token.txt); R=/root/wardyat-ios-build; DEV="${1:-}"; WF=ardlaban-devices.yml
api() { curl -s -H "Authorization: Bearer $T" -H "Accept: application/vnd.github+json" "$@"; }
trap 'api -X PATCH https://api.github.com/repos/$REPO -d "{\"private\":true}" >/dev/null' EXIT
mkdir -p $R/apps/ardlaban-server
rsync -a --delete --exclude 'media' --exclude 'dl' --exclude '*.bak*' --exclude 'brand' /root/ardlaban/site $R/apps/ardlaban-server/
rsync -a /root/ardlaban/server /root/ardlaban/test $R/apps/ardlaban-server/ --exclude '*.bak*'
cd $R && git add -A apps/ardlaban-server .github/workflows/$WF && git -c user.name=Claude -c user.email=noreply@anthropic.com commit -qm "لبن: اختبار الأجهزة

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
api -X PATCH https://api.github.com/repos/$REPO -d '{"private":false}' >/dev/null; sleep 3
git push -q "https://x-access-token:$T@github.com/$REPO.git" main 2>&1 | sed "s/$T/…/g" | tail -2
PREV=$(api "https://api.github.com/repos/$REPO/actions/workflows/$WF/runs?per_page=1" | python3 -c "import json,sys;r=json.load(sys.stdin).get('workflow_runs',[]);print(r[0]['id'] if r else 0)")
sleep 5; api -X POST https://api.github.com/repos/$REPO/actions/workflows/$WF/dispatches -d "{\"ref\":\"main\",\"inputs\":{\"devices\":\"$DEV\"}}"
sleep 15; RID=0
for i in $(seq 1 60); do
 api "https://api.github.com/repos/$REPO/actions/workflows/$WF/runs?per_page=1" | python3 -c "import json,sys;r=json.load(sys.stdin)['workflow_runs'][0];print(r['id'],r['status'],r['conclusion'])" > /tmp/ar_run.txt
 grep -q completed /tmp/ar_run.txt && ! grep -q "^$PREV " /tmp/ar_run.txt && break; sleep 20; done
cat /tmp/ar_run.txt; RID=$(cut -d' ' -f1 /tmp/ar_run.txt)
AID=$(api https://api.github.com/repos/$REPO/actions/runs/$RID/artifacts | python3 -c "import json,sys;a=json.load(sys.stdin)['artifacts'];print(a[0]['id'] if a else '')")
[ -n "$AID" ] && { rm -rf /root/ardlaban/out; mkdir -p /root/ardlaban/out; api -L https://api.github.com/repos/$REPO/actions/artifacts/$AID/zip -o /root/ardlaban/out/a.zip && cd /root/ardlaban/out && unzip -qo a.zip -d devices && rm a.zip && ls devices | wc -l; } || echo "لا artifact"

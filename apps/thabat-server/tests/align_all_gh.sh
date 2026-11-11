#!/bin/bash
# align_all_gh.sh [limit]: يزامن ويشغّل thabat-align-all.yml (20 شريحة) وينتظر ثم يحمّل نتائج الشرائح إلى /tmp/align_out/. المستودع يعود خاصاً.
set -u
REPO=tooooot/wardyat-ios-build; T=$(tr -d '\n ' < /root/env/github_token.txt); R=/root/wardyat-ios-build; LIM="${1:-0}"; WF=thabat-align-all.yml
api() { curl -s -H "Authorization: Bearer $T" -H "Accept: application/vnd.github+json" "$@"; }
trap 'api -X PATCH https://api.github.com/repos/$REPO -d "{\"private\":true}" >/dev/null' EXIT
rsync -a --delete --exclude 'site/audio*' --exclude 'site/live' --exclude out /root/ayah-youm/{server,site,tests} $R/apps/thabat-server/
cd $R && git add -A apps/thabat-server .github/workflows/$WF && git commit -qm "ثبات: إعادة محاذاة التوقيتات

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" || true
api -X PATCH https://api.github.com/repos/$REPO -d '{"private":false}' >/dev/null; sleep 3
git push -q "https://x-access-token:$T@github.com/$REPO.git" main 2>&1 | sed "s/$T/…/g" | tail -2
PREV=$(api "https://api.github.com/repos/$REPO/actions/workflows/$WF/runs?per_page=1" | python3 -c "import json,sys;r=json.load(sys.stdin).get('workflow_runs',[]);print(r[0]['id'] if r else 0)")
sleep 5; api -X POST https://api.github.com/repos/$REPO/actions/workflows/$WF/dispatches -d "{\"ref\":\"main\",\"inputs\":{\"limit\":\"$LIM\"}}"
sleep 20
for i in $(seq 1 170); do
 api "https://api.github.com/repos/$REPO/actions/workflows/$WF/runs?per_page=1" | python3 -c "import json,sys;r=json.load(sys.stdin)['workflow_runs'][0];print(r['id'],r['status'],r['conclusion'])" > /tmp/aar.txt 2>/dev/null
 grep -q completed /tmp/aar.txt && ! grep -q "^$PREV " /tmp/aar.txt && break; sleep 30; done
cat /tmp/aar.txt; RID=$(cut -d' ' -f1 /tmp/aar.txt); rm -rf /tmp/align_out; mkdir -p /tmp/align_out
api "https://api.github.com/repos/$REPO/actions/runs/$RID/artifacts?per_page=100" | python3 -c "
import json,sys
for a in json.load(sys.stdin)['artifacts']: print(a['id'],a['name'])" | while read id name; do curl -sL -H "Authorization: Bearer $T" https://api.github.com/repos/$REPO/actions/artifacts/$id/zip -o /tmp/align_out/$name.zip; (cd /tmp/align_out && unzip -oq $name.zip && rm $name.zip); done
ls /tmp/align_out | wc -l

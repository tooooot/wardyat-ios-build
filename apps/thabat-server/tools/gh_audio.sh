#!/bin/bash
# يقصّ صوت المصحف كاملاً على GitHub (8 مهام متوازية) وينزّل النتائج إلى /tmp/audio_all/<مجموعة>/ (المستودع يعود خاصاً دائماً)
set -u
REPO=tooooot/wardyat-ios-build; T=$(tr -d '\n ' < /root/env/github_token.txt); R=/root/wardyat-ios-build
api() { curl -s -H "Authorization: Bearer $T" -H "Accept: application/vnd.github+json" "$@"; }
trap 'api -X PATCH https://api.github.com/repos/$REPO -d "{\"private\":true}" >/dev/null' EXIT
rsync -a --delete --exclude 'site/audio*' --exclude 'site/live' --exclude 'site/fonts' --exclude 'site/data/pages' --exclude out /root/ayah-youm/{server,site,tests,tools} $R/apps/thabat-server/
cd $R && git add -A apps/thabat-server .github/workflows && { git diff --cached --quiet || git commit -qm "ثبات: قص صوت المصحف كاملاً

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"; }
api -X PATCH https://api.github.com/repos/$REPO -d '{"private":false}' >/dev/null; sleep 3
git push -q "https://x-access-token:$T@github.com/$REPO.git" main 2>&1 | sed "s/$T/…/g" | tail -2
WF=thabat-audio-all.yml
PREV=$(api "https://api.github.com/repos/$REPO/actions/workflows/$WF/runs?per_page=1" | python3 -c "import json,sys;r=json.load(sys.stdin).get('workflow_runs',[]);print(r[0]['id'] if r else 0)")
sleep 4; api -X POST https://api.github.com/repos/$REPO/actions/workflows/$WF/dispatches -d "{\"ref\":\"main\",\"inputs\":{\"only\":\"${ONLY:-}\"}}"
sleep 15
for i in $(seq 1 200); do
 api "https://api.github.com/repos/$REPO/actions/workflows/$WF/runs?per_page=1" | python3 -c "import json,sys;r=json.load(sys.stdin)['workflow_runs'][0];print(r['id'],r['status'],r['conclusion'])" > /tmp/ar.txt
 grep -q completed /tmp/ar.txt && ! grep -q "^$PREV " /tmp/ar.txt && break; sleep 30; done
cat /tmp/ar.txt; RID=$(cut -d' ' -f1 /tmp/ar.txt)
[ -z "${ONLY:-}" ] && rm -rf /tmp/audio_all; mkdir -p /tmp/audio_all
api https://api.github.com/repos/$REPO/actions/runs/$RID/artifacts | python3 -c "
import json,sys
for a in json.load(sys.stdin)['artifacts']: print(a['id'],a['name'],a['size_in_bytes'])" > /tmp/ar_art.txt; cat /tmp/ar_art.txt
while read ID NAME SZ; do curl -sL -H "Authorization: Bearer $T" -o /tmp/audio_all/$NAME.zip "https://api.github.com/repos/$REPO/actions/artifacts/$ID/zip"; mkdir -p /tmp/audio_all/$NAME && python3 -c "import zipfile;zipfile.ZipFile('/tmp/audio_all/$NAME.zip').extractall('/tmp/audio_all/$NAME')"; rm -f /tmp/audio_all/$NAME.zip; done < /tmp/ar_art.txt
echo "RUN_ID=$RID DONE"; du -sh /tmp/audio_all

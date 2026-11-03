#!/bin/bash
# ينتظر آخر تشغيل لاختبارات لبن على GitHub ويطبع النتيجة
T=$(tr -d '\n ' < /root/env/github_token.txt)
for i in $(seq 1 60); do
  R=$(curl -s -H "Authorization: Bearer $T" "https://api.github.com/repos/tooooot/wardyat-ios-build/actions/workflows/ardlaban-tests.yml/runs?per_page=1")
  read -r ID ST CO < <(echo "$R" | python3 -c "import json,sys;r=json.load(sys.stdin)['workflow_runs'];print(r[0]['id'],r[0]['status'],r[0]['conclusion']) if r else print('0 none none')")
  [ "$ST" = completed ] && { echo "RUN=$ID RESULT=$CO"; exit 0; }; sleep 10
done; echo "RUN=$ID TIMEOUT $ST"

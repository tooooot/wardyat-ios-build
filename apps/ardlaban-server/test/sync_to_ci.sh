#!/bin/bash
# ينسخ الخادم والاختبارات إلى مستودع البناء ويدفعها فتعمل الاختبارات على GitHub.
set -e
CI=/root/wardyat-ios-build; A=/root/ardlaban
mkdir -p $CI/apps/ardlaban-server/{site,server,test}
cp $A/server/server.js $A/server/push.js $CI/apps/ardlaban-server/server/
cp $A/test/accept.test.js $A/test/account.test.js $CI/apps/ardlaban-server/test/
cp $A/site/{privacy,support,delete,login}.html $CI/apps/ardlaban-server/site/
cd $CI && git add apps/ardlaban-server .github/workflows/ardlaban-tests.yml
git -c user.name=Claude -c user.email=noreply@anthropic.com commit -q -m "ardlaban: server + acceptance tests

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" || { echo "لا تغيير"; exit 0; }
T=$(tr -d '\n ' < /root/env/github_token.txt); AUTH=$(printf 'x-access-token:%s' "$T" | base64 -w0)
git -c http.extraheader="Authorization: Basic $AUTH" push -q https://github.com/tooooot/wardyat-ios-build.git HEAD:main
echo pushed

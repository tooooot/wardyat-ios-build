#!/bin/bash
# يثبّت النسخة التجريبية القديمة ثم يحدّثها بالجديدة على المحاكي ويطبع النتيجة، ليتبيّن إن كان الملف المنشور قابلاً للتثبيت
cd "$RUNNER_TEMP" || cd /tmp
curl -sL -o old.apk "$OLD_URL"; curl -sL -o new.apk "$NEW_URL"
ls -l old.apk new.apk | sed 's/^/CP: /'
sha256sum old.apk new.apk | sed 's/^/CP: /'
adb install old.apk 2>&1 | sed 's/^/CP: old: /'
adb shell dumpsys package net.wardyat.dalleni.test | grep -E "versionCode|versionName" | sed 's/^/CP: after old: /'
adb install -r new.apk 2>&1 | sed 's/^/CP: update: /'
adb shell dumpsys package net.wardyat.dalleni.test | grep -E "versionCode|versionName" | sed 's/^/CP: after update: /'
adb shell am start -n net.wardyat.dalleni.test/net.wardyat.dalleni.MainActivity 2>&1 | sed 's/^/CP: start: /'
sleep 8
adb shell dumpsys activity activities | grep -m1 topResumedActivity | sed 's/^/CP: top: /'

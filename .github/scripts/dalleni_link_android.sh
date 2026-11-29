set -x
mkdir -p shots
adb install -r apps/dalleni-app/android/app/build/outputs/apk/debug/app-debug.apk
P=net.wardyat.dalleni
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
adb shell am start -n $P/.MainActivity; sleep 45; adb exec-out screencap -p > shots/1_home.png
adb logcat -d | grep -E 'DLLINK|Capacitor/Console|chromium' | tail -40 > shots/log_home.txt || true
adb shell am force-stop $P
adb logcat -c
# إقلاع بارد من رابط واتساب
adb shell am start -a android.intent.action.VIEW -d "https://moallem.wardyat.net/l/0123456789abcdef0123456789abcdef" $P; sleep 45; adb exec-out screencap -p > shots/2_link_cold.png
adb logcat -d | grep -E 'DLLINK|Capacitor/Console|localhost/\?|chromium|ActivityTaskManager: START' | tail -60 > shots/log_cold.txt || true
unzip -p apps/dalleni-app/android/app/build/outputs/apk/debug/app-debug.apk assets/capacitor.plugins.json > shots/plugins.json || true
adb shell input keyevent 4; sleep 4
# والتطبيق مفتوح، من زر «فتح في التطبيق»
adb shell am force-stop $P; adb shell am start -n $P/.MainActivity; sleep 30
adb shell am start -a android.intent.action.VIEW -d "dalleni://l/abcdef0123456789abcdef0123456789" $P; sleep 30; adb exec-out screencap -p > shots/3_link_warm.png
adb logcat -d -t 400 | grep -iE "capacitor|appUrlOpen|dalleni" | tail -60 > shots/logcat.txt || true

set -x
mkdir -p shots
adb install -r apps/dalleni-app/android/app/build/outputs/apk/debug/app-debug.apk
P=net.wardyat.dalleni
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
adb shell am start -n $P/.MainActivity; sleep 45; adb exec-out screencap -p > shots/1_home.png
adb shell am force-stop $P
# إقلاع بارد من رابط واتساب
adb shell am start -a android.intent.action.VIEW -d "https://moallem.wardyat.net/l/0123456789abcdef0123456789abcdef" $P; sleep 45; adb exec-out screencap -p > shots/2_link_cold.png
adb shell input keyevent 4; sleep 4
# والتطبيق مفتوح، من زر «فتح في التطبيق»
adb shell am force-stop $P; adb shell am start -n $P/.MainActivity; sleep 30
adb shell am start -a android.intent.action.VIEW -d "dalleni://l/abcdef0123456789abcdef0123456789" $P; sleep 30; adb exec-out screencap -p > shots/3_link_warm.png
adb logcat -d -t 400 | grep -iE "capacitor|appUrlOpen|dalleni" | tail -60 > shots/logcat.txt || true

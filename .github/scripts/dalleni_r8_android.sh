# يثبت نسخة الإصدار المصغّرة (R8) على المحاكي ويطبع النتيجة في السجل. لا ينشر شيئاً.
mkdir -p shots
APK=r8.apk
P=net.wardyat.dalleni
adb install -r $APK
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
adb logcat -c
adb shell am start -n $P/.MainActivity; sleep 45; adb exec-out screencap -p > shots/1_home.png
adb shell am force-stop $P
adb shell am start -a android.intent.action.VIEW -d "https://moallem.wardyat.net/l/0123456789abcdef0123456789abcdef" $P; sleep 40; adb exec-out screencap -p > shots/2_link.png
# شاشة التنبيه الكاملة (غير مصدّرة: تحتاج صلاحية الجذر على المحاكي)
adb root; sleep 5
adb shell am start -n $P/.AlertActivity --es title TEST --es body R8; sleep 6; adb exec-out screencap -p > shots/3_alert.png
adb logcat -d > full_log.txt
echo "=== PLUGINS ==="; grep -E 'Registering plugin' full_log.txt | sed 's/.*Registering plugin//' | sort -u
echo "=== CRASHES ==="; grep -E -A12 'FATAL EXCEPTION|ClassNotFoundException|NoSuchMethodError|NoClassDefFoundError|NoSuchFieldError' full_log.txt | grep -E -B3 -A10 'dalleni|capacitor|credentials|firebase|FATAL' | head -60
echo "crash_lines=$(grep -c -E 'FATAL EXCEPTION' full_log.txt)"
echo "=== CONSOLE ==="; grep -E 'Capacitor/Console' full_log.txt | tail -15
echo "pid=$(adb shell pidof $P)"
# لقطة مصغّرة تُطبع في السجل (مساحة المخرجات في الحساب قد تمتلئ)
pip install -q pillow 2>/dev/null
python3 -c "
from PIL import Image
ims=[Image.open(f'shots/{n}.png').convert('RGB').resize((360,800)) for n in ('1_home','2_link','3_alert')]
s=Image.new('RGB',(1100,800),'white')
for i,im in enumerate(ims): s.paste(im,(i*370,0))
s.save('sheet.jpg',quality=60)
"
echo SHEET_B64=$(base64 -w0 sheet.jpg)

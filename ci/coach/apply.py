#!/usr/bin/env python3
"""يضيف منبّه المدرّب (ملء الشاشة) إلى بناء نسخة «ثبات تجربه» فقط. يُشغَّل من apps/thabat-app. لا يدخل نسخة المتجر."""
import pathlib, shutil
here = pathlib.Path(__file__).parent
main = pathlib.Path('android/app/src/main'); java = main / 'java/net/wardyat/thabat'
for f in here.glob('*.java'): shutil.copy(f, java / f.name)
def edit(p, a, b):
    s = p.read_text(encoding='utf-8'); assert s.count(a) == 1, (p, a); p.write_text(s.replace(a, b), encoding='utf-8')
assets = main / 'assets/coach'; assets.mkdir(parents=True, exist_ok=True)
for f in (here / 'assets').iterdir(): shutil.copy(f, assets / f.name)
edit(java / 'MainActivity.java', 'super.onCreate(savedInstanceState);', 'registerPlugin(CoachAlarmPlugin.class);\n        super.onCreate(savedInstanceState);')
m = main / 'AndroidManifest.xml'
edit(m, '</application>', '''    <activity android:name="net.wardyat.thabat.AlarmActivity" android:exported="false" android:launchMode="singleInstance" android:taskAffinity="" android:excludeFromRecents="true" android:showWhenLocked="true" android:turnScreenOn="true" android:enableOnBackInvokedCallback="false" android:screenOrientation="portrait" android:theme="@android:style/Theme.DeviceDefault.NoActionBar"/>
        <service android:name="net.wardyat.thabat.AlarmService" android:exported="false" android:foregroundServiceType="mediaPlayback"/>
        <receiver android:name="net.wardyat.thabat.AlarmReceiver" android:exported="false">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED"/>
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED"/>
            </intent-filter>
        </receiver>
    </application>''')
perms = ['SYSTEM_ALERT_WINDOW', 'USE_FULL_SCREEN_INTENT', 'USE_EXACT_ALARM', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_MEDIA_PLAYBACK', 'VIBRATE', 'RECEIVE_BOOT_COMPLETED', 'ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS']
edit(m, '</manifest>', ''.join(f'    <uses-permission android:name="android.permission.{p}"/>\n' for p in perms) + '</manifest>')
print('coach alarm added')

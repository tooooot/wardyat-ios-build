#!/usr/bin/env python3
"""macOS runner، بعد `npx cap add ios` داخل apps/laban-app: أيقونة وInfo.plist وصلاحيات (دخول Apple، روابط عميقة)."""
import plistlib, sys
from pathlib import Path
from PIL import Image
d = Path(sys.argv[1]); app = d / 'ios/App/App'
Image.open(d / 'icon-512.png').convert('RGB').resize((1024, 1024), Image.LANCZOS).save(app / 'Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png')
src = Image.open(d / 'icon-512.png').convert('RGB'); bg = src.getpixel((2, 2))
for f in (app / 'Assets.xcassets/Splash.imageset').glob('*.png'):
    c = Image.new('RGB', (2732, 2732), bg); c.paste(src.resize((900, 900)), (916, 916)); c.save(f)
p = app / 'Info.plist'; info = plistlib.load(open(p, 'rb'))
info.update({
    'CFBundleDisplayName': 'عروض', 'CFBundleDevelopmentRegion': 'ar', 'CFBundleLocalizations': ['ar', 'en'],
    # دخول Google على iOS: مخطط الرابط المعكوس لمعرّف OAuth الخاص بالحزمة
    'CFBundleURLTypes': [{'CFBundleURLSchemes': ['com.googleusercontent.apps.37245051104-d75iq16ke53pniuoqgcmi1s4gan38eio']}],
    'ITSAppUsesNonExemptEncryption': False, 'UISupportedInterfaceOrientations': ['UIInterfaceOrientationPortrait'], 'UIRequiresFullScreen': True,
    'NSLocationWhenInUseUsageDescription': 'لترتيب العروض بالأقرب إليك. يُحسب موقعك على جوالك ولا يُرسل إلى أي خادم.',
    'NSLocationAlwaysAndWhenInUseUsageDescription': 'لترتيب العروض بالأقرب إليك أثناء استخدام التطبيق فقط. يُحسب موقعك على جوالك ولا يُرسل إلى أي خادم.',
})
plistlib.dump(info, open(p, 'wb'))
plistlib.dump({'com.apple.developer.associated-domains': ['applinks:offers.wardyat.net'], 'com.apple.developer.applesignin': ['Default']}, open(app / 'App.entitlements', 'wb'))
pbx = d / 'ios/App/App.xcodeproj/project.pbxproj'; s = pbx.read_text()
s = s.replace('TARGETED_DEVICE_FAMILY = "1,2";', 'TARGETED_DEVICE_FAMILY = 1;')
if 'CODE_SIGN_ENTITLEMENTS' not in s:
    s = s.replace('PRODUCT_BUNDLE_IDENTIFIER = net.wardyat.offers;', 'CODE_SIGN_ENTITLEMENTS = App/App.entitlements;\n\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = net.wardyat.offers;')
pbx.write_text(s)
print('prepared', [l.strip() for l in s.splitlines() if 'CODE_SIGN_ENTITLEMENTS' in l][:2])

#!/usr/bin/env python3
"""يُشغَّل على مشغّل macOS بعد `npx cap add ios` داخل apps/thabat-app: أيقونة، Info.plist، صلاحيات الميكروفون والتعرّف، المخطط ayahyoum، والروابط العميقة (Associated Domains)."""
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
    'CFBundleDisplayName': 'ثبات', 'CFBundleDevelopmentRegion': 'ar', 'CFBundleLocalizations': ['ar', 'en'],
    'ITSAppUsesNonExemptEncryption': False, 'UISupportedInterfaceOrientations': ['UIInterfaceOrientationPortrait'],
    'UISupportedInterfaceOrientations~ipad': ['UIInterfaceOrientationPortrait', 'UIInterfaceOrientationPortraitUpsideDown', 'UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight'],   # آيباد: كل الاتجاهات وملء الشاشة بلا حواف سوداء

    'NSMicrophoneUsageDescription': 'يستخدم التطبيق الميكروفون أثناء التسميع فقط لسماع تلاوة الطفل، ولا يُسجَّل الصوت ولا يُحفظ.',
    'NSSpeechRecognitionUsageDescription': 'يحوّل التطبيق تلاوة الطفل إلى نص ليقارنها بالآية أثناء التسميع.',
    'CFBundleURLTypes': [{'CFBundleURLName': 'net.wardyat.thabat', 'CFBundleURLSchemes': ['thabat']}],
})
plistlib.dump(info, open(p, 'wb'))
plistlib.dump({'com.apple.developer.associated-domains': ['applinks:thabat.wardyat.net', 'applinks:ayah.wardyat.net']}, open(app / 'App.entitlements', 'wb'))
pbx = d / 'ios/App/App.xcodeproj/project.pbxproj'; s = pbx.read_text()
s = s.replace('TARGETED_DEVICE_FAMILY = 1;', 'TARGETED_DEVICE_FAMILY = "1,2";')   # آيفون وآيباد (كان آيفون فقط فيظهر على الآيباد بحواف سوداء)
if 'CODE_SIGN_ENTITLEMENTS' not in s:
    s = s.replace('PRODUCT_BUNDLE_IDENTIFIER = net.wardyat.thabat;', 'CODE_SIGN_ENTITLEMENTS = App/App.entitlements;\n\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = net.wardyat.thabat;')
pbx.write_text(s)
print('prepared', [l.strip() for l in s.splitlines() if 'CODE_SIGN_ENTITLEMENTS' in l][:2])

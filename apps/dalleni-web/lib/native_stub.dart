/// خارج الغلاف الأصلي (اختبارات/متصفح): لا إشعارات جوال ولا تتبع خلفي.
Future<bool> nativeInitPush(void Function(String token) onToken, void Function(String json) onTap) async => false;
Future<bool> nativeStartTracking(String url, String token) async => false;
Future<void> nativeStopTracking() async {}
Future<String> nativeDiag() async => 'no-native';
void nativeDiagNote(String k, String m) {}
Future<bool> nativeNotify(String title, String body) async => false;
String lastPickNote = '';
Future<Map<String, String>?> nativePickContact() async => null;
Future<Map<String, String>?> nativeAppleSignIn(String nonce) async => null;
Future<Map<String, String>?> nativeGoogleSignIn(String clientId, String nonce) async => null;
Future<bool> nativeCanSheet() async => false;
Future<Map<String, String>?> nativeAppInfo() async => null;
Future<String> nativeScreenRecStart() async => 'unavailable';
Future<bool> nativeScreenRecStop(String url, String token) async => false;
Future<bool> nativeShareFile(String asset, String text, String phone) async => false;
Future<bool?> nativeWebAuth(String url) async => null;

/// رقم الأيقونة (في المتصفح/التطبيق المثبّت فقط)
void nativeSetBadge(int n) {}
Future<String> nativeInstallReferrer() async => '';
Future<Map<String, String>> nativeDeviceFp() async => {};
Future<String> nativeFullScreen(bool open) async => '';

/// رابط دعوة وصل والتطبيق يعمل (لا إعادة تحميل): غير موجود خارج الغلاف
void nativeOnLink(void Function(String path) cb) {}

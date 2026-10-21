import 'dart:js_interop';
import 'dart:js_interop_unsafe';

/// داخل غلاف Capacitor (WebView التطبيق)؟ هناك نفتح تسجيل الدخول بالتنقل في النافذة نفسها
/// فيحوّله Capacitor إلى متصفح النظام (نطاق خارجي) ويبقى التطبيق مفتوحاً يستطلع النتيجة.
bool get inCapacitor => globalContext.has('Capacitor');

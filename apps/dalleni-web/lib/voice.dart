// التسجيل الصوتي وتشغيله. قابل للاستبدال في الاختبارات.
import 'voice_stub.dart' if (dart.library.js_interop) 'voice_web.dart' as v;

class Voice {
  /// يبدأ التسجيل. false = لا ميكروفون أو رُفض الإذن
  static Future<bool> Function() start = v.voiceStart;
  /// يوقف ويعيد {data: رابط data, sec} أو null
  static Future<Map<String, dynamic>?> Function() stop = v.voiceStop;
  static Future<void> Function() cancel = v.voiceCancel;
  /// يشغّل ملفاً (بايتاته ونوعه)، و[done] عند انتهائه
  static Future<bool> Function(List<int> bytes, String type, void Function() done) play = v.voicePlay;
  static void Function() halt = v.voiceHalt;
}

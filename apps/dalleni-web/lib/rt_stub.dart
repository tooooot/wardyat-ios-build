/// نقل الدفع على غير الويب (الاختبارات/المنصات الأصلية مستقبلاً): لا يفعل شيئاً.
abstract class RtHandle {
  void close();
}

class _NoHandle implements RtHandle {
  @override
  void close() {}
}

RtHandle rtOpen(String url, void Function(String type, String data) onEvent, void Function() onOpen, void Function() onError) => _NoHandle();
Future<void> rtBeep() async {}
void rtVibrate() {}
void rtWakeLock(bool on) {}

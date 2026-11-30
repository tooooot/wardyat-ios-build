/// خارج الغلاف (اختبارات): لا ميكروفون.
Future<bool> voiceStart() async => false;
Future<Map<String, dynamic>?> voiceStop() async => null;
Future<void> voiceCancel() async {}
Future<bool> voicePlay(List<int> bytes, String type, void Function() done) async => false;
void voiceHalt() {}

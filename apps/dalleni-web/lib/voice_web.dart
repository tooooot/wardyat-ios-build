import 'dart:async';
import 'dart:js_interop';
import 'dart:typed_data';
import 'package:web/web.dart' as web;

web.MediaRecorder? _rec;
web.MediaStream? _stream;
final _chunks = <web.Blob>[];
DateTime? _t0;
web.HTMLAudioElement? _player;
String? _url;

void _release() {
  for (final t in _stream?.getTracks().toDart ?? <web.MediaStreamTrack>[]) {
    t.stop();
  }
  _stream = null;
  _rec = null;
}

Future<bool> voiceStart() async {
  try {
    voiceHalt();
    final s = await web.window.navigator.mediaDevices.getUserMedia(web.MediaStreamConstraints(audio: true.toJS)).toDart;
    _stream = s;
    // mp4 يشتغل على الآيفون والأندرويد معاً، و webm احتياطي
    final mime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].firstWhere((m) => web.MediaRecorder.isTypeSupported(m), orElse: () => '');
    final r = mime.isEmpty ? web.MediaRecorder(s) : web.MediaRecorder(s, web.MediaRecorderOptions(mimeType: mime, audioBitsPerSecond: 32000));
    _chunks.clear();
    r.ondataavailable = ((web.BlobEvent e) => _chunks.add(e.data)).toJS;
    r.start();
    _rec = r;
    _t0 = DateTime.now();
    return true;
  } catch (_) {
    _release();
    return false;
  }
}

Future<Map<String, dynamic>?> voiceStop() async {
  final r = _rec;
  if (r == null) return null;
  try {
    final done = Completer<void>();
    r.onstop = ((web.Event _) => done.complete()).toJS;
    r.stop();
    await done.future.timeout(const Duration(seconds: 5));
    final sec = DateTime.now().difference(_t0!).inSeconds;
    final blob = web.Blob(<JSAny>[..._chunks].toJS, web.BlobPropertyBag(type: r.mimeType));
    final read = Completer<void>();
    final reader = web.FileReader();
    reader.onloadend = ((web.Event _) => read.complete()).toJS;
    reader.readAsDataURL(blob);
    await read.future.timeout(const Duration(seconds: 10));
    final data = (reader.result as JSString).toDart;
    return {'data': data, 'sec': sec < 1 ? 1 : sec};
  } catch (_) {
    return null;
  } finally {
    _release();
  }
}

Future<void> voiceCancel() async {
  try {
    _rec?.stop();
  } catch (_) {}
  _release();
}

void voiceHalt() {
  _player?.pause();
  _player = null;
  if (_url != null) web.URL.revokeObjectURL(_url!);
  _url = null;
}

Future<bool> voicePlay(List<int> bytes, String type, void Function() done) async {
  try {
    voiceHalt();
    final blob = web.Blob(<JSAny>[Uint8List.fromList(bytes).toJS].toJS, web.BlobPropertyBag(type: type));
    final url = web.URL.createObjectURL(blob);
    final a = web.HTMLAudioElement()..src = url;
    a.onended = ((web.Event _) => done()).toJS;
    _player = a;
    _url = url;
    await a.play().toDart;
    return true;
  } catch (_) {
    return false;
  }
}

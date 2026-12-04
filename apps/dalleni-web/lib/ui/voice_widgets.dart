import 'dart:async';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import '../main.dart' show navy;
import '../voice.dart';
import 'net/common.dart';

/// رسالة صوتية: تشغيل وإيقاف
class VoiceBubble extends StatefulWidget {
  const VoiceBubble({super.key, required this.path, this.sec});
  final String path;
  final int? sec;
  @override
  State<VoiceBubble> createState() => _VoiceBubbleState();
}

class _VoiceBubbleState extends State<VoiceBubble> {
  bool _on = false, _busy = false;

  Future<void> _toggle() async {
    if (_on) {
      Voice.halt();
      setState(() => _on = false);
      return;
    }
    setState(() => _busy = true);
    try {
      final r = await Api.client.get(Uri.parse('${Api.base}${widget.path}'), headers: Api.authHeaders).timeout(const Duration(seconds: 30));
      final ok = r.statusCode == 200 && await Voice.play(r.bodyBytes, r.headers['content-type'] ?? 'audio/mp4', () { if (mounted) setState(() => _on = false); });
      if (!mounted) return;
      setState(() => _on = ok);
      if (!ok) toast(context, 'تعذّر تشغيل التسجيل');
    } catch (_) {
      if (mounted) toast(context, 'تعذّر تشغيل التسجيل');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void dispose() {
    if (_on) Voice.halt();
    super.dispose();
  }

  String get _len {
    final s = widget.sec ?? 0;
    return '${s ~/ 60}:${(s % 60).toString().padLeft(2, '0')}';
  }

  @override
  Widget build(BuildContext context) => InkWell(
        onTap: _busy ? null : _toggle,
        child: Container(
          margin: const EdgeInsets.symmetric(vertical: 3),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20)),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            Icon(_on ? Icons.stop_circle : Icons.play_circle_fill, color: navy, size: 30),
            const SizedBox(width: 8),
            const Icon(Icons.graphic_eq, color: navy),
            const SizedBox(width: 8),
            Text(_len, style: const TextStyle(color: navy, fontWeight: FontWeight.w800)),
          ]),
        ),
      );
}

/// زر الميكروفون: ضغطة تبدأ، وضغطة تنهي وتسلّم التسجيل
class MicButton extends StatefulWidget {
  const MicButton({super.key, required this.onDone, this.label});
  final void Function(String data, int sec) onDone;
  /// مع نص: زر عريض (تقرير الفني)
  final String? label;
  @override
  State<MicButton> createState() => _MicButtonState();
}

class _MicButtonState extends State<MicButton> {
  bool _on = false;
  Timer? _tick;
  int _sec = 0;
  static const _max = 120;

  Future<void> _toggle() async {
    if (_on) return _finish();
    final ok = await Voice.start();
    if (!mounted) return;
    if (!ok) return toast(context, 'اسمح للتطبيق باستعمال الميكروفون');
    setState(() { _on = true; _sec = 0; });
    _tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      setState(() => _sec++);
      if (_sec >= _max) _finish();
    });
  }

  Future<void> _finish() async {
    _tick?.cancel();
    setState(() => _on = false);
    final r = await Voice.stop();
    if (r != null && mounted) widget.onDone('${r['data']}', r['sec'] as int);
  }

  @override
  void dispose() {
    _tick?.cancel();
    if (_on) Voice.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final color = _on ? guideRed : navy;
    if (widget.label != null) {
      return OutlinedButton.icon(key: const Key('mic'), onPressed: _toggle, icon: Icon(_on ? Icons.stop : Icons.mic, color: color), label: Text(_on ? 'أوقف التسجيل ($_sec ث)' : widget.label!, style: TextStyle(color: color)));
    }
    return IconButton(key: const Key('mic'), tooltip: _on ? 'أوقف وأرسل' : 'سجّل صوتاً', onPressed: _toggle, icon: Icon(_on ? Icons.stop_circle : Icons.mic, color: color, size: 28));
  }
}

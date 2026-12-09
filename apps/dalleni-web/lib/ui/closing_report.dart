// تقرير الفني قبل إنهاء العمل: يتكلم بدل أن يكتب، وصورة بعد العمل مطلوبة.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:image_picker/image_picker.dart';
import '../api.dart';
import '../main.dart' show navy;
import 'case_screen.dart' show pickPhoto;
import 'location.dart';
import 'net/common.dart';
import 'voice_widgets.dart';

const _faults = ['تسريب', 'قطعة تالفة', 'تنظيف وصيانة', 'خلل كهربائي', 'غير ذلك'];
const _results = [('done', 'تم الإصلاح'), ('half', 'نصف الحل'), ('not', 'لم يُحل')];

class ClosingReportScreen extends StatefulWidget {
  const ClosingReportScreen({super.key, required this.requestId, this.finishing = true});
  final String requestId;
  /// يُرسل قبل «أنجزت»، لا بعد انتهاء الطلب
  final bool finishing;
  @override
  State<ClosingReportScreen> createState() => _ClosingState();
}

class _ClosingState extends State<ClosingReportScreen> {
  String _fault = '', _result = '';
  String? _photo, _voice;
  int _sec = 0;
  bool _busy = false;
  final _text = TextEditingController();

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _snap() async {
    try {
      final p = await pickPhoto(ImageSource.camera);
      if (p != null && mounted) setState(() => _photo = p);
    } catch (_) {
      if (mounted) toast(context, 'تعذّر فتح الكاميرا');
    }
  }

  String? get _missing => _photo == null
      ? 'صوّر بعد العمل'
      : _voice == null && _text.text.trim().isEmpty
          ? 'قل ماذا فعلت: سجّل أو اكتب'
          : _result.isEmpty
              ? 'اختر النتيجة'
              : null;

  Future<void> _send() async {
    final miss = _missing;
    if (miss != null) return toast(context, miss);
    setState(() => _busy = true);
    // ختم الدليل: موقع الفني وقت التقرير (اختياري، لا ينتظر أكثر من 3 ثوانٍ)
    final loc = await currentLocation().timeout(const Duration(seconds: 3), onTimeout: () => null).catchError((_) => null);
    final j = await call(context, () => Api.post('/api/worker/requests/${widget.requestId}/closing', {if (loc != null) 'lat': loc.latitude, if (loc != null) 'lng': loc.longitude, 'fault': _fault, 'text': _text.text.trim(), 'voice': ?_voice, if (_voice != null) 'sec': _sec, 'photo': _photo, 'result': _result}));
    if (!mounted) return;
    if (j == null) return setState(() => _busy = false);
    Navigator.pop(context, true);
  }

  Widget _title(String t) => Padding(padding: const EdgeInsets.only(top: 16, bottom: 6), child: Text(t, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: navy)));

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(widget.finishing ? 'قبل أن تنهي العمل' : 'تقرير الزيارة')),
        body: ListView(padding: const EdgeInsets.all(16), children: [
          _title('ماذا كان العطل؟'),
          Wrap(spacing: 8, runSpacing: 6, children: [for (final f in _faults) ChoiceChip(label: Text(f), selected: _fault == f, onSelected: (_) => setState(() => _fault = f))]),
          _title('ماذا فعلت؟'),
          MicButton(label: _voice == null ? 'اضغط وتكلم' : 'سُجّل $_sec ث ✓ أعد التسجيل', onDone: (d, s) => setState(() { _voice = d; _sec = s; })),
          const SizedBox(height: 8),
          TextField(key: const Key('closing_text'), controller: _text, minLines: 1, maxLines: 4, decoration: InputDecoration(hintText: tr('أو اكتب'), border: OutlineInputBorder())),
          _title('صورة بعد العمل (مطلوبة)'),
          OutlinedButton.icon(key: const Key('closing_photo'), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(64)), onPressed: _snap, icon: Icon(_photo == null ? Icons.photo_camera_outlined : Icons.check_circle, color: navy), label: Text(_photo == null ? 'صوّر' : 'صُوّرت ✓ أعد التصوير')),
          _title('النتيجة'),
          Wrap(spacing: 8, children: [for (final r in _results) ChoiceChip(key: Key('res_${r.$1}'), label: Text(r.$2), selected: _result == r.$1, onSelected: (_) => setState(() => _result = r.$1))]),
          const SizedBox(height: 18),
          FilledButton(key: const Key('closing_send'), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54)), onPressed: _busy ? null : _send, child: Text(widget.finishing ? 'أرسل التقرير وأنجزت' : 'أرسل التقرير')),
          if (_result == 'half' || _result == 'not') const Padding(padding: EdgeInsets.only(top: 8), child: Text('يبقى الملف مفتوحاً ويصل المحلَّ تنبيه.', style: TextStyle(color: muted))),
        ]),
      );
}

/// يعيد true إن أُرسل التقرير
Future<bool> askClosingReport(BuildContext c, String requestId, {bool finishing = true}) async =>
    await Navigator.of(c).push<bool>(MaterialPageRoute(builder: (_) => ClosingReportScreen(requestId: requestId, finishing: finishing))) == true;

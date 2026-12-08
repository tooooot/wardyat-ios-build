import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:flutter/services.dart';
import '../api.dart';
import 'ext.dart';

/// المواد الإعلانية: رسائل واتساب جاهزة، نصوص تيك توك بمشاهدها، وقطع الصور (تظهر متى رُفعت في مصنع الصور)
class AdsAdminScreen extends StatefulWidget {
  const AdsAdminScreen({super.key});

  @override
  State<AdsAdminScreen> createState() => _AdsAdminScreenState();
}

class _AdsAdminScreenState extends State<AdsAdminScreen> {
  Map<String, dynamic>? data;
  String? err;

  @override
  void initState() {
    super.initState();
    data = Api.peek('/api/admin/ads');
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/ads');
      if (mounted) setState(() { data = j; err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  void _copy(String text, [String what = 'النص']) {
    Clipboard.setData(ClipboardData(text: text));
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('نُسخ $what')));
  }

  Widget _h(String t, String sub) => Padding(
        padding: const EdgeInsets.fromLTRB(4, 16, 4, 6),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(t, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 17)),
          Text(sub, style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
        ]),
      );

  /// زرّان مستطيلان بعرض البطاقة جنباً إلى جنب
  Widget _two(Widget a, Widget b) => Row(children: [Expanded(child: a), const SizedBox(width: 10), Expanded(child: b)]);

  ButtonStyle get _small => FilledButton.styleFrom(minimumSize: const Size.fromHeight(46));
  ButtonStyle get _smallOut => OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(46));

  Widget _wa(Map<String, dynamic> w) => Card(
        key: Key('ad_${w['id']}'),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [Expanded(child: Text('${w['title']}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))), Chip(label: Text('${w['audience']}', style: const TextStyle(fontSize: 13)), visualDensity: VisualDensity.compact)]),
            const SizedBox(height: 6),
            Container(width: double.infinity, padding: const EdgeInsets.all(10), decoration: BoxDecoration(color: const Color(0xFFE7F5EC), borderRadius: BorderRadius.circular(14)), child: SelectableText('${w['text']}', style: const TextStyle(height: 1.6))),
            const SizedBox(height: 10),
            _two(
              FilledButton.icon(key: Key('copy_${w['id']}'), style: _small, onPressed: () => _copy('${w['text']}', 'الرسالة'), icon: const Icon(Icons.copy), label: const Text('انسخ')),
              OutlinedButton.icon(key: Key('send_${w['id']}'), style: _smallOut, onPressed: () => openExternal('https://wa.me/?text=${Uri.encodeComponent('${w['text']}')}'), icon: const Icon(Icons.send), label: const Text('واتساب')),
            ),
          ]),
        ),
      );

  String _ttFull(Map<String, dynamic> t) {
    final sc = (t['scenes'] as List).cast<Map<String, dynamic>>();
    return '${t['title']} (${t['seconds']} ثانية)\nالخطاف: ${t['hook']}\n\nالمشاهد:\n${[for (var i = 0; i < sc.length; i++) '${i + 1}) المرئي: ${sc[i]['visual']}\n   الصوت: ${sc[i]['voice']}'].join('\n')}\n\nالدعوة: ${t['cta']}\nالوصف: ${t['caption']}\n${t['hashtags']}';
  }

  Widget _tt(Map<String, dynamic> t) {
    final sc = (t['scenes'] as List).cast<Map<String, dynamic>>();
    return Card(
      key: Key('ad_${t['id']}'),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [Expanded(child: Text('${t['title']}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))), Text('${t['seconds']} ث', style: const TextStyle(color: Color(0xFF454E66)))]),
          const SizedBox(height: 4),
          Text('الخطاف: ${t['hook']}', style: const TextStyle(fontWeight: FontWeight.w700, color: Color(0xFF233D7B))),
          const SizedBox(height: 6),
          for (var i = 0; i < sc.length; i++)
            Padding(padding: const EdgeInsets.symmetric(vertical: 3), child: Text.rich(TextSpan(children: [
              TextSpan(text: '${i + 1}) ', style: const TextStyle(fontWeight: FontWeight.w900)),
              TextSpan(text: 'مرئي: ${sc[i]['visual']}\n', style: const TextStyle(color: Color(0xFF454E66))),
              TextSpan(text: '     صوت: ${sc[i]['voice']}', style: const TextStyle(fontWeight: FontWeight.w600)),
            ]), style: const TextStyle(height: 1.5))),
          const SizedBox(height: 4),
          Text('الدعوة: ${t['cta']}'),
          const SizedBox(height: 10),
          _two(
            FilledButton.icon(key: Key('copy_${t['id']}'), style: _small, onPressed: () => _copy(_ttFull(t), 'النص كاملاً'), icon: const Icon(Icons.copy), label: const Text('انسخ النص')),
            OutlinedButton.icon(key: Key('copycap_${t['id']}'), style: _smallOut, onPressed: () => _copy('${t['caption']}\n${t['hashtags']}', 'الوصف'), icon: const Icon(Icons.tag), label: const Text('الوصف')),
          ),
        ]),
      ),
    );
  }

  Widget _img(Map<String, dynamic> i) {
    final ready = i['ready'] == true;
    return Card(
      key: Key('ad_${i['file']}'),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [Expanded(child: Text('${i['title']}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))), Chip(label: Text('${i['aspect']}', style: const TextStyle(fontSize: 13)), visualDensity: VisualDensity.compact)]),
          Text('${i['use']}', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
          const SizedBox(height: 8),
          if (ready)
            ClipRRect(borderRadius: BorderRadius.circular(14), child: Image.network('${i['url']}', height: 240, fit: BoxFit.contain, errorBuilder: (_, __, ___) => const SizedBox(height: 80, child: Center(child: Text('تعذّر عرض الصورة')))))
          else
            Container(key: Key('pending_${i['file']}'), height: 90, alignment: Alignment.center, decoration: BoxDecoration(color: const Color(0xFFF1F3F8), borderRadius: BorderRadius.circular(14), border: Border.all(color: Colors.black12)), child: const Text('لم تُرفع بعد: ولّدها من مصنع الصور وارفعها', style: TextStyle(color: Color(0xFF454E66)))),
          const SizedBox(height: 8),
          Text('العنوان فوق الصورة: ${i['headline']}', style: const TextStyle(fontWeight: FontWeight.w700)),
          Text('${i['sub']}', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
          const SizedBox(height: 10),
          _two(
            FilledButton.icon(key: Key('copyhead_${i['file']}'), style: _small, onPressed: () => _copy('${i['headline']}\n${i['sub']}', 'العنوان'), icon: const Icon(Icons.copy), label: const Text('انسخ العنوان')),
            ready
                ? OutlinedButton.icon(key: Key('open_${i['file']}'), style: _smallOut, onPressed: () => openExternal('${i['url']}'), icon: const Icon(Icons.open_in_new), label: const Text('افتح الصورة'))
                : OutlinedButton.icon(key: Key('factory_${i['file']}'), style: _smallOut, onPressed: () => openExternal('${data!['factory']}?g=${Uri.encodeComponent('معلم')}'), icon: const Icon(Icons.brush_outlined), label: const Text('مصنع الصور')),
          ),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final d = data;
    return Scaffold(
      appBar: AppBar(title: const Text('المواد الإعلانية'), actions: [IconButton(onPressed: load, icon: const Icon(Icons.refresh))]),
      body: d == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : ListView(padding: const EdgeInsets.fromLTRB(12, 4, 12, 24), children: [
              _h('رسائل واتساب', 'انسخ الرسالة أو أرسلها مباشرة إلى جهة اتصال أو مجموعة'),
              for (final w in (d['whatsapp'] as List).cast<Map<String, dynamic>>()) _wa(w),
              _h('نصوص تيك توك', 'الخطاف ثم المشاهد بالمرئي والصوت، ثم الدعوة والوصف'),
              for (final t in (d['tiktok'] as List).cast<Map<String, dynamic>>()) _tt(t),
              _h('صور الإعلانات', 'تُولَّد في جيمناي من بطاقات مصنع الصور (مجموعة معلم: المواد الإعلانية) وتظهر هنا بعد رفعها'),
              for (final i in (d['images'] as List).cast<Map<String, dynamic>>()) _img(i),
            ]),
    );
  }
}

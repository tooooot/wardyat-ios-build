import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:flutter/services.dart';
import '../api.dart';
import 'ext.dart';
import 'hub.dart';

/// فيديوهات التسويق وأوصافها: كل فيديو بأوصاف منصاته (تيك توك، إنستغرام، إكس) ينسخها المسوّق وينشر بيده ثم يعلّم «تم النشر».
/// الخطة نفسها (الأيام والبداية والمدينة) تُدار من لوحة الويب؛ هنا العرض والنسخ والتحميل والتعليم.
class PostsAdminScreen extends StatefulWidget {
  const PostsAdminScreen({super.key});

  @override
  State<PostsAdminScreen> createState() => _PostsAdminScreenState();
}

class _PostsAdminScreenState extends State<PostsAdminScreen> {
  Map<String, dynamic>? data;
  String? err;

  @override
  void initState() {
    super.initState();
    data = Api.peek('/api/admin/marketing');
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/marketing');
      if (mounted) setState(() { data = j; err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _done(Map<String, dynamic> it) async {
    try {
      await Api.post('/api/admin/marketing/done', {'key': it['key'], if (it['done'] == true) 'undo': true});
      await load();
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  void _copy(String text, String what) {
    Clipboard.setData(ClipboardData(text: text));
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('نُسخ $what')));
  }

  @override
  Widget build(BuildContext context) {
    final d = data;
    final items = ((d?['items'] ?? []) as List).cast<Map<String, dynamic>>().where((i) => i['video'] == true).toList();
    final files = <String>[]; for (final i in items) { if (!files.contains(i['file'])) files.add('${i['file']}'); }
    return Scaffold(
      appBar: hubBar(context, AppBar(title: const Text('الفيديوهات والمنشورات'))),
      body: d == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(key: const Key('posts_list'), padding: const EdgeInsets.all(12), children: [
                Card(color: const Color(0xFFFFF6D6), child: Padding(padding: const EdgeInsets.all(12), child: Text(
                  d['started'] == true ? 'اليوم ${d['day']} من ${d['total']} · ${d['pending']} منشور ينتظر نشرك${(d['late'] ?? 0) > 0 ? ' (متأخر)' : ''}' : 'لم تبدأ الخطة بعد (يبدؤها المدير). هذه الفيديوهات جاهزة للاطلاع.',
                  style: const TextStyle(fontWeight: FontWeight.w800)))),
                const Padding(padding: EdgeInsets.fromLTRB(4, 10, 4, 4), child: Text('حمّل الفيديو على جوالك، وانسخ وصف كل منصة، وانشر بيدك ثم اضغط «تم النشر».', style: TextStyle(fontSize: 13, color: Color(0xFF454E66)))),
                for (final f in files) _video(items.where((i) => i['file'] == f).toList()),
              ]),
            ),
    );
  }

  Widget _video(List<Map<String, dynamic>> its) {
    final first = its.first; final ready = first['ready'] == true;
    final due = its.any((i) => i['due'] == true);
    return Card(
      key: Key('post_${first['file']}'),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            Expanded(child: Text('يوم ${first['day']} · ${first['kind']}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
            if (due) const Chip(label: Text('اليوم', style: TextStyle(fontSize: 13)), visualDensity: VisualDensity.compact),
          ]),
          const SizedBox(height: 6),
          if (!ready) const Text('لم يُرفع الفيديو بعد', style: TextStyle(color: Color(0xFF454E66)))
          else FilledButton.icon(key: Key('play_${first['file']}'), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)), onPressed: () => openExternal('${first['media']}'), icon: const Icon(Icons.play_circle_outline), label: const Text('شاهد الفيديو وحمّله')),
          const SizedBox(height: 8),
          for (final it in its) ...[
            Padding(padding: const EdgeInsets.only(top: 6), child: Row(children: [
              Expanded(child: OutlinedButton.icon(key: Key('cp_${it['key']}'), onPressed: ready ? () => _copy('${it['text']}', 'وصف ${it['platformName']}') : null, icon: const Icon(Icons.copy, size: 18), label: Text('وصف ${it['platformName']}'))),
              const SizedBox(width: 8),
              if (it['due'] == true || it['done'] == true)
                FilledButton(key: Key('done_${it['key']}'), style: FilledButton.styleFrom(minimumSize: const Size(96, 44), backgroundColor: it['done'] == true ? Colors.green.shade700 : null), onPressed: () => _done(it), child: Text(it['done'] == true ? '✓ نُشر' : 'تم النشر')),
            ])),
            if (it['done'] == true && it['doneBy'] != null) Padding(padding: const EdgeInsets.only(top: 2, right: 4), child: Text('نشره ${it['doneBy']}', style: const TextStyle(fontSize: 12, color: Color(0xFF454E66)))),
          ],
          if (its.any((i) => i['needsCity'] == true)) const Padding(padding: EdgeInsets.only(top: 6), child: Text('اطلب من المدير كتابة اسم المدينة قبل النسخ.', style: TextStyle(color: Colors.red, fontSize: 13))),
        ]),
      ),
    );
  }
}

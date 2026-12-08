import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:flutter/services.dart';
import '../api.dart';
import 'net/shop_home.dart';

/// المسجلون في التطبيق ببطاقات: يعتمد المدير أي مسجل مشرف حي لحرفة بخطوة واحدة (حي + حرفة + جوال).
class PeopleAdminView extends StatefulWidget {
  const PeopleAdminView({super.key});

  @override
  State<PeopleAdminView> createState() => _PeopleAdminViewState();
}

class _PeopleAdminViewState extends State<PeopleAdminView> {
  List<Map<String, dynamic>>? items;
  List<Map<String, dynamic>> districts = const [], crafts = const [];
  String? err;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final r = await Future.wait([Api.get('/api/admin/users'), Api.get('/api/admin/districts')]);
      if (!mounted) return;
      setState(() {
        items = (r[0]['items'] as List).cast<Map<String, dynamic>>();
        districts = (r[1]['districts'] as List).cast<Map<String, dynamic>>();
        crafts = (r[1]['crafts'] as List).cast<Map<String, dynamic>>().where((c) => c['id'] != 'other').toList();
        err = null;
      });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  void _msg(String t) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));

  Future<void> _delete(Map<String, dynamic> u, String name) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('حذف حساب $name؟'),
        content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (u['ownsShop'] != null) ...[
            const Text('تنبيه: محله يبقى بلا من يديره', style: TextStyle(color: Color(0xFFC62828), fontWeight: FontWeight.w800)),
            Text('${u['ownsShop']}', style: const TextStyle(fontWeight: FontWeight.w800)),
            const SizedBox(height: 8),
          ],
          const Text('يُمسح اسمه وجواله وملفه ولا يمكن استرجاعها. تبقى السجلات المالية بلا اسم.'),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('تراجع')),
          FilledButton(key: const Key('delete_yes'), style: FilledButton.styleFrom(minimumSize: const Size(96, 44), backgroundColor: const Color(0xFFC62828), foregroundColor: Colors.white), onPressed: () => Navigator.pop(ctx, true), child: const Text('احذفه')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await Api.post('/api/admin/users/${u['id']}/delete', {'confirm': true});
      _msg('حُذف الحساب');
      await load();
    } on ApiError catch (e) {
      _msg(e.message);
    }
  }

  String _since(dynamic ms) {
    final t = DateTime.fromMillisecondsSinceEpoch((ms as num?)?.toInt() ?? 0);
    if (t.millisecondsSinceEpoch == 0) return '';
    final d = DateTime.now().difference(t);
    return d.inMinutes < 60 ? 'سجّل قبل ${d.inMinutes} د' : d.inHours < 48 ? 'سجّل قبل ${d.inHours} س' : 'سجّل ${t.year}-${t.month.toString().padLeft(2, '0')}-${t.day.toString().padLeft(2, '0')}';
  }

  Future<void> _alias(Map<String, dynamic> u) async {
    final c = TextEditingController(text: (u['aliasOnly'] ?? '').toString());
    final v = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('اسمه عندك'),
        content: TextField(key: const Key('alias_field'), controller: c, autofocus: true, decoration: const InputDecoration(hintText: 'مثل: ماهر ولدي')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('تراجع')),
          FilledButton(key: const Key('alias_save'), onPressed: () => Navigator.pop(ctx, c.text.trim()), child: const Text('احفظ')),
        ],
      ),
    );
    if (v == null || !mounted) return;
    try {
      await Api.post('/api/admin/users/${u['id']}/alias', {'alias': v});
      _msg(v.isEmpty ? 'أُزيل الاسم' : 'حُفظ: $v ✔');
      await load();
    } on ApiError catch (e) {
      _msg(e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = items;
    if (l == null) return Center(child: err != null ? Text(err!) : const CircularProgressIndicator());
    return RefreshIndicator(
      onRefresh: load,
      child: ListView(key: const Key('people_view'), padding: const EdgeInsets.all(12), children: [
        const Padding(padding: EdgeInsets.fromLTRB(4, 4, 4, 10), child: Text('كل من سجّل في التطبيق. افتح الاسم لتحذف حسابه.', style: TextStyle(color: Color(0xFF454E66)))),
        for (final u in l) _card(u),
        if (l.isEmpty) const Padding(padding: EdgeInsets.all(32), child: Center(child: Text('لا مسجلين بعد'))),
      ]),
    );
  }

  Widget _card(Map<String, dynamic> u) {
    final sup = u['supervisor'] as Map<String, dynamic>?;
    final name = (u['name'] ?? '').toString().isEmpty ? (u['email'] ?? '—').toString() : u['name'].toString();
    return Card(
      key: Key('user_${u['id']}'),
      margin: const EdgeInsets.only(bottom: 10),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: sup != null ? const Color(0xFFA5D6A7) : const Color(0xFFDFE5E0))),
      color: sup != null ? const Color(0xFFF1F8F1) : null,
      child: ExpansionTile(
        shape: const Border(),
        collapsedShape: const Border(),
        leading: CircleAvatar(backgroundColor: sup != null ? const Color(0xFFC8E6C9) : const Color(0xFFE3E8F3), child: Icon(sup != null ? Icons.verified : Icons.person_outline, color: sup != null ? const Color(0xFF1B5E20) : const Color(0xFF233D7B))),
        title: Text(name, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
        subtitle: Text(
          [
            if (sup != null) '✅ مشرف ${sup['craft']} — ${sup['district']}' else (u['staffRole'] ?? ({'worker': 'فني', 'shop': 'محل', 'est': 'مؤسسة', 'customer': 'عميل'}[u['kind'] == 'staff' ? u['appRole'] : (u['kind'] ?? u['appRole'])] ?? 'مسجّل')).toString(),
            _since(u['createdAt']),
            if (u['proofCode'] == 'diff') '⚠ جهاز آخر' else if (u['proofCode'] == 'same') '✔ نفس الجهاز',
          ].where((x) => x.isNotEmpty).join(' · '),
          style: TextStyle(color: sup != null ? const Color(0xFF1B5E20) : Color(0xFF454E66), fontWeight: sup != null ? FontWeight.w700 : null),
        ),
        childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
        expandedCrossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if ((u['rawName'] ?? '').toString().isNotEmpty && u['alias'] != null) Text('اسمه المسجَّل في Google: ${u['rawName']}', style: const TextStyle(fontWeight: FontWeight.w700)),
          if (u['via'] != null) Text('جاء بـ${u['via']}', style: const TextStyle(color: Colors.black87)),
          if (u['proof'] != null) Text('${u['proof']}', style: TextStyle(fontWeight: FontWeight.w700, color: u['proofCode'] == 'diff' ? const Color(0xFFC62828) : const Color(0xFF1B5E20))),
          if (u['alias'] == null && u['via'] == null) const Text('لم يرتبط بدعوة منك. إن كنت تعرفه فسمِّه ليظهر باسمك.', style: TextStyle(color: Color(0xFF454E66))),
          const SizedBox(height: 6),
          OutlinedButton.icon(key: Key('alias_${u['id']}'), onPressed: () => _alias(u), icon: const Icon(Icons.edit_outlined), label: Text(u['aliasOnly'] != null ? 'غيّر اسمه عندي' : 'سمِّه عندي (مثل: ماهر ولدي)')),
          if ((u['email'] ?? '').toString().isNotEmpty) Text('${u['email']}', textDirection: TextDirection.ltr, style: const TextStyle(color: Color(0xFF454E66))),
          if ((u['phone'] ?? '').toString().isNotEmpty) Text('${u['phone']}', textDirection: TextDirection.ltr, style: const TextStyle(color: Color(0xFF454E66))),
          const SizedBox(height: 10),
          if (sup != null && sup['panel'] != null) ...[
            SizedBox(height: 48, child: FilledButton.icon(onPressed: () => openShopPanel(context, sup['panel'], name), icon: const Icon(Icons.storefront_outlined), label: const Text('افتح لوحته'))),
            const SizedBox(height: 8),
            SizedBox(height: 48, child: OutlinedButton.icon(onPressed: () { Clipboard.setData(ClipboardData(text: '${sup['panel']}')); _msg('نُسخ الرابط'); }, icon: const Icon(Icons.copy), label: const Text('انسخ رابط لوحته'))),
          ],
          if (u['staffRole'] == null) ...[
            const SizedBox(height: 8),
            OutlinedButton.icon(key: Key('delete_${u['id']}'), style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFFC62828), side: const BorderSide(color: Color(0xFFC62828))), onPressed: () => _delete(u, name), icon: const Icon(Icons.delete_outline), label: const Text('احذف الحساب')),
          ],
        ],
      ),
    );
  }
}

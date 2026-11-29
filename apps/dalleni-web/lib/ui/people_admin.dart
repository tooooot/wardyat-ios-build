import 'package:flutter/material.dart';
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

  Future<void> _appoint(Map<String, dynamic> u) async {
    String? did = districts.isNotEmpty ? '${districts.first['id']}' : null;
    String? cr;
    final ph = TextEditingController(text: (u['phone'] ?? '').toString().startsWith('966') ? '0${u['phone'].toString().substring(3)}' : '');
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, set) => Padding(
          padding: EdgeInsets.fromLTRB(16, 16, 16, 16 + MediaQuery.of(ctx).viewInsets.bottom),
          child: SingleChildScrollView(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
              Text('مشرف حي: ${u['name'] ?? u['email']}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
              const SizedBox(height: 4),
              const Text('هو يضيف عماله بنفسه من لوحته', style: TextStyle(color: Colors.black54)),
              const SizedBox(height: 14),
              const Text('١. الحي', style: TextStyle(fontWeight: FontWeight.w800)),
              const SizedBox(height: 6),
              DropdownButtonFormField<String>(
                key: const Key('sup_district'),
                initialValue: did,
                isExpanded: true,
                items: [for (final d in districts) DropdownMenuItem(value: '${d['id']}', child: Text('${d['name']}'))],
                onChanged: (v) => set(() => did = v),
              ),
              const SizedBox(height: 14),
              const Text('٢. التخصص', style: TextStyle(fontWeight: FontWeight.w800)),
              const SizedBox(height: 6),
              Wrap(spacing: 8, runSpacing: 8, children: [
                for (final c in crafts) ChoiceChip(key: Key('sup_craft_${c['id']}'), label: Text('${c['name']}', style: const TextStyle(fontSize: 16)), selected: cr == c['id'], onSelected: (_) => set(() => cr = '${c['id']}')),
              ]),
              const SizedBox(height: 14),
              const Text('٣. جواله', style: TextStyle(fontWeight: FontWeight.w800)),
              const SizedBox(height: 6),
              TextField(key: const Key('sup_phone'), controller: ph, keyboardType: TextInputType.phone, textDirection: TextDirection.ltr, decoration: const InputDecoration(hintText: '05xxxxxxxx', border: OutlineInputBorder())),
              const SizedBox(height: 16),
              SizedBox(height: 52, child: FilledButton(key: const Key('sup_go'), onPressed: did == null || cr == null ? null : () => Navigator.pop(ctx, true), child: const Text('اعتمده مشرفاً', style: TextStyle(fontSize: 17)))),
            ]),
          ),
        ),
      ),
    );
    if (ok != true || did == null || cr == null) return;
    try {
      final r = await Api.post('/api/admin/users/${u['id']}/supervisor', {'districtId': did, 'craft': cr, 'phone': ph.text.trim()});
      await load();
      if (!mounted) return;
      await _done(r);
    } on ApiError catch (e) {
      _msg(e.message);
    }
  }

  Future<void> _done(Map<String, dynamic> r) => showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('✅ تم اعتماده'),
          content: Text('مشرف ${r['craft']} في ${r['district']}.\nهذا رابط لوحته، أرسله له أو افتحه.'),
          actions: [
            TextButton(onPressed: () { Clipboard.setData(ClipboardData(text: '${r['panel']}')); Navigator.pop(ctx); _msg('نُسخ الرابط'); }, child: const Text('انسخ الرابط')),
            FilledButton(onPressed: () { Navigator.pop(ctx); openShopPanel(context, r['panel'], 'لوحة المحل'); }, child: const Text('افتح لوحته')),
          ],
        ),
      );

  @override
  Widget build(BuildContext context) {
    final l = items;
    if (l == null) return Center(child: err != null ? Text(err!) : const CircularProgressIndicator());
    return RefreshIndicator(
      onRefresh: load,
      child: ListView(key: const Key('people_view'), padding: const EdgeInsets.all(12), children: [
        const Padding(padding: EdgeInsets.fromLTRB(4, 4, 4, 10), child: Text('المسجلون في التطبيق: اضغط «اجعله مشرف حي» لتعتمد أحدهم لحي وتخصص.', style: TextStyle(color: Colors.black54))),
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
        subtitle: Text(sup != null ? '✅ مشرف ${sup['craft']} — ${sup['district']}' : (u['staffRole'] ?? 'مسجّل').toString(), style: TextStyle(color: sup != null ? const Color(0xFF1B5E20) : Colors.black54, fontWeight: sup != null ? FontWeight.w700 : null)),
        childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
        expandedCrossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if ((u['email'] ?? '').toString().isNotEmpty) Text('${u['email']}', textDirection: TextDirection.ltr, style: const TextStyle(color: Colors.black54)),
          if ((u['phone'] ?? '').toString().isNotEmpty) Text('${u['phone']}', textDirection: TextDirection.ltr, style: const TextStyle(color: Colors.black54)),
          const SizedBox(height: 10),
          if (sup != null && sup['panel'] != null) ...[
            SizedBox(height: 48, child: FilledButton.icon(onPressed: () => openShopPanel(context, sup['panel'], name), icon: const Icon(Icons.storefront_outlined), label: const Text('افتح لوحته'))),
            const SizedBox(height: 8),
            SizedBox(height: 48, child: OutlinedButton.icon(onPressed: () { Clipboard.setData(ClipboardData(text: '${sup['panel']}')); _msg('نُسخ الرابط'); }, icon: const Icon(Icons.copy), label: const Text('انسخ رابط لوحته'))),
          ] else if (sup == null)
            SizedBox(height: 52, child: FilledButton(key: Key('appoint_${u['id']}'), onPressed: () => _appoint(u), child: const Text('اجعله مشرف حي', style: TextStyle(fontSize: 17)))),
        ],
      ),
    );
  }
}

import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'net/shop_home.dart';
import 'ext.dart';
import 'hub.dart';

/// المحلات التي نختارها: اعتماد المحل شريكاً (تُنشأ له لوحة يضيف منها عماله) وإرسال لوحته على واتساب مباشرة.
class ShopsAdminScreen extends StatefulWidget {
  const ShopsAdminScreen({super.key});

  @override
  State<ShopsAdminScreen> createState() => _ShopsAdminScreenState();
}

class _ShopsAdminScreenState extends State<ShopsAdminScreen> {
  List<Map<String, dynamic>>? shops;
  Map<String, Map<String, dynamic>> partners = {};
  String? err;
  String q = '';
  String filter = 'all';
  bool busy = false;

  @override
  void initState() {
    super.initState();
    final ca = Api.peek('/api/admin/shops'), cb = Api.peek('/api/admin/partners');
    if (ca != null && cb != null) _apply(ca, cb);
    load();
  }

  void _apply(Map<String, dynamic> a, Map<String, dynamic> b) => setState(() {
        shops = (a['items'] as List).cast<Map<String, dynamic>>();
        partners = {for (final p in (b['items'] as List).cast<Map<String, dynamic>>()) if (p['shopId'] != null) p['shopId'].toString(): p};
        err = null;
      });

  Future<void> load() async {
    try {
      final a = await Api.get('/api/admin/shops');
      final b = await Api.get('/api/admin/partners');
      if (!mounted) return;
      _apply(a, b);
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    } catch (_) {
      if (mounted) setState(() => err = 'تعذّر الاتصال');
    }
  }

  Future<void> _wa(String url) async {
    try {
      await openExternal(url);
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('تعذّر فتح واتساب. تأكد أنه مثبّت على جوالك.')));
    }
  }

  Future<void> _approve(Map<String, dynamic> s) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('اعتماد ${s['name']}'),
        content: const Text('يُعتمد المحل: تُنشأ له لوحة يضيف منها عماله ويدير طلباته، ثم تُرسل له اللوحة على واتساب.'),
        actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(key: const Key('shop_confirm'), style: FilledButton.styleFrom(minimumSize: const Size(90, 44)), onPressed: () => Navigator.pop(ctx, true), child: const Text('اعتمد'))],
      ),
    );
    if (ok != true) return;
    setState(() => busy = true);
    try {
      final r = await Api.post('/api/admin/partners', {'name': s['name'], 'phone': s['phone'], 'shopId': s['id']});
      await load();
      if (r['app'] != null) await _wa(r['app'].toString());
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final all = shops;
    final list = all == null
        ? <Map<String, dynamic>>[]
        : all.where((s) {
            final isP = partners.containsKey(s['id']);
            if (filter == 'p' && !isP) return false;
            if (filter == 'n' && isP) return false;
            return q.isEmpty || s['name'].toString().contains(q);
          }).toList();
    return Scaffold(
      appBar: hubBar(context, AppBar(title: const Text('محلات الخريطة'), actions: [IconButton(onPressed: load, icon: const Icon(Icons.refresh))])),
      body: all == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : Column(children: [
              if (err != null)
                Container(
                  key: const Key('shops_stale'),
                  width: double.infinity,
                  color: const Color(0xFFFDE8E5),
                  padding: const EdgeInsets.all(10),
                  child: Row(children: [
                    const Expanded(child: Text('تعذّر التحديث الآن، وهذه نسخة قديمة قد لا تحوي آخر التسجيلات.', style: TextStyle(fontWeight: FontWeight.w700, color: Color(0xFFA02015)))),
                    TextButton(onPressed: load, child: const Text('أعد المحاولة')),
                  ]),
                ),
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 10, 12, 4),
                child: TextField(onChanged: (v) => setState(() => q = v.trim()), decoration: InputDecoration(prefixIcon: const Icon(Icons.search), hintText: tr('ابحث باسم المحل'), border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)), isDense: true)),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: Wrap(spacing: 8, children: [
                  for (final f in const [('all', 'الكل'), ('p', 'المعتمدة'), ('n', 'غير معتمدة')]) ChoiceChip(label: Text(f.$2), selected: filter == f.$1, onSelected: (_) => setState(() => filter = f.$1)),
                ]),
              ),
              Expanded(
                child: RefreshIndicator(
                  onRefresh: load,
                  child: ListView(padding: const EdgeInsets.all(12), children: [
                    if (list.isEmpty) const Padding(padding: EdgeInsets.all(24), child: Center(child: Text('لا محلات مطابقة', style: TextStyle(color: Colors.black54)))),
                    for (final s in list) _tile(s),
                  ]),
                ),
              ),
            ]),
    );
  }

  Widget _tile(Map<String, dynamic> s) {
    final p = partners[s['id']];
    final noPhone = s['phone'] == null;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(s['name'].toString(), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
            if (p != null) Chip(label: Text('معتمد · ${p['workers'] ?? 0} عامل', style: const TextStyle(fontSize: 12)), backgroundColor: const Color(0xFFD7F0DD), visualDensity: VisualDensity.compact),
          ]),
          Text('${craftName(s['craft'])}${(s['invite'] as Map?)?['district'] != null ? ' · حي ${(s['invite'] as Map)['district']}' : ''} · راسلناه ${s['sent']} مرة · ردّ ${s['responses']}', style: const TextStyle(color: Colors.black54, fontSize: 12)),
          const SizedBox(height: 8),
          if (p != null && p['panel'] != null) Padding(padding: const EdgeInsets.only(bottom: 6), child: OutlinedButton(key: Key('shop_panel_${s['id']}'), onPressed: () => openShopPanel(context, p['panel'], '${s['name']}'), child: const Text('لوحته'))),
          if (p != null)
            FilledButton.icon(
              key: Key('shop_send_${s['id']}'),
              style: FilledButton.styleFrom(minimumSize: const Size(190, 42), backgroundColor: const Color(0xFF25D366), foregroundColor: Colors.white),
              onPressed: busy ? null : () => _wa(p['app'].toString()),
              icon: const Icon(Icons.send, size: 18),
              label: const Text('أرسل لوحته على واتساب'),
            )
          else if (noPhone)
            const Text('لا جوال لهذا المحل: لا يمكن اعتماده', style: TextStyle(color: Colors.black45))
          else
            Wrap(spacing: 8, runSpacing: 6, children: [
              if (s['invite'] != null)
                FilledButton.icon(
                  key: Key('shop_invite_${s['id']}'),
                  style: FilledButton.styleFrom(minimumSize: const Size(150, 42), backgroundColor: const Color(0xFF25D366), foregroundColor: Colors.white),
                  onPressed: busy ? null : () => _wa((s['invite'] as Map)['app'].toString()),
                  icon: const Icon(Icons.send, size: 18),
                  label: const Text('أرسل الدعوة'),
                ),
              if (s['invite'] != null && (s['invite'] as Map)['stage2'] != null)
                OutlinedButton(key: Key('shop_invite2_${s['id']}'), onPressed: busy ? null : () => _wa(((s['invite'] as Map)['stage2'] as Map)['app'].toString()), child: const Text('أرسل شرح النظام')),
              OutlinedButton(key: Key('shop_approve_${s['id']}'), onPressed: busy ? null : () => _approve(s), child: const Text('اعتمد المحل')),
            ]),
        ]),
      ),
    );
  }
}

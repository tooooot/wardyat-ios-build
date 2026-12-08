import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'hub.dart';

/// مراجعة الهويات: صورة الهوية للإدارة فقط، واعتماد أو رفض بسبب
class IdentityAdminScreen extends StatefulWidget {
  const IdentityAdminScreen({super.key});

  @override
  State<IdentityAdminScreen> createState() => _IdentityAdminScreenState();
}

class _IdentityAdminScreenState extends State<IdentityAdminScreen> {
  List<Map<String, dynamic>>? items;
  bool required = false;
  String? err;
  bool busy = false;

  @override
  void initState() {
    super.initState();
    final c = Api.peek('/api/admin/identities');
    if (c != null) _apply(c);
    load();
  }

  void _apply(Map<String, dynamic> j) => setState(() { items = (j['items'] as List).cast<Map<String, dynamic>>(); required = j['required'] == true; err = null; });

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/identities');
      if (mounted) _apply(j);
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _act(String id, String a) async {
    String? note;
    if (a == 'reject') {
      final c = TextEditingController(text: 'الصورة غير واضحة، أعد رفعها');
      final ok = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(title: const Text('سبب الرفض'), content: TextField(key: const Key('id_reject_note'), controller: c), actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(key: const Key('id_reject_go'), onPressed: () => Navigator.pop(ctx, true), child: const Text('ارفض'))]));
      if (ok != true) return;
      note = c.text.trim();
    }
    setState(() => busy = true);
    try {
      await Api.post('/api/admin/identities/$id/$a', {if (note != null) 'note': note});
      await load();
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = items;
    return Scaffold(
      appBar: hubBar(context, AppBar(title: const Text('مراجعة الهويات'), actions: [IconButton(onPressed: load, icon: const Icon(Icons.refresh))])),
      body: l == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(padding: const EdgeInsets.all(12), children: [
                Card(color: required ? const Color(0xFFD7F0DD) : const Color(0xFFFFF6D6), child: Padding(padding: const EdgeInsets.all(12), child: Text(required ? 'التوثيق بالهوية إلزامي: لا يستقبل الفني الطلبات قبل اعتماده.' : 'التوثيق بالهوية غير إلزامي حالياً (يُفعَّل قبل الإطلاق العام).', key: const Key('id_required_note')))),
                if (l.isEmpty) const Padding(padding: EdgeInsets.all(24), child: Center(child: Text('لا هويات بانتظار المراجعة', style: TextStyle(color: Color(0xFF454E66))))),
                for (final x in l)
                  Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${x['name']} · ${craftLabel(x['craft'])}', style: const TextStyle(fontWeight: FontWeight.w800)),
                    if (x['partner'] != null) Text('المحل: ${x['partner']}', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
                    const SizedBox(height: 8),
                    ClipRRect(borderRadius: BorderRadius.circular(12), child: Image.network('${Api.base}/api/admin/identities/${x['id']}/image', headers: Api.authHeaders, height: 220, width: double.infinity, fit: BoxFit.contain, errorBuilder: (_, _, _) => const Text('تعذّر عرض الصورة'))),
                    Wrap(spacing: 8, children: [
                      FilledButton(key: Key('id_ok_${x['id']}'), style: FilledButton.styleFrom(minimumSize: const Size(90, 40)), onPressed: busy ? null : () => _act(x['id'].toString(), 'approve'), child: const Text('اعتمد')),
                      OutlinedButton(key: Key('id_no_${x['id']}'), onPressed: busy ? null : () => _act(x['id'].toString(), 'reject'), child: const Text('ارفض')),
                    ]),
                  ]))),
              ]),
            ),
    );
  }
}

String craftLabel(Object? c) => const {'ac': 'مكيفات', 'plumbing': 'سباكة', 'electric': 'كهرباء', 'paint': 'دهان', 'carpentry': 'نجارة'}[c] ?? '$c';

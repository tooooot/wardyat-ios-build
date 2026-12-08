import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'identity_admin.dart' show craftLabel;
import 'widgets.dart';
import 'hub.dart';

/// اعتماد سيارات الفنيين: صورة السيارة للإدارة فقط، واعتماد يمنح الفني شارة «كشف مجاني بسيارتي»
class VehiclesAdminScreen extends StatefulWidget {
  const VehiclesAdminScreen({super.key});

  @override
  State<VehiclesAdminScreen> createState() => _VehiclesAdminScreenState();
}

class _VehiclesAdminScreenState extends State<VehiclesAdminScreen> {
  List<Map<String, dynamic>>? items;
  String? err;
  bool busy = false;

  @override
  void initState() {
    super.initState();
    final c = Api.peek('/api/admin/vehicles');
    if (c != null) _apply(c);
    load();
  }

  void _apply(Map<String, dynamic> j) => setState(() { items = (j['items'] as List).cast<Map<String, dynamic>>(); err = null; });

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/vehicles');
      if (mounted) _apply(j);
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _act(String id, String a) async {
    String? note;
    if (a == 'reject') {
      final c = TextEditingController(text: 'الصورة غير واضحة، أعد رفعها');
      final ok = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(title: const Text('سبب الرفض'), content: TextField(key: const Key('veh_note'), controller: c), actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(key: const Key('veh_reject_send'), onPressed: () => Navigator.pop(ctx, true), child: const Text('ارفض'))]));
      if (ok != true) return;
      note = c.text.trim();
    }
    setState(() => busy = true);
    try {
      await Api.post('/api/admin/vehicles/$id/$a', {if (note != null) 'note': note});
      await load();
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final l = items;
    return Scaffold(
      appBar: hubBar(context, AppBar(title: const Text('سيارات الفنيين'), actions: [IconButton(onPressed: load, icon: const Icon(Icons.refresh))])),
      body: l == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : ListView(padding: const EdgeInsets.all(12), children: [
              if (l.isEmpty) const Padding(padding: EdgeInsets.all(24), child: Center(child: Text('لا سيارات مسجّلة بعد', style: TextStyle(color: Color(0xFF454E66))))),
              for (final x in l)
                Card(
                  key: Key('veh_${x['workerId']}'),
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('${x['name']} · ${craftLabel(x['craft'])}', style: const TextStyle(fontWeight: FontWeight.w800)),
                      Text('${x['type']} · ${x['color'] ?? ''} · لوحة ${x['plate'] ?? '—'}', style: const TextStyle(fontSize: 13)),
                      Text(x['status'] == 'pending' ? 'بانتظار الاعتماد' : x['status'] == 'verified' ? 'معتمدة' : 'مرفوضة ${x['note'] ?? ''}', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: x['status'] == 'verified' ? const Color(0xFF1E8E3E) : x['status'] == 'pending' ? const Color(0xFFB26A00) : const Color(0xFFC5392B))),
                      const SizedBox(height: 8),
                      ClipRRect(borderRadius: BorderRadius.circular(12), child: Image.network('${Api.base}/api/admin/vehicles/${x['workerId']}/image', headers: Api.authHeaders, height: 200, width: double.infinity, fit: BoxFit.cover, errorBuilder: (_, __, ___) => const SizedBox(height: 60, child: Center(child: Text('تعذّر عرض الصورة'))))),
                      const SizedBox(height: 8),
                      Row(mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: [
                        ActionIcon(key: Key('veh_ok_${x['workerId']}'), icon: Icons.check, label: 'اعتمد', tone: ActionTone.ok, onTap: busy || x['status'] == 'verified' ? null : () => _act(x['workerId'].toString(), 'approve')),
                        ActionIcon(key: Key('veh_no_${x['workerId']}'), icon: Icons.close, label: 'ارفض', tone: ActionTone.danger, onTap: busy ? null : () => _act(x['workerId'].toString(), 'reject')),
                      ]),
                    ]),
                  ),
                ),
            ]),
    );
  }
}

import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'hub.dart';

/// ضبط العمالة: رصيد الضمان، بلاغات الضمان المفتوحة، والفنيون المشتبه بهم
class ControlAdminScreen extends StatefulWidget {
  const ControlAdminScreen({super.key});

  @override
  State<ControlAdminScreen> createState() => _ControlAdminScreenState();
}

class _ControlAdminScreenState extends State<ControlAdminScreen> {
  Map<String, dynamic>? c;
  String? err;
  bool busy = false;

  @override
  void initState() {
    super.initState();
    final c = Api.peek('/api/admin/control');
    if (c != null) _apply(c);
    load();
  }

  void _apply(Map<String, dynamic> j) => setState(() { c = j; err = null; });

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/control');
      if (mounted) _apply(j);
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _resolve(Map<String, dynamic> cl, bool upheld) async {
    final amt = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(upheld ? 'قبول بلاغ الضمان' : 'رفض بلاغ الضمان'),
        content: upheld
            ? Column(mainAxisSize: MainAxisSize.min, children: [
                const Text('يُصلح المحل مجاناً وتسقط حصته عن الطلب. يمكنك تعويض العميل من رصيد الضمان.', style: TextStyle(fontSize: 13)),
                TextField(key: const Key('claim_amount'), controller: amt, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: tr('مبلغ التعويض (اختياري)'))),
              ])
            : const Text('تعود حصة المحل عن الطلب كما كانت.'),
        actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(key: const Key('claim_confirm'), onPressed: () => Navigator.pop(ctx, true), child: const Text('تأكيد'))],
      ),
    );
    if (ok != true) return;
    setState(() => busy = true);
    try {
      await Api.post('/api/admin/claims/${cl['id']}/resolve', {'outcome': upheld ? 'upheld' : 'rejected', if (upheld) 'amount': double.tryParse(amt.text.trim()) ?? 0});
      await load();
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final x = c;
    return Scaffold(
      appBar: hubBar(context, AppBar(title: const Text('ضبط العمالة والضمان'), actions: [IconButton(onPressed: load, icon: const Icon(Icons.refresh))])),
      body: x == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(padding: const EdgeInsets.all(12), children: [
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('رصيد الضمان: ${x['fund']['balance']} ريال', key: const Key('fund_balance'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
                      Text('تراكم ${x['fund']['in']} · صُرف ${x['fund']['out']}', style: const TextStyle(color: Color(0xFF454E66))),
                      const SizedBox(height: 4),
                      Text('الضمان ${x['warrantyDays']} أيام · تُقبل «وصلت» ضمن ${x['arrivalM']} م من العميل', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
                    ]),
                  ),
                ),
                const Padding(padding: EdgeInsets.fromLTRB(4, 12, 4, 4), child: Text('بلاغات الضمان', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
                if ((x['claims'] as List).isEmpty) const Padding(padding: EdgeInsets.all(12), child: Text('لا بلاغات', style: TextStyle(color: Color(0xFF454E66)))),
                for (final cl in (x['claims'] as List).cast<Map<String, dynamic>>())
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text('${cl['text']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                        Text(cl['status'] == 'open' ? 'مفتوح' : cl['status'] == 'upheld' ? 'مقبول · تعويض ${cl['paid']} ريال' : 'مرفوض', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
                        if (cl['status'] == 'open')
                          Wrap(spacing: 8, children: [
                            FilledButton(key: Key('claim_up_${cl['id']}'), style: FilledButton.styleFrom(minimumSize: const Size(90, 40)), onPressed: busy ? null : () => _resolve(cl, true), child: const Text('اقبل')),
                            OutlinedButton(key: Key('claim_no_${cl['id']}'), onPressed: busy ? null : () => _resolve(cl, false), child: const Text('ارفض')),
                          ]),
                      ]),
                    ),
                  ),
                const Padding(padding: EdgeInsets.fromLTRB(4, 12, 4, 4), child: Text('فنيون عليهم مؤشرات شك', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
                if ((x['suspects'] as List).isEmpty) const Padding(padding: EdgeInsets.all(12), child: Text('لا أحد الآن', style: TextStyle(color: Color(0xFF454E66)))),
                for (final s in (x['suspects'] as List).cast<Map<String, dynamic>>())
                  Card(
                    child: ListTile(
                      key: Key('suspect_${s['id']}'),
                      title: Text('${s['name']}${s['partner'] != null ? ' · ${s['partner']}' : ''}', style: const TextStyle(fontWeight: FontWeight.w800)),
                      subtitle: Text((s['reasons'] as List).join(' · ')),
                      trailing: Chip(label: Text(s['level'] == 'high' ? 'مرتفع' : 'مراقبة'), backgroundColor: s['level'] == 'high' ? const Color(0xFFFFD9CF) : const Color(0xFFFFF0C2)),
                    ),
                  ),
              ]),
            ),
    );
  }
}

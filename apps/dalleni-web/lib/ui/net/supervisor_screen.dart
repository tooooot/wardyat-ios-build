// شاشة المشرف الواحدة: بياناته ومحلاته ومستحقاته وكل ما يُفعل به (نقل محلاته، سحب صلاحيته، حذف حسابه) من مكان واحد.
import 'package:flutter/material.dart';
import '../../api.dart';
import '../ext.dart';
import '../../main.dart' show navy;
import '../widgets.dart';
import 'common.dart';

class SupervisorScreen extends StatefulWidget {
  const SupervisorScreen({super.key, required this.staffId, this.name = ''});
  final String staffId;
  final String name;
  @override
  State<SupervisorScreen> createState() => _SupervisorState();
}

class _SupervisorState extends State<SupervisorScreen> {
  Map<String, dynamic>? d;
  String? err;
  bool busy = false;
  /// ما يحدث لمحلاته: auto = لمشرف حيّ كل محل، none = تبقى بلا مشرف، أو معرّف مشرف محدد
  String transfer = 'auto';

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/staff/${widget.staffId}/detail');
      if (mounted) setState(() { d = j; err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _settle() async {
    final due = d!['due'];
    if (!await confirmSheet(context, 'حوّلتَ $due ريال إلى ${d!['name']}؟ التطبيق لا يحوّل مالاً: حوّل من بنكك أولاً ثم سجّل هنا.', yes: 'نعم حوّلت')) return;
    final j = await call(context, () => Api.post('/api/admin/supervisors/${widget.staffId}/settle', {}));
    if (j != null) await load();
  }

  String _plan() {
    final n = (d!['shopsCount'] as num?) ?? 0;
    if (n == 0) return '';
    if (transfer == 'none') return 'محلاته ($n) تبقى بلا مشرف.';
    if (transfer == 'delete') return 'محلاته ($n) تُحذف نهائياً.';
    if (transfer == 'auto') return 'محلاته ($n) تنتقل تلقائياً إلى مشرف حيّ كل محل، وما لا حيّ له يبقى بلا مشرف.';
    final to = maps(d!['others']).where((o) => o['id'] == transfer).firstOrNull;
    return 'محلاته ($n) كلها تنتقل إلى ${to?['name'] ?? ''}.';
  }

  Future<void> _remove({required bool deleteAccount}) async {
    final due = (d!['due'] as num?) ?? 0;
    final msg = [
      deleteAccount ? 'حذف ${d!['name']} وحسابه نهائياً؟ لا رجعة.' : 'سحب صلاحية ${d!['name']}؟ يبقى حسابه عميلاً.',
      if (_plan().isNotEmpty) _plan(),
      'تعود دعوته قابلة للاستعمال.',
      if (due > 0) 'مستحقاته ($due ريال) تبقى ظاهرة في «حصص المشرفين».',
    ].join('\n');
    if (!await confirmSheet(context, msg, yes: deleteAccount ? 'احذف' : 'اسحب الصلاحية')) return;
    setState(() => busy = true);
    final j = await call(context, () => Api.post('/api/admin/staff/${widget.staffId}/remove', {'deleteAccount': deleteAccount, 'transferTo': transfer}));
    if (!mounted) return;
    setState(() => busy = false);
    if (j == null) return;
    final left = (j['left'] as num?) ?? 0;
    final parts = [
      deleteAccount ? (j['deleted'] == true ? 'حُذف حسابه' : 'سُحبت صلاحيته${j['blocked'] != null ? '، ولم يُحذف الحساب: ${j['blocked']}' : ''}') : 'سُحبت صلاحيته',
      if ((j['movable'] as num? ?? 0) > 0) 'نُقل ${j['movable']} محلاً',
      if ((j['shopsDeleted'] as num? ?? 0) > 0) 'حُذف ${j['shopsDeleted']} محلاً',
      if (left > 0) '$left بلا مشرف',
    ];
    toast(context, parts.join(' · '));
    Navigator.of(context).pop(true);
  }

  Widget _num(String label, String value, {Key? key}) => Expanded(
        child: Column(key: key, children: [
          Text(value, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: navy)),
          Text(label, style: const TextStyle(fontSize: 12.5, color: muted)),
        ]),
      );

  @override
  Widget build(BuildContext context) {
    final x = d;
    return Scaffold(
      key: const Key('sup_screen'),
      appBar: AppBar(title: Text(widget.name.isEmpty ? 'المشرف' : widget.name)),
      body: x == null
          ? Center(child: err == null ? const CircularProgressIndicator() : Text(err!))
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(padding: const EdgeInsets.all(14), children: [
                Text('${x['name']}', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
                Text('${x['roleName'] ?? ''}${(x['districtNames'] as List).isEmpty ? '' : ' · ${(x['districtNames'] as List).join('، ')}'}', style: const TextStyle(color: muted)),
                if (x['email'] != null) Text('${x['email']}', textDirection: TextDirection.ltr, textAlign: TextAlign.start, style: const TextStyle(fontSize: 12.5, color: muted)),
                const SizedBox(height: 12),
                Card(child: Padding(padding: const EdgeInsets.symmetric(vertical: 14), child: Row(children: [
                  _num('محلاته', '${x['shopsCount']}', key: const Key('sup_n_shops')),
                  _num('طلباته', '${x['orders'] ?? 0}'),
                  _num('مستحقاته', '${x['due']} ريال', key: const Key('sup_n_due')),
                ]))),
                if (x['phone'] != null) Padding(padding: const EdgeInsets.only(top: 8), child: OutlinedButton.icon(key: const Key('sup_call'), onPressed: () => safeOpen(context, 'tel:+${x['phone']}'), icon: const Icon(Icons.call), label: const Text('اتصال'))),
                if ((x['due'] as num) > 0) Padding(padding: const EdgeInsets.only(top: 8), child: FilledButton(key: const Key('sup_settle'), onPressed: busy ? null : _settle, child: const Text('حوّلتُ له المستحقات'))),
                if ((x['shopsCount'] as num) > 0) ...[
                  const SizedBox(height: 16),
                  const Text('ماذا يحدث لمحلاته؟', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                  const SizedBox(height: 6),
                  Wrap(spacing: 8, runSpacing: 6, children: [
                    ChoiceChip(key: const Key('sup_tf_auto'), showCheckmark: false, label: const Text('تلقائياً حسب الحي'), selected: transfer == 'auto', onSelected: (_) => setState(() => transfer = 'auto')),
                    for (final o in maps(x['others'])) ChoiceChip(key: Key('sup_tf_${o['id']}'), showCheckmark: false, label: Text('كلها إلى ${o['name']}'), selected: transfer == o['id'], onSelected: (_) => setState(() => transfer = '${o['id']}')),
                    ChoiceChip(key: const Key('sup_tf_delete'), showCheckmark: false, label: const Text('احذف محلاته'), selected: transfer == 'delete', onSelected: (_) => setState(() => transfer = 'delete')),
                    ChoiceChip(key: const Key('sup_tf_none'), showCheckmark: false, label: const Text('تبقى بلا مشرف'), selected: transfer == 'none', onSelected: (_) => setState(() => transfer = 'none')),
                  ]),
                  const SizedBox(height: 6),
                  Text((x['shops'] as List).map((s) => s['name']).take(6).join('، ') + ((x['shopsCount'] as num) > 6 ? ' …' : ''), style: const TextStyle(fontSize: 12.5, color: muted)),
                ],
                const SizedBox(height: 18),
                OutlinedButton.icon(key: const Key('sup_revoke'), style: OutlinedButton.styleFrom(minimumSize: const Size(0, 50), foregroundColor: const Color(0xFFE64A19), side: const BorderSide(color: Color(0xFFFF7043), width: 1.5)), onPressed: busy ? null : () => _remove(deleteAccount: false), icon: const Icon(Icons.person_off_outlined), label: const Text('اسحب الصلاحية (يبقى حسابه)')),
                const SizedBox(height: 10),
                OutlinedButton.icon(key: const Key('sup_delete'), style: OutlinedButton.styleFrom(minimumSize: const Size(0, 50), foregroundColor: const Color(0xFFC62828), side: const BorderSide(color: Color(0xFFC62828), width: 1.5)), onPressed: busy ? null : () => _remove(deleteAccount: true), icon: const Icon(Icons.delete_outline), label: const Text('احذفه وحسابه')),
                const SizedBox(height: 24),
              ]),
            ),
    );
  }
}

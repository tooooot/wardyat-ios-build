import 'send_invite.dart';
import 'net/common.dart' show InfoRow;
import 'collections.dart';
import 'dart:convert';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'net/supervisor_money.dart';
import 'net/pay_to.dart';
import '../main.dart' show session;
import '../api.dart';
import 'ext.dart';
import 'hub.dart';

/// المالية: ما على الفنيين، وما حُوِّل بانتظار تأكيدك، وحصص المنصة والمشرفين
class FinanceAdminScreen extends StatefulWidget {
  const FinanceAdminScreen({super.key, this.embedded = false});
  final bool embedded;   // داخل الغلاف الجديد: بلا شريط

  @override
  State<FinanceAdminScreen> createState() => _FinanceAdminScreenState();
}

class _FinanceAdminScreenState extends State<FinanceAdminScreen> {
  Map<String, dynamic>? r;
  List<Map<String, dynamic>> comm = [], comp = [];
  num commTotal = 0;
  String? err;
  bool busy = false;

  @override
  void initState() {
    super.initState();
    final c = Api.peek('/api/admin/finance');
    if (c != null) _apply(c);
    load();
  }

  void _apply(Map<String, dynamic> j) => setState(() { r = j; err = null; });

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/finance');
      final c = await Api.get('/api/admin/commissions'); final k = await Api.get('/api/admin/compensations');
      if (mounted) { comm = ((c['items'] ?? []) as List).cast<Map<String, dynamic>>(); commTotal = (c['total'] ?? 0) as num; comp = ((k['items'] ?? []) as List).cast<Map<String, dynamic>>(); _apply(j); }
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _act(String id, String a) async {
    setState(() => busy = true);
    try {
      final j = await Api.post('/api/admin/payments/$id/$a', {});
      await load();
      final p = j['payment'];
      if (mounted && a == 'confirm' && p is Map && p['number'] != null) await _issued('${p['number']}', p['amount']);
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  /// رقم إيصال الاستلام يشاركه المدير مع الفني (ليس فاتورة ضريبية)
  Future<void> _issued(String number, Object? amount) => showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text('إيصال استلام $number', key: const Key('issued_number')),
          content: Text('$amount ريال. إثبات استلام وليس فاتورة ضريبية.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('إغلاق')),
            TextButton(onPressed: () => openExternal('https://wa.me/?text=${Uri.encodeComponent('معلم · إيصال استلام عمولة $number\nالمبلغ: $amount ريال\nإثبات استلام وليس فاتورة ضريبية.')}'), child: const Text('أرسله بالواتساب')),
          ],
        ),
      );

  Future<void> _showReceipt(String id) async {
    try {
      final j = await Api.get('/api/admin/payments/$id/receipt');
      final bytes = base64Decode('${j['image']}'.split(',').last);
      if (!mounted) return;
      await showDialog<void>(context: context, builder: (_) => Dialog(insetPadding: const EdgeInsets.all(12), child: InteractiveViewer(child: Image.memory(bytes, errorBuilder: (_, _, _) => const Padding(padding: EdgeInsets.all(30), child: Text('تعذّر عرض الصورة'))))));
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  Future<void> _post(String path, String confirm) async {
    final ok = await showDialog<bool>(context: context, builder: (_) => AlertDialog(content: Text(confirm), actions: [
      TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('إلغاء')),
      FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => Navigator.pop(context, true), child: const Text('نعم')),
    ]));
    if (ok != true) return;
    setState(() => busy = true);
    try {
      final j = await Api.post(path, {});
      await load();
      if (mounted && j['number'] != null) await _issued('${j['number']}', j['amount']);
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Widget _kv(String k, Object? v) => Padding(padding: const EdgeInsets.symmetric(vertical: 4), child: Row(children: [Expanded(child: Text(k)), Text('$v ريال', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))]));

  @override
  Widget build(BuildContext context) {
    final x = r;
    return Scaffold(
      backgroundColor: widget.embedded ? const Color(0xFFF4F1EA) : null,
      appBar: widget.embedded ? null : hubBar(context, AppBar(title: const Text('المالية'), actions: [IconButton(onPressed: load, icon: const Icon(Icons.refresh))])),
      body: x == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(padding: const EdgeInsets.all(12), children: [
                // ما ينتظر إجراءك أولاً، والأرقام بعده
                const Padding(padding: EdgeInsets.fromLTRB(4, 12, 4, 4), child: Text('حوالات بانتظار تأكيدك', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
                if ((x['pendingPayments'] as List).isEmpty) const Padding(padding: EdgeInsets.all(12), child: Text('لا حوالات معلّقة', style: TextStyle(color: Color(0xFF454E66)))),
                for (final p in (x['pendingPayments'] as List).cast<Map<String, dynamic>>())
                  Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${p['worker']} · ${p['amount']} ريال', style: const TextStyle(fontWeight: FontWeight.w800)),
                    if (p['uploadedBy'] != null) Text('رفعه: ${p['uploadedBy']}', style: const TextStyle(color: Color(0xFF454E66))),
                    if (p['duplicate'] == true) const Text('تنبيه: هذه الصورة رُفعت من قبل', style: TextStyle(color: Color(0xFFB23C00), fontWeight: FontWeight.w800)),
                    if (p['ref'] != null && '${p['ref']}'.isNotEmpty) Text('المرجع: ${p['ref']}', style: const TextStyle(color: Color(0xFF454E66))),
                    if (p['receipt'] != null) TextButton.icon(key: Key('receipt_${p['id']}'), onPressed: () => _showReceipt('${p['id']}'), icon: const Icon(Icons.image_outlined), label: const Text('صورة الإيصال')),
                    Wrap(spacing: 8, children: [
                      FilledButton(key: Key('pay_ok_${p['id']}'), style: FilledButton.styleFrom(minimumSize: const Size(90, 40)), onPressed: busy ? null : () => _act(p['id'].toString(), 'confirm'), child: const Text('أكّد الاستلام')),
                      OutlinedButton(key: Key('pay_no_${p['id']}'), onPressed: busy ? null : () => _act(p['id'].toString(), 'reject'), child: const Text('لم يصل')),
                    ]),
                  ]))),
                Card(child: Padding(padding: const EdgeInsets.all(14), child: Column(children: [
                  _kv('مستحق على الفنيين', x['dueFromWorkers']),
                  _kv('محصَّل من الفنيين', x['collectedFromWorkers']),
                  _kv('حصة المنصة', x['platformShare']),
                  _kv('حصص المشرفين المتراكمة', x['sponsorAccrued']),
                  _kv('حصص المشرفين المجمّدة', x['sponsorHeld']),
                ]))),
                InfoRow(key: const Key('fin_collect'), icon: Icons.receipt_long_outlined, title: 'التحصيل: من تأخر ومن يتابعه', onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const CollectionsScreen())).then((_) => load())),
                if (session.isOwner) PayToAdmin(payTo: x['payTo'] as Map?, onSaved: load),
                const SupervisorShares(),
                const RecruiterShares(),
                Padding(padding: const EdgeInsets.fromLTRB(4, 12, 4, 4), child: Text('من عليه عمولة (${comm.length}) — الإجمالي $commTotal ريال', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
                if (comm.isEmpty) const Padding(padding: EdgeInsets.all(12), child: Text('لا عمولات مستحقة', style: TextStyle(color: Color(0xFF454E66)))),
                for (final c in comm)
                  Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${c['name']} · ${c['due']} ريال', style: const TextStyle(fontWeight: FontWeight.w800)),
                    Text('${c['count']} طلب', style: const TextStyle(color: Color(0xFF454E66))),
                    Wrap(spacing: 8, children: [
                      if (c['phone'] != null) OutlinedButton(onPressed: () => sendAndAsk(context, 'https://wa.me/${c['phone']}?text=${Uri.encodeComponent('السلام عليكم، عليكم عمولة معلم ${c['due']} ريال عن ${c['count']} طلب. ادفعوها لنا، ثم من التطبيق: الأرباح ← سدّدت وارفعوا الإيصال. شكراً لكم')}'), child: const Text('تذكير يدوي')),
                      FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(90, 40)), onPressed: busy ? null : () => _post('/api/admin/commissions/${c['workerId']}/settle', 'تسوية ${c['due']} ريال على «${c['name']}» كمستلمة؟ لا تسوِّ إلا ما وصلك فعلاً.'), child: const Text('سوِّ ما وصل')),
                    ]),
                  ]))),
                Padding(padding: const EdgeInsets.fromLTRB(4, 12, 4, 4), child: Text('تعويضات للعملاء يتحملها المشرفون (${comp.length})', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
                if (comp.isEmpty) const Padding(padding: EdgeInsets.all(12), child: Text('لا تعويضات معلّقة', style: TextStyle(color: Color(0xFF454E66)))),
                for (final c in comp)
                  Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${c['customer'] ?? '—'} · ${c['amount']} ريال', style: const TextStyle(fontWeight: FontWeight.w800)),
                    Text('المشرف: ${c['partner']} — اصرف المبلغ للعميل بنفسك ثم اضغط «صُرف». خُصم من حصة المشرف تلقائياً.', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
                    FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(90, 40)), onPressed: busy ? null : () => _post('/api/admin/compensations/${c['ticketId']}/paid', 'هل صرفت المبلغ للعميل فعلاً؟'), child: const Text('صُرف للعميل')),
                  ]))),
              ]),
            ),
    );
  }
}

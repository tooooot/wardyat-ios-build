// الإشعارات من الجرس: كل سطر يفتح موضع تنفيذه. تُحسب في الخادم من الحالة نفسها.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'net/common.dart';
import 'case_screen.dart';
import 'open_notice.dart';

const _icons = {
  'offer': Icons.local_offer_outlined, 'bill': Icons.receipt_long_outlined, 'enroute': Icons.directions_car_outlined, 'pay': Icons.payments_outlined,
  'warranty': Icons.verified_outlined, 'work_ticket': Icons.report_outlined, 'dues': Icons.account_balance_wallet_outlined, 'shop_ticket': Icons.flag_outlined, 'pending_worker': Icons.person_add_alt,
  'est_ticket': Icons.flag_outlined, 'sup_late': Icons.hourglass_bottom, 'sup_open': Icons.mark_email_read_outlined, 'sup_linked': Icons.check_circle_outline,
  'action': Icons.assignment_late_outlined, 'shop_escalated': Icons.upload_outlined, 'area_ticket': Icons.flag_outlined, 'area_worker': Icons.person_search_outlined,
  'approved': Icons.check_circle_outline, 'collect': Icons.receipt_long_outlined, 'pay_rejected': Icons.error_outline, 'pay_ok': Icons.check_circle_outline,
};

Future<List<Map<String, dynamic>>> _fetch() async => maps((await Api.get('/api/me/notices'))['items']);

/// جرس بعدد ما ينتظر. صامت إن تعذّر الجلب.
class NoticesButton extends StatefulWidget {
  const NoticesButton({super.key});
  @override
  State<NoticesButton> createState() => _NoticesButtonState();
}

class _NoticesButtonState extends State<NoticesButton> {
  int n = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final l = await _fetch();
      if (mounted) setState(() => n = l.length);
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) => IconButton(
        key: const Key('notices_btn'),
        tooltip: tr('الإشعارات'),
        onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const NoticesScreen())).then((_) => _load()),
        icon: n > 0 ? Badge(label: Text('$n'), child: const Icon(Icons.notifications_outlined)) : const Icon(Icons.notifications_outlined),
      );
}

class NoticesScreen extends StatefulWidget {
  const NoticesScreen({super.key});
  @override
  State<NoticesScreen> createState() => _NoticesState();
}

class _NoticesState extends State<NoticesScreen> {
  List<Map<String, dynamic>>? items;
  String? err;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final l = await _fetch();
      if (mounted) setState(() { items = l; err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _open(Map<String, dynamic> i) async {
    await openNotice(context, i);
    if (mounted) await load();
  }

  @override
  Widget build(BuildContext context) {
    final l = items;
    return Scaffold(
      appBar: AppBar(title: const Text('الإشعارات')),
      body: l == null
          ? Center(child: err == null ? const CircularProgressIndicator() : Text(err!))
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(padding: const EdgeInsets.all(14), children: [
                if (l.isEmpty) const Padding(padding: EdgeInsets.all(40), child: Center(child: Text('لا شيء ينتظرك الآن', key: Key('notices_empty')))),
                for (var i = 0; i < l.length; i++)
                  if (i == 0 && l[i]['urgent'] == true)
                    TaskCard(key: const Key('notice_first'), icon: _icons[l[i]['kind']] ?? Icons.notifications_outlined, title: '${l[i]['title']}', sub: '${l[i]['sub']}', onTap: () => _open(l[i]))
                  else
                    InfoRow(icon: _icons[l[i]['kind']] ?? Icons.notifications_outlined, title: '${l[i]['title']}', sub: '${l[i]['sub']}', onTap: () => _open(l[i])),
              ]),
            ),
    );
  }
}

/// «بلاغ على عملك» في رئيسية الفني، مع بقية ما عليه
class WorkerTickets extends StatefulWidget {
  const WorkerTickets({super.key, this.onCount});
  final void Function(int)? onCount;
  @override
  State<WorkerTickets> createState() => _WorkerTicketsState();
}

class _WorkerTicketsState extends State<WorkerTickets> {
  List<Map<String, dynamic>> items = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final l = await _fetch();
      if (!mounted) return;
      setState(() => items = l.where((i) => i['kind'] == 'work_ticket').toList());
      widget.onCount?.call(items.length);
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) => Column(children: [
        // بطاقة واحدة لكل شكوى: المحادثة، أو تفاصيلها والاتصال بالعميل
        for (final i in items)
          Card(
            key: Key('wticket_${i['requestId']}'),
            color: const Color(0xFFFDE0DC),
            margin: const EdgeInsets.only(bottom: 8),
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text('شكوى على عملك · ${i['customerName'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w900, color: Color(0xFFB3261E))),
                const SizedBox(height: 8),
                FilledButton.icon(key: Key('wc_${i['requestId']}'), onPressed: () => openCase(context, '${i['requestId']}').then((_) => _load()), icon: const Icon(Icons.forum_outlined), label: const Text('محادثة الشكوى')),
                const SizedBox(height: 6),
                OutlinedButton.icon(key: Key('wd_${i['requestId']}'), onPressed: () => openNotice(context, i).then((_) => _load()), icon: const Icon(Icons.call, color: Color(0xFFB3261E)), label: const Text('اتصل بالعميل')),
              ]),
            ),
          ),
      ]);
}

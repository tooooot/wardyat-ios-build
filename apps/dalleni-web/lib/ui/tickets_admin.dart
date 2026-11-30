import 'package:flutter/material.dart';
import '../api.dart';
import '../main.dart' show session;
import 'case_screen.dart';

/// البلاغات: ما وصل الإدارة (تصعيد العميل، تأخر المشرف، بلاغات الفنيين) مع زري «ثبت وعوّض» و«لم يثبت».
class TicketsAdminScreen extends StatefulWidget {
  const TicketsAdminScreen({super.key});

  @override
  State<TicketsAdminScreen> createState() => _TicketsAdminScreenState();
}

const _stLabel = {'open_supervisor': 'عند المحل', 'open_admin': 'عند الإدارة', 'resolved': 'حلّه المحل', 'upheld': 'ثبت وعُوّض', 'rejected': 'لم يثبت'};

class _TicketsAdminScreenState extends State<TicketsAdminScreen> {
  Map<String, dynamic>? data;
  String? err;
  String filter = 'open';

  @override
  void initState() {
    super.initState();
    final c = Api.peek('/api/admin/tickets?status=$filter');
    if (c != null) _apply(c);
    load();
  }

  void _apply(Map<String, dynamic> j) => setState(() { data = j; err = null; });

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/tickets?status=$filter');
      if (mounted) _apply(j);
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  void _snack(String t) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));

  Future<void> _resolve(Map<String, dynamic> t, String outcome) async {
    num amount = 0;
    if (outcome == 'upheld') {
      final cap = (data!['cap'] ?? 200) as num; final bal = ((data!['fund'] ?? {})['balance'] ?? 0) as num;
      final ctl = TextEditingController(text: '0');
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('تثبيت البلاغ'),
          content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('رصيد الصندوق $bal ريال، والسقف $cap ريال للبلاغ. اكتب 0 إن كان التعويض إصلاحاً فقط.', style: const TextStyle(fontSize: 13, height: 1.5)),
            const SizedBox(height: 8),
            TextField(key: const Key('ticket_amount'), controller: ctl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'مبلغ التعويض (ريال)')),
          ]),
          actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(key: const Key('ticket_upheld_ok'), onPressed: () => Navigator.pop(ctx, true), child: const Text('ثبّت البلاغ'))],
        ),
      );
      if (ok != true) return;
      amount = num.tryParse(ctl.text.trim()) ?? 0;
    }
    try {
      final j = await Api.post('/api/admin/tickets/${t['id']}/resolve', {'outcome': outcome, 'amount': amount});
      if (mounted) _snack(outcome == 'upheld' ? 'ثبت البلاغ${(j['paid'] ?? 0) > 0 ? ' وعُوّض ${j['paid']} ريال' : ''}' : 'سُجّل أنه لم يثبت');
      await load();
    } on ApiError catch (e) {
      if (mounted) _snack(e.message);
    }
  }

  String _ago(num at) {
    final h = ((DateTime.now().millisecondsSinceEpoch - at.toInt()) / 3600000).floor();
    return h < 1 ? 'قبل قليل' : h < 24 ? 'قبل $h ساعة' : 'قبل ${h ~/ 24} يوم';
  }

  Widget _card(Map<String, dynamic> t) {
    final open = t['status'] == 'open_admin';
    final byWorker = t['reporter'] == 'worker';
    final log = (t['log'] as List).cast<Map<String, dynamic>>();
    return Card(
      key: Key('ticket_${t['id']}'),
      margin: const EdgeInsets.only(top: 10),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text('${t['categoryName']}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16))),
            Chip(label: Text(_stLabel[t['status']] ?? t['status'].toString()), visualDensity: VisualDensity.compact, backgroundColor: open ? const Color(0xFFFFE08A) : const Color(0xFFE3E8F3)),
          ]),
          Text('${byWorker ? 'من الفني' : 'من العميل'} · ${t['workerName']}${t['partnerName'] != null ? ' (${t['partnerName']})' : ''} · ${_ago(t['createdAt'] as num)}${(t['price'] ?? 0) > 0 ? ' · ${t['price']} ريال' : ''}', style: const TextStyle(fontSize: 12, color: Colors.black54, height: 1.5)),
          if ((t['text'] ?? '').toString().isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(t['text'].toString(), style: const TextStyle(height: 1.5))),
          if (t['reopenText'] != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text('العميل بعد الإجراء: ${t['reopenText']}', style: const TextStyle(color: Color(0xFFB23C00), height: 1.5))),
          if (log.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(log.map((e) => '• ${e['text']}').join('\n'), style: const TextStyle(fontSize: 12, color: Colors.black54, height: 1.6))),
          if (t['resolution'] != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text('القرار: ${(t['resolution'] as Map)['type']}${((t['resolution'] as Map)['amount'] ?? 0) > 0 ? ' · تعويض ${(t['resolution'] as Map)['amount']} ريال' : ''}', style: const TextStyle(fontWeight: FontWeight.w700))),
          OutlinedButton.icon(key: Key('tcase_${t['id']}'), onPressed: () => openCase(context, '${t['requestId']}').then((_) => load()), icon: const Icon(Icons.folder_open_outlined), label: const Text('ملف المشكلة')),
          // القرار والتعويض للإدارة وحدها: مشرف الحي يطّلع ويتصل
          if (open && session.user?['staff']?['role'] != 'area') ...[
            const SizedBox(height: 8),
            Row(children: [
              Expanded(child: FilledButton(key: Key('upheld_${t['id']}'), onPressed: () => _resolve(t, 'upheld'), child: const Text('ثبت وعوّض'))),
              const SizedBox(width: 8),
              Expanded(child: OutlinedButton(key: Key('reject_${t['id']}'), onPressed: () => _resolve(t, 'rejected'), child: const Text('لم يثبت'))),
            ]),
          ],
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final x = data;
    final items = x == null ? <Map<String, dynamic>>[] : (x['items'] as List).cast<Map<String, dynamic>>();
    return Scaffold(
      appBar: AppBar(title: const Text('البلاغات'), actions: [IconButton(onPressed: load, icon: const Icon(Icons.refresh))]),
      body: x == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(padding: const EdgeInsets.all(14), children: [
                Row(children: [
                  for (final f in const [('open', 'المفتوحة'), ('all', 'الكل')])
                    Padding(padding: const EdgeInsetsDirectional.only(end: 8), child: ChoiceChip(key: Key('tf_${f.$1}'), label: Text(f.$2), selected: filter == f.$1, onSelected: (_) { setState(() => filter = f.$1); load(); })),
                  const Spacer(),
                  Text('الصندوق ${((x['fund'] ?? {})['balance'] ?? 0)} ريال', key: const Key('fund_balance'), style: const TextStyle(fontWeight: FontWeight.w800)),
                ]),
                Text('بلاغ العميل يصل مشرف الفني أولاً ${x['slaHours']} ساعات، ثم يصعَّد إليك. بلاغات الفنيين تصلك مباشرة.', style: const TextStyle(fontSize: 12, color: Colors.black54, height: 1.5)),
                if (items.isEmpty) const Padding(padding: EdgeInsets.all(40), child: Center(child: Text('لا بلاغات', key: Key('tickets_empty'), style: TextStyle(color: Colors.black54)))),
                for (final t in items) _card(t),
              ]),
            ),
    );
  }
}

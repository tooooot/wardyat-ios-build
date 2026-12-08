import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import '../main.dart' show session;
import 'case_screen.dart';
import 'hub.dart';

/// البلاغات: ما وصل الإدارة (تصعيد العميل، تأخر المشرف، بلاغات الفنيين) مع زري «ثبت وعوّض» و«لم يثبت».
class TicketsAdminScreen extends StatefulWidget {
  const TicketsAdminScreen({super.key, this.shopToken, this.onShopTicket});
  /// شكاوى فنيي محل بعينه (المحل): بلا صندوق ولا قرار إداري
  final String? shopToken;
  final Future<void> Function(BuildContext, Map<String, dynamic>, List<Map<String, dynamic>>)? onShopTicket;

  @override
  State<TicketsAdminScreen> createState() => _TicketsAdminScreenState();
}

const _stLabel = {'open_supervisor': 'عند المحل', 'open_area': 'عند مشرف الحي', 'open_admin': 'عند الإدارة', 'resolved': 'حلّه المحل', 'upheld': 'ثبت وعُوّض', 'rejected': 'لم يثبت'};

class _TicketsAdminScreenState extends State<TicketsAdminScreen> {
  Map<String, dynamic>? data;
  String? err;
  String filter = 'open';

  @override
  void initState() {
    super.initState();
    final c = Api.peek(_path);
    if (c != null) _apply(c);
    load();
  }

  bool get _shop => widget.shopToken != null;
  bool get _area => session.user?['staff']?['role'] == 'area';
  String get _path => _shop ? '/api/partner/${widget.shopToken}/tickets' : '/api/admin/tickets?status=all';

  static bool _isOpen(Map<String, dynamic> t) => t['status'] == 'open_supervisor' || t['status'] == 'open_area' || t['status'] == 'open_admin';
  /// متأخرة: باقي أقل من ساعة عند المحل، أو أكثر من يوم عند الإدارة
  static bool _isLate(Map<String, dynamic> t) {
    final now = DateTime.now().millisecondsSinceEpoch;
    if (t['status'] == 'open_supervisor') return t['dueAt'] != null && (t['dueAt'] as num) - now < 3600000;
    if (t['status'] == 'open_area') return t['dueAt'] != null && (t['dueAt'] as num) - now < 3600000;
    return t['status'] == 'open_admin' && now - ((t['escalatedAt'] ?? t['createdAt'] ?? now) as num) > 86400000;
  }

  String _left(Map<String, dynamic> t) {
    if ((t['status'] == 'open_supervisor' || t['status'] == 'open_area') && t['dueAt'] != null) {
      final m = (((t['dueAt'] as num) - DateTime.now().millisecondsSinceEpoch) / 60000).round();
      return m <= 0 ? 'انتهت المهلة' : m < 60 ? 'باقي $m دقيقة' : 'باقي ${(m / 60).ceil()} ساعة';
    }
    return t['createdAt'] == null ? '' : _ago(t['createdAt'] as num);
  }

  Widget _steps(String status) {
    final at = status == 'open_supervisor' ? 0 : status == 'open_area' ? 1 : status == 'open_admin' ? 2 : 4;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(children: [
        for (final (i, n) in const [(0, 'المحل'), (1, 'المشرف'), (2, 'الإدارة'), (3, 'مغلقة')])
          Expanded(
            child: Container(
              margin: const EdgeInsets.symmetric(horizontal: 2),
              padding: const EdgeInsets.symmetric(vertical: 3),
              decoration: BoxDecoration(color: at == i ? const Color(0xFFFFD13C) : i < at ? const Color(0xFFBFE6D2) : const Color(0xFFE3E7F2), borderRadius: BorderRadius.circular(8)),
              child: Text(n, textAlign: TextAlign.center, style: TextStyle(fontSize: 13, fontWeight: at == i ? FontWeight.w900 : FontWeight.w400)),
            ),
          ),
      ]),
    );
  }

  void _apply(Map<String, dynamic> j) => setState(() { data = j; err = null; });

  Future<void> load() async {
    try {
      final j = await Api.get(_path);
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
      // اقتراح المشرف يملأ الخانة، ولا يتجاوز ما يمكن صرفه فعلاً (الرصيد والسقف)
      final asked = ((t['proposal'] as Map?)?['amount'] ?? 0) as num;
      final most = [asked, bal, cap].reduce((a, b) => a < b ? a : b);
      final ctl = TextEditingController(text: '${most < 0 ? 0 : most}');
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('تثبيت البلاغ'),
          content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('رصيد الصندوق $bal ريال، والسقف $cap ريال للبلاغ. اكتب 0 إن كان التعويض إصلاحاً فقط.', style: const TextStyle(fontSize: 13, height: 1.5)),
            if (asked > 0) Text('اقترح المشرف $asked ريال${asked > most ? '، ولا يمكن صرف أكثر من $most الآن' : ''}', key: const Key('ticket_asked'), style: const TextStyle(fontWeight: FontWeight.w900, color: Color(0xFFA14F00), height: 1.6)),
            const SizedBox(height: 8),
            TextField(key: const Key('ticket_amount'), controller: ctl, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: tr('مبلغ التعويض (ريال)'))),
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
    final open = t['status'] == 'open_admin' || t['status'] == 'open_area';
    final byWorker = t['reporter'] == 'worker';
    final log = (t['log'] as List).cast<Map<String, dynamic>>();
    return Card(
      key: Key('ticket_${t['id']}'),
      margin: const EdgeInsets.only(top: 10),
      shape: _isLate(t) ? RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: const BorderSide(color: Color(0xFFC8321E), width: 2)) : null,
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text('${t['categoryName']}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16))),
            if (!_isOpen(t)) Chip(label: Text(_stLabel[t['status']] ?? t['status'].toString()), visualDensity: VisualDensity.compact, backgroundColor: open ? const Color(0xFFFFE08A) : const Color(0xFFE3E8F3)),
          ]),
          Text('${byWorker ? 'من الفني' : 'من العميل'} · ${t['workerName']}${t['partnerName'] != null ? ' (${t['partnerName']})' : ''} · ${_ago(t['createdAt'] as num)}${(t['price'] ?? 0) > 0 ? ' · ${t['price']} ريال' : ''}', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66), height: 1.5)),
          if ((t['text'] ?? '').toString().isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(t['text'].toString(), style: const TextStyle(height: 1.5))),
          if (t['reopenText'] != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text('العميل بعد الإجراء: ${t['reopenText']}', style: const TextStyle(color: Color(0xFFB23C00), height: 1.5))),
          _steps('${t['status']}'),
          if (t['proposal'] != null) Text('اقتراح ${(t['proposal'] as Map)['by']}: ${(t['proposal'] as Map)['label']}', style: const TextStyle(fontWeight: FontWeight.w800)),
          if (!_shop && t['customerHeld'] == true && !_area) OutlinedButton(key: Key('unhold_${t['id']}'), onPressed: () async { try { await Api.post('/api/admin/tickets/${t['id']}/unhold', {}); await load(); } on ApiError catch (e) { _snack(e.message); } }, child: const Text('سدّد العميل: ارفع الإيقاف')),
          Row(children: [
            Expanded(child: Text('${(t['visits'] ?? 1)} زيارات${log.isNotEmpty ? ' · ${log.last['text']}' : ''}', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66), height: 1.6))),
            if (_isOpen(t)) Text(_left(t), style: TextStyle(fontWeight: FontWeight.w900, color: _isLate(t) ? const Color(0xFFC8321E) : Colors.black87)),
          ]),
          if (t['resolution'] != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text('القرار: ${const {'redo_same': 'إصلاح من الفني نفسه', 'replacement': 'فني بديل', 'compensate': 'تعويض من المحل', 'upheld': 'ثبت البلاغ', 'rejected': 'لم يثبت'}[(t['resolution'] as Map)['type']] ?? ''}${((t['resolution'] as Map)['amount'] ?? 0) > 0 ? ' · تعويض ${(t['resolution'] as Map)['amount']} ريال' : ''}', style: const TextStyle(fontWeight: FontWeight.w700))),
          OutlinedButton.icon(key: Key('tcase_${t['id']}'), onPressed: () => openCase(context, '${t['requestId']}').then((_) => load()), icon: const Icon(Icons.folder_open_outlined), label: const Text('ملف المشكلة')),
          // القرار والتعويض للإدارة وحدها: مشرف الحي يطّلع ويتصل
          if (_shop && t['canResolve'] == true && widget.onShopTicket != null) FilledButton(key: Key('solve_${t['id']}'), onPressed: () => widget.onShopTicket!(context, t, ((data!['team'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList()).then((_) => load()), child: const Text('حلّها')),
          if (!_shop && open && session.user?['staff']?['role'] != 'area') ...[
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
    final all = x == null ? <Map<String, dynamic>>[] : (x['items'] as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
    final groups = {'open': all.where(_isOpen).toList(), 'late': all.where(_isLate).toList(), 'closed': all.where((t) => !_isOpen(t)).toList()};
    // الأقرب انتهاءً أولاً
    groups['open']!.sort((a, b) => ((a['dueAt'] ?? a['createdAt'] ?? 0) as num).compareTo((b['dueAt'] ?? b['createdAt'] ?? 0) as num));
    final items = groups[filter]!;
    return Scaffold(
      appBar: hubBar(context, AppBar(title: const Text('البلاغات'), actions: [IconButton(onPressed: load, icon: const Icon(Icons.refresh))])),
      body: x == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(padding: const EdgeInsets.all(14), children: [
                Row(children: [
                  for (final f in const [('open', 'مفتوحة'), ('late', 'متأخرة'), ('closed', 'مغلقة')])
                    Padding(padding: const EdgeInsetsDirectional.only(end: 6), child: ChoiceChip(key: Key('tf_${f.$1}'), showCheckmark: false, label: Text('${f.$2} ${groups[f.$1]!.length}'), selected: filter == f.$1, onSelected: (_) => setState(() => filter = f.$1))),
                ]),
                if (!_shop && !_area) Text('الصندوق ${((x['fund'] ?? {})['balance'] ?? 0)} ريال', key: const Key('fund_balance'), style: const TextStyle(fontWeight: FontWeight.w800)),
                Text(_area ? 'تتابع وتتصل. المحل يحل أولاً، ثم الإدارة تقرر.' : _shop ? 'بلاغ العميل يصلك أولاً، وبعد ${x['slaHours'] ?? 4} ساعات ينتقل للإدارة.' : 'بلاغ العميل يصل مشرف الفني أولاً ${x['slaHours']} ساعات، ثم يصعَّد إليك. بلاغات الفنيين تصلك مباشرة.', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66), height: 1.5)),
                if (items.isEmpty) const Padding(padding: EdgeInsets.all(40), child: Center(child: Text('لا بلاغات', key: Key('tickets_empty'), style: TextStyle(color: Color(0xFF454E66))))),
                for (final t in items) _card(t),
              ]),
            ),
    );
  }
}

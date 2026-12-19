import 'send_invite.dart';
import 'dart:async';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import '../realtime.dart';
import 'ext.dart';
import 'services.dart';
import 'net/areas.dart' show AreasScreen, AreaScreen;

/// غرفة العمليات: طلب واحد بكل تفاصيله ومحلاته. الموظف يراسل المحلات من واتساب ويسجّل ردودها هنا (بدل الوكيل الآلي).
class OpsRequestScreen extends StatefulWidget {
  final String requestId;
  const OpsRequestScreen({super.key, required this.requestId});

  @override
  State<OpsRequestScreen> createState() => _OpsRequestScreenState();
}

class _OpsRequestScreenState extends State<OpsRequestScreen> {
  Map<String, dynamic>? d;
  String? err;
  bool busy = false;
  StreamSubscription<RtEvent>? _sub;
  Timer? _t;

  static const _status = {
    'searching': 'يبحث', 'waiting': 'بانتظار مرشّح', 'open': 'عروض الفنيين', 'assigned': 'مقبول', 'enroute': 'في الطريق', 'arrived': 'وصل',
    'inspecting': 'يعاين', 'done': 'منتهٍ', 'cancelled': 'مُلغى',
  };
  static const _ref = {'sent': 'أُرسل الطلب', 'nominated': 'ردّ بعامل', 'declined': 'اعتذر', 'expired': 'انتهت المهلة'};

  @override
  void initState() {
    super.initState();
    load();
    _t = Timer.periodic(const Duration(seconds: 20), (_) => load());
    _sub = Realtime.events.listen((e) { if (mounted && e.type == 'alerts') load(); });
  }

  @override
  void dispose() {
    _t?.cancel();
    _sub?.cancel();
    super.dispose();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/requests/${widget.requestId}/detail');
      if (mounted) setState(() { d = j; err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _act(String path, [Map<String, dynamic> body = const {}, String? okMsg]) async {
    setState(() => busy = true);
    try {
      await Api.post(path, body);
      await load();
      if (okMsg != null && mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(okMsg)));
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _wa(Map<String, dynamic> s) async {
    try {
      await openExternal((s['app'] ?? s['wa']).toString());   // whatsapp:// يفتح واتساب مباشرة والرسالة جاهزة للإرسال
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('تعذّر فتح واتساب. تأكد أنه مثبّت على جوالك.')));
      return;
    }
    if (!mounted || !await confirmDidSend(context, '${s['name'] ?? ''}')) return;
    if (s['outboxId'] != null) await _act('/api/admin/outbox/${s['outboxId']}/mark');   // علّمناها مُرسلة بعد فتح واتساب فعلاً
  }

  Future<void> _reply(Map<String, dynamic> s) async {
    final name = TextEditingController();
    final phone = TextEditingController();
    var eta = 30;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, set) => AlertDialog(
          title: Text('ردّ ${s['shop']}'),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(controller: name, decoration: InputDecoration(labelText: tr('اسم العامل الذي رشّحوه'))),
            TextField(controller: phone, keyboardType: TextInputType.phone, textDirection: TextDirection.ltr, decoration: InputDecoration(labelText: tr('جوال العامل'), hintText: '05xxxxxxxx')),
            const SizedBox(height: 12),
            const Align(alignment: AlignmentDirectional.centerStart, child: Text('يصل خلال')),
            Wrap(spacing: 6, children: [for (final e in const [10, 20, 30, 45, 60]) ChoiceChip(label: Text('$e د'), selected: eta == e, onSelected: (_) => set(() => eta = e))]),
          ]),
          actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(key: const Key('ops_save_reply'), style: FilledButton.styleFrom(minimumSize: const Size(100, 44)), onPressed: () => Navigator.pop(ctx, true), child: const Text('تسجيل'))],
        ),
      ),
    );
    if (ok == true) await _act('/api/admin/referrals/${s['refId']}/nominate', {'name': name.text.trim(), 'phone': phone.text.trim(), 'eta': eta}, 'سُجّل الرد وأُبلغ العميل');
  }

  Future<void> _confirm(String q, Future<void> Function() go) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(content: Text(q), actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('لا')), FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(80, 44)), onPressed: () => Navigator.pop(ctx, true), child: const Text('نعم'))]),
    );
    if (ok == true) await go();
  }

  @override
  Widget build(BuildContext context) {
    final r = d;
    return Scaffold(
      appBar: AppBar(title: const Text('الطلب'), actions: [IconButton(onPressed: load, icon: const Icon(Icons.refresh))]),
      body: r == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : RefreshIndicator(onRefresh: load, child: ListView(padding: const EdgeInsets.all(12), children: _body(r))),
    );
  }

  List<Widget> _body(Map<String, dynamic> r) {
    final cs = Theme.of(context).colorScheme;
    final status = r['status'] as String;
    final open = ['searching', 'waiting', 'open'].contains(status);
    final shops = (r['shops'] as List).cast<Map<String, dynamic>>();
    final mins = ((DateTime.now().millisecondsSinceEpoch - (r['createdAt'] as num)) / 60000).round();
    final lat = r['lat'], lng = r['lng'];
    // أين وصل الحل: مشرف ← محل ← فني ← وصل
    final stage = const ['arrived', 'inspecting', 'quoted', 'working', 'awaiting_payment', 'done'].contains(status) ? 3 : const ['assigned', 'enroute'].contains(status) ? 2 : shops.isNotEmpty ? 1 : 0;
    return [
      if (status != 'cancelled')
        Card(
          key: const Key('ops_stage'),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
            child: Row(children: [
              for (var i = 0; i < 4; i++)
                Expanded(
                  child: Column(children: [
                    Container(height: 7, margin: const EdgeInsets.symmetric(horizontal: 2), decoration: BoxDecoration(borderRadius: BorderRadius.circular(4), color: i < stage ? const Color(0xFF2E9E5B) : i == stage ? const Color(0xFFFB8C00) : const Color(0xFFDFE3EE))),
                    const SizedBox(height: 4),
                    Text(const ['مشرف', 'محل', 'فني متصل', 'وصل'][i], style: TextStyle(fontSize: 12, fontWeight: i == stage ? FontWeight.w900 : FontWeight.w400)),
                  ]),
                ),
            ]),
          ),
        ),
      if (open && r['recruit'] != null)
        Padding(padding: const EdgeInsets.only(bottom: 4), child: FilledButton.icon(key: const Key('ops_assign_sup'), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48), backgroundColor: const Color(0xFFFFD13C), foregroundColor: const Color(0xFF1A2033)), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => r['districtId'] != null ? AreaScreen(id: '${r['districtId']}') : const AreasScreen())), icon: const Icon(Icons.how_to_reg_outlined), label: const Text('عيّن مشرفاً للحي', style: TextStyle(fontWeight: FontWeight.w900)))),
      Card(
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Text(craftName(r['craft']), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
              const SizedBox(width: 10),
              Chip(label: Text(_status[status] ?? status), visualDensity: VisualDensity.compact),
              const Spacer(),
              Text('منذ $mins د', style: const TextStyle(color: Color(0xFF454E66))),
            ]),
            if (((r['services'] ?? []) as List).isNotEmpty) ...[const SizedBox(height: 8), ServiceChips(r['services'], size: 22)],
            if ((r['desc'] ?? '').toString().isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(r['desc'].toString())),
            const SizedBox(height: 10),
            Wrap(spacing: 8, runSpacing: 6, children: [
              if (r['recruit'] != null) FilledButton.icon(key: const Key('ops_recruit'), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => r['districtId'] != null ? AreaScreen(id: '${r['districtId']}') : const AreasScreen())), icon: const Icon(Icons.person_add_alt_1_outlined, size: 18), label: Text('جنّد في المنطقة (متاح ${r['recruit']['have']} من ${r['recruit']['min']})')),
              if (r['customerPhone'] != null) OutlinedButton.icon(onPressed: () => openExternal(waUrl('${r['customerPhone']}')), icon: const Icon(Icons.chat, size: 18), label: const Text('راسل العميل')),
              OutlinedButton.icon(onPressed: () => openExternal('https://www.google.com/maps/search/?api=1&query=$lat,$lng'), icon: const Icon(Icons.place_outlined, size: 18), label: const Text('موقع العميل')),
            ]),
            if ((r['events'] as List).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text('آخر حدث: ${(r['events'] as List).last['text']}', style: TextStyle(color: cs.onSurfaceVariant, fontSize: 13))),
          ]),
        ),
      ),
      const SizedBox(height: 8),
      Text('المحلات (${shops.length}) — الجولة ${r['round']} من ${r['maxRounds']}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
      const SizedBox(height: 6),
      if (shops.isEmpty) const Padding(padding: EdgeInsets.all(16), child: Text('لم يُراسَل أي محل بعد. اضغط «توسيع البحث».', style: TextStyle(color: Color(0xFF454E66)))),
      for (final s in shops) _shop(s, open),
      const SizedBox(height: 10),
      if (open) ...[
        FilledButton.icon(key: const Key('ops_expand'), onPressed: busy ? null : () => _act('/api/admin/requests/${r['id']}/expand', {'n': 10}, 'أُضيفت محلات جديدة للقائمة أعلاه'), icon: const Icon(Icons.add_business_outlined), label: const Text('توسيع البحث لمحلات أخرى')),
        const SizedBox(height: 8),
        OutlinedButton(key: const Key('ops_close'), style: OutlinedButton.styleFrom(foregroundColor: cs.error), onPressed: busy ? null : () => _confirm('إغلاق الطلب كغير مغطّى وإبلاغ العميل؟', () => _act('/api/admin/requests/${r['id']}/close', {}, 'أُغلق الطلب')), child: const Text('إغلاق الطلب')),
      ],
    ];
  }

  Widget _shop(Map<String, dynamic> s, bool open) {
    final st = s['status'] as String;
    final nom = s['nominated'] as Map<String, dynamic>?;
    final live = open && (st == 'sent' || st == 'expired');
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text('${s['shop']} · ${s['km']} كم', style: const TextStyle(fontWeight: FontWeight.w800))),
            Chip(
              label: Text(st == 'sent' && s['sent'] != true ? 'لم تُرسل رسالتك' : _ref[st] ?? st, style: const TextStyle(fontSize: 13)),
              backgroundColor: st == 'nominated' ? const Color(0xFFD7F0DD) : (st == 'sent' && s['sent'] != true ? const Color(0xFFFFE6C7) : null),
              visualDensity: VisualDensity.compact,
            ),
          ]),
          if (nom != null) Text('العامل: ${nom['name']} · +${nom['phone']} · يصل خلال ${nom['eta']} د', style: const TextStyle(color: Color(0xFF1E8E3E), fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          Wrap(spacing: 8, runSpacing: 6, children: [
            FilledButton.icon(key: Key('ops_wa_${s['refId']}'), style: FilledButton.styleFrom(minimumSize: const Size(190, 44), backgroundColor: const Color(0xFF25D366), foregroundColor: Colors.white), onPressed: busy ? null : () => _wa(s), icon: const Icon(Icons.send, size: 18), label: Text(s['sent'] == true ? 'أعد الإرسال على واتساب' : 'أرسل على واتساب')),
            if (live) OutlinedButton(key: Key('ops_reply_${s['refId']}'), onPressed: busy ? null : () => _reply(s), child: const Text('سجّل ردّ المحل')),
            if (live && st == 'sent') TextButton(onPressed: busy ? null : () => _act('/api/admin/referrals/${s['refId']}/decline', {}, 'سُجّل اعتذار المحل'), child: const Text('اعتذر')),
            OutlinedButton(onPressed: () => openExternal(waUrl('${s['phone']}')), child: const Icon(Icons.chat, size: 18)),
          ]),
        ]),
      ),
    );
  }
}

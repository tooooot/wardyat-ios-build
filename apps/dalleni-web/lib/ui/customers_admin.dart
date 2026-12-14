import 'dart:async';
import 'net/control_screen.dart';
import '../realtime.dart';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'ext.dart';
import 'hub.dart';
import 'ops_request.dart';
import '../main.dart' show session;

const _st = {'searching': 'يبحث', 'open': 'مفتوح', 'waiting': 'انتظار', 'assigned': 'مقبول', 'enroute': 'في الطريق', 'arrived': 'وصل', 'inspecting': 'كشف', 'quoted': 'عرض سعر', 'working': 'تنفيذ', 'awaiting_payment': 'بانتظار الدفع', 'done': 'منتهٍ', 'cancelled': 'ملغى'};

/// العملاء حسب المنطقة: الحي من آخر طلب لكل عميل. مشرف المناطق يرى أحياءه فقط (الخادم يصفّي).
class CustomersAdminView extends StatefulWidget {
  const CustomersAdminView({super.key});

  @override
  State<CustomersAdminView> createState() => _CustomersAdminViewState();
}

class _CustomersAdminViewState extends State<CustomersAdminView> {
  Map<String, dynamic>? data;
  String filter = '';   // معرّف الحي، أو فارغ للكل
  String? err;
  StreamSubscription<RtEvent>? _rt;

  @override
  void dispose() {
    _rt?.cancel();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    _rt = Realtime.events.listen((e) { if (mounted && e.type == 'people') load(); });   // من سجّل الآن يظهر فوراً
    final c = Api.peek('/api/admin/customers');
    if (c != null) data = c;
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/customers${filter.isEmpty ? '' : '?district=$filter'}');
      if (mounted) setState(() { data = j; err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _control(Map<String, dynamic> c) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => ControlScreen(role: 'customer', id: '${c['userId']}', name: '${c['name'] ?? 'عميل'}')));
    if (mounted) await load();
  }

  @override
  Widget build(BuildContext context) {
    final d = data;
    if (d == null) return Center(child: err != null ? Text(err!) : const CircularProgressIndicator());
    final dists = (d['districts'] as List).cast<Map<String, dynamic>>();
    final items = (d['items'] as List).cast<Map<String, dynamic>>();
    final total = filter.isEmpty ? d['total'] : dists.where((x) => (x['id'] ?? '-') == filter).fold<int>(0, (a, x) => a + (x['count'] as int));
    return RefreshIndicator(
      onRefresh: load,
      child: ListView(padding: const EdgeInsets.all(12), children: [
        Text('العملاء: $total', key: const Key('customers_total'), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900)),
        const SizedBox(height: 8),
        Wrap(spacing: 8, runSpacing: 6, children: [
          ChoiceChip(key: const Key('cust_all'), label: Text('الكل (${d['total']})'), selected: filter.isEmpty, onSelected: (_) { setState(() => filter = ''); load(); }),
          for (final x in dists)
            ChoiceChip(key: Key('cust_d_${x['id'] ?? '-'}'), label: Text('${x['name']} (${x['count']})'), selected: filter == (x['id'] ?? '-'), onSelected: (_) { setState(() => filter = (x['id'] ?? '-') as String); load(); }),
        ]),
        const SizedBox(height: 8),
        if (items.isEmpty) const Padding(padding: EdgeInsets.all(24), child: Center(child: Text('لا عملاء في هذه المنطقة بعد', style: TextStyle(color: Color(0xFF454E66))))),
        for (final c in items)
          Card(
            key: Key('cust_${c['userId']}'),
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                // الضغط على الاسم يفتح سجله وقراراته (للمالك)
                InkWell(
                  key: Key('cust_name_${c['userId']}'),
                  onTap: session.user?['staff']?['role'] == 'owner' ? () => _control(c) : null,
                  child: Row(children: [
                    Expanded(child: Text((c['name'] as String).isEmpty ? 'عميل' : c['name'], style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
                    if (session.user?['staff']?['role'] == 'owner') const Icon(Icons.chevron_left, color: Color(0xFF454E66)),
                  ]),
                ),
                if ('${c['state'] ?? ''}'.isNotEmpty) Text('${c['state']}', style: const TextStyle(color: Colors.red, fontWeight: FontWeight.w800)),
                const SizedBox(height: 2),
                Text(c['lastRequestId'] == null ? 'سجّل ${_day(c['createdAt'])} · لم يطلب بعد' : '${c['district']} · ${craftName(c['craft'])} · ${_st[c['lastStatus']] ?? c['lastStatus']} · ${c['requests']} طلب', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
                const SizedBox(height: 8),
                Wrap(spacing: 8, runSpacing: 6, children: [
                  if (c['phone'] != null) FilledButton.icon(key: Key('cust_call_${c['userId']}'), style: FilledButton.styleFrom(minimumSize: const Size(0, 42)), onPressed: () => openExternal(waUrl('${c['phone']}')), icon: const Icon(Icons.chat, size: 18), label: const Text('واتساب')),
                  if (c['lastRequestId'] != null && const ['owner', 'ops'].contains(session.user?['staff']?['role']))
                    OutlinedButton(key: Key('cust_req_${c['userId']}'), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => OpsRequestScreen(requestId: '${c['lastRequestId']}'))), child: const Text('آخر طلب')),
                  if (session.user?['staff']?['role'] == 'owner')
                    OutlinedButton.icon(key: Key('cust_control_${c['userId']}'), onPressed: () => _control(c), icon: const Icon(Icons.tune, size: 18), label: const Text('تحكّم')),
                ]),
              ]),
            ),
          ),
      ]),
    );
  }
}

String _day(dynamic ms) {
  final t = DateTime.fromMillisecondsSinceEpoch((ms as num?)?.toInt() ?? 0);
  return '${t.year}-${t.month.toString().padLeft(2, '0')}-${t.day.toString().padLeft(2, '0')}';
}

class CustomersAdminScreen extends StatelessWidget {
  const CustomersAdminScreen({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(appBar: hubBar(context, AppBar(title: const Text('العملاء حسب المنطقة'))), body: const CustomersAdminView());
}

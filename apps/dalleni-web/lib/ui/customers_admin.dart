import 'net/control_screen.dart';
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

  @override
  void initState() {
    super.initState();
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
        if (items.isEmpty) const Padding(padding: EdgeInsets.all(24), child: Center(child: Text('لا عملاء في هذه المنطقة بعد', style: TextStyle(color: Colors.black54)))),
        for (final c in items)
          Card(
            key: Key('cust_${c['userId']}'),
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text((c['name'] as String).isEmpty ? 'عميل' : c['name'], style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                const SizedBox(height: 2),
                Text('${c['district']} · ${craftName(c['craft'])} · ${_st[c['lastStatus']] ?? c['lastStatus']} · ${c['requests']} طلب', style: const TextStyle(fontSize: 13, color: Colors.black54)),
                if (c['lastRequestId'] != null && const ['owner', 'ops'].contains(session.user?['staff']?['role']))
                  Align(alignment: AlignmentDirectional.centerStart, child: OutlinedButton(key: Key('cust_req_${c['userId']}'), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => OpsRequestScreen(requestId: '${c['lastRequestId']}'))), child: const Text('طلبها'))),
                if (session.user?['staff']?['role'] == 'owner')
                  Align(alignment: AlignmentDirectional.centerStart, child: OutlinedButton.icon(key: Key('cust_control_${c['userId']}'), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => ControlScreen(role: 'customer', id: '${c['userId']}', name: '${c['name'] ?? 'عميل'}'))), icon: const Icon(Icons.tune, size: 18), label: const Text('تحكّم'))),
                if (c['phone'] != null) ...[
                  const SizedBox(height: 8),
                  FilledButton.icon(key: Key('cust_call_${c['userId']}'), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(44)), onPressed: () => openExternal('tel:+${c['phone']}'), icon: const Icon(Icons.call), label: const Text('اتصال')),
                ],
              ]),
            ),
          ),
      ]),
    );
  }
}

class CustomersAdminScreen extends StatelessWidget {
  const CustomersAdminScreen({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(appBar: hubBar(context, AppBar(title: const Text('العملاء حسب المنطقة'))), body: const CustomersAdminView());
}

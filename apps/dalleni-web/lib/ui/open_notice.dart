// موضع تنفيذ كل إشعار: من الجرس ومن الضغط على إشعار الجوال. لا سطر يُغلق الصفحة بلا أثر.
import 'dart:async';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import '../main.dart' show session, navKey, navy;
import '../realtime.dart';
import 'case_screen.dart';
import 'chat.dart';
import 'collections.dart';
import 'ext.dart';
import 'net/common.dart';
import 'net/network_admin.dart';
import 'net/shop_home.dart';
import 'request_screen.dart';
import 'staff_home.dart' show staffGo;
import 'tickets_admin.dart';
import 'worker_home.dart' show workerEarningsRoute;

const _customerKinds = {'offer', 'bill', 'enroute', 'pay', 'warranty', 'confirm'};

Future<void> _push(BuildContext c, Widget w) => Navigator.of(c).push(MaterialPageRoute(builder: (_) => w));

String? get _shopToken => session.net?['shop']?['token']?.toString();

/// بلاغ المحل: يُجلب ثم تُفتح صفحة حلّه
Future<void> _shopTicket(BuildContext c, String? id) async {
  final token = _shopToken;
  if (token == null) return _push(c, const TicketsAdminScreen());
  final j = await call(c, () => Api.get('/api/partner/$token/tickets'));
  if (j == null || !c.mounted) return;
  final t = maps(j['items']).where((x) => id == null || id.isEmpty || x['id'] == id).firstOrNull;
  if (t == null) return toast(c, 'هذا البلاغ أُغلق');
  await _push(c, ShopTicketScreen(token: token, ticket: t, team: maps(j['team'])));
}

Future<void> _pendingWorker(BuildContext c, String? id) async {
  final token = _shopToken;
  if (token == null) return;
  final j = await call(c, () => Api.get('/api/partner/$token/state'));
  if (j == null || !c.mounted) return;
  final w = maps(j['workers']).where((x) => x['verified'] != true && x['claimed'] == true && (id == null || id.isEmpty || x['id'] == id)).firstOrNull;
  if (w == null) return toast(c, 'لا فني ينتظر الآن');
  await _push(c, PendingWorkerScreen(token: token, worker: w));
}

Future<void> openNotice(BuildContext c, Map<String, dynamic> i) async {
  final kind = '${i['kind']}';
  if (_customerKinds.contains(kind) && i['requestId'] != null) return _push(c, RequestScreen(requestId: '${i['requestId']}'));
  if (kind.startsWith('sup_')) return _push(c, const NetworkAdminScreen());
  switch (kind) {
    case 'case':
      await openCase(c, '${i['requestId']}');
    case 'action' || 'new_user':
      staffGo(c, '${i['go']}');
    case 'shop_ticket' || 'shop_escalated':
      await _shopTicket(c, i['ticketId']?.toString());
    case 'pending_worker':
      await _pendingWorker(c, i['workerId']?.toString());
    case 'area_ticket' || 'area_worker':
      await _push(c, const TicketsAdminScreen());
    case 'collect':
      await _push(c, const CollectionsScreen());
    case 'work_ticket':
      await _push(c, WorkerTicketScreen(notice: i));
    case 'dues' || 'pay_rejected' || 'pay_ok':
      await Navigator.of(c).push(workerEarningsRoute());
    case 'est_ticket':
      await _push(c, Scaffold(appBar: AppBar(title: const Text('بلاغ على عامل')), body: ListView(padding: const EdgeInsets.all(16), children: [InfoRow(icon: Icons.flag, title: 'بلاغ على أحد عمالك', sub: '${i['sub'] ?? ''}'), const Padding(padding: EdgeInsets.all(8), child: Text('الرد عند المحل. تابعه في تبويب «البلاغات».'))])));
    default:
      Navigator.of(c).popUntil((r) => r.isFirst);
  }
}

/// نقرة على إشعار الجوال: بياناته ← السطر المقابل. إشعارات الطلبات يفتحها شاشتا العميل والفني نفساهما
Map<String, dynamic>? noticeFromPush(Map<String, dynamic> d) {
  final type = '${d['type']}', kind = '${d['kind']}', id = '${d['id'] ?? ''}';
  return switch (type) {
    'shop' => {'kind': kind == 'worker' ? 'pending_worker' : session.partnerEst ? 'est_ticket' : 'shop_ticket', 'ticketId': id},
    'area' => {'kind': 'area_ticket'},
    'actions' => {'kind': 'action', 'go': 'today'},
    'alerts' => {'kind': 'action', 'go': 'today'},
    'dues' || 'payment' => {'kind': 'dues'},
    'collect' => {'kind': 'collect'},
    'case' => {'kind': 'case', 'requestId': id},
    'warranty' => {'kind': 'warranty_push'},
    _ => null,
  };
}

StreamSubscription<RtEvent>? _taps;
void listenPushTaps() {
  _taps ??= Realtime.events.listen((e) async {
    if (e.type != 'open') return;
    var n = noticeFromPush(e.data);
    final c = navKey.currentContext;
    if (n == null || c == null) return;
    // «بلاغ على عملك»: تفاصيله من قائمة الإشعارات
    if (n['kind'] == 'warranty_push') {
      try {
        n = maps((await Api.get('/api/me/notices'))['items']).where((x) => x['kind'] == 'work_ticket' && '${x['requestId']}' == '${e.data['id']}').firstOrNull;
      } on ApiError catch (_) {
        return;
      }
    }
    if (n != null && c.mounted) await openNotice(c, n);
  });
}

/// بلاغ على عمل الفني: ما قاله العميل، واتصال ومحادثة
class WorkerTicketScreen extends StatelessWidget {
  const WorkerTicketScreen({super.key, required this.notice});
  final Map<String, dynamic> notice;

  @override
  Widget build(BuildContext context) {
    final phone = '${notice['customerPhone'] ?? ''}';
    return Scaffold(
      appBar: AppBar(title: const Text('بلاغ على عملك')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        InfoRow(icon: Icons.flag, title: '${notice['craft'] ?? ''} · ${notice['customerName'] ?? ''}', sub: '${notice['text'] ?? ''}'.isEmpty ? 'لم يكتب تفاصيل' : '${notice['text']}'),
        const Padding(padding: EdgeInsets.symmetric(vertical: 10), child: Text('اتصل بالعميل وأصلح المشكلة.', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800))),
        if (phone.isNotEmpty) FilledButton.icon(key: const Key('wt_call'), onPressed: () => safeOpen(context, 'tel:+$phone'), icon: const Icon(Icons.call), label: const Text('اتصل بالعميل')),
        const SizedBox(height: 10),
        OutlinedButton.icon(key: const Key('wt_case'), onPressed: () => openCase(context, '${notice['requestId']}'), icon: const Icon(Icons.folder_open_outlined, color: navy), label: const Text('ملف المشكلة')),
        const SizedBox(height: 10),
        OutlinedButton.icon(key: const Key('wt_chat'), onPressed: () => _push(context, ChatScreen(requestId: '${notice['requestId']}', worker: true, peer: 'العميل')), icon: const Icon(Icons.chat_outlined, color: navy), label: const Text('محادثة')),
      ]),
    );
  }
}

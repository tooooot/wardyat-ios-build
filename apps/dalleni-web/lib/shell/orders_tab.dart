import 'package:flutter/material.dart';
import '../api.dart';
import 'next_action.dart';
import 'order_chat_screen.dart';
import 'ds.dart';
import '../ui/chase_screen.dart' show ChaseOrderBar;
import '../ui/request_screen.dart' show RequestScreen;

/// تبويب «الطلبات» في الغلاف الجديد: قائمة طلبات المستخدم، ولمس الطلب يفتحه كمحادثة.
/// العميل: طلبه النشط. الفني: طلباته المسندة. بقية الأدوار صفحة مؤقتة حتى تُنقل شاشاتها.
const _statusAr = {
  'open': 'بانتظار فني', 'searching': 'جارٍ البحث عن فني', 'waiting': 'بانتظار الرد', 'assigned': 'تم إسناد فني', 'enroute': 'الفني في الطريق',
  'arrived': 'وصل الفني', 'working': 'قيد العمل', 'quoted': 'بانتظار موافقتك على السعر', 'done': 'منتهٍ', 'cancelled': 'ملغي', 'expired': 'انتهت المهلة',
};

class ShellOrdersTab extends StatefulWidget {
  final String role;
  /// للمحل: رمز لوحته (يجلب طلباته من /api/partner/<token>/orders)
  final String? shopToken;
  /// يفتح طلباً بعينه فور التحميل (من صفحة البروتوتايب المدمجة)، ثم يعود [popAfter] لما قبلها
  final String? autoOpen;
  final bool popAfter;
  const ShellOrdersTab({super.key, required this.role, this.shopToken, this.autoOpen, this.popAfter = false});

  @override
  State<ShellOrdersTab> createState() => _ShellOrdersTabState();
}

class _ShellOrdersTabState extends State<ShellOrdersTab> {
  List<Map<String, dynamic>>? _items;
  String? _err;
  bool _autoDone = false;

  bool get _supported => const {'cust', 'tech', 'shop', 'sup', 'own'}.contains(widget.role);

  @override
  void initState() {
    super.initState();
    if (_supported) _load();
  }

  Future<List<Map<String, dynamic>>> _fetch() async {
    if (widget.role == 'cust') {
      final j = await Api.get('/api/requests/active');
      final r = j['request'];
      return r is Map ? [Map<String, dynamic>.from(r)] : [];
    }
    if (widget.role == 'shop') {
      final j = await Api.get('/api/partner/${widget.shopToken}/orders');
      return [for (final x in (j['items'] as List? ?? const [])) if (x is Map) Map<String, dynamic>.from(x)];
    }
    if (widget.role == 'sup' || widget.role == 'own') {
      final j = await Api.get('/api/admin/requests');
      return [for (final x in (j['items'] as List? ?? const [])) if (x is Map) Map<String, dynamic>.from(x)];
    }
    final j = await Api.get('/api/worker/requests');
    return [for (final x in (j['assigned'] as List? ?? const [])) if (x is Map) Map<String, dynamic>.from(x)];
  }

  Future<void> _load() async {
    try {
      final l = await _fetch();
      if (mounted) setState(() { _items = l; _err = null; });
      if (widget.autoOpen != null && !_autoDone) {
        _autoDone = true;
        final r = l.where((x) => '${x['id']}' == widget.autoOpen).firstOrNull;
        if (r != null && mounted) await _open(r);
      }
    } on ApiError catch (e) {
      if (mounted) setState(() => _err = e.message);
    }
  }

  Widget _bar(Map<String, dynamic> req) {
    final a = nextAction(widget.role, req);
    final chase = widget.role == 'cust' ? const SizedBox.shrink() : ChaseOrderBar(requestId: '${req['id']}');
    if (a == null) return chase;
    return Column(mainAxisSize: MainAxisSize.min, children: [chase, Material(
      color: Colors.white,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
        child: Row(children: [
          const Text('إجراؤك التالي', style: TextStyle(fontSize: 12, color: Color(0xFF8A90A2))),
          const SizedBox(width: 10),
          Expanded(child: FilledButton(key: const Key('next_action'), onPressed: () => _do(a, req), child: Text(a.label))),
        ]),
      ),
    )]);
  }

  Future<void> _do(NextAction a, Map<String, dynamic> req) async {
    final id = '${req['id']}';
    if (a.kind == 'open') {
      await Navigator.of(context).push(MaterialPageRoute(builder: (_) => RequestScreen(requestId: id)));
      return;
    }
    try {
      await Api.post('/api/worker/requests/$id/status', {'status': a.status});
      if (mounted) await _load();
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  Future<void> _open(Map<String, dynamic> r) async {
    final id = '${r['id']}';
    await Navigator.of(context).push(MaterialPageRoute(
      builder: (_) => OrderChatScreen(
        requestId: id,
        side: const {'cust': 'c', 'tech': 't', 'shop': 'shop', 'sup': 'sup', 'own': 'own'}[widget.role] ?? 't',
        actionBar: (req) => _bar(req),
        chatPath: widget.role == 'cust' ? '/api/requests/$id/chat' : widget.role == 'tech' ? '/api/worker/requests/$id/chat' : null,
        loader: widget.role == 'cust' ? null : () async => (await _fetch()).where((x) => '${x['id']}' == id).firstOrNull,
      ),
    ));
    if (widget.popAfter && mounted && Navigator.of(context).canPop()) Navigator.of(context).pop();
  }

  Color _sideColor(Map<String, dynamic> r) {
    final st = '${r['status']}';
    if (const {'disputed', 'cancelled', 'rejected', 'frozen'}.contains(st)) return Ds.bad;
    if (st == 'done') return Ds.ok;
    if (const {'quoted', 'awaiting_payment', 'inspecting'}.contains(st)) return Ds.amber;
    return Ds.brand;
  }

  @override
  Widget build(BuildContext context) {
    if (!_supported) return Center(key: const Key('orders_soon'), child: Text('الطلبات لهذا الدور قريباً'));
    if (_err != null) return Column(children: [const ShSection('الطلبات'), Padding(padding: const EdgeInsets.all(24), child: Text(_err!, key: const Key('orders_err'), style: const TextStyle(color: Ds.mut)))]);
    final l = _items;
    if (l == null) return const Center(child: CircularProgressIndicator());
    if (l.isEmpty) return Column(crossAxisAlignment: CrossAxisAlignment.start, children: const [ShSection('الطلبات'), Padding(padding: EdgeInsets.fromLTRB(16, 12, 16, 0), child: Text('لا طلبات بعد', key: Key('orders_empty'), style: TextStyle(color: Ds.mut)))]);
    return ListView(
      padding: const EdgeInsets.only(bottom: 16),
      children: [
        const ShSection('الطلبات'),
        for (final r in l)
          ShCard(
            key: Key('order_${r['id']}'),
            side: _sideColor(r),
            onTap: () => _open(r),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${r['craftName'] ?? craftName(r['craft'])}${'${r['desc'] ?? ''}'.isEmpty ? '' : ' · ${r['desc']}'}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
              const SizedBox(height: 2),
              Text('${r['statusText'] ?? _statusAr['${r['status']}'] ?? 'قيد المتابعة'}', style: const TextStyle(fontSize: 13, color: Ds.mut)),
              if (r['price'] != null) Text('السعر ${r['price']} ريال', style: const TextStyle(fontSize: 13, color: Ds.mut)),
            ]),
          ),
      ],
    );
  }
}

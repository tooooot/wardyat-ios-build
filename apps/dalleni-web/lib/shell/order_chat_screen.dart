import 'dart:async';
import 'package:flutter/material.dart';
import '../api.dart';
import 'order_chat.dart';
import 'order_log.dart';

/// شاشة الطلب كمحادثة: تجلب الطلب الحقيقي وتعرض أحداثه بأسلوب واتساب، وتتحدّث كل ١٠ ثوانٍ.
/// [side] جهة المشاهد: c عميل، t فني، shop محل، sup مشرف، own مالك.
class OrderChatScreen extends StatefulWidget {
  final String requestId;
  final String side;
  final String path; // مسار جلب الطلب، الافتراضي مسار العميل
  final Widget Function(Map<String, dynamic> request)? actionBar;
  final void Function(OrderLine line)? onPerson;
  final Duration refresh;
  /// بديل عن الجلب بالمسار (للفني: الطلب يأتي ضمن قائمته)
  final Future<Map<String, dynamic>?> Function()? loader;
  const OrderChatScreen({super.key, required this.requestId, this.side = 'c', this.path = '/api/requests', this.actionBar, this.onPerson, this.loader, this.refresh = const Duration(seconds: 10)});

  @override
  State<OrderChatScreen> createState() => _OrderChatScreenState();
}

class _OrderChatScreenState extends State<OrderChatScreen> {
  Map<String, dynamic>? _req;
  String? _err;
  Timer? _t;

  @override
  void initState() {
    super.initState();
    _load();
    _t = Timer.periodic(widget.refresh, (_) => _load());
  }

  @override
  void dispose() {
    _t?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final j = widget.loader != null ? await widget.loader!() : await Api.get('${widget.path}/${widget.requestId}');
      if (mounted && j != null) setState(() { _req = j; _err = null; });
    } on ApiError catch (e) {
      if (mounted && _req == null) setState(() => _err = e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final r = _req;
    return Scaffold(
      appBar: AppBar(title: Text(r == null ? 'الطلب' : '${r['craftName'] ?? r['craft'] ?? 'الطلب'}')),
      body: r == null
          ? Center(child: _err == null ? const CircularProgressIndicator() : Text(_err!, key: const Key('order_err')))
          : OrderChatView(
              lines: orderLines((r['events'] as List?) ?? const [], viewerSide: widget.side),
              actionBar: widget.actionBar?.call(r),
              onPerson: widget.onPerson,
            ),
    );
  }
}

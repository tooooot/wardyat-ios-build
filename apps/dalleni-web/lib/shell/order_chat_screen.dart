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
  /// مسار المحادثة (GET يعيد messages، وPOST يرسل {text}). بلا مسار: العرض فقط
  final String? chatPath;
  /// بديل عن الجلب بالمسار (للفني: الطلب يأتي ضمن قائمته)
  final Future<Map<String, dynamic>?> Function()? loader;
  const OrderChatScreen({super.key, required this.requestId, this.side = 'c', this.path = '/api/requests', this.actionBar, this.onPerson, this.loader, this.chatPath, this.refresh = const Duration(seconds: 10)});

  @override
  State<OrderChatScreen> createState() => _OrderChatScreenState();
}

class _OrderChatScreenState extends State<OrderChatScreen> {
  Map<String, dynamic>? _req;
  List<dynamic> _chat = const [];
  final _text = TextEditingController();
  bool _sending = false;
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
    _text.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final j = widget.loader != null ? await widget.loader!() : await Api.get('${widget.path}/${widget.requestId}');
      List<dynamic> chat = _chat;
      if (widget.chatPath != null) {
        try { chat = ((await Api.get(widget.chatPath!))['messages'] as List?) ?? const []; } on ApiError { /* المحادثة تبدأ بعد قبول فني */ }
      }
      if (mounted && j != null) setState(() { _req = j; _chat = chat; _err = null; });
    } on ApiError catch (e) {
      if (mounted && _req == null) setState(() => _err = e.message);
    }
  }

  Future<void> _send() async {
    final t = _text.text.trim();
    if (t.isEmpty || _sending || widget.chatPath == null) return;
    setState(() => _sending = true);
    try {
      await Api.post(widget.chatPath!, {'text': t});
      _text.clear();
      await _load();
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Widget _input() => Material(
        color: Colors.white,
        shape: const Border(top: BorderSide(color: Color(0xFFE0E3EC))),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(10, 6, 6, 6),
          child: Row(children: [
            Expanded(child: TextField(key: const Key('order_input'), controller: _text, minLines: 1, maxLines: 3, textInputAction: TextInputAction.send, onSubmitted: (_) => _send(), decoration: const InputDecoration(hintText: 'اكتب رسالة', border: InputBorder.none))),
            IconButton(key: const Key('order_send'), onPressed: _sending ? null : _send, icon: const Icon(Icons.send, color: Color(0xFF25D366))),
          ]),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final r = _req;
    return Directionality(textDirection: TextDirection.rtl, child: Scaffold(
      appBar: AppBar(centerTitle: true, backgroundColor: const Color(0xFF233D7B), foregroundColor: Colors.white, title: Text(r == null ? 'الطلب' : '${r['craftName'] ?? (r['craft'] == null ? 'الطلب' : craftName(r['craft']))}')),
      body: r == null
          ? Center(child: _err == null ? const CircularProgressIndicator() : Text(_err!, key: const Key('order_err')))
          : OrderChatView(
              lines: orderLines((r['events'] as List?) ?? const [], viewerSide: widget.side, chat: _chat, workerName: '${(r['worker'] is Map ? r['worker']['name'] : null) ?? 'الفني'}'),
              actionBar: Column(mainAxisSize: MainAxisSize.min, children: [if (widget.actionBar != null) widget.actionBar!(r), if (widget.chatPath != null) _input()]),
              onPerson: widget.onPerson,
            ),
    ));
  }
}

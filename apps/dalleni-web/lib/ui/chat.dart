import 'dart:async';
import 'package:flutter/material.dart';
import '../api.dart';
import '../realtime.dart';
import 'widgets.dart';

/// دردشة الطلب بين العميل والفني. [worker] يحدد المسار والجانب.
class ChatScreen extends StatefulWidget {
  final String requestId;
  final bool worker;
  final String peer;
  /// محادثة الدعم: بلا طلب، تُوجَّه للمشرف أو الإدارة؛ [extra] يحمل الحرفة والموقع للتوجيه
  final bool support;
  final Map<String, dynamic> extra;
  const ChatScreen({super.key, required this.requestId, required this.worker, required this.peer, this.support = false, this.extra = const {}});

  @override
  State<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends State<ChatScreen> {
  final _text = TextEditingController();
  final _scroll = ScrollController();
  List<Map<String, dynamic>> _msgs = [];
  StreamSubscription<RtEvent>? _sub;
  bool _sending = false, _loaded = false;
  String? _err;

  Timer? _poll;
  String get _path => widget.support ? '/api/support' : widget.worker ? '/api/worker/requests/${widget.requestId}/chat' : '/api/requests/${widget.requestId}/chat';
  String get _me => widget.support ? 'user' : widget.worker ? 'worker' : 'customer';

  @override
  void initState() {
    super.initState();
    _load();
    if (widget.support) _poll = Timer.periodic(const Duration(seconds: 15), (_) => _load());
    _sub = Realtime.events.listen((e) {
      if (e.type != 'chat' || e.data['requestId'] != widget.requestId || !mounted) return;
      final m = Map<String, dynamic>.from(e.data['msg']);
      if (_msgs.any((x) => x['id'] == m['id'])) return;
      setState(() => _msgs = [..._msgs, m]);
      _down();
    });
  }

  @override
  void dispose() {
    _sub?.cancel();
    _poll?.cancel();
    _text.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _down() => WidgetsBinding.instance.addPostFrameCallback((_) {
        if (_scroll.hasClients) _scroll.jumpTo(_scroll.position.maxScrollExtent);
      });

  Future<void> _load() async {
    try {
      final j = await Api.get(_path);
      if (mounted) setState(() { _msgs = (j['messages'] as List).cast<Map<String, dynamic>>(); _loaded = true; _err = null; });
      _down();
    } on ApiError catch (e) {
      if (mounted) setState(() { _err = e.message; _loaded = true; });
    }
  }

  Future<void> _send() async {
    final t = _text.text.trim();
    if (t.isEmpty || _sending) return;
    setState(() { _sending = true; _err = null; });
    try {
      final j = await Api.post(_path, {'text': t, ...widget.extra});
      _text.clear();
      if (widget.support) { await _load(); return; }
      final m = Map<String, dynamic>.from(j['msg']);
      if (mounted && !_msgs.any((x) => x['id'] == m['id'])) setState(() => _msgs = [..._msgs, m]);
      _down();
    } on ApiError catch (e) {
      if (mounted) setState(() => _err = e.message);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    // الشريط يختفي مع لوحة المفاتيح حتى لا يأكل مساحة الكتابة
    final bar = MediaQuery.of(context).viewInsets.bottom > 0 ? null : roleNavBar(context, customerIndex: widget.support ? 0 : 1, workerIndex: 0);
    return Scaffold(
      appBar: AppBar(title: Text(widget.peer), centerTitle: true),
      bottomNavigationBar: bar,
      body: SafeArea(
        bottom: bar == null,
        child: Column(children: [
          Expanded(
            child: !_loaded
                ? const Center(child: CircularProgressIndicator())
                : _msgs.isEmpty
                    ? Center(child: Text(widget.support ? 'ابدأ المحادثة مع ${widget.peer}\nنردّ عادةً خلال ساعات' : 'ابدأ المحادثة مع ${widget.peer}', textAlign: TextAlign.center, style: TextStyle(color: cs.onSurfaceVariant, height: 1.6)))
                    : ListView.builder(
                        controller: _scroll,
                        padding: const EdgeInsets.all(12),
                        itemCount: _msgs.length,
                        itemBuilder: (_, i) {
                          final m = _msgs[i];
                          final mine = m['from'] == _me;
                          return Align(
                            alignment: mine ? AlignmentDirectional.centerStart : AlignmentDirectional.centerEnd,
                            child: Container(
                              margin: const EdgeInsets.symmetric(vertical: 3),
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                              constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * .75),
                              decoration: BoxDecoration(color: mine ? cs.primary : cs.surfaceContainerHighest, borderRadius: BorderRadius.circular(14)),
                              child: Text(m['text'].toString(), style: TextStyle(color: mine ? cs.onPrimary : cs.onSurface)),
                            ),
                          );
                        },
                      ),
          ),
          if (_err != null) Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Text(_err!, style: TextStyle(color: cs.error))),
          if (!widget.support) SizedBox(
            height: 40,
            child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 12), children: [
              for (final q in (widget.worker ? const ['في الطريق إليك', 'وصلت', 'أحتاج موقعك بدقة'] : const ['أين أنت الآن؟', 'أنا أمام الباب', 'تمام، بانتظارك']))
                Padding(padding: const EdgeInsetsDirectional.only(end: 8), child: ActionChip(label: Text(q), onPressed: _sending ? null : () { _text.text = q; _send(); })),
            ]),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 6, 12, 10),
            child: Row(children: [
              Expanded(
                child: TextField(
                  controller: _text,
                  maxLength: 500,
                  minLines: 1,
                  maxLines: 3,
                  textInputAction: TextInputAction.send,
                  onSubmitted: (_) => _send(),
                  decoration: InputDecoration(hintText: 'اكتب رسالة…', counterText: '', border: OutlineInputBorder(borderRadius: BorderRadius.circular(22)), contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10)),
                ),
              ),
              const SizedBox(width: 8),
              IconButton.filled(onPressed: _sending ? null : _send, icon: const Icon(Icons.send)),
            ]),
          ),
        ]),
      ),
    );
  }
}

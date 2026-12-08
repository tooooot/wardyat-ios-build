import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:image_picker/image_picker.dart';
import '../api.dart';
import '../realtime.dart';
import 'voice_widgets.dart';
import 'widgets.dart';

/// «ملف الطلب» كمحادثة طويلة على طريقة واتساب: شرح العميل بصوره وفيديوه، ثم أحداث الحالة، ثم رسائل من يشارك في الحل (العميل والفني والإدارة).
/// [worker] يحدد المسار والجانب، و[admin] للإدارة حين تتدخل.
class ChatScreen extends StatefulWidget {
  final String requestId;
  final bool worker;
  final bool admin;
  final String peer;
  /// محادثة الدعم: بلا طلب، تُوجَّه للمشرف أو الإدارة؛ [extra] يحمل الحرفة والموقع للتوجيه
  final bool support;
  final Map<String, dynamic> extra;
  const ChatScreen({super.key, required this.requestId, required this.worker, required this.peer, this.admin = false, this.support = false, this.extra = const {}});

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
  String get _root => widget.admin ? '/api/admin/requests/${widget.requestId}' : widget.worker ? '/api/worker/requests/${widget.requestId}' : '/api/requests/${widget.requestId}';
  String get _path => widget.support ? '/api/support' : '$_root/chat';
  String get _me => widget.support ? 'user' : widget.admin ? 'admin' : widget.worker ? 'worker' : 'customer';
  // الصور في مسار العميل والإدارة؛ الفني يقرؤها من مسار الطلب العام
  String get _mediaRoot => widget.admin ? '/api/admin/requests/${widget.requestId}' : '/api/requests/${widget.requestId}';

  @override
  void initState() {
    super.initState();
    // محادثة الدعم تُحمَّل مسبقاً بعد الدخول (customer_home)؛ إن توفّرت تظهر فوراً بلا دوّامة تحميل، ثم تُحدَّث من الخادم
    if (widget.support) { final c = Api.peek(_path); if (c != null) { _msgs = (c['messages'] as List).cast<Map<String, dynamic>>(); _loaded = true; } }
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

  Future<void> _post(Map<String, dynamic> body) async {
    setState(() { _sending = true; _err = null; });
    try {
      final j = await Api.post(_path, {...body, ...widget.extra});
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

  Future<void> _send() async {
    final t = _text.text.trim();
    if (t.isEmpty || _sending) return;
    await _post({'text': t});
  }

  Future<void> _attach() async {
    if (_sending) return;
    final src = await showModalBottomSheet<ImageSource>(
      context: context,
      builder: (_) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          ListTile(leading: const Icon(Icons.photo_camera_outlined), title: const Text('الكاميرا'), onTap: () => Navigator.pop(context, ImageSource.camera)),
          ListTile(leading: const Icon(Icons.photo_library_outlined), title: const Text('المعرض'), onTap: () => Navigator.pop(context, ImageSource.gallery)),
        ]),
      ),
    );
    if (src == null) return;
    try {
      final x = await ImagePicker().pickImage(source: src, maxWidth: 1024, imageQuality: 70);
      if (x == null) return;
      final b = await x.readAsBytes();
      await _post({'photo': 'data:image/jpeg;base64,${base64Encode(b)}', if (_text.text.trim().isNotEmpty) 'text': _text.text.trim()});
    } catch (_) {
      if (mounted) setState(() => _err = 'تعذّر اختيار الصورة');
    }
  }

  String _who(Map<String, dynamic> m) => switch (m['from']) {
        'customer' => 'العميل',
        'worker' => widget.worker ? 'أنا' : widget.peer,
        'admin' => 'الإدارة',
        'shop' => 'المحل',
        _ => '',
      };

  Widget _photo(String url, {double size = 150}) => GestureDetector(
        onTap: () => showDialog<void>(
          context: context,
          builder: (_) => Dialog(insetPadding: const EdgeInsets.all(12), child: InteractiveViewer(child: Image.network(url, headers: Api.authHeaders, fit: BoxFit.contain))),
        ),
        child: ClipRRect(borderRadius: BorderRadius.circular(10), child: Image.network(url, headers: Api.authHeaders, width: size, height: size, fit: BoxFit.cover, errorBuilder: (_, _, _) => Container(width: size, height: size, color: Colors.black12, child: const Icon(Icons.broken_image_outlined)))),
      );

  Widget _bubble(Map<String, dynamic> m, ColorScheme cs) {
    final from = m['from'].toString();
    if (from == 'system') {
      return Center(
        child: Container(
          margin: const EdgeInsets.symmetric(vertical: 6),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
          decoration: BoxDecoration(color: Colors.black12, borderRadius: BorderRadius.circular(12)),
          child: Text(m['text'].toString(), style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
        ),
      );
    }
    final mine = from == _me;
    final adminMsg = from == 'admin';
    final isOpen = m['kind'] == 'open';
    final bg = adminMsg ? const Color(0xFFFFF1CC) : mine ? cs.primary : Colors.white;
    final fg = adminMsg ? Colors.black87 : mine ? cs.onPrimary : cs.onSurface;
    final text = m['text'].toString();
    return Align(
      alignment: mine ? AlignmentDirectional.centerStart : AlignmentDirectional.centerEnd,
      child: Container(
        margin: const EdgeInsets.symmetric(vertical: 3),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * .78),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(14), boxShadow: const [BoxShadow(color: Colors.black12, blurRadius: 2, offset: Offset(0, 1))]),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (!widget.support && (!mine || isOpen)) Text(isOpen ? 'شرح المشكلة' : _who(m), style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: adminMsg ? const Color(0xFF9A6A00) : mine ? Colors.white70 : cs.primary)),
          if (isOpen) RequestPhotos(id: widget.requestId, n: (m['photos'] ?? 0) as int, video: m['video'] == true, size: 96, base: _mediaRoot),
          if (m['photo'] != null) Padding(padding: const EdgeInsets.only(bottom: 4, top: 2), child: _photo('${Api.base}$_mediaRoot/chat-photo/${m['photo']}')),
          if (m['voice'] != null) VoiceBubble(path: '/api/me/case/${widget.requestId}/file/${m['voice']}', sec: (m['sec'] as num?)?.toInt()),
          if (text.isNotEmpty) Padding(padding: EdgeInsets.only(top: isOpen ? 6 : 0), child: Text(text, style: TextStyle(color: fg, height: 1.4))),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    // الشريط يختفي مع لوحة المفاتيح حتى لا يأكل مساحة الكتابة
    final bar = widget.admin || MediaQuery.of(context).viewInsets.bottom > 0 ? null : roleNavBar(context, customerIndex: widget.support ? 0 : 1, workerIndex: 0);
    return Scaffold(
      appBar: AppBar(title: Text(widget.peer), centerTitle: true),
      bottomNavigationBar: bar,
      body: SafeArea(
        bottom: bar == null,
        child: Container(
          color: const Color(0xFFEFEAE2),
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
                          itemBuilder: (_, i) => _bubble(_msgs[i], cs),
                        ),
            ),
            if (_err != null) Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Text(_err!, style: TextStyle(color: cs.error))),
            if (!widget.support && !widget.admin) SizedBox(
              height: 40,
              child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 12), children: [
                for (final q in (widget.worker ? const ['في الطريق إليك', 'وصلت', 'أحتاج موقعك بدقة'] : const ['أين أنت الآن؟', 'أنا أمام الباب', 'تمام، بانتظارك']))
                  Padding(padding: const EdgeInsetsDirectional.only(end: 8), child: ActionChip(label: Text(q), onPressed: _sending ? null : () { _text.text = q; _send(); })),
              ]),
            ),
            Container(
              color: Colors.white,
              padding: const EdgeInsets.fromLTRB(8, 6, 8, 8),
              child: Row(children: [
                if (!widget.support) IconButton(key: const Key('chat_attach'), tooltip: tr('إرفاق صورة'), onPressed: _sending ? null : _attach, icon: const Icon(Icons.add_a_photo_outlined)),
                Expanded(
                  child: TextField(
                    controller: _text,
                    maxLength: 500,
                    minLines: 1,
                    maxLines: 3,
                    textInputAction: TextInputAction.send,
                    onSubmitted: (_) => _send(),
                    decoration: InputDecoration(hintText: tr('اكتب رسالة…'), counterText: '', border: OutlineInputBorder(borderRadius: BorderRadius.circular(22)), contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10)),
                  ),
                ),
                const SizedBox(width: 8),
                IconButton.filled(onPressed: _sending ? null : _send, icon: const Icon(Icons.send)),
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}

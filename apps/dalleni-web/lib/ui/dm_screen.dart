// المراسلة الخاصة بشكل واتساب (قرار المالك 2026-12-10، البروتوتايب dm-proto-q6t9w4):
// - DmScreen: محادثة خاصة بين طرفين داخل طلب (أو قراءة دليل في شكوى)، فقاعات بوقتها وعلامتي القراءة، صورة وصوت.
// - SupportThreadScreen: المالك يفتح محادثة عميل واحد من «راسلنا» كاملة كصفحة واتساب.
import 'dart:async';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:image_picker/image_picker.dart';
import '../api.dart';
import '../main.dart' show navy;
import '../realtime.dart';
import 'case_screen.dart' show casePhoto, pickPhoto, openCase;
import 'ext.dart';
import 'net/common.dart';
import 'voice_widgets.dart';

const chatBg = Color(0xFFECE5DD);
const _me = Color(0xFFDCF3D0);
const _sideColor = {'c': Color(0xFF8E44AD), 't': Color(0xFF128C7E), 's': Color(0xFFD35400), 'a': Color(0xFF2E86C1), 'm': navy, 'e': Color(0xFFB7791F)};
Color sideColor(String party) => _sideColor[party.split('.').first] ?? navy;

String hm(num? at) {
  if (at == null || at == 0) return '';
  final d = DateTime.fromMillisecondsSinceEpoch(at.toInt());
  return '${d.hour % 12 == 0 ? 12 : d.hour % 12}:${d.minute.toString().padLeft(2, '0')} ${d.hour < 12 ? 'ص' : 'م'}';
}

String _day(num at) {
  final d = DateTime.fromMillisecondsSinceEpoch(at.toInt()), n = DateTime.now();
  if (d.year == n.year && d.month == n.month && d.day == n.day) return 'اليوم';
  final y = n.subtract(const Duration(days: 1));
  if (d.year == y.year && d.month == y.month && d.day == y.day) return 'أمس';
  return '${d.day}/${d.month}/${d.year}';
}

Future<void> openDm(BuildContext c, String requestId, String party) =>
    Navigator.of(c).push(MaterialPageRoute(builder: (_) => DmScreen(requestId: requestId, party: party)));

/// فقاعة واتساب: رسالتي في جهة بخلفية خضراء وعلامتا قراءة، ورسالة الآخر بيضاء
Widget waBubble(BuildContext context, {required bool mine, required String text, required num? at, bool read = false, String? who, Color? whoColor, Widget? media}) => Align(
      alignment: mine ? AlignmentDirectional.centerStart : AlignmentDirectional.centerEnd,
      child: Container(
        margin: const EdgeInsets.symmetric(vertical: 3),
        padding: const EdgeInsets.fromLTRB(10, 6, 10, 4),
        constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * .78),
        decoration: BoxDecoration(color: mine ? _me : Colors.white, borderRadius: BorderRadius.circular(10), boxShadow: const [BoxShadow(color: Colors.black12, blurRadius: 1, offset: Offset(0, 1))]),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          if (who != null) Text(who, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: whoColor ?? navy)),
          ?media,
          if (text.isNotEmpty) Text(text, style: const TextStyle(fontSize: 15, height: 1.45)),
          Row(mainAxisSize: MainAxisSize.min, children: [
            Text(hm(at), style: const TextStyle(fontSize: 10.5, color: Color(0xFF7A8394))),
            if (mine) ...[const SizedBox(width: 3), Icon(Icons.done_all, size: 15, color: read ? const Color(0xFF34B7F1) : const Color(0xFF9AA5B8))],
          ]),
        ]),
      ),
    );

/// شريط الكتابة بشكل واتساب: صوت، صورة، نص، إرسال
class WaComposer extends StatefulWidget {
  const WaComposer({super.key, required this.onSend, this.readOnly, this.hint = 'اكتب رسالة…', this.media = true});
  final Future<bool> Function({String? text, String? photo, String? voice, int? sec}) onSend;
  final String? readOnly;
  final String hint;
  final bool media;
  @override
  State<WaComposer> createState() => _WaComposerState();
}

class _WaComposerState extends State<WaComposer> {
  final _t = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _t.dispose();
    super.dispose();
  }

  Future<void> _go({String? photo, String? voice, int? sec}) async {
    final text = _t.text.trim();
    if (_busy || (text.isEmpty && photo == null && voice == null)) return;
    setState(() => _busy = true);
    final ok = await widget.onSend(text: text, photo: photo, voice: voice, sec: sec);
    if (!mounted) return;
    setState(() => _busy = false);
    if (ok && photo == null && voice == null) _t.clear();
  }

  Future<void> _photo() async {
    final src = await showModalBottomSheet<ImageSource>(context: context, builder: (c) => SafeArea(child: Column(mainAxisSize: MainAxisSize.min, children: [
          ListTile(leading: const Icon(Icons.photo_camera_outlined), title: const Text('الكاميرا'), onTap: () => Navigator.pop(c, ImageSource.camera)),
          ListTile(leading: const Icon(Icons.photo_library_outlined), title: const Text('المعرض'), onTap: () => Navigator.pop(c, ImageSource.gallery)),
        ])));
    if (src == null) return;
    try {
      final p = await pickPhoto(src);
      if (p != null && mounted) await _go(photo: p);
    } catch (_) {
      if (mounted) toast(context, 'تعذّر اختيار الصورة');
    }
  }

  @override
  Widget build(BuildContext context) {
    if (widget.readOnly != null) {
      return SafeArea(top: false, child: Container(key: const Key('wa_readonly'), width: double.infinity, color: Colors.white, padding: const EdgeInsets.all(12), child: Text(widget.readOnly!, textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFF5B6478), fontWeight: FontWeight.w700))));
    }
    return SafeArea(
      top: false,
      child: Container(
        color: chatBg,
        padding: const EdgeInsets.fromLTRB(6, 4, 6, 6),
        child: Row(children: [
          Expanded(
            child: Container(
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(24)),
              child: Row(children: [
                if (widget.media) IconButton(key: const Key('wa_photo'), tooltip: tr('إرفاق صورة'), onPressed: _busy ? null : _photo, icon: const Icon(Icons.photo_camera_outlined, color: Color(0xFF5B6478))),
                Expanded(child: TextField(key: const Key('wa_text'), controller: _t, minLines: 1, maxLines: 4, textInputAction: TextInputAction.send, onSubmitted: (_) => _go(), decoration: InputDecoration(hintText: widget.hint, border: InputBorder.none, contentPadding: const EdgeInsetsDirectional.only(start: 14, end: 6, top: 10, bottom: 10)))),
              ]),
            ),
          ),
          const SizedBox(width: 6),
          if (widget.media) MicButton(onDone: (data, sec) => _go(voice: data, sec: sec)),
          IconButton.filled(key: const Key('wa_send'), style: IconButton.styleFrom(backgroundColor: const Color(0xFF128C7E)), onPressed: _busy ? null : _go, icon: const Icon(Icons.send)),
        ]),
      ),
    );
  }
}

/// قائمة رسائل واتساب: فاصل لكل يوم، والأحدث في الأسفل
List<Widget> waList(BuildContext context, List<Map<String, dynamic>> msgs, Widget Function(Map<String, dynamic>) bubble) {
  final out = <Widget>[]; String? day;
  for (final m in msgs) {
    final at = m['at'] as num?;
    if (at != null) {
      final dd = _day(at);
      if (dd != day) { day = dd; out.add(Center(child: Container(margin: const EdgeInsets.symmetric(vertical: 8), padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2), decoration: BoxDecoration(color: const Color(0xFFE1F0FA), borderRadius: BorderRadius.circular(8)), child: Text(dd, style: const TextStyle(fontSize: 12, color: Color(0xFF4A5568)))))); }
    }
    out.add(bubble(m));
  }
  return out;
}

class DmScreen extends StatefulWidget {
  const DmScreen({super.key, required this.requestId, required this.party});
  final String requestId;
  /// طرف آخر (c, t.<id>, s, a, m, e) أو «a~b» لقراءة الدليل
  final String party;
  @override
  State<DmScreen> createState() => _DmScreenState();
}

class _DmScreenState extends State<DmScreen> {
  Map<String, dynamic>? data;
  String? err;
  final _scroll = ScrollController();
  Timer? _poll;
  StreamSubscription<RtEvent>? _sub;

  String get _path => '/api/me/case/${widget.requestId}/dm/${Uri.encodeComponent(widget.party)}';

  @override
  void initState() {
    super.initState();
    load();
    _poll = Timer.periodic(const Duration(seconds: 15), (_) => load(quiet: true));
    _sub = Realtime.events.listen((e) { if (e.type == 'chat') load(quiet: true); });
  }

  @override
  void dispose() {
    _poll?.cancel();
    _sub?.cancel();
    _scroll.dispose();
    super.dispose();
  }

  void _apply(Map<String, dynamic> j) {
    final grew = data == null || maps(j['msgs']).length != maps(data!['msgs']).length;
    setState(() { data = j; err = null; });
    if (grew) WidgetsBinding.instance.addPostFrameCallback((_) { if (_scroll.hasClients) _scroll.jumpTo(_scroll.position.maxScrollExtent); });
  }

  Future<void> load({bool quiet = false}) async {
    try {
      final j = await Api.get(_path);
      if (mounted) _apply(j);
    } on ApiError catch (e) {
      if (mounted && !quiet) setState(() => err = e.message);
    }
  }

  Future<bool> _send({String? text, String? photo, String? voice, int? sec}) async {
    final j = await call(context, () => Api.post(_path, {'text': text ?? '', 'photo': ?photo, 'voice': ?voice, 'sec': ?sec}));
    if (j == null || !mounted) return false;
    _apply(j);
    return true;
  }

  @override
  Widget build(BuildContext context) {
    final d = data;
    final peer = d?['peer'] as Map?;
    final party = '${peer?['party'] ?? widget.party}';
    final title = '${d?['title'] ?? ''}';
    final base = '/api/me/case/${widget.requestId}/file';
    return Scaffold(
      backgroundColor: chatBg,
      appBar: AppBar(
        titleSpacing: 0,
        title: Row(children: [
          CircleAvatar(radius: 18, backgroundColor: sideColor(party), child: Text(title.isEmpty ? '؟' : title.characters.first, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800))),
          const SizedBox(width: 10),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
            Text('${d?['sub'] ?? ''}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w400)),
          ])),
        ]),
        actions: [TextButton.icon(key: const Key('dm_request'), onPressed: () => openCase(context, widget.requestId), icon: const Icon(Icons.forum_outlined, size: 18), label: const Text('الطلب'))],
      ),
      body: d == null
          ? Center(child: err == null ? const CircularProgressIndicator() : Text(err!))
          : Column(children: [
              Expanded(
                child: ListView(key: const Key('dm_list'), controller: _scroll, padding: const EdgeInsets.fromLTRB(10, 8, 10, 12), children: [
                  Center(child: Container(
                    key: const Key('dm_banner'),
                    margin: const EdgeInsets.only(bottom: 8), padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                    decoration: BoxDecoration(color: const Color(0xFFFFF5C4), borderRadius: BorderRadius.circular(8)),
                    child: Row(mainAxisSize: MainAxisSize.min, children: [const Icon(Icons.lock_outline, size: 14, color: Color(0xFF5C4A00)), const SizedBox(width: 4), Flexible(child: Text('${d['banner']}', textAlign: TextAlign.center, style: const TextStyle(fontSize: 12, color: Color(0xFF5C4A00))))]),
                  )),
                  if (maps(d['msgs']).isEmpty) Center(child: Padding(padding: const EdgeInsets.all(20), child: Text('لا رسائل بعد. اكتب أول رسالة لـ$title', style: const TextStyle(color: Color(0xFF5B6478))))),
                  ...waList(context, maps(d['msgs']), (m) => waBubble(context,
                      mine: m['mine'] == true, text: '${m['text'] ?? ''}', at: m['at'] as num?, read: m['read'] == true,
                      who: peer == null ? '${m['name']}' : null, whoColor: sideColor('${m['from']}'),
                      media: m['photo'] != null
                          ? Padding(padding: const EdgeInsets.only(bottom: 3), child: casePhoto(context, '$base/${m['photo']}'))
                          : m['voice'] != null ? VoiceBubble(path: '$base/${m['voice']}', sec: (m['sec'] as num?)?.toInt()) : null)),
                ]),
              ),
              WaComposer(onSend: _send, readOnly: d['readOnly'] == true ? (peer == null ? 'قراءة فقط: دليل في الشكوى' : 'أُغلقت المحادثة بعد 7 أيام من إغلاق الطلب') : null),
            ]),
    );
  }
}

/// المالك: محادثة عميل واحد من «راسلنا» كاملة بشكل واتساب
class SupportThreadScreen extends StatefulWidget {
  const SupportThreadScreen({super.key, required this.userId, this.name});
  final String userId;
  final String? name;
  @override
  State<SupportThreadScreen> createState() => _SupportThreadState();
}

class _SupportThreadState extends State<SupportThreadScreen> {
  Map<String, dynamic>? data;
  String? err;
  final _scroll = ScrollController();
  Timer? _poll;

  String get _path => '/api/admin/support/${widget.userId}';

  @override
  void initState() {
    super.initState();
    load();
    _poll = Timer.periodic(const Duration(seconds: 15), (_) => load(quiet: true));
  }

  @override
  void dispose() {
    _poll?.cancel();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> load({bool quiet = false}) async {
    try {
      final j = await Api.get(_path);
      if (!mounted) return;
      final grew = data == null || maps(j['messages']).length != maps(data!['messages']).length;
      setState(() { data = j; err = null; });
      if (grew) WidgetsBinding.instance.addPostFrameCallback((_) { if (_scroll.hasClients) _scroll.jumpTo(_scroll.position.maxScrollExtent); });
    } on ApiError catch (e) {
      if (mounted && !quiet) setState(() => err = e.message);
    }
  }

  Future<bool> _send({String? text, String? photo, String? voice, int? sec}) async {
    final j = await call(context, () => Api.post(_path, {'text': text ?? ''}));
    if (j == null || !mounted) return false;
    await load(quiet: true);
    return true;
  }

  @override
  Widget build(BuildContext context) {
    final d = data;
    final name = '${d?['name'] ?? widget.name ?? ''}';
    return Scaffold(
      backgroundColor: chatBg,
      appBar: AppBar(
        titleSpacing: 0,
        title: Row(children: [
          CircleAvatar(radius: 18, backgroundColor: const Color(0xFF8E44AD), child: Text(name.isEmpty ? '؟' : name.characters.first, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800))),
          const SizedBox(width: 10),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
            const Text('راسلنا · عميل', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w400)),
          ])),
        ]),
        actions: [
          if (d?['phone'] != null) IconButton(key: const Key('sup_call'), tooltip: tr('واتساب'), onPressed: () => safeOpen(context, waUrl('${d!['phone']}')), icon: const Icon(Icons.chat)),
          if (d?['requestId'] != null) TextButton(key: const Key('sup_req'), onPressed: () => openCase(context, '${d!['requestId']}'), child: const Text('افتح طلبه')),
        ],
      ),
      body: d == null
          ? Center(child: err == null ? const CircularProgressIndicator() : Text(err!))
          : Column(children: [
              Expanded(child: ListView(key: const Key('sup_list'), controller: _scroll, padding: const EdgeInsets.fromLTRB(10, 8, 10, 12), children: waList(context, maps(d['messages']),
                  (m) => waBubble(context, mine: m['from'] != 'user', text: '${m['text'] ?? ''}', at: m['at'] as num?, read: true)))),
              WaComposer(onSend: _send, media: false, hint: 'اكتب ردّك…'),
            ]),
    );
  }
}

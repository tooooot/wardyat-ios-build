import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import '../native.dart';
import 'ext.dart' show openExternal, waUrl;
import 'widgets.dart' show confirmSheet;
import 'case_screen.dart' show openCase;
import 'net/control_screen.dart' show ControlScreen;

/// «مهمة مهمة» (طلب المالك 2026-12-10): مهمة واحدة على الشاشة، فيها ماذا حدث والمطلوب منك وزر الحل الأفضل،
/// والبدائل مخفية تحت «خيارات أخرى». بعد الحل تظهر التالية حتى تنتهي. المهام وحلولها من /api/admin/tasks.
class TaskFlow extends StatefulWidget {
  const TaskFlow({super.key, required this.onGo, this.onChanged, this.onCount, this.path = '/api/admin/tasks', this.compact = false, this.hide = const []});
  final List<String> hide;   // بادئات مهام تعرضها الشاشة نفسها (الطلب الجاري على خريطة الفني) فلا تتكرر
  final bool compact;   // سطر واحد (فوق خريطة الفني): ما حدث وزر الحل
  final String path;   // الإدارة: /api/admin/tasks · المحل: /api/partner/<رمز>/tasks · الفني: /api/worker/tasks
  final void Function(String go) onGo;
  final VoidCallback? onChanged;
  final void Function(int? n)? onCount;   // عدد المهام، أو null إن تعذّر جلبها (نسخة خادم أقدم): «اليوم» تعرض قائمتها كما كانت
  @override
  State<TaskFlow> createState() => TaskFlowState();
}

class TaskFlowState extends State<TaskFlow> with WidgetsBindingObserver {
  List<Map<String, dynamic>>? _items;
  final _later = <String>[];          // «لاحقاً» تؤخرها لآخر القائمة في هذه الجلسة فقط؛ لا تختفي إلا بحلّها
  int _doneNow = 0;
  int _retry = 0;
  bool _failed = false;
  String? _lastDone;   // تعذّر الجلب ولا مهام سابقة: بطاقة «أعد المحاولة» بدل الاختفاء
  Timer? _rt;
  String? _lastDiag;
  /// تشخيص «البطاقة لا تظهر» (2026-12-10): نتيجة كل تحميل في سجل الجهاز، عند التغير فقط
  void _diag(String m) { final s = '${widget.path} $m'; if (s == _lastDiag) return; _lastDiag = s; Native.note('taskflow', s); }
  bool _busy = false;
  bool _alts = false;
  final _reply = TextEditingController();

  @override
  void initState() {
    super.initState();
    _diag('init');
    WidgetsBinding.instance.addObserver(this);
    load();
  }

  /// رجع التطبيق من الخلفية: تُجلب المهام من جديد فلا يبقى الكرت فارغاً بسبب فشل قديم
  @override
  void didChangeAppLifecycleState(AppLifecycleState s) { if (s == AppLifecycleState.resumed && mounted) { _retry = 0; load(); } }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _rt?.cancel();
    _reply.dispose();
    super.dispose();
  }

  Future<void> load() async {
    try {
      final j = await Api.get(widget.path);
      final it = ((j['items'] ?? []) as List).cast<Map<String, dynamic>>().where((x) => !widget.hide.any((h) => '${x['id']}'.startsWith(h))).toList();
      _later.removeWhere((id) => !it.any((x) => x['id'] == id));
      it.sort((a, b) => _later.indexOf('${a['id']}').compareTo(_later.indexOf('${b['id']}')));
      if (mounted) setState(() { _items = it; _failed = false; });
      widget.onCount?.call(it.length);
      _retry = 0;
      _diag('ok n=${it.length} mounted=$mounted');
    } catch (e) {
      _diag('fail ${'$e'.length > 160 ? '$e'.substring(0, 160) : e}');
      if (_items == null) {
        widget.onCount?.call(null);
        if (mounted) { _retry++; _rt?.cancel(); _rt = Timer(Duration(seconds: _retry < 4 ? 3 * _retry : 15), () { if (mounted) load(); }); }   // لا نتوقف: كل 15 ثانية حتى يصل
        if (mounted) setState(() => _failed = true);   // شبكة متقطعة: لا ننتظر دورة العشرين ثانية
      }
    }
  }

  void _msg(String t) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));

  Future<void> _after(Map<String, dynamic> f) async {
    if (f['done'] != null) _msg('${f['done']}');
    _lastDone = '${f['done'] ?? f['label'] ?? ''}';   // أثر الحل يبقى ظاهراً فوق التالية (نقد 2026-12-11)
    _doneNow++;
    _alts = false;
    _reply.clear();
    await load();
    widget.onChanged?.call();
  }

  Future<void> _mark(Map<String, dynamic>? m) async {
    if (m == null) return;
    try { await Api.post('${m['path']}', (m['body'] as Map?)?.cast<String, dynamic>() ?? const {}); } catch (_) {}
  }

  Future<void> _run(Map<String, dynamic> f) async {
    if (_busy) return;
    final mark = (f['mark'] as Map?)?.cast<String, dynamic>();
    switch ('${f['op']}') {
      case 'skip':
        _skip('${_items!.first['id']}');
        return;
      case 'open':
        _guide();
        widget.onGo('${f['go']}');
        return;
      case 'call':
        await openExternal('tel:+${f['phone']}');
        if (mark != null) { await _mark(mark); await _after(f); }
        return;
      case 'wa':
        await openExternal('${f['url']}');
        if (mark != null) { await _mark(mark); await _after(f); }
        return;
      case 'reply':
        // لا رسالة بلا إجراء (شكوى صبا 2026-12-11): بلا نص مكتوب تفتح ورقة الاختيارات الجاهزة وخانة «أخرى»
        var t = _reply.text.trim();
        if (t.isEmpty) { t = (await _askReply(f))?.trim() ?? ''; if (t.isEmpty || !mounted) return; }
        setState(() => _busy = true);
        try { await Api.post('${f['path']}', {'text': t}); await _after(f); } on ApiError catch (e) { _msg(e.message); } finally { if (mounted) setState(() => _busy = false); }
        return;
      case 'post':
        if (f['confirm'] != null && !await confirmSheet(context, '${f['confirm']}', yes: '${f['label']}', no: 'تراجع')) return;
        setState(() => _busy = true);
        try {
          final r = await Api.post('${f['path']}', (f['body'] as Map?)?.cast<String, dynamic>() ?? const {});
          final wa = (r['invite'] as Map?)?['wa'];
          if (f['thenWa'] == true && wa != null) await openExternal('$wa');
          await _after(f);
        } on ApiError catch (e) {
          _msg(e.message);
        } finally {
          if (mounted) setState(() => _busy = false);
        }
    }
  }

  Future<String?> _askReply(Map f) {
    final c = TextEditingController();
    return showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.of(ctx).viewInsets.bottom),
        child: Column(key: const Key('task_reply_sheet'), mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('${f['label']}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900)),
          const SizedBox(height: 10),
          for (final q in ((f['quick'] ?? []) as List)) Padding(padding: const EdgeInsets.only(bottom: 8), child: OutlinedButton(key: Key('task_quick_${((f['quick'] as List).indexOf(q))}'), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)), onPressed: () => Navigator.pop(ctx, '$q'), child: Text('$q'))),
          TextField(key: const Key('task_reply_other'), controller: c, minLines: 1, maxLines: 3, decoration: InputDecoration(hintText: '${f['hint'] ?? 'اكتب ردّك'}', border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)))),
          const SizedBox(height: 8),
          FilledButton.icon(key: const Key('task_reply_send'), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)), onPressed: () { if (c.text.trim().isNotEmpty) Navigator.pop(ctx, c.text.trim()); }, icon: const Icon(Icons.send), label: const Text('أرسل')),
        ]),
      ),
    );
  }

  /// صفحة لا بد منها: «السكرتير» يرافقك فيها بشريط ثابت يذكّرك بالمطلوب، وزر يعيدك للمهمة التالية
  void _guide() {
    final t = _items!.first;
    final m = ScaffoldMessenger.of(context);
    // زر بلا minimumSize يرث عرضاً لا نهائياً من filledButtonTheme (Size.fromHeight) فلا يُرسم الشريط ويظهر صندوقاً كريمياً فارغاً. كان MaterialBanner فتمدّد فوق الصفحة كلها بلون كريمي بلا نص (الشاشات الصفراء 2026-12-10/11): صار شريطاً سفلياً عائماً بارتفاع محتواه
    m.hideCurrentSnackBar();
    m.showSnackBar(SnackBar(
      key: const Key('secretary_banner'),
      behavior: SnackBarBehavior.floating,
      duration: const Duration(hours: 1),
      backgroundColor: const Color(0xFFFFF4CC),
      closeIconColor: const Color(0xFF1A2033),
      padding: const EdgeInsets.fromLTRB(12, 8, 8, 8),
      content: Row(children: [
        const Icon(Icons.support_agent, color: Color(0xFF1A2033)),
        const SizedBox(width: 8),
        Expanded(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('السكرتير: المطلوب هنا', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: Color(0xFF1A2033))),
          Text('${t['todo']}', maxLines: 3, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, color: Color(0xFF1A2033))),
        ])),
        const SizedBox(width: 6),
        FilledButton(key: const Key('secretary_back'), style: FilledButton.styleFrom(backgroundColor: const Color(0xFFFFD13C), foregroundColor: const Color(0xFF1A2033), padding: const EdgeInsets.symmetric(horizontal: 12), minimumSize: const Size(0, 44)), onPressed: () {
          m.removeCurrentSnackBar();
          Navigator.of(context).popUntil((r) => r.isFirst);
          load();
        }, child: const Text('انتهيت، التالية')),
      ]),
    ));
  }

  /// «اطّلع»: يفتح الطلب أو ملف الشخص فوق البطاقة؛ عند الرجوع تبقى البطاقة نفسها لتتخذ القرار
  Future<void> _look(String go) async {
    if (go.startsWith('case:')) { await openCase(context, go.substring(5)); return; }
    final p = go.split(':');
    if (p.length >= 3 && p[0] == 'person') {
      await Navigator.of(context).push(MaterialPageRoute(builder: (_) => ControlScreen(role: p[1], id: p[2], name: p.length > 3 ? p.sublist(3).join(':') : '')));
    }
  }

  void _skip(String id) => setState(() { _later..remove(id)..add(id); _alts = false; _reply.clear(); final it = _items!; it.add(it.removeAt(0)); });

  static Color _sev(String s) => switch (s) { 'critical' => const Color(0xFFE53935), 'warn' => const Color(0xFFF57C00), _ => const Color(0xFF5C6BC0) };

  @override
  Widget build(BuildContext context) {
    final items = _items;
    if (items == null) {
      if (!_failed || widget.compact) return const SizedBox.shrink();
      return Card(key: const Key('tasks_offline'), color: const Color(0xFFFFF8E1), child: ListTile(
        leading: const Icon(Icons.support_agent), title: const Text('السكرتير', style: TextStyle(fontWeight: FontWeight.w900)),
        subtitle: const Text('تعذّر الاتصال، نعيد المحاولة تلقائياً'),
        trailing: TextButton(key: const Key('tasks_retry'), onPressed: () { _retry = 0; load(); }, child: const Text('أعد الآن')),
      ));
    }
    if (items.isEmpty) {
      if (_doneNow == 0) return const SizedBox.shrink();   // «كل شيء تمام» تعرضها «اليوم»
      return Card(key: const Key('tasks_empty'), color: const Color(0xFFE8F5E9), child: Padding(padding: const EdgeInsets.all(18), child: Row(children: [
        const Icon(Icons.check_circle, color: Color(0xFF43A047), size: 36), const SizedBox(width: 12),
        Expanded(child: Text(_doneNow > 0 ? 'أنهيت $_doneNow ${_doneNow == 1 ? 'مهمة' : 'مهام'}، ولا شيء ينتظرك الآن' : 'لا مهمة تنتظرك الآن', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800))),
      ])));
    }
    final t = items.first;
    final f = (t['fix'] as Map).cast<String, dynamic>();
    if (widget.compact) {
      return Material(
        key: const Key('task_flow_compact'), elevation: 4, borderRadius: BorderRadius.circular(14), color: const Color(0xFFFFFBEB),
        child: Padding(padding: const EdgeInsets.fromLTRB(10, 8, 8, 8), child: Row(children: [
          const Icon(Icons.support_agent, color: Color(0xFF1A2033)), const SizedBox(width: 8),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
            Text('${t['what']}', maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14)),
            Text('${t['todo']}', maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: Color(0xFF555E75))),
          ])),
          const SizedBox(width: 6),
          FilledButton(key: const Key('task_fix'), style: FilledButton.styleFrom(minimumSize: const Size(0, 44), padding: const EdgeInsets.symmetric(horizontal: 12), backgroundColor: const Color(0xFFFFD13C), foregroundColor: const Color(0xFF1A2033)), onPressed: _busy ? null : () => _run(f), child: Text('${f['label']}', style: const TextStyle(fontWeight: FontWeight.w900))),
        ])),
      );
    }
    final alts = ((t['alts'] ?? []) as List).cast<Map>().map((e) => e.cast<String, dynamic>()).toList();
    final look = ((t['look'] ?? []) as List).cast<Map>().map((e) => e.cast<String, dynamic>()).toList();
    final col = _sev('${t['sev']}');
    final total = items.length + _doneNow;
    return Card(
      key: const Key('task_flow'),
      margin: const EdgeInsets.only(bottom: 12),
      color: const Color(0xFFFFFBEB),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: col, width: 2.5)),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            const Icon(Icons.support_agent, size: 20, color: Color(0xFF1A2033)), const SizedBox(width: 6),
            const Text('السكرتير', key: Key('secretary_title'), style: TextStyle(fontSize: 15, fontWeight: FontWeight.w900)),
            const Spacer(),
            Text('المهمة ${_doneNow + 1} من $total', key: const Key('task_pos'), style: TextStyle(fontSize: 14, fontWeight: FontWeight.w900, color: col)),
          ]),
          const SizedBox(height: 6),
          ClipRRect(borderRadius: BorderRadius.circular(99), child: LinearProgressIndicator(value: total == 0 ? 0 : _doneNow / total, minHeight: 6, color: const Color(0xFF43A047), backgroundColor: const Color(0xFFE6E1CF))),
          if ((_lastDone ?? '').isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Row(key: const Key('task_last_done'), children: [const Icon(Icons.check_circle, size: 18, color: Color(0xFF43A047)), const SizedBox(width: 6), Expanded(child: Text('حُلّت السابقة: $_lastDone', style: const TextStyle(fontSize: 13.5, color: Color(0xFF2E7D32), fontWeight: FontWeight.w700)))])),
          const SizedBox(height: 14),
          Text('${t['what']}', key: const Key('task_what'), style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w900, height: 1.3)),
          if ('${t['why'] ?? ''}'.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 4), child: Text('${t['why']}', style: const TextStyle(fontSize: 15, color: Color(0xFF555E75)))),
          if (t['image'] != null || t['imageJson'] != null) Padding(padding: const EdgeInsets.only(top: 10), child: _TaskImage(key: ValueKey('img_${t['id']}'), url: t['image']?.toString(), jsonUrl: t['imageJson']?.toString())),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12), border: Border.all(color: const Color(0xFFE6E1CF))),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Icon(Icons.lightbulb_outline, color: Color(0xFFF9A825)), const SizedBox(width: 8),
              Expanded(child: Text('${t['todo']}', key: const Key('task_todo'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, height: 1.4))),
            ]),
          ),
          if (look.isNotEmpty) ...[
            const SizedBox(height: 12),
            const Text('اطّلع قبل القرار', key: Key('task_look_h'), style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w900, color: Color(0xFF555E75))),
            const SizedBox(height: 6),
            Wrap(spacing: 6, runSpacing: 6, children: [
              for (final (i, l) in look.indexed) OutlinedButton.icon(
                key: Key('task_look_$i'),
                style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44), backgroundColor: Colors.white, padding: const EdgeInsets.symmetric(horizontal: 10)),
                onPressed: () => _look('${l['go']}'),
                icon: Icon(switch ('${l['icon']}') { 'receipt' => Icons.receipt_long, 'engineering' => Icons.engineering, 'storefront' => Icons.storefront, 'badge' => Icons.badge_outlined, _ => Icons.person_outline }, size: 18),
                label: Text('${l['label']}', style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700)),
              ),
            ]),
          ],
          const SizedBox(height: 14),
          if (f['op'] == 'reply') ...[
            Wrap(spacing: 6, runSpacing: 6, children: [
              for (final q in ((f['quick'] ?? []) as List)) ActionChip(label: Text('$q'), onPressed: () => setState(() => _reply.text = '$q')),
            ]),
            const SizedBox(height: 8),
            TextField(key: const Key('task_reply'), controller: _reply, minLines: 1, maxLines: 4, decoration: InputDecoration(hintText: '${f['hint'] ?? 'اكتب ردّك'}', filled: true, fillColor: Colors.white, border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)))),
            const SizedBox(height: 8),
          ],
          FilledButton.icon(
            key: const Key('task_fix'),
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(56), backgroundColor: const Color(0xFFFFD13C), foregroundColor: const Color(0xFF1A2033), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14))),
            onPressed: _busy ? null : () => _run(f),
            icon: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5)) : Icon(switch ('${f['op']}') { 'call' => Icons.call, 'wa' => Icons.chat, 'reply' => Icons.send, 'open' => Icons.arrow_back, _ => Icons.check_circle_outline }),
            label: Text('${f['label']}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900)),
          ),
          const SizedBox(height: 8),
          Row(children: [
            if (alts.isNotEmpty) Expanded(child: OutlinedButton.icon(key: const Key('task_alts'), style: OutlinedButton.styleFrom(minimumSize: const Size(0, 46)), onPressed: () => setState(() => _alts = !_alts), icon: Icon(_alts ? Icons.expand_less : Icons.expand_more), label: const Text('خيارات أخرى'))),
            if (alts.isNotEmpty && items.length > 1) const SizedBox(width: 8),
            if (items.length > 1) Expanded(child: OutlinedButton.icon(key: const Key('task_later'), style: OutlinedButton.styleFrom(minimumSize: const Size(0, 46)), onPressed: () => _skip('${t['id']}'), icon: const Icon(Icons.skip_previous), label: const Text('لاحقاً، التالية'))),
          ]),
          if (_alts) ...[
            const SizedBox(height: 8),
            for (final a in alts) Padding(padding: const EdgeInsets.only(top: 6), child: OutlinedButton(key: Key('task_alt_${alts.indexOf(a)}'), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(46), backgroundColor: Colors.white), onPressed: _busy ? null : () => _run(a), child: Text('${a['label']}', style: const TextStyle(fontWeight: FontWeight.w700)))),
          ],
        ]),
      ),
    );
  }
}

/// صورة المهمة (هوية، سيارة، إيصال) داخل البطاقة؛ ضغطة تكبّرها. jsonUrl: مسار يردّ {image: data:...}
class _TaskImage extends StatefulWidget {
  const _TaskImage({super.key, this.url, this.jsonUrl});
  final String? url;
  final String? jsonUrl;
  @override
  State<_TaskImage> createState() => _TaskImageState();
}

class _TaskImageState extends State<_TaskImage> {
  ImageProvider? _img;
  bool _none = false;
  @override
  void initState() {
    super.initState();
    if (widget.url != null) {
      _img = NetworkImage('${Api.base}${widget.url}', headers: Api.authHeaders);
    } else {
      Api.get(widget.jsonUrl!).then((j) {
        final u = '${j['image'] ?? ''}';
        final i = u.indexOf('base64,');
        if (mounted) setState(() { if (i > 0) { _img = MemoryImage(base64Decode(u.substring(i + 7))); } else { _none = true; } });
      }).catchError((_) { if (mounted) setState(() => _none = true); });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_none) return const Text('لا صورة مرفقة', style: TextStyle(color: Color(0xFF8A8A8A)));
    if (_img == null) return const SizedBox(height: 60, child: Center(child: CircularProgressIndicator()));
    return GestureDetector(
      key: const Key('task_image'),
      onTap: () => showDialog<void>(context: context, builder: (_) => Dialog(insetPadding: const EdgeInsets.all(12), child: InteractiveViewer(child: Image(image: _img!)))),
      child: ClipRRect(borderRadius: BorderRadius.circular(12), child: Image(image: _img!, height: 200, width: double.infinity, fit: BoxFit.cover, errorBuilder: (_, __, ___) => const SizedBox(height: 40, child: Center(child: Text('تعذّر عرض الصورة'))))),
    );
  }
}

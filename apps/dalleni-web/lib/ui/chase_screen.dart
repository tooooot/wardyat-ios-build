// شاشة الملاحقة الكاملة (قرار المالك 2026-12-10): تظهر فوق كل شيء داخل التطبيق حين يكون عليك دور في طلب متعثر.
// الفني يتحرك أو يتأخر أو يعتذر، والمحل يرسل فنياً آخر، والمشرف يرسل لمحل آخر، والمالك يختار مشرفاً آخر.
// الأزرار والقوائم يحددها الخادم (/api/chase/mine)، والضغطة ترسل رمز الملاحقة إلى /api/chase/act.
import 'dart:async';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import '../main.dart' show navKey, session;
import 'package:shared_preferences/shared_preferences.dart';
import '../realtime.dart';
import '../native.dart';
import 'ext.dart';
import 'widgets.dart' show confirmSheet;
import 'footer.dart' show protoActive;

class ChaseWatcher {
  static StreamSubscription<RtEvent>? _sub;
  static AppLifecycleListener? _life;
  static bool _showing = false;
  static bool _busy = false;

  static void start() {
    _sub ??= Realtime.events.listen((e) {
      // hello = اتصال جديد بعد انقطاع: قد تكون فاتته ملاحقة
      if (e.type == 'chase' || e.type == 'hello' || (e.type == 'open' && '${e.data['type']}' == 'chase')) check();
    });
    try { _life ??= AppLifecycleListener(onResume: check); } catch (_) {}
    check();
    _askFullScreen();
  }

  /// الفني وصاحب المحل يُعرض عليهما إذن الشاشة الكاملة مرة كل 3 أيام حتى يمنحاه (قرار المالك 2026-12-10)
  static Future<void> _askFullScreen() async {
    try {
      if (session.worker == null && session.net?['shop'] == null) return;
      if (await Native.fullScreenFn(false) != 'denied') return;
      final p = await SharedPreferences.getInstance();
      final last = p.getInt('fs_ask') ?? 0; final now = DateTime.now().millisecondsSinceEpoch;
      if (now - last < 3 * 86400000) return;
      await p.setInt('fs_ask', now);
      final nav = navKey.currentState; if (nav == null) return;
      await nav.push(MaterialPageRoute(fullscreenDialog: true, builder: (_) => Scaffold(
        appBar: AppBar(title: const Text('تنبيه العميل المنتظر')),
        body: const SafeArea(child: Padding(padding: EdgeInsets.all(16), child: FullScreenCard(autoClose: true))),
      )));
    } catch (_) {}
  }

  static void stop() { _sub?.cancel(); _sub = null; _showing = false; _busy = false; }

  static Future<void> check() async {
    if (_showing || _busy) return;
    _busy = true;
    try {
      final j = await Api.get('/api/chase/mine');
      final items = ((j['items'] ?? []) as List).cast<Map<String, dynamic>>();
      final nav = navKey.currentState;
      // في الواجهة الجديدة تظهر الملاحقة بطاقةً داخل صفحات الطلب (trip.html) لا شاشة كاملة
      if (items.isNotEmpty && nav != null && !protoActive) {
        _showing = true;
        await nav.push(MaterialPageRoute(fullscreenDialog: true, builder: (_) => ChaseScreen(first: items.first)));
        _showing = false;
      }
    } catch (_) {
    } finally {
      _busy = false;
    }
  }
}

const _ladder = ['worker', 'open', 'shop', 'supervisor', 'owner'];   // «البدلاء»: أقرب الفنيين بلا إذن المحل (2026-12-10)
const _ladderAr = {'worker': 'الفني', 'open': 'البدلاء', 'shop': 'المحل', 'supervisor': 'المشرف', 'owner': 'المالك'};

class ChaseScreen extends StatefulWidget {
  final Map<String, dynamic> first;
  const ChaseScreen({super.key, required this.first});
  @override
  State<ChaseScreen> createState() => _ChaseScreenState();
}

class _ChaseScreenState extends State<ChaseScreen> {
  late Map<String, dynamic> c = widget.first;
  bool busy = false;
  bool list = false;
  StreamSubscription<RtEvent>? _sub;
  Timer? _beep;

  @override
  void initState() {
    super.initState();
    _sub = Realtime.events.listen((e) { if (e.type == 'chase' || e.type == 'chaseEnd') _reload(); });
    _ring();
  }

  void _ring() {
    _beep?.cancel();
    if (c['loud'] == true) { Realtime.alert(); _beep = Timer.periodic(const Duration(seconds: 20), (_) => Realtime.alert()); }
  }

  @override
  void dispose() { _sub?.cancel(); _beep?.cancel(); super.dispose(); }

  Future<void> _reload() async {
    try {
      final j = await Api.get('/api/chase/mine');
      final items = ((j['items'] ?? []) as List).cast<Map<String, dynamic>>();
      if (!mounted) return;
      if (items.isEmpty) { Navigator.of(context).maybePop(); return; }
      final same = items.firstWhere((x) => x['id'] == c['id'], orElse: () => items.first);
      setState(() { c = same; list = false; });
      _ring();
    } catch (_) {}
  }

  Future<void> _act(String a, {String? arg, String? confirm}) async {
    if (confirm != null && confirm.isNotEmpty && !await confirmSheet(context, confirm)) return;
    _beep?.cancel();
    setState(() => busy = true);
    try {
      final j = await Api.post('/api/chase/act', {'t': c['t'], 'a': a, if (arg != null) 'arg': arg});
      if (mounted && j['msg'] != null) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('${j['msg']}')));
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => busy = false);
    }
    await _reload();
  }

  Color _col(String? k) => switch (k) { 'green' => const Color(0xFF1E8E3E), 'red' => const Color(0xFFC5392B), _ => const Color(0xFF3B5BA9) };

  @override
  Widget build(BuildContext context) {
    final btns = ((c['btns'] ?? []) as List).cast<Map<String, dynamic>>();
    final ch = c['choices'] is Map ? (c['choices'] as Map).cast<String, dynamic>() : null;
    final items = ((ch?['items'] ?? []) as List).cast<Map<String, dynamic>>();
    final cur = '${c['level']}';
    return PopScope(
      canPop: true,
      child: Scaffold(
        backgroundColor: const Color(0xFF233D7B),
        body: SafeArea(child: ListView(key: const Key('chase_screen'), padding: const EdgeInsets.fromLTRB(20, 16, 20, 24), children: [
          Align(alignment: AlignmentDirectional.centerEnd, child: IconButton(key: const Key('chase_later'), tooltip: 'لاحقاً', onPressed: () => Navigator.of(context).maybePop(), icon: const Icon(Icons.close, color: Colors.white70))),
          const Icon(Icons.warning_amber_rounded, color: Color(0xFFFFD13C), size: 56),
          const SizedBox(height: 8),
          Text('${c['title']}', textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFFFFD13C), fontSize: 26, fontWeight: FontWeight.w900)),
          const SizedBox(height: 10),
          Text('${c['body']}', key: const Key('chase_body'), textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 19, height: 1.4)),
          const SizedBox(height: 18),
          // سلّم التصعيد: أين الطلب الآن
          Row(children: [
            for (final l in _ladder) Expanded(child: Column(children: [
              Container(height: 8, margin: const EdgeInsets.symmetric(horizontal: 3), decoration: BoxDecoration(borderRadius: BorderRadius.circular(4), color: _ladder.indexOf(l) <= _ladder.indexOf(cur) ? (l == cur ? const Color(0xFFFFD13C) : Colors.white70) : Colors.white24)),
              const SizedBox(height: 4),
              Text(_ladderAr[l]!, style: TextStyle(color: l == cur ? const Color(0xFFFFD13C) : Colors.white60, fontSize: 12.5, fontWeight: l == cur ? FontWeight.w900 : FontWeight.w500)),
            ])),
          ]),
          const SizedBox(height: 22),
          if (!list) for (final b in btns) Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: SizedBox(height: 60, child: FilledButton(
              key: Key('chase_btn_${b['id']}'),
              style: FilledButton.styleFrom(backgroundColor: _col(b['color']), foregroundColor: Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(30))),
              onPressed: busy ? null : () {
                switch (b['kind']) {
                  case 'tel': openExternal(waUrl('${b['phone']}'));
                  case 'open': if (b['id'] == 'list') { setState(() => list = true); } else { Navigator.of(context).maybePop(); }
                  default: _act('${b['id']}', arg: b['arg']?.toString(), confirm: b['confirm']?.toString());
                }
              },
              child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                if (b['kind'] == 'tel') const Padding(padding: EdgeInsetsDirectional.only(end: 8), child: Icon(Icons.call)),
                Flexible(child: Text('${b['label']}', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w900))),
              ]),
            )),
          ),
          if (!list && c['loud'] == true) const FullScreenCard(),
          if (list && ch != null) ...[
            Text('${ch['title']}', style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800)),
            const SizedBox(height: 8),
            for (final it in items) Card(child: ListTile(
              key: Key('chase_pick_${it['id']}'),
              title: Text('${it['name']}', style: const TextStyle(fontWeight: FontWeight.w800)),
              subtitle: (it['sub'] ?? '').toString().isEmpty ? null : Text('${it['sub']}'),
              trailing: const Icon(Icons.send),
              onTap: busy ? null : () => _act('${ch['kind']}', arg: '${it['id']}', confirm: 'إرسال الطلب إلى ${it['name']}؟'),
            )),
            TextButton(onPressed: () => setState(() => list = false), child: const Text('رجوع', style: TextStyle(color: Colors.white70))),
          ],
        ])),
      ),
    );
  }
}

/// بطاقة «فعّل التنبيه بالشاشة الكاملة» للفني وصاحب المحل (أندرويد 14+ لا يمنح الإذن تلقائياً).
/// تظهر فقط حين يكون الإذن مرفوضاً، وتختفي وحدها بعد منحه (يُعاد الفحص عند العودة من الإعدادات).
class FullScreenCard extends StatefulWidget {
  final bool autoClose;   // صفحة العرض الأول تُغلق وحدها بعد منح الإذن
  const FullScreenCard({super.key, this.autoClose = false});
  @override
  State<FullScreenCard> createState() => _FullScreenCardState();
}

class _FullScreenCardState extends State<FullScreenCard> {
  String st = '';
  AppLifecycleListener? _life;

  @override
  void initState() {
    super.initState();
    _check();
    try { _life = AppLifecycleListener(onResume: _check); } catch (_) {}
  }

  @override
  void dispose() { _life?.dispose(); super.dispose(); }

  Future<void> _check() async {
    final s = await Native.fullScreenFn(false);
    if (!mounted) return;
    if (s != st) setState(() => st = s);
    if (widget.autoClose && s == 'granted') Navigator.of(context).maybePop();
  }

  @override
  Widget build(BuildContext context) {
    if (st != 'denied') return const SizedBox.shrink();
    return Card(
      key: const Key('fullscreen_card'),
      color: const Color(0xFFFFF4D6),
      child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const Row(children: [
          Icon(Icons.notifications_active, color: Color(0xFFC5392B), size: 30),
          SizedBox(width: 10),
          Expanded(child: Text('فعّل التنبيه بالشاشة الكاملة', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900))),
        ]),
        const SizedBox(height: 6),
        const Text('حتى يظهر لك تنبيه العميل المنتظر فوق كل التطبيقات ولو كان الجوال مقفلاً. اضغط الزر ثم فعّل المفتاح في الصفحة التي تُفتح، وارجع.', style: TextStyle(fontSize: 14.5, height: 1.4)),
        const SizedBox(height: 10),
        SizedBox(height: 52, child: FilledButton.icon(key: const Key('fullscreen_enable'), style: FilledButton.styleFrom(backgroundColor: const Color(0xFFC5392B)), onPressed: () => Native.fullScreenFn(true), icon: const Icon(Icons.open_in_new), label: const Text('فعّل الآن', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w900)))),
      ])),
    );
  }
}

/// إجراء الملاحقة داخل صفحة الطلب نفسه (للفني/المحل/المشرف/المالك): نفس أزرار الشاشة الكاملة بلا مغادرة الطلب
class ChaseOrderBar extends StatefulWidget {
  final String requestId;
  const ChaseOrderBar({super.key, required this.requestId});
  @override
  State<ChaseOrderBar> createState() => _ChaseOrderBarState();
}

class _ChaseOrderBarState extends State<ChaseOrderBar> {
  Map<String, dynamic>? c;
  bool busy = false, list = false;
  Timer? _t;

  @override
  void initState() { super.initState(); _load(); _t = Timer.periodic(const Duration(seconds: 6), (_) => _load()); }
  @override
  void dispose() { _t?.cancel(); super.dispose(); }

  Future<void> _load() async {
    try {
      final j = await Api.get('/api/chase/mine');
      final it = ((j['items'] ?? []) as List).cast<Map<String, dynamic>>().where((x) => '${x['id']}' == widget.requestId).firstOrNull;
      if (mounted) setState(() { c = it; if (it == null) list = false; });
    } catch (_) {}
  }

  Future<void> _act(String a, {String? arg, String? confirm}) async {
    if (confirm != null && confirm.isNotEmpty && !await confirmSheet(context, confirm)) return;
    setState(() => busy = true);
    try {
      final j = await Api.post('/api/chase/act', {'t': c!['t'], 'a': a, if (arg != null) 'arg': arg});
      if (mounted && j['msg'] != null) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('${j['msg']}')));
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => busy = false);
    }
    await _load();
  }

  Color _col(String? k) => switch (k) { 'green' => const Color(0xFF1E8E3E), 'red' => const Color(0xFFC5392B), _ => const Color(0xFF233D7B) };

  @override
  Widget build(BuildContext context) {
    final x = c;
    if (x == null) return const SizedBox.shrink();
    final btns = ((x['btns'] ?? []) as List).cast<Map<String, dynamic>>();
    final ch = x['choices'] is Map ? (x['choices'] as Map).cast<String, dynamic>() : null;
    final items = ((ch?['items'] ?? []) as List).cast<Map<String, dynamic>>();
    return Material(color: const Color(0xFFFFFDF5), child: Container(
      key: const Key('chase_order_bar'),
      decoration: const BoxDecoration(border: Border(top: BorderSide(color: Color(0xFFE8A600), width: 2))),
      padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Semantics(button: true, label: 'إجراء التصعيد على هذا الطلب', excludeSemantics: true, child: const Text('إجراء التصعيد على هذا الطلب', style: TextStyle(fontSize: 11, color: Color(0xFF8A90A2)))),
        Text('⚠️ ${x['title']}', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w900)),
        Text('${x['body']}', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
        const SizedBox(height: 6),
        if (!list) for (final b in btns) Padding(padding: const EdgeInsets.only(bottom: 6), child: SizedBox(width: double.infinity, height: 42, child: FilledButton(
          key: Key('chase_o_${b['id']}'),
          style: FilledButton.styleFrom(backgroundColor: _col(b['color']), foregroundColor: Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(21))),
          onPressed: busy ? null : () {
            switch (b['kind']) {
              case 'tel': openExternal(waUrl('${b['phone']}'));
              case 'open': if (b['id'] == 'list') setState(() => list = true);
              default: _act('${b['id']}', arg: b['arg']?.toString(), confirm: b['confirm']?.toString());
            }
          },
          child: Text('${b['label']}', style: const TextStyle(fontWeight: FontWeight.w800)),
        ))),
        if (list && ch != null) ...[
          Text('${ch['title']}', style: const TextStyle(fontWeight: FontWeight.w800)),
          for (final it in items) ListTile(dense: true, key: Key('chase_o_pick_${it['id']}'), title: Text('${it['name']}'), subtitle: (it['sub'] ?? '').toString().isEmpty ? null : Text('${it['sub']}'), trailing: const Icon(Icons.send, size: 18),
              onTap: busy ? null : () => _act('${ch['kind']}', arg: '${it['id']}', confirm: 'إرسال الطلب إلى ${it['name']}؟')),
          TextButton(onPressed: () => setState(() => list = false), child: const Text('رجوع')),
        ],
      ]),
    ));
  }
}

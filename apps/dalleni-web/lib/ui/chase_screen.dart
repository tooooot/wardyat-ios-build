// شاشة الملاحقة الكاملة (قرار المالك 2026-12-10): تظهر فوق كل شيء داخل التطبيق حين يكون عليك دور في طلب متعثر.
// الفني يتحرك أو يتأخر أو يعتذر، والمحل يرسل فنياً آخر، والمشرف يرسل لمحل آخر، والمالك يختار مشرفاً آخر.
// الأزرار والقوائم يحددها الخادم (/api/chase/mine)، والضغطة ترسل رمز الملاحقة إلى /api/chase/act.
import 'dart:async';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import '../main.dart' show navKey;
import '../realtime.dart';
import 'ext.dart';
import 'widgets.dart' show confirmSheet;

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
  }

  static void stop() { _sub?.cancel(); _sub = null; _showing = false; _busy = false; }

  static Future<void> check() async {
    if (_showing || _busy) return;
    _busy = true;
    try {
      final j = await Api.get('/api/chase/mine');
      final items = ((j['items'] ?? []) as List).cast<Map<String, dynamic>>();
      final nav = navKey.currentState;
      if (items.isNotEmpty && nav != null) {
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

const _ladder = ['worker', 'shop', 'supervisor', 'owner'];
const _ladderAr = {'worker': 'الفني', 'shop': 'المحل', 'supervisor': 'المشرف', 'owner': 'المالك'};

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
                  case 'tel': openExternal('tel:+${b['phone']}');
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

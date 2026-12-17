import 'dart:async';
import 'package:flutter/material.dart';
import 'guide.dart';
import 'ds.dart';
import '../ui/notices.dart' show NoticesScreen;
import 'shell_spec.dart';

/// الغلاف الجديد: شريط سفلي ثابت وتبويبات حسب الدور، وكل تبويب يُبنى من خريطة [pages].
/// ما لا تملكه الخريطة يظهر مكاناً مؤقتاً حتى تُنقل شاشته. للفني والمحل والمشرف دليل خطوات بإصبع.
class AppShell extends StatefulWidget {
  final String role;
  final Map<String, WidgetBuilder> pages;
  final Map<String, int> badges;
  final ValueChanged<String>? onTab;
  /// علامات منجزة من الخادم يقرأها الدليل (approved, priced, invited, video...)
  final Set<String> guideFlags;
  /// يجلب علامات الدليل من الخادم؛ يُستدعى كل ٥ ثوانٍ والدليل مفعّل
  final Future<Set<String>> Function()? flagsLoader;
  const AppShell({super.key, required this.role, this.pages = const {}, this.badges = const {}, this.onTab, this.guideFlags = const {}, this.flagsLoader});

  static const _icons = <String, IconData>{
    'work': Icons.work_outline,
    'chat': Icons.chat_bubble_outline,
    'payments': Icons.payments_outlined,
    'groups': Icons.groups_outlined,
    'person': Icons.person_outline,
    'map': Icons.map_outlined,
    'hub': Icons.hub_outlined,
  };

  @override
  State<AppShell> createState() => _AppShellState();
}

const _navy = Color(0xFF233D7B);

class _AppShellState extends State<AppShell> {
  int _i = 0;
  late GuideController _g;
  final _navKeys = <String, GlobalKey>{};
  GlobalKey _k(String id) => _navKeys.putIfAbsent(id, () => GlobalKey());

  Set<String> _flags = {};
  Timer? _poll;

  void _onGuide() {
    if (!mounted) return;
    _poll?.cancel();
    _poll = null;
    if (_g.active && !_g.finished && widget.flagsLoader != null) {
      _load();
      _poll = Timer.periodic(const Duration(seconds: 5), (_) => _load());
    }
    setState(() {});
  }

  Future<void> _load() async {
    try {
      final f = await widget.flagsLoader!();
      if (mounted && f.length != _flags.length) setState(() => _flags = f);
    } catch (_) {}
  }

  @override
  void initState() {
    super.initState();
    _g = GuideController(guideSteps(widget.role))..addListener(_onGuide);
  }

  @override
  void dispose() {
    _poll?.cancel();
    _g.dispose();
    super.dispose();
  }

  @override
  void didUpdateWidget(AppShell old) {
    super.didUpdateWidget(old);
    if (old.role != widget.role) {
      _i = 0;
      _g.dispose();
      _g = GuideController(guideSteps(widget.role))..addListener(_onGuide);
    }
  }

  void _sync(List<ShellTab> tabs) {
    if (!_g.active) return;
    final cur = tabs[_i.clamp(0, tabs.length - 1)].id;
    WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted) _g.update(GuideState(tab: cur, flags: {...widget.guideFlags, ..._flags})); });
  }

  Offset? _fingerAt(String tab) {
    final c = _navKeys[tab]?.currentContext;
    final o = context.findRenderObject();
    if (c == null || o is! RenderBox) return null;
    final b = c.findRenderObject();
    if (b is! RenderBox || !b.attached) return null;
    return o.globalToLocal(b.localToGlobal(Offset(b.size.width / 2 - 14, 4)));
  }

  Widget _banner() {
    final s = _g.current;
    final n = _g.steps.length;
    final dots = [for (var k = 0; k < n; k++) Container(width: 7, height: 7, margin: const EdgeInsets.only(left: 4), decoration: BoxDecoration(shape: BoxShape.circle, color: (_g.finished || k < _g.i) ? const Color(0xFF25D366) : k == _g.i ? Colors.white : Colors.white30))];
    return Material(
      color: _navy,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 8, 8, 8),
        child: Row(children: [
          TextButton(key: const Key('guide_end'), onPressed: _g.end, style: TextButton.styleFrom(foregroundColor: Colors.white, minimumSize: const Size(48, 40)), child: const Text('إنهاء')),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: dots),
              const SizedBox(height: 4),
              Text(_g.finished ? '🌱 شجرتك تنمو' : s!.text, key: const Key('guide_text'), style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w800)),
              Text(_g.finished ? 'تابع فريقك ليحصل على أول طلب' : s!.meaning, style: const TextStyle(color: Color(0xFFD6E4FF), fontSize: 12)),
            ]),
          ),
          if (!_g.finished) TextButton(key: const Key('guide_skip'), onPressed: _g.skip, style: TextButton.styleFrom(foregroundColor: Colors.white, minimumSize: const Size(48, 40)), child: const Text('تخطَّ')),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final tabs = shellTabs(widget.role);
    final t = tabs[_i.clamp(0, tabs.length - 1)];
    final page = widget.pages[t.id];
    _sync(tabs);
    final target = _g.current?.tab;
    final f = target == null ? null : _fingerAt(target);
    final body = page != null
        ? KeyedSubtree(key: ValueKey('shell_page_${widget.role}_${t.id}'), child: page(context))   // مفتاح لكل تبويب: لا يتشارك تبويبان من نوع واحد الحالة
        : Center(
            key: Key('shell_empty_${t.id}'),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              Icon(AppShell._icons[t.icon] ?? Icons.circle_outlined, size: 40, color: Colors.black38),
              const SizedBox(height: 8),
              Text(t.label, style: const TextStyle(fontWeight: FontWeight.w800)),
              const Text('قيد النقل إلى الشكل الجديد', style: TextStyle(fontSize: 12, color: Colors.black54)),
            ]),
          );
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Theme(
        data: Theme.of(context).copyWith(filledButtonTheme: FilledButtonThemeData(style: FilledButton.styleFrom(backgroundColor: Ds.wa, foregroundColor: Colors.white, minimumSize: const Size.fromHeight(52), textStyle: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, fontFamily: 'Tajawal'), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14))))),
        child: Scaffold(
        backgroundColor: Ds.bg,
        body: SafeArea(
          child: Stack(children: [
            Column(children: [
              if (_g.active) _banner(),
              if (page != null && shellNeedsBar(widget.role, t.id))
                ShHeader(
                  title: shellTitle(widget.role, t.label),
                  end: [IconButton(key: const Key('shell_bell'), tooltip: 'الإشعارات', onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const NoticesScreen())), icon: const Icon(Icons.notifications_none, color: Ds.gold))],
                ),
              Expanded(child: body),
            ]),
            if (guideRoles.contains(widget.role) && !_g.active)
              Positioned(
                left: 8,
                bottom: 8,
                child: Material(
                  color: Colors.white, elevation: 3, shape: const CircleBorder(),
                  child: IconButton(key: const Key('guide_start'), tooltip: 'الدليل', onPressed: _g.start, icon: const Icon(Icons.explore_outlined, size: 26, color: _navy)),
                ),
              ),
          ]),
        ),
        bottomNavigationBar: Stack(clipBehavior: Clip.none, children: [
          NavigationBar(
            key: const Key('shell_nav'),
            selectedIndex: _i.clamp(0, tabs.length - 1),
            onDestinationSelected: (v) {
              setState(() => _i = v);
              widget.onTab?.call(tabs[v].id);
            },
            destinations: [
              for (final x in tabs)
                NavigationDestination(
                  key: Key('shell_tab_${x.id}'),
                  icon: KeyedSubtree(
                    key: _k(x.id),
                    child: Badge(
                      isLabelVisible: (widget.badges[x.id] ?? 0) > 0,
                      label: Text('${widget.badges[x.id] ?? 0}'),
                      child: Icon(AppShell._icons[x.icon] ?? Icons.circle_outlined),
                    ),
                  ),
                  label: x.label,
                ),
            ],
          ),
          if (f != null && _g.active && !_g.finished)
            Positioned(key: const Key('guide_finger'), left: f.dx, top: 0, child: const IgnorePointer(child: Icon(Icons.touch_app, size: 36, color: Color(0xFFFFB300), shadows: [Shadow(color: Colors.black54, blurRadius: 4)]))),
        ]),
      ),
      ),
    );
  }
}

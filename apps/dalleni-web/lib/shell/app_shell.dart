import 'package:flutter/material.dart';
import 'shell_spec.dart';

/// الغلاف الجديد: شريط سفلي ثابت وتبويبات حسب الدور، وكل تبويب يُبنى من خريطة [pages].
/// ما لا تملكه الخريطة يظهر نصاً بسيطاً حتى تُنقل شاشته. لا يُربط بالتطبيق بعد (يعمل بجانب القديم).
class AppShell extends StatefulWidget {
  final String role;
  final Map<String, WidgetBuilder> pages;
  final Map<String, int> badges;
  final ValueChanged<String>? onTab;
  const AppShell({super.key, required this.role, this.pages = const {}, this.badges = const {}, this.onTab});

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

class _AppShellState extends State<AppShell> {
  int _i = 0;

  @override
  void didUpdateWidget(AppShell old) {
    super.didUpdateWidget(old);
    if (old.role != widget.role) _i = 0;
  }

  @override
  Widget build(BuildContext context) {
    final tabs = shellTabs(widget.role);
    final t = tabs[_i.clamp(0, tabs.length - 1)];
    final page = widget.pages[t.id];
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        body: SafeArea(child: page != null ? page(context) : Center(key: Key('shell_empty_${t.id}'), child: Column(mainAxisSize: MainAxisSize.min, children: [Icon(AppShell._icons[t.icon] ?? Icons.circle_outlined, size: 40, color: Colors.black38), const SizedBox(height: 8), Text(t.label, style: const TextStyle(fontWeight: FontWeight.w800)), const Text('قيد النقل إلى الشكل الجديد', style: TextStyle(fontSize: 12, color: Colors.black54))]))),
        bottomNavigationBar: NavigationBar(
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
                icon: Badge(
                  isLabelVisible: (widget.badges[x.id] ?? 0) > 0,
                  label: Text('${widget.badges[x.id] ?? 0}'),
                  child: Icon(AppShell._icons[x.icon] ?? Icons.circle_outlined),
                ),
                label: x.label,
              ),
          ],
        ),
      ),
    );
  }
}

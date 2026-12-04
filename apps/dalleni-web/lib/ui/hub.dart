// «صفحة واحدة بألسنة»: الشاشات المتقاربة تُدمج تحت عنوان واحد بدل قائمة تفتح قوائم.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';

class HubScope extends StatelessWidget {
  const HubScope({super.key, required this.child});
  final Widget child;
  static bool of(BuildContext c) => c.findAncestorWidgetOfExactType<HubScope>() != null;
  @override
  Widget build(BuildContext context) => child;
}

/// شريط الشاشة حين تُعرض وحدها، ويختفي عنوانه داخل صفحة مدمجة (وتبقى أزراره وألسنته)
PreferredSizeWidget? hubBar(BuildContext context, AppBar bar) {
  if (!HubScope.of(context)) return bar;
  if (bar.actions == null && bar.bottom == null) return null;
  return AppBar(primary: false, automaticallyImplyLeading: false, toolbarHeight: bar.actions == null ? 0 : 46, actions: bar.actions, bottom: bar.bottom);
}

class HubScreen extends StatelessWidget {
  const HubScreen({super.key, required this.title, required this.tabs, this.bar});
  final String title;
  final List<(String, Widget)> tabs;
  final Widget? bar;
  @override
  Widget build(BuildContext context) => DefaultTabController(
        length: tabs.length,
        child: Scaffold(
          appBar: AppBar(title: Text(title), bottom: TabBar(isScrollable: true, tabAlignment: TabAlignment.start, tabs: [for (final t in tabs) Tab(key: Key('tab_${t.$1}'), text: t.$1)])),
          body: HubScope(child: TabBarView(physics: const NeverScrollableScrollPhysics(), children: [for (final t in tabs) t.$2])),
          bottomNavigationBar: bar,
        ),
      );
}

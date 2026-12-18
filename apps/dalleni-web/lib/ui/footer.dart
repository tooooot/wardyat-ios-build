// شريط سفلي واحد لكل صفحة تُفتح فوق الرئيسية (الفاتورة، الطلب، كل أدوات الإدارة...)، ليبقى التنقل ممكناً من أي صفحة.
// الهيكل الرئيسي له شريطه الخاص، فيظهر هذا الشريط حين يكون هناك صفحة مفتوحة فوقه فقط.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../main.dart' show navKey, session;
import 'staff_home.dart' show buildStaffNav;
import 'widgets.dart' show CustomerNavBar, WorkerNavBar, customerTab, workerTab;
import 'net/shop_home.dart' show shopTab, shopDestinations;
import 'net/est_home.dart' show estTab, estDestinations;

class GlobalFooter {
  /// يُضبط في التطبيق الحقيقي. حين يكون صحيحاً تكفّ الصفحات عن رسم شريطها الخاص (تفادياً للتكرار)
  static bool active = false;
}

/// يعدّ الصفحات المفتوحة في المكدّس (1 = الرئيسية وحدها). عدّاد كل تطبيق مستقل عن غيره
class DepthObserver extends NavigatorObserver {
  DepthObserver(this.depth);
  final ValueNotifier<int> depth;
  int _n = 1;
  void _publish() => WidgetsBinding.instance.addPostFrameCallback((_) { if (depth.value != _n) depth.value = _n; });

  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) {
    if (route is PageRoute && previousRoute != null) { _n++; _publish(); }
  }

  @override
  void didPop(Route<dynamic> route, Route<dynamic>? previousRoute) {
    if (route is PageRoute && _n > 1) { _n--; _publish(); }
  }

  @override
  void didRemove(Route<dynamic> route, Route<dynamic>? previousRoute) {
    if (route is PageRoute && _n > 1) { _n--; _publish(); }
  }
}

/// في وضع البروتوتايب شريطه هو الأساس: لا شريط قديم تحت الصفحات المفتوحة
bool protoActive = false;

Widget? _nav() {
  if (protoActive) return null;
  final nav = navKey.currentState;
  if (nav == null || session.user == null) return null;
  void home() => nav.popUntil((x) => x.isFirst);
  if (session.staffMode && session.isStaff) return buildStaffNav(navKey.currentContext!, global: true);
  if (session.partnerShop) return NavigationBar(selectedIndex: shopTab.value, onDestinationSelected: (v) { shopTab.value = v; home(); }, destinations: shopDestinations());
  if (session.partnerEst) return NavigationBar(selectedIndex: estTab.value, onDestinationSelected: (v) { estTab.value = v; home(); }, destinations: estDestinations());
  if (session.workerMode) return WorkerNavBar(index: workerTab.value, onTap: (v) { workerTab.value = v; home(); });
  return CustomerNavBar(index: customerTab.value, onTap: (v) { customerTab.value = v; home(); });
}

/// يلفّ الملاح: الصفحات فوق، والشريط السفلي تحتها حين تكون هناك صفحة مفتوحة
class FooterHost extends StatelessWidget {
  const FooterHost({super.key, required this.depth, required this.child});
  final ValueNotifier<int> depth;
  final Widget child;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: Listenable.merge([depth, session]),
        builder: (c, _) {
          final nav = depth.value > 1 ? _nav() : null;
          return Column(children: [
            Expanded(child: MediaQuery.removePadding(context: c, removeBottom: nav != null, child: child)),
            // الشريط خارج الملاح فلا Overlay فوقه (التلميحات تحتاجه): نعطيه Overlay خاصاً بارتفاع الشريط
            if (nav != null) SizedBox(key: const Key('app_footer'), height: 80 + MediaQuery.of(c).padding.bottom, child: Overlay(initialEntries: [OverlayEntry(builder: (_) => nav)])),
          ]);
        },
      );
}

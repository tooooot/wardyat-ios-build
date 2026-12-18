import 'package:flutter/widgets.dart';

/// عدد الشاشات المفتوحة فوق الشاشة الأولى (صفحات وحوارات): إطار البروتوتايب يلتقط اللمس فوق ما يُرسم فوقه،
/// فيُعطَّل لمسه ما دام فوقه شاشة.
final ValueNotifier<int> routesOver = ValueNotifier<int>(0);

class RouteCoverObserver extends NavigatorObserver {
  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) {
    if (previousRoute != null) _set(routesOver.value + 1);
  }

  @override
  void didPop(Route<dynamic> route, Route<dynamic>? previousRoute) {
    if (previousRoute != null && routesOver.value > 0) _set(routesOver.value - 1);
  }

  @override
  void didRemove(Route<dynamic> route, Route<dynamic>? previousRoute) {
    if (previousRoute != null && routesOver.value > 0) _set(routesOver.value - 1);
  }

  void _set(int v) {
    // قد يُستدعى أثناء البناء: أجّل التحديث
    WidgetsBinding.instance.addPostFrameCallback((_) => routesOver.value = v < 0 ? 0 : v);
  }
}

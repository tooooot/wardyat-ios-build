import 'package:flutter/material.dart';
import 'proto_tab_stub.dart' if (dart.library.js_interop) 'proto_tab_web.dart' as impl;

/// تطبيق البروتوتايب نفسه (assets/ui/proto) داخل معلم بعد الدخول القديم.
/// على الويب يُعرض في إطار كامل؛ حيث لا يتوفر (الجوال حالياً والاختبارات) تظهر [fallback].
class ProtoTab extends StatelessWidget {
  const ProtoTab({super.key, required this.role, required this.fallback, this.pages = const {}});
  final String role;
  final Widget fallback;
  /// صفحات التطبيق الأصلية التي تحلّ محل صفحة في البروتوتايب (مثل «الحملة» بترتيبها القديم)
  final Map<String, WidgetBuilder> pages;
  @override
  Widget build(BuildContext context) => impl.protoView(context, role, fallback, pages);
}

import 'package:flutter/material.dart';
import 'proto_tab_stub.dart' if (dart.library.js_interop) 'proto_tab_web.dart' as impl;

/// صفحة من «واجهة البروتوتايب» (أصول assets/ui): HTML بأصناف البروتوتايب وبيانات الخادم الحقيقية.
/// على الويب تُعرض في إطار؛ حيث لا يتوفر (الجوال حالياً والاختبارات) تظهر [fallback] وهي الصفحة المقابلة بفلاتر.
class ProtoTab extends StatelessWidget {
  const ProtoTab({super.key, required this.page, required this.fallback});
  final String page;
  final Widget fallback;
  @override
  Widget build(BuildContext context) => impl.protoView(context, page, fallback);
}

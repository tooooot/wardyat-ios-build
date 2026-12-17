import 'dart:ui_web' as ui_web;
import 'package:flutter/widgets.dart';
import 'package:web/web.dart' as web;
import '../api.dart';
import '../main.dart' show session;

final _made = <String>{};

/// إطار يحمل صفحة البروتوتايب؛ الرمز والعنوان يمرّان في الرابط (الدخول يبقى من الكود القديم).
Widget protoView(BuildContext context, String role, Widget fallback) {
  final token = Api.token ?? '';
  final api = Uri.base.origin;
  final id = 'proto-$role-${token.hashCode}';
  if (_made.add(id)) {
    ui_web.platformViewRegistry.registerViewFactory(id, (int _) {
      final f = web.document.createElement('iframe') as web.HTMLIFrameElement;
      f.src = 'assets/assets/ui/proto/index.html?free&app=1&role=${Uri.encodeComponent(role)}&shop=${Uri.encodeComponent('${session.net?['shop']?['token'] ?? ''}')}&token=${Uri.encodeComponent(token)}&api=${Uri.encodeComponent(api)}&v=${DateTime.now().millisecondsSinceEpoch ~/ 60000}';
      f.style.border = '0';
      f.style.width = '100%';
      f.style.height = '100%';
      return f;
    });
  }
  return HtmlElementView(key: ValueKey(id), viewType: id);
}

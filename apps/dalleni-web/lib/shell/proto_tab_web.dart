import 'dart:convert';
import 'dart:js_interop';
import 'dart:ui_web' as ui_web;
import 'package:flutter/widgets.dart';
import 'package:web/web.dart' as web;
import '../api.dart';
import '../eye.dart' show Eye;
import '../main.dart' show session;
import 'orders_tab.dart';
import 'tech_profile.dart';
import 'cust_profile.dart';
import '../ui/account.dart' show AccountScreen;
import '../ui/tickets_admin.dart' show TicketsAdminScreen;
import '../ui/finance_admin.dart' show FinanceAdminScreen;
import '../ui/net/invite_claim.dart' show showInviteClaim;
import 'package:flutter/material.dart';

final _made = <String>{};
bool _listening = false;

/// رسائل صفحة البروتوتايب إلى التطبيق: {type:'order', id} يفتح محادثة الطلب الحقيقية.
void _listen(BuildContext context, String role) {
  if (_listening) return;
  _listening = true;
  web.window.addEventListener('message', ((web.MessageEvent e) {
    try {
      final raw = e.data;
      if (raw == null || !raw.isA<JSString>()) return;
      final m = jsonDecode((raw as JSString).toDart) as Map;
      if (!context.mounted) return;
      switch (m['type']) {
        case 'logout': session.logout(); return;
        case 'delete': AccountScreen.deleteFlow(context); return;
        case 'toast': ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('${m['text']}'))); return;
        case 'tickets':
          Navigator.of(context).push(MaterialPageRoute(builder: (_) => Scaffold(appBar: AppBar(title: const Text('الشكاوى')), body: TicketsAdminScreen(shopToken: role == 'shop' ? '${session.net?['shop']?['token'] ?? ''}' : null))));
          return;
        case 'finance':
          Navigator.of(context).push(MaterialPageRoute(builder: (_) => Scaffold(appBar: AppBar(title: const Text('المالية')), body: const FinanceAdminScreen(embedded: true))));
          return;
        case 'eye':
          if (m['screen'] != null) Eye.I.setScreen('${m['screen']}');
          if (m['tap'] != null) Eye.I.log('tap', '${m['tap']}');
          return;
        case 'claim': showInviteClaim(context); return;
        case 'profile':
          Navigator.of(context).push(MaterialPageRoute(builder: (_) => Scaffold(appBar: AppBar(title: const Text('ملفي')), body: role == 'tech' ? const ShellTechProfile() : ShellCustProfile())));
          return;
      }
      if (m['type'] == 'order' && context.mounted) {
        Navigator.of(context).push(MaterialPageRoute(builder: (_) => ShellOrdersTab(role: role, shopToken: '${session.net?['shop']?['token'] ?? ''}', autoOpen: '${m['id']}', popAfter: true)));
      }
    } catch (_) {}
  }).toJS);
}

/// إطار يحمل صفحة البروتوتايب؛ الرمز والعنوان يمرّان في الرابط (الدخول يبقى من الكود القديم).
Widget protoView(BuildContext context, String role, Widget fallback) {
  _listen(context, role);
  final token = Api.token ?? '';
  final api = Uri.base.origin;
  final id = 'proto-$role-${token.hashCode}';
  if (_made.add(id)) {
    ui_web.platformViewRegistry.registerViewFactory(id, (int _) {
      final f = web.document.createElement('iframe') as web.HTMLIFrameElement;
      f.src = 'assets/assets/ui/proto/index.html?free&app=1&role=${Uri.encodeComponent(role)}&shop=${Uri.encodeComponent('${(role == 'est' ? session.net?['est']?['token'] : session.net?['shop']?['token']) ?? ''}')}&token=${Uri.encodeComponent(token)}&api=${Uri.encodeComponent(api)}&v=${DateTime.now().millisecondsSinceEpoch ~/ 60000}';
      f.style.border = '0';
      f.style.width = '100%';
      f.style.height = '100%';
      return f;
    });
  }
  return HtmlElementView(key: ValueKey(id), viewType: id);
}

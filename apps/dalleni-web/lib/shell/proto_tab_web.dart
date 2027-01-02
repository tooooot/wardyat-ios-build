import 'dart:convert';
import 'dart:js_interop';
import 'dart:ui_web' as ui_web;
import 'package:flutter/widgets.dart';
import 'package:web/web.dart' as web;
import '../api.dart';
import '../eye.dart' show Eye;
import '../realtime.dart' show Realtime;
import '../native.dart' show Native;
import '../ui/footer.dart' show protoActive;
import '../main.dart' show session;
import 'orders_tab.dart';
import 'route_cover.dart';
import 'tech_profile.dart';
import 'cust_profile.dart';
import '../ui/account.dart' show AccountScreen;
import '../ui/login.dart' show needLogin;
import '../ui/tickets_admin.dart' show TicketsAdminScreen;
import '../ui/worker_menu.dart' show MyMenuTab;
import '../ui/worker_home.dart' show WorkerDashboardView;
import 'tech_finance.dart' show ShellTechFinance;
import '../ui/finance_admin.dart' show FinanceAdminScreen;
import '../ui/net/areas.dart' show AreaScreen, AreasScreen;
import '../ui/try_room.dart' show TryRoomScreen;
import '../ui/net/shop_home.dart' show openShopPanel;
import '../ui/closing_report.dart' show askClosingReport;
import '../ui/net/invite_claim.dart' show showInviteClaim;
import 'package:flutter/material.dart';

final _made = <String>{};
final ValueNotifier<String> _tab = ValueNotifier<String>('');
/// ارتفاع شريط البروتوتايب العلوي والسفلي: الصفحة الأصلية تُوضع بينهما
const double _topH = 56, _navH = 62;
bool _listening = false;
web.HTMLIFrameElement? _frameEl;

/// الإطار يغطي الشاشة ويأخذ كل لمسة: نقصّ منه ما تحته ويُدار فوقه أزرار أصلية.
/// فوقه شاشة مفتوحة: لا لمس. تحته الصفحة الأصلية: لا يبقى إلا شريطاه العلوي والسفلي.
void _applyHit(bool covered, bool overlay) {
  final f = _frameEl;
  if (f == null) return;
  f.style.pointerEvents = covered ? 'none' : 'auto';
  f.style.setProperty('clip-path', overlay ? 'polygon(0 0,100% 0,100% ${_topH}px,0 ${_topH}px,0 calc(100% - ${_navH}px),100% calc(100% - ${_navH}px),100% 100%,0 100%)' : 'none');
}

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
        case 'login': needLogin(context); return;   // زائر ضغط ما يحتاج حساباً
        case 'logout': session.logout(); return;
        case 'delete': AccountScreen.deleteFlow(context); return;
        case 'toast': Eye.I.log('toast', '${m['text']}'.length > 50 ? '${m['text']}'.substring(0, 50) : '${m['text']}'); ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('${m['text']}'))); return;
        case 'tickets':
          Navigator.of(context).push(MaterialPageRoute(builder: (_) => Scaffold(appBar: AppBar(title: const Text('الشكاوى')), body: TicketsAdminScreen(shopToken: role == 'shop' ? '${session.net?['shop']?['token'] ?? ''}' : null))));
          return;
        case 'finance':
          Navigator.of(context).push(MaterialPageRoute(builder: (_) => Scaffold(appBar: AppBar(title: const Text('المالية')), body: const FinanceAdminScreen(embedded: true))));
          return;
        case 'finishwork':
          () async {
            final id = '${m['id']}';
            if (!context.mounted) return;
            if (!await askClosingReport(context, id)) return;   // التقرير والصورة أولاً، ثم «أنجزت»
            try { await Api.post('/api/worker/requests/$id/status', {'status': 'awaiting_payment'}); } on ApiError catch (e) {
              if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
            }
          }();
          return;
        case 'chase': if (m['loud'] == true) Realtime.alert(); return;
        case 'notify': Realtime.alert(); Native.notify('${m['title']}', '${m['body']}'); return;
        case 'tryback': session.backToMe(); return;
        case 'tryas': session.tryAs('${m['as']}').then((j) { if (j['panel'] != null && context.mounted) openShopPanel(context, j['panel'], '${j['label'] ?? 'محل'}'); }).catchError((Object e) { if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString()))); }); return;
        case 'tryroom': Navigator.of(context).push(MaterialPageRoute(builder: (_) => const TryRoomScreen())); return;
        case 'area': Navigator.of(context).push(MaterialPageRoute(builder: (_) => '${m['id'] ?? ''}'.isEmpty ? const AreasScreen() : AreaScreen(id: '${m['id']}'))); return;
        case 'tab': _tab.value = '${m['tab']}'; return;
        case 'eye':
          if (m['screen'] != null) Eye.I.setScreen('${m['screen']}');
          if (m['tap'] != null) Eye.I.log('tap', '${m['tap']}');
          if (m['dead'] != null) Eye.I.log('dead', '${m['dead']}');
          if (m['err'] != null) Eye.I.log('err', '${m['err']}');
          if (m['api'] != null) Eye.I.log('api', '${m['api']}');
          return;
        case 'screenrec':
          () async {
            final cmd = '${m['cmd']}';
            if (cmd == 'start') {
              final r = await Native.screenRecStart();
              _toFrame({'type': 'screenrec', 'state': r});
            } else if (cmd == 'stop') {
              final ok = await Native.screenRecStop();
              _toFrame({'type': 'screenrec', 'state': ok ? 'uploaded' : 'upload-failed'});
            }
          }();
          return;
        case 'prices': _full(context, 'أسعاري', const MyMenuTab()); return;
        case 'techfin': _full(context, 'المالية', const ShellTechFinance()); return;
        case 'oldhome': _full(context, 'إعداداتي', const WorkerDashboardView()); return;
        case 'claim': showInviteClaim(context); return;
        case 'profile':
          Navigator.of(context).push(MaterialPageRoute(builder: (_) => Scaffold(appBar: AppBar(title: const Text('ملفي')), body: role == 'tech' ? const ShellTechProfile() : ShellCustProfile())));
          return;
      }
    } catch (_) {}
  }).toJS);
}

/// رسالة من التطبيق إلى صفحة البروتوتايب (الاتجاه المعاكس لـ_listen)
void _toFrame(Map<String, Object?> m) {
  try { _frameEl?.contentWindow?.postMessage(jsonEncode(m).toJS, '*'.toJS); } catch (_) {}
}

void _full(BuildContext context, String title, Widget body) =>
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => Scaffold(appBar: AppBar(title: Text(title)), body: body)));

/// إطار يحمل صفحة البروتوتايب؛ الرمز والعنوان يمرّان في الرابط (الدخول يبقى من الكود القديم).
Widget protoView(BuildContext context, String role, Widget fallback, Map<String, WidgetBuilder> pages) {
  protoActive = true;
  if (_tab.value.isEmpty && role == 'cust') _tab.value = 'home';   // التبويب الأول للعميل: شاشته الحقيقية من البداية
  _listen(context, role);
  final token = Api.token ?? '';
  final api = Api.base;
  final id = 'proto-$role-${token.hashCode}';
  if (_made.add(id)) {
    ui_web.platformViewRegistry.registerViewFactory(id, (int _) {
      final f = web.document.createElement('iframe') as web.HTMLIFrameElement;
      f.src = 'assets/assets/ui/proto/index.html?free&app=1&role=${Uri.encodeComponent(role)}&shop=${Uri.encodeComponent('${(role == 'est' ? session.net?['est']?['token'] : session.net?['shop']?['token']) ?? ''}')}&token=${Uri.encodeComponent(token)}&api=${Uri.encodeComponent(api)}${session.tryLabel != null && !session.viewOnly ? '&try=1' : ''}&v=${DateTime.now().millisecondsSinceEpoch ~/ 60000}';
      f.setAttribute('allow', 'camera; microphone; geolocation; clipboard-write');
      f.style.border = '0';
      f.style.width = '100%';
      f.style.height = '100%';
      _frameEl = f;
      return f;
    });
  }
  final frame = HtmlElementView(key: ValueKey(id), viewType: id);
  final Widget Function(BuildContext)? team = null;   // «فريقي»: صفحة البروتوتايب نفسها بلا شاشات قديمة
  // «الطلبات» للمالك والمشرف: صفحة البروتوتايب نفسها (الشكاوى والأرشيف)، والطلبات الجارية القديمة في «فريقي ← الجارية»
  final Widget Function(BuildContext)? trip = null;
  if ((team == null && role != 'cust') || role == 'est') {
    return ValueListenableBuilder<int>(valueListenable: routesOver, builder: (_, over, _) { _applyHit(over > 0, false); return frame; });
  }
  return Stack(children: [
    Positioned.fill(child: frame),
    // «الحملة وشجرة فريقي»: الشاشة الأصلية بترتيبها المتسلسل نفسه، بين شريطَي البروتوتايب
    ValueListenableBuilder<int>(
      valueListenable: routesOver,
      builder: (c0, over, _) => ValueListenableBuilder<String>(
        valueListenable: _tab,
        builder: (c, t, _) {
          // العميل: كل تبويباته شاشات حقيقية (الخريطة والطلب والطلبات والرسائل وملفي) لا صفحات البروتوتايب الشكلية
          final Widget Function(BuildContext)? custPage = null;   // العميل: صفحات البروتوتايب نفسها بلا شاشات قديمة
          final isTeam = (t == 'team' && team != null) || custPage != null, isTrip = t == 'trip' && trip != null;
          _applyHit(over > 0, isTeam || isTrip);
          return isTeam
              ? Positioned(top: _topH, left: 0, right: 0, bottom: _navH, child: Material(key: Key('proto_${role == 'cust' ? 'cust_$t' : 'team'}_native'), color: const Color(0xFFF4F1EA), child: (custPage ?? team!)(c)))
              : isTrip
                  ? Positioned(top: _topH, left: 0, right: 0, bottom: _navH, child: Material(key: const Key('proto_trip_native'), color: const Color(0xFFF4F1EA), child: trip(c)))
                  : const SizedBox.shrink();
        },
      ),
    ),
  ]);
}

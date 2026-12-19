import 'dart:ui' show PlatformDispatcher;
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'session.dart';
import 'eye.dart';
import 'package:flutter/foundation.dart' show kDebugMode;
import 'api.dart';
import 'screen_log.dart';
import 'ui/open_notice.dart';
import 'ui/net/shop_home.dart';
import 'ui/net/est_home.dart';
import 'ui/login.dart';
import 'ui/customer_shell.dart';
import 'ui/worker_home.dart';
import 'ui/customer_home.dart' show CustomerHome;
import 'ui/demo.dart';
import 'ui/track_demo.dart';
import 'shell/app_shell.dart';
import 'shell/cust_profile.dart';
import 'shell/segmented.dart';
import 'shell/proto_tab.dart';
import 'shell/route_cover.dart';
import 'shell/tech_tree.dart';
import 'shell/tech_profile.dart';
import 'shell/tech_finance.dart';
import 'shell/shell_spec.dart';
import 'shell/guide.dart' show guideFlagsFrom;
import 'shell/orders_tab.dart';
import 'ui/net/team_tree.dart' show TeamTree;
import 'ui/net/tree_all.dart' show TreeAllScreen;
import 'ui/account.dart' show AccountScreen;
import 'ui/net/shop_more.dart' show ShopStatement;
import 'ui/finance_admin.dart' show FinanceAdminScreen;
import 'ui/net/team_build.dart' show TeamBuildScreen;
import 'ui/messages.dart' show MessagesView;
import 'ui/staff_home.dart';
import 'ui/net/areas.dart' show CampTab;
import 'ui/footer.dart';
import 'ui/widgets.dart' show workerTab, customerTab;
import 'ui/link_bind.dart';

final session = Session();
final navKey = GlobalKey<NavigatorState>();
final msgKey = GlobalKey<ScaffoldMessengerState>();
final _demo = Uri.base.queryParameters['demo'] == '1';
/// الغلاف الجديد قيد البناء: لا يظهر إلا بالرابط ?shell=2 (للتجربة الداخلية فقط)
final _shell2 = Uri.base.queryParameters['shell'] == '2' || Uri.base.queryParameters['shell'] == '3';
final _shell3 = Uri.base.queryParameters['shell'] == '3';   // تطبيق البروتوتايب نفسه داخل معلم (الويب)
final _trackDemo = (Uri.base.queryParameters['demo'] ?? '').startsWith('track');

int _reported = 0;
/// يرسل أعطال التطبيق للخادم (حتى 6 لكل جلسة) لنعرف ما يحدث على أجهزة المستخدمين
void _reportError(String kind, Object e, StackTrace? st) {
  final first = e.toString().split('\n').first;
  ScreenLog.problem('عطل في التطبيق: ${first.length > 80 ? first.substring(0, 80) : first}');
  if (_reported >= 6) return;
  _reported++;
  final t = e.toString();
  Api.post('/api/client-error', {'kind': kind, 'text': t.length > 300 ? t.substring(0, 300) : t, 'stack': (st?.toString() ?? '').split('\n').take(4).join(' | '), 'page': Uri.base.path}).catchError((_) => <String, dynamic>{});
}

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  I18n.load();
  final prev = FlutterError.onError;
  FlutterError.onError = (d) { prev?.call(d); _reportError('flutter', d.exception, d.stack); };
  PlatformDispatcher.instance.onError = (e, st) { _reportError('async', e, st); return false; };
  // خطأ في شاشة واحدة لا يترك مربعاً رمادياً/أبيض صامتاً: رسالة واضحة
  ErrorWidget.builder = (d) => const Material(color: Color(0xFFF6F7FB), child: Center(child: Padding(padding: EdgeInsets.all(24), child: Text('حدث خطأ غير متوقع في هذه الشاشة. ارجع للخلف أو أعد فتح التطبيق.', textAlign: TextAlign.center, style: TextStyle(fontSize: 16)))));
  if (!_demo && !_trackDemo) {
    session.boot();
    LinkBinder.init(Uri.base.queryParameters['link']).then((_) {
      session.addListener(() => LinkBinder.tick(navKey, msgKey));
      session.addListener(() => ScreenLog.syncConsent(navKey));
      LinkBinder.start(navKey, msgKey);
      LinkBinder.guestCheck();
    });
  }
  Api.onFail = ScreenLog.problem;
  ScreenLog.session0 = () => session.user;
  listenPushTaps();
  runApp(const DalleniApp());
  if (!kDebugMode) Eye.I.start();   // العين: لا تعمل في الاختبارات
  ScreenLog.start();
  // مختبر الأجهزة: ?tab=N يفتح تبويب الشريط السفلي N بعد التحميل (لتصوير كل التبويبات على آيفون وأندرويد حقيقيين)
  final tabQ = int.tryParse(Uri.base.queryParameters['tab'] ?? '');
  if (tabQ != null) Future<void>.delayed(const Duration(seconds: 6), () { workerTab.value = tabQ; customerTab.value = tabQ; });
}

/// شريط رفيع أعلى النسخة التجريبية وحدها: رقم الإصدار، فلا تُخلط بنسخة المتجر
class _TestStrip extends StatelessWidget {
  const _TestStrip({required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => ValueListenableBuilder<String?>(
        valueListenable: ScreenLog.version,
        // تجربة الفريق (v فارغ): وافقوا في صفحتهم فلا شريط، ويبقى حدّ اللقطة
        builder: (c, v, _) => v == null || v.isEmpty
            // تصوير بموافقته (الفريق أو كل مستخدم وافق): نقطة حمراء صغيرة ظاهرة أثناء التصوير (شرط Apple 2.5.14)
            ? RepaintBoundary(key: ScreenLog.boundary, child: Stack(textDirection: TextDirection.ltr, fit: StackFit.expand, children: [
                child,   // البنية نفسها بلا تصوير ومعه، فلا يُعاد بناء التطبيق عند الموافقة
                if (v != null) Positioned(top: 0, left: 0, child: IgnorePointer(child: SafeArea(child: Container(key: const Key('rec_dot'), margin: const EdgeInsets.all(4), width: 9, height: 9, decoration: const BoxDecoration(color: Color(0xFFE53935), shape: BoxShape.circle))))),
              ]))
            : RepaintBoundary(key: ScreenLog.boundary, child: Column(children: [
                Material(color: const Color(0xFFB3261E), child: SafeArea(bottom: false, child: SizedBox(width: double.infinity, child: Text('تجريبية $v · تُسجَّل الشاشات والضغطات ولقطاتها', textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w800))))),
                Expanded(child: MediaQuery.removePadding(context: c, removeTop: true, child: child)),
              ])),
      );
}

// هوية «معلم»: كحلي + أصفر (من ملف Figma)
const navy = Color(0xFF233D7B);
const sun = Color(0xFFFFD13C);
const brand = navy;


/// صفحات الغلاف الجديد لكل دور: الشاشات الحقيقية الموجودة، وما لا يوجد يبقى مكاناً مؤقتاً
Map<String, WidgetBuilder> _shellPages(String role) {
  final token = '${session.net?['shop']?['token']}';
  return <String, WidgetBuilder>{
    'msg': (_) => MessagesView(shell: true, dirRow: role == 'cust', chips: false),
    'prof': (_) => role == 'cust' ? const ShellCustProfile() : role == 'tech' ? const ShellTechProfile() : ShellCustProfile(roleLabel: const {'shop': 'محل', 'sup': 'مشرف', 'own': 'مالك', 'est': 'مؤسسة'}[role] ?? role, nameHint: 'يراه فريقك وعملاؤك', phoneStep: role == 'shop' || role == 'est', phoneHint: 'نرسل عليه إشعارات عملك'),
    ...switch (role) {
      'cust' => {'home': (_) => const CustomerHome(shell: true), 'req': (_) => ShellOrdersTab(role: 'cust')},
      'tech' => {'home': (_) => const WorkerDashboardView(), 'ord': (_) => ShellOrdersTab(role: 'tech'), 'fin': (_) => const ShellTechFinance(), 'team': (_) => ShSegmented(labels: const ['الحملة', 'شجرة فريقي'], pages: [(_) => const TeamBuildScreen(embedded: true), (_) => const ShellTechTree()])},
      'shop' => {'trip': (_) => ShellOrdersTab(role: 'shop', shopToken: token), 'fin': (_) => ShopStatement(token: token, embedded: true), 'team': (_) => ShSegmented(labels: const ['الحملة', 'شجرة فريقي'], pages: [(_) => TeamBuildScreen(shopToken: token, embedded: true), (_) => TeamTree(path: '/api/partner/$token/team', embedded: true)])},
      'sup' => {'trip': (_) => ShSegmented(labels: const ['الطلبات', 'الشكاوى'], pages: [(_) => const StaffRequestsView(), (_) => ShellOrdersTab(role: 'sup')]), 'team': (_) => ShSegmented(labels: const ['الحملة', 'الأشخاص', 'الجارية'], pages: [(_) => const CampTab(), (_) => const StaffPeopleView(), (_) => const StaffRequestsView()])},
      'own' => {'trip': (_) => ShSegmented(labels: const ['الطلبات', 'الشكاوى'], pages: [(_) => const StaffRequestsView(), (_) => ShellOrdersTab(role: 'own')]), 'fin': (_) => const FinanceAdminScreen(embedded: true), 'team': (_) => ShSegmented(labels: const ['الحملة', 'الأشخاص', 'الجارية'], pages: [(_) => const CampTab(owner: true), (_) => const StaffPeopleView(), (_) => const StaffRequestsView()])},
      'est' => {'req': (_) => const EstHome(initialTab: 1, embedded: true), 'team': (_) => const EstHome(embedded: true)},
      _ => <String, WidgetBuilder>{},
    },
  };
}

class DalleniApp extends StatefulWidget {
  const DalleniApp({super.key});

  @override
  State<DalleniApp> createState() => _DalleniAppState();
}

class _DalleniAppState extends State<DalleniApp> {
  final _depth = ValueNotifier<int>(1);
  late final _obs = DepthObserver(_depth);

  @override
  void initState() {
    super.initState();
    GlobalFooter.active = true;
  }

  @override
  void dispose() {
    GlobalFooter.active = false;
    _depth.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<String>(valueListenable: I18n.lang, builder: (_, lang, _) => MaterialApp(
        navigatorKey: navKey,
        navigatorObservers: [_obs, EyeObserver(), RouteCoverObserver()],
        scaffoldMessengerKey: msgKey,
        title: 'معلم',
        debugShowCheckedModeBanner: false,
        locale: Locale(lang),
        builder: (c, child0) { final child = Align(alignment: Alignment.topCenter, child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 640), child: _TestStrip(child: FooterHost(depth: _depth, child: child0!)))); return Directionality(textDirection: I18n.direction, child: ColoredBox(color: const Color(0xFFF6F7FB), child: ListenableBuilder(
          listenable: session,
          builder: (_, _) => (session.tryLabel == null || !session.viewOnly && session.tryLabel != null) ? child! : Column(children: [
            Material(color: session.viewOnly ? const Color(0xFFB26A00) : const Color(0xFF6A1B9A), child: SafeArea(bottom: false, child: Padding(padding: const EdgeInsets.fromLTRB(14, 6, 8, 6), child: Row(children: [
              Expanded(child: Text(session.viewOnly ? '👁 ${session.tryLabel}' : '🧪 تجربة: ${session.tryLabel}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800))),
              TextButton(key: const Key('try_back'), style: TextButton.styleFrom(backgroundColor: Colors.white, foregroundColor: const Color(0xFF6A1B9A), minimumSize: const Size(0, 38)), onPressed: session.backToMe, child: const Text('عودة لحسابي', style: TextStyle(fontWeight: FontWeight.w900))),
            ])))),
            Expanded(child: MediaQuery.removePadding(context: c, removeTop: true, child: child!)),
          ]),
        ))); },
        theme: ThemeData(
          useMaterial3: true,
          materialTapTargetSize: MaterialTapTargetSize.padded,   // مساحة لمس ≥ 48 نقطة لكل زر (توجيه Apple 4)
          fontFamily: 'Tajawal',
          fontFamilyFallback: const ['NotoSansArabic', 'NotoSansDevanagari', 'NotoSansBengali', 'NotoEmoji'],            // إيموجي مضمَّن: لا مربعات فارغة بانتظار تحميل الخط من الشبكة
          colorScheme: ColorScheme.fromSeed(seedColor: navy).copyWith(
            primary: navy, onPrimary: Colors.white, onSurfaceVariant: const Color(0xFF454E66),
            secondary: sun, onSecondary: navy,
            primaryContainer: const Color(0xFFE3E8F3), onPrimaryContainer: navy,
            tertiary: const Color(0xFFFBAA3A), error: const Color(0xFFFF7043),
          ),
          scaffoldBackgroundColor: const Color(0xFFF6F7FB),
          appBarTheme: const AppBarTheme(backgroundColor: navy, foregroundColor: Colors.white, centerTitle: true),
          snackBarTheme: const SnackBarThemeData(showCloseIcon: true, dismissDirection: DismissDirection.horizontal),   // كل شريط أسود يُغلق بـ✕
          cardTheme: CardThemeData(color: Colors.white, elevation: 1.5, shadowColor: Colors.black26, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14))),
          filledButtonTheme: FilledButtonThemeData(
            style: FilledButton.styleFrom(
              backgroundColor: sun, foregroundColor: navy,
              minimumSize: const Size.fromHeight(52),
              textStyle: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, fontFamily: 'Tajawal'),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
            ),
          ),
          outlinedButtonTheme: OutlinedButtonThemeData(style: OutlinedButton.styleFrom(minimumSize: const Size(48, 48), foregroundColor: navy, side: const BorderSide(color: navy), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)))),
          // كل الأزرار مربعة بزوايا الهوية: لا دوائر ولا أقراص (أيقونات الاتصال والإرسال، مؤشر الشريط السفلي، أزرار النص)
          iconButtonTheme: IconButtonThemeData(style: IconButton.styleFrom(minimumSize: const Size(48, 48), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)))),
          textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(minimumSize: const Size(48, 48), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)))),
          floatingActionButtonTheme: FloatingActionButtonThemeData(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14))),
          // ألسنة الصفحات المدمجة على الشريط الكحلي: أبيض واضح، ومؤشر أصفر
          tabBarTheme: const TabBarThemeData(labelColor: Colors.white, unselectedLabelColor: Color(0xB3FFFFFF), indicatorColor: sun, dividerColor: Colors.transparent, labelStyle: TextStyle(fontFamily: 'Tajawal', fontWeight: FontWeight.w800, fontSize: 14), unselectedLabelStyle: TextStyle(fontFamily: 'Tajawal', fontWeight: FontWeight.w500, fontSize: 14)),
          // الشريط السفلي الملوّن المعتمد: مؤشر كحلي وأيقونة صفراء للتبويب الحالي
          navigationBarTheme: NavigationBarThemeData(
            backgroundColor: Colors.white,
            surfaceTintColor: Colors.transparent,
            indicatorColor: navy,
            indicatorShape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
            iconTheme: WidgetStateProperty.resolveWith((st) => IconThemeData(color: st.contains(WidgetState.selected) ? sun : const Color(0xFF59627C))),
            labelTextStyle: WidgetStateProperty.resolveWith((st) => TextStyle(fontFamily: 'Tajawal', fontSize: 12, fontWeight: st.contains(WidgetState.selected) ? FontWeight.w800 : FontWeight.w500, color: st.contains(WidgetState.selected) ? navy : const Color(0xFF59627C))),
          ),
        ),
        home: _trackDemo ? (Uri.base.queryParameters['demo'] == 'trackw' ? TrackWorkerDemo(status: Uri.base.queryParameters['st'] ?? 'enroute') : TrackDemo(status: Uri.base.queryParameters['st'] ?? 'enroute')) : _demo ? const DemoHome() : ListenableBuilder(
          listenable: Listenable.merge([session, LinkBinder.gate]),
          builder: (_, _) {
            if (session.loading) return const Scaffold(body: Center(child: CircularProgressIndicator()));
            if (session.offline) return Scaffold(body: Center(child: Column(mainAxisSize: MainAxisSize.min, children: [const Icon(Icons.wifi_off, size: 56, color: Colors.black38), const SizedBox(height: 12), const Text('تعذّر الاتصال بالخادم. تحقق من الإنترنت.'), const SizedBox(height: 16), FilledButton(key: const Key('retry'), style: FilledButton.styleFrom(minimumSize: const Size(160, 52)), onPressed: session.retry, child: const Text('إعادة المحاولة'))])));
            if (!session.loggedIn && LinkBinder.gate.value != null) return const LoginScreen();   // المدعو يرى الدخول لا شاشة العميل
            if (!session.loggedIn) return const CustomerShell();   // زائر: تصفح مفتوح، ويُطلب الدخول عند الطلب فقط (App Store 5.1.1)
            if (_shell2) {
              final shell = AppShell(
                flagsLoader: () async {
                  final path = session.partnerShop ? '/api/partner/${session.net?['shop']?['token']}/invites' : (session.staffMode && session.isStaff) ? '/api/admin/invites' : '/api/worker/team/invites';
                  final j = await Api.get(path);
                  return guideFlagsFrom(j['items']);
                },
                role: shellRoleOf(shop: session.partnerShop, est: session.partnerEst, staff: session.staffMode && session.isStaff, staffRole: '${session.user?['staff']?['role'] ?? ''}', worker: session.workerMode),
                pages: _shellPages(shellRoleOf(shop: session.partnerShop, est: session.partnerEst, staff: session.staffMode && session.isStaff, staffRole: '${session.user?['staff']?['role'] ?? ''}', worker: session.workerMode)),
              );
              if (_shell3) return ProtoTab(role: shellRoleOf(shop: session.partnerShop, est: session.partnerEst, staff: session.staffMode && session.isStaff, staffRole: '${session.user?['staff']?['role'] ?? ''}', worker: session.workerMode), fallback: shell, pages: _shellPages(shellRoleOf(shop: session.partnerShop, est: session.partnerEst, staff: session.staffMode && session.isStaff, staffRole: '${session.user?['staff']?['role'] ?? ''}', worker: session.workerMode)));
              return shell;
            }
            if (session.partnerShop) return const ShopHome();
            if (session.partnerEst) return const EstHome();
            if (session.staffMode && session.isStaff) return const StaffHome();
            return session.workerMode ? const WorkerHome() : const CustomerShell();   // بلا شرائح تعريف ولا جولة تلقائية: الجولة تبقى من القائمة «كيف يعمل معلم»
          },
        ),
    ));
  }
}

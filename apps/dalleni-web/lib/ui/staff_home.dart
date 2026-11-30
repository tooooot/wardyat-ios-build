import 'collections.dart';
import 'dart:async';
import 'package:flutter/material.dart';
import 'menus.dart';
import 'notices.dart';
import 'expansion_admin.dart';
import 'tickets_admin.dart';
import 'services_admin.dart';
import 'support_admin.dart';
import 'hubs_admin.dart';
import '../api.dart';
import '../main.dart';
import '../realtime.dart';
import '../native.dart';
import 'ext.dart';
import 'ops_request.dart';
import 'metrics.dart';
import 'control_admin.dart';
import 'finance_admin.dart';
import 'rollout_admin.dart';
import 'identity_admin.dart';
import 'vehicles_admin.dart';
import 'shops_admin.dart';
import 'districts_admin.dart';
import 'team_admin.dart';
import 'net/network_admin.dart';
import 'net/network_hub.dart';
import 'net/follow.dart';
import 'net/areas.dart';
import 'services.dart' show money;
import 'customers_admin.dart';
import 'people_admin.dart';
import 'today.dart';
import 'try_room.dart';
import 'posts_admin.dart';
import 'ops_more.dart';

/// لوحة الموظف داخل التطبيق (بالجوال): التنبيهات، واتساب بضغطة، المحادثات، الطلبات، الفنيون — بحسب دور الحساب.
/// الأدوار القديمة (التطبيق قد يستقبلها من خادم قديم) تُحوَّل لثلاثة: مالك، مشرف منطقة، مالية
String canonStaffRole(String r) => const {'ops': 'owner', 'disputes': 'owner', 'quality': 'owner', 'support': 'area'}[r] ?? r;

const _tabsByRole = <String, List<String>>{
  'owner': ['today', 'requests', 'persons'],
  'ops': ['today', 'requests', 'persons'],
  'disputes': ['alerts', 'requests'],
  'quality': ['workers', 'requests'],
  'support': ['alerts', 'convos', 'customers', 'requests'],
  'area': ['today', 'requests', 'persons'],
  'marketer': ['work'],
  'finance': ['today', 'work'],
};
/// تبويب «الأشخاص» يجمع الفنيين والمسجلين والعملاء في مكان واحد بدل ثلاثة تبويبات؛ المسجلون للمالك فقط
List<String> _segsFor(String role) => role == 'owner' ? const ['workers', 'people', 'customers'] : const ['workers', 'customers'];

const _segLabel = {'workers': 'الفنيون', 'people': 'المسجلون', 'customers': 'العملاء'};

class _PeopleTab extends StatefulWidget {
  final List<String> segs;
  final String initial;
  const _PeopleTab({super.key, required this.segs, required this.initial});
  @override
  State<_PeopleTab> createState() => _PeopleTabState();
}

class _PeopleTabState extends State<_PeopleTab> {
  late String _s = widget.segs.contains(widget.initial) ? widget.initial : widget.segs.first;

  @override
  Widget build(BuildContext context) => Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 10, 14, 4),
          child: SegmentedButton<String>(
            key: const Key('people_seg'),
            showSelectedIcon: false,
            segments: [for (final k in widget.segs) ButtonSegment(value: k, label: Text(_segLabel[k]!, key: Key('seg_$k')))],
            selected: {_s},
            onSelectionChanged: (v) => setState(() => _s = v.first),
          ),
        ),
        Expanded(child: switch (_s) { 'people' => const PeopleAdminView(), 'customers' => const CustomersAdminView(), _ => const _WorkersTab() }),
      ]);
}

const _meta = <String, (String, IconData)>{
  'today': ('اليوم', Icons.task_alt_outlined),
  'alerts': ('التنبيهات', Icons.notifications_active_outlined),
  'dispatch': ('واتساب', Icons.chat_outlined),
  'convos': ('المحادثات', Icons.forum_outlined),
  'requests': ('الطلبات', Icons.assignment_outlined),
  'workers': ('الفنيون', Icons.engineering_outlined),
  'customers': ('العملاء', Icons.people_outline),
  'work': ('عملي', Icons.work_outline),
  'people': ('المسجلون', Icons.how_to_reg_outlined),
  'persons': ('الأشخاص', Icons.groups_outlined),
};
const _status = {'searching': 'يبحث', 'open': 'مفتوح', 'waiting': 'انتظار', 'assigned': 'مقبول', 'enroute': 'في الطريق', 'arrived': 'وصل', 'inspecting': 'كشف', 'quoted': 'فاتورة بانتظار العميل', 'working': 'يعمل', 'awaiting_payment': 'بانتظار الدفع كاشاً', 'done': 'منتهٍ', 'cancelled': 'ملغي'};

mixin _Live<T extends StatefulWidget> on State<T> {
  Timer? _t;
  StreamSubscription<RtEvent>? _sub;
  String? err;
  Future<void> load();
  /// أنواع أحداث الدفع التي تُعيد تحميل هذا التبويب فوراً
  Set<String> get rtTypes => const {};
  void startLive([int secs = 30]) {
    load();
    _t = Timer.periodic(Duration(seconds: secs), (_) => load());                       // احتياط فقط
    _sub = Realtime.events.listen((e) { if (mounted && rtTypes.contains(e.type)) load(); });
  }

  @override
  void dispose() {
    _t?.cancel();
    _sub?.cancel();
    super.dispose();
  }

  Future<void> guard(Future<void> Function() f) async {
    try {
      await f();
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }
}

class StaffHome extends StatefulWidget {
  const StaffHome({super.key});
  @override
  State<StaffHome> createState() => _StaffHomeState();
}

/// تبويب الإدارة المختار، تشاركه الشاشات المفتوحة فوق اللوحة
final ValueNotifier<int> staffTab = ValueNotifier<int>(0);

/// موضع تنفيذ بطاقة «اليوم»، من البطاقة أو من الجرس
void staffGo(BuildContext context, String go) {
  Widget page(String t, Widget b) => Scaffold(appBar: AppBar(title: Text(t)), body: b);
  final Widget? w = switch (go) {
    'alerts' => page('التنبيهات', const _AlertsTab()),
    'dispatch' => page('واتساب', const _DispatchTab()),
    'convos' => page('المحادثات', const _ConvosTab()),
    'requests' => page('الطلبات', const _RequestsTab()),
    'workers' || 'persons' => page('الفنيون', const _WorkersTab()),
    'support' => const SupportAdminScreen(),
    'tickets' => const TicketsAdminScreen(),
    'finance' => const FinanceAdminScreen(),
    'collect' => const CollectionsScreen(),
    'follow' => const FollowScreen(),
    'areas' => const AreasScreen(),
    'identities' => const IdentityAdminScreen(),
    'vehicles' => const VehiclesAdminScreen(),
    'shops' => const ShopsAdminScreen(),
    'posts' || 'post' => const PostsAdminScreen(),
    'journeys' => const JourneysAdminScreen(),
    'stage' => const StageAdminScreen(),
    _ => null,
  };
  if (w == null) {
    Navigator.of(context).popUntil((x) => x.isFirst);
    return;
  }
  Navigator.of(context).push(MaterialPageRoute(builder: (_) => w));
}

/// شريط الإدارة نفسه لشاشة تُفتح فوق اللوحة. null لغير الإدارة
Widget? staffNavBar(BuildContext context) {
  if (!session.staffMode || !session.isStaff) return null;
  final tabs = _tabsByRole[canonStaffRole('${session.user?['staff']?['role'] ?? 'owner'}')] ?? const ['alerts'];
  return NavigationBar(
    selectedIndex: staffTab.value.clamp(0, tabs.length),
    indicatorColor: Theme.of(context).colorScheme.secondary,
    onDestinationSelected: (i) {
      Navigator.of(context).popUntil((x) => x.isFirst);
      staffTab.value = i;
    },
    destinations: [
      for (final t in tabs) NavigationDestination(icon: Icon(_meta[t]!.$2), label: _meta[t]!.$1),
      const NavigationDestination(icon: Icon(Icons.grid_view_rounded), label: 'المزيد'),
    ],
  );
}

class _StaffHomeState extends State<StaffHome> {
  int _i = 0;
  void _fromBar() { if (mounted) setState(() => _i = staffTab.value); }
  Map<String, dynamic> _o = {};
  int _act = 0;
  String _seg = 'workers';
  int _segN = 0;
  Timer? _t;
  StreamSubscription<RtEvent>? _rt;
  String get _role => canonStaffRole((session.user?['staff']?['role'] ?? 'owner') as String);
  List<String> get _tabs => _tabsByRole[_role] ?? const ['alerts'];

  @override
  void initState() {
    super.initState();
    staffTab.value = 0;
    staffTab.addListener(_fromBar);
    _poll();
    _prefetch();
    _t = Timer.periodic(const Duration(seconds: 30), (_) => _poll());
    _rt = Realtime.events.listen((e) {
      if (!mounted) return;
      if (e.type == 'alerts') {
        setState(() { _o = {..._o, 'alerts': e.data['alerts'], 'manualPending': e.data['manualPending']}; });
        _pollActions();
        final fresh = (e.data['fresh'] as List? ?? const []);
        if (fresh.isNotEmpty) {
          Realtime.alert();
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(fresh.first['title'].toString()), duration: const Duration(seconds: 5)));
        }
      }
    });
  }

  @override
  void dispose() {
    staffTab.removeListener(_fromBar);
    _t?.cancel();
    _rt?.cancel();
    super.dispose();
  }

  /// تحميل مسبق لكل صفحات الإدارة بحسب الدور لتُفتح فوراً من المخبأ (الأهم أولاً)
  void _prefetch() {
    final tabs = _tabs;
    const byTab = {'today': '/api/admin/actions?v=2', 'alerts': '/api/admin/alerts', 'dispatch': '/api/admin/dispatch-queue', 'convos': '/api/admin/convos', 'requests': '/api/admin/requests', 'workers': '/api/admin/workers', 'persons': '/api/admin/workers', 'customers': '/api/admin/customers'};
    final full = _role == 'owner' || _role == 'ops';
    Api.prefetch([
      for (final t in tabs) if (byTab[t] != null) byTab[t]!,
      if (_role == 'owner') ...const ['/api/admin/staff', '/api/admin/owner-emails'],
      if (full) ...const ['/api/admin/customers', '/api/admin/ads', '/api/admin/tickets?status=all', '/api/admin/support', '/api/admin/finance', '/api/admin/metrics', '/api/admin/control', '/api/admin/shops', '/api/admin/partners', '/api/admin/districts', '/api/admin/hubs', '/api/admin/expansion', '/api/admin/rollout', '/api/admin/identities', '/api/admin/vehicles', '/api/admin/services?status=pending'],
    ]);
  }

  Future<void> _pollActions() async {
    try {
      final j = await Api.get('/api/admin/actions?v=2');
      final n = ((j['cards'] ?? []) as List).fold<int>(0, (a, c) => a + ((c as Map)['count'] as int));
      Native.setBadge(n);
      if (mounted) setState(() => _act = n);
    } catch (_) {}
  }

  /// بطاقة «اليوم» تفتح الشاشة التي يُنفَّذ فيها الإجراء (تبويب أو شاشة كاملة)، وبعد العودة يُعاد الحساب
  Future<void> _goAction(String go) async {
    final tabs = _tabs;
    void push(Widget w) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => w)).then((_) => _pollActions());
    Widget page(String t, Widget b) => Scaffold(appBar: AppBar(title: Text(t)), body: b);
    final pi = tabs.indexOf('persons');
    if (pi >= 0 && const ['workers', 'people', 'customers'].contains(go) && _segsFor(_role).contains(go)) { setState(() { _seg = go; _segN++; _i = pi; }); return; }
    final i = tabs.indexOf(go);
    if (i >= 0) { setState(() => _i = i); return; }
    switch (go) {
      case 'alerts': push(page('التنبيهات', const _AlertsTab()));
      case 'dispatch': push(page('واتساب', const _DispatchTab()));
      case 'convos': push(page('المحادثات', const _ConvosTab()));
      case 'support': push(const SupportAdminScreen());
      case 'tickets': push(const TicketsAdminScreen());
      case 'finance': push(const FinanceAdminScreen());
      case 'identities': push(const IdentityAdminScreen());
      case 'vehicles': push(const VehiclesAdminScreen());
      case 'shops': push(const ShopsAdminScreen());
      case 'posts': push(const PostsAdminScreen());
      case 'journeys': push(const JourneysAdminScreen());
      case 'stage': push(const StageAdminScreen());
      case 'collect': push(const CollectionsScreen());
      case 'follow': push(const FollowScreen());
      case 'areas': push(const AreasScreen());
    }
  }

  Future<void> _poll() async {
    _pollActions();
    try {
      final j = await Api.get('/api/admin/overview');
      if (mounted) setState(() => _o = j);
    } catch (_) {}
  }

  bool get tabs_hasDispatch => _tabs.contains('dispatch') || _role == 'owner' || _role == 'ops';
  Widget _badge(String tab, Widget icon) {
    final n = switch (tab) { 'today' => _act, 'alerts' => (_o['alerts'] ?? 0) as int, 'more' => tabs_hasDispatch ? (_o['manualPending'] ?? 0) as int : 0, 'requests' => (_o['live'] ?? 0) as int, _ => 0 };
    return n > 0 ? Badge(label: Text('$n'), child: icon) : icon;
  }

  @override
  Widget build(BuildContext context) {
    final tabs = _tabs;
    if (_i > tabs.length) _i = 0;
    final cs = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(
        title: Text(session.user?['staff']?['roleName'] ?? 'الإدارة'),
        leading: const ProfileButton(),
        actions: const [NoticesButton(), AppMenuButton()],
      ),
      body: _i == tabs.length ? const _MoreTab() : switch (tabs[_i]) {
        'today' => TodayView(onGo: _goAction),
        'alerts' => const _AlertsTab(),
        'dispatch' => const _DispatchTab(),
        'convos' => const _ConvosTab(),
        'requests' => const _RequestsTab(),
        'persons' => _PeopleTab(key: ValueKey('persons$_segN'), segs: _segsFor(_role), initial: _seg),
        'customers' => const CustomersAdminView(),
        'work' => const _WorkTab(),
        'people' => const PeopleAdminView(),
        _ => const _WorkersTab(),
      },
      bottomNavigationBar: NavigationBar(
        selectedIndex: _i,
        onDestinationSelected: (i) { staffTab.value = i; setState(() => _i = i); },
        indicatorColor: cs.secondary,
        destinations: [
          for (final t in tabs) NavigationDestination(icon: _badge(t, Icon(_meta[t]!.$2)), label: _meta[t]!.$1),
          NavigationDestination(icon: _badge('more', const Icon(Icons.grid_view_rounded, key: Key('nav_more'))), label: 'المزيد'),
        ],
      ),
    );
  }
}

/// عمل المسوّق وموظف المال: شاشات الميدان والمال الكاملة في لوحة المتصفح، والمالية والمواد داخل التطبيق
class _WorkTab extends StatelessWidget {
  const _WorkTab();

  Widget _item(String title, String sub, IconData icon, VoidCallback on) => Card(
        margin: const EdgeInsets.only(bottom: 8),
        child: ListTile(
          leading: CircleAvatar(backgroundColor: const Color(0xFFE3E8F3), child: Icon(icon, color: const Color(0xFF233D7B))),
          title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800)),
          subtitle: Text(sub, style: const TextStyle(fontSize: 12)),
          trailing: const Icon(Icons.chevron_left),
          onTap: on,
        ),
      );

  @override
  Widget build(BuildContext context) {
    void go(Widget w) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => w));
    final role = (session.user?['staff']?['role'] ?? '') as String;
    return ListView(key: const Key('work_tab'), padding: const EdgeInsets.all(14), children: [
      if (role == 'marketer') ...[
        _item('الفيديوهات والمنشورات', 'فيديوهات التسويق وأوصافها: حمّل وانسخ وانشر ثم علّم «تم النشر»', Icons.movie_outlined, () => go(const PostsAdminScreen())),
        _item('المسارات والتجنيد', 'كل المرشحين ومرحلة كل واحد، والرسائل الجاهزة لواتساب', Icons.route_outlined, () => go(const JourneysAdminScreen())),
        _item('الميدان', 'كل المناطق والمرشحون والمستثمرون وتجار الحي', Icons.map_outlined, () => go(const FieldAdminScreen())),
        _item('تغطية المحلات', 'محل شريك كل 5 كم', Icons.share_location_outlined, () => go(const CoverageAdminScreen())),
      ],
      if (role == 'finance') ...[
        _item('المالية', 'المستحقات والحوالات وحصص المشرفين', Icons.account_balance_wallet_outlined, () => go(const FinanceAdminScreen())),
        _item('الشركاء', 'مشرفو المناطق وحصصهم وتسويتها', Icons.handshake_outlined, () => go(const PartnersAdminScreen())),
      ],
    ]);
  }
}

/// المزيد: أقسام الإدارة مجمّعة ببطاقات واضحة، وتبديل الدور والخروج
class _MoreTab extends StatelessWidget {
  const _MoreTab();

  Widget _item(BuildContext c, String title, String sub, IconData icon, VoidCallback on, {Color? color}) => Card(
        margin: const EdgeInsets.only(bottom: 8),
        child: ListTile(
          leading: CircleAvatar(backgroundColor: const Color(0xFFE3E8F3), child: Icon(icon, color: color ?? const Color(0xFF233D7B))),
          title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800)),
          subtitle: Text(sub, style: const TextStyle(fontSize: 12)),
          trailing: const Icon(Icons.chevron_left),
          onTap: on,
        ),
      );

  Widget _h(String t) => Padding(padding: const EdgeInsets.fromLTRB(4, 14, 4, 6), child: Text(t, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15, color: Colors.black54)));

  @override
  Widget build(BuildContext context) {
    void go(Widget w) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => w));
    final role = (session.user?['staff']?['role'] ?? '') as String;
    final owner = role == 'owner';
    final full = owner || role == 'ops';
    final area = role == 'area';
    return ListView(padding: const EdgeInsets.all(14), children: [
      if (owner && session.tryLabel == null) _item(context, 'بيئة التجربة', 'جرّب أي دور بضغطة بلا خروج ولا دخول', Icons.science_outlined, () => go(const TryRoomScreen())),
      _h('حسابي'),
      _item(context, 'وضع العميل', 'جرّب التطبيق كعميل', Icons.person_outline, () => session.setMode(false)),
      _item(context, 'وضع الفني', 'جرّب التطبيق كفني', Icons.build_outlined, () => session.setMode(true)),
      if (full || area) ...[
        _h('أدوات'),
        Card(margin: const EdgeInsets.only(bottom: 8), child: ListTile(
          key: const Key('tools_entry'),
          leading: const CircleAvatar(backgroundColor: Color(0xFFE3E8F3), child: Icon(Icons.tune, color: Color(0xFF233D7B))),
          title: const Text('الإعدادات والأدوات', style: TextStyle(fontWeight: FontWeight.w800)),
          subtitle: const Text('الشبكة والتسويق والمالية والفريق وغيرها', style: TextStyle(fontSize: 12)),
          trailing: const Icon(Icons.chevron_left),
          onTap: () => go(const _ToolsScreen()),
        )),
      ],
      _item(context, 'تسجيل الخروج', 'الخروج من هذا الحساب', Icons.logout, () => session.logout(), color: Colors.redAccent),
    ]);
  }
}

/// «الإعدادات والأدوات»: كل ما ليس يومياً، بعيداً عن العين خلف ضغطة واحدة من «المزيد». ما يلزم يومياً يظهر في «اليوم» بعدّاداته.
class _ToolsScreen extends StatelessWidget {
  const _ToolsScreen();

  Widget _item(BuildContext c, String title, String sub, IconData icon, VoidCallback on, {Color? color}) => ListTile(
        dense: true,
        visualDensity: VisualDensity.standard,
        leading: Icon(icon, color: color ?? const Color(0xFF233D7B)),
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
        subtitle: Text(sub, style: const TextStyle(fontSize: 12), maxLines: 1, overflow: TextOverflow.ellipsis),
        trailing: const Icon(Icons.chevron_left),
        onTap: on,
      );

  /// قسم واحد: عنوان صغير وبطاقة واحدة تجمع أدواته بفواصل رفيعة بدل بطاقة لكل أداة
  List<Widget> _sec(String t, List<Widget> items) => [
        Padding(padding: const EdgeInsets.fromLTRB(4, 14, 4, 6), child: Text(t, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: Colors.black54))),
        Card(margin: EdgeInsets.zero, clipBehavior: Clip.antiAlias, child: Column(children: [for (var i = 0; i < items.length; i++) ...[if (i > 0) const Divider(height: 1, indent: 56), items[i]]])),
      ];

  @override
  Widget build(BuildContext context) {
    void go(Widget w) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => w));
    final role = (session.user?['staff']?['role'] ?? '') as String;
    final owner = role == 'owner';
    final full = owner || role == 'ops';
    final area = role == 'area';
    // (القسم، العنوان، الوصف، الأيقونة، الشاشة، هل هي من «الأهم»)
    final all = <(String, String, String, IconData, Widget, bool)>[
      if (full) ('الشبكة', 'إدارة الشبكة', 'المشرفون والمحلات والأحياء والدعوات', Icons.hub_outlined, const NetworkHub(), true),
      if (area) ('الشبكة', 'المشرفون والمحلات', 'أضف وأرسل الدعوة بالواتساب', Icons.person_add_alt_1, const NetworkAdminScreen(), true),
      if (area) ('الشبكة', 'أُرسلت ولم ترتبط', 'من توقف ولماذا', Icons.hourglass_bottom, const FollowScreen(), true),
      if (full && session.user?['staff']?['hasMarketer'] == true) ('التسويق', 'الفيديوهات والمنشورات', 'ما ينتظر نشرك اليوم', Icons.movie_outlined, const PostsAdminScreen(), true),
      if (full || area) ('الجودة والمال', 'التحصيل', 'العمولات المتأخرة ومن يتابعها', Icons.receipt_long_outlined, const CollectionsScreen(), true),
      if (full || area) ('الدعم', 'البلاغات', 'بلاغات العملاء والفنيين والتعويض', Icons.flag_outlined, const TicketsAdminScreen(), true),
      if (area) ('الدعم', 'رسائل العملاء', 'ما وصل المشرفين والإدارة، وردّ عليه', Icons.forum_outlined, const SupportAdminScreen(), true),
      if (full) ('الجودة والمال', 'المالية', 'المستحقات والحوالات وحصص المشرفين', Icons.account_balance_wallet_outlined, const FinanceAdminScreen(), true),
      if (full) ('الجودة والمال', 'مراجعة الهويات', 'هويات الفنيين بانتظار الاعتماد', Icons.badge_outlined, const IdentityAdminScreen(), true),
      if (full) ('التجنيد والميدان', 'المسارات والتجنيد', 'رسائل المتابعة لكل دور', Icons.route_outlined, const JourneysAdminScreen(), area),
      if (full) ('التجنيد والميدان', 'الميدان', 'مناطق المسوّق ومشرفو كل حرفة', Icons.explore_outlined, const FieldAdminScreen(), false),
      if (full) ('التجنيد والميدان', 'تغطية المحلات', 'محل شريك كل 5 كم', Icons.share_location_outlined, const CoverageAdminScreen(), false),
      if (full) ('التجنيد والميدان', 'غرفة التوسع', 'المرشحون والمستبعدون وفنيون للتجنيد', Icons.add_business_outlined, const ExpansionAdminScreen(), false),
      if (role == 'finance') ('الشبكة', 'الشركاء', 'مشرفو المناطق وحصصهم', Icons.handshake_outlined, const PartnersAdminScreen(), false),
      if (full) ('الشبكة', 'مراكز الخريطة', 'مراكز الحرف التي يراها العميل', Icons.add_location_alt_outlined, const HubsAdminScreen(), false),
      if (full) ('الشبكة', 'خطة الانتشار', 'أين وصلنا من جدة وبكل الحرف', Icons.trending_up, const RolloutAdminScreen(), false),
      if (full || area) ('العملاء', 'العملاء حسب المنطقة', 'من أي حي طلبوا ومتى', Icons.people_outline, const CustomersAdminScreen(), false),
      if (full) ('العملاء', 'رسائل العملاء', 'ما وصل المشرفين والإدارة، وردّ عليه', Icons.forum_outlined, const SupportAdminScreen(), false),
      if (full) ('الجودة والمال', 'ضبط العمالة والضمان', 'المشتبه بهم وبلاغات الضمان والرصيد', Icons.verified_user_outlined, const ControlAdminScreen(), false),
      if (full) ('الجودة والمال', 'سيارات الفنيين', 'اعتماد سيارات الكشف المجاني', Icons.directions_car_outlined, const VehiclesAdminScreen(), false),
      if (full) ('الجودة والمال', 'الخدمات المقترحة', 'خدمات اقترحها الفنيون والمحلات', Icons.playlist_add_outlined, const ServicesAdminScreen(), false),
      if (full) ('الجودة والمال', 'مقاييس التجربة', 'أرقام أول عشرة طلبات', Icons.insights_outlined, const MetricsScreen(), false),
      if (full) ('المتابعة', 'الخريطة الحية', 'الفنيون والطلبات على الخريطة', Icons.map, const LiveMapScreen(), false),
      if (full) ('المتابعة', 'نظرة مباشرة', 'أرقام اللحظة', Icons.speed_outlined, const LiveAdminScreen(), false),
      if (owner) ('الفريق', 'الفريق والأدوار', 'أضف موظفاً وحدد دوره', Icons.groups_outlined, const TeamAdminScreen(), false),
      if (owner) ('النظام', 'الذكاء الاصطناعي', 'حالة الوكيل وتعليماته', Icons.smart_toy_outlined, const AiAdminScreen(), false),
      if (owner) ('النظام', 'صحة النظام', 'القرص والنسخ ومفتاح إيقاف الرسائل', Icons.monitor_heart_outlined, const HealthAdminScreen(), false),
      if (owner) ('النظام', 'سجل العمليات', 'ما فعله الفريق', Icons.history, const AuditAdminScreen(), false),
      if (owner) ('النظام', 'الرسائل الصادرة', 'رسائل المحلات المسجّلة', Icons.outbox_outlined, const OutboxAdminScreen(), false),
    ];
    Widget tile((String, String, String, IconData, Widget, bool) e) => _item(context, e.$2, e.$3, e.$4, () => go(e.$5));
    final top = all.where((e) => e.$6).toList();
    final rest = all.where((e) => !e.$6).toList();
    final groups = <String>[]; for (final e in rest) { if (!groups.contains(e.$1)) groups.add(e.$1); }
    // واتساب والمحادثات أداتان تعملان داخل هذا الملف
    final chats = [
      if (full) ('المحادثات', 'واتساب', 'الرسائل التي تنتظر إرسالك بضغطة', Icons.chat_outlined, Scaffold(appBar: AppBar(title: const Text('واتساب')), body: const _DispatchTab()), false),
      if (full) ('المحادثات', 'المحادثات', 'محادثات العملاء والوكيل', Icons.forum_outlined, Scaffold(appBar: AppBar(title: const Text('المحادثات')), body: const _ConvosTab()), false),
    ];
    for (final e in chats) { if (!groups.contains(e.$1)) groups.add(e.$1); }
    final restAll = [...rest, ...chats];
    return Scaffold(
      appBar: AppBar(title: const Text('الإعدادات والأدوات')),
      body: ListView(key: const Key('tools_list'), padding: const EdgeInsets.all(14), children: [
        ..._sec('الأهم الآن', [for (final e in top) tile(e)]),
        const SizedBox(height: 14),
        Card(margin: EdgeInsets.zero, clipBehavior: Clip.antiAlias, child: Theme(
          data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
          child: ExpansionTile(
            key: const Key('tools_more'),
            leading: const Icon(Icons.apps_rounded, color: Color(0xFF233D7B)),
            title: const Text('متقدم', style: TextStyle(fontWeight: FontWeight.w800)),
            subtitle: Text('${restAll.length} أداة في ${groups.length} أقسام', style: const TextStyle(fontSize: 12)),
            children: [
              for (final g in groups) ExpansionTile(
                key: Key('grp_$g'),
                tilePadding: const EdgeInsets.symmetric(horizontal: 24),
                title: Text(g, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
                children: [for (final e in restAll.where((e) => e.$1 == g)) tile(e)],
              ),
            ],
          ),
        )),
      ]),
    );
  }
}

// ───────────────────────── مساعدات
Widget _empty(String t, {IconData icon = Icons.check_circle_outline}) => Center(child: Padding(padding: const EdgeInsets.all(32), child: Column(mainAxisSize: MainAxisSize.min, children: [Icon(icon, size: 56, color: const Color(0xFF5CB85C)), const SizedBox(height: 10), Text(t, textAlign: TextAlign.center, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700))])));

Widget _callBtn(String label, String? phone) => phone == null ? const SizedBox.shrink() : FilledButton.tonalIcon(style: FilledButton.styleFrom(minimumSize: const Size(0, 40)), onPressed: () => openExternal('tel:+$phone'), icon: const Icon(Icons.call, size: 18), label: Text(label));


class _AlertsTab extends StatefulWidget {
  const _AlertsTab();
  @override
  State<_AlertsTab> createState() => _AlertsTabState();
}

class _AlertsTabState extends State<_AlertsTab> with _Live {
  // الأزرار التي تفتح شاشات الإدارة الكاملة (الطلب بتفاصيله، التوسع، السيارات) لمدير التشغيل والمالك فقط: الخادم يمنعها عن غيرهما
  bool get _fullAccess => const ['owner', 'ops'].contains(session.user?['staff']?['role']);

  @override
  Set<String> get rtTypes => const {'alerts'};
  List<Map<String, dynamic>>? items;
  @override
  void initState() {
    super.initState();
    final c = Api.peek('/api/admin/alerts');
    if (c != null) items = (c['items'] as List).cast();
    startLive();
  }

  @override
  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/alerts');
      if (mounted) setState(() => items = (j['items'] as List).cast());
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _resolve(String reqId) async {
    final c = TextEditingController();
    final ok = await showDialog<bool>(context: context, builder: (_) => AlertDialog(title: const Text('حلّ النزاع'), content: TextField(controller: c, maxLines: 2, decoration: const InputDecoration(hintText: 'ملاحظة القرار')), actions: [TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('إلغاء')), FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(90, 44)), onPressed: () => Navigator.pop(context, true), child: const Text('حُلّ'))]));
    if (ok == true) {
      await guard(() async => await Api.post('/api/admin/requests/$reqId/resolve', {'note': c.text}));
      load();
    }
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    if (items == null) return Center(child: err != null ? Text(err!) : const CircularProgressIndicator());
    if (items!.isEmpty) return _empty('كل شيء يسير بشكل جيد');
    return RefreshIndicator(
      onRefresh: load,
      child: ListView(padding: const EdgeInsets.all(12), children: [
        for (final a in items!)
          Card(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: BorderSide(color: a['sev'] == 'critical' ? cs.error : a['sev'] == 'warn' ? cs.tertiary : Colors.black12, width: 2)),
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(a['title'], style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                if ((a['detail'] ?? '').toString().isNotEmpty) Padding(padding: const EdgeInsets.only(top: 3), child: Text(a['detail'], style: const TextStyle(color: Colors.black54))),
                const SizedBox(height: 8),
                Wrap(spacing: 8, runSpacing: 8, children: [
                  _callBtn('اتصل بالعميل', a['customerPhone']),
                  _callBtn('اتصل بالعامل', a['workerPhone']),
                  if (_fullAccess && a['requestId'] != null) OutlinedButton(key: Key('alert_open_${a['key']}'), style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)), onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => OpsRequestScreen(requestId: a['requestId']))), child: const Text('افتح الطلب')),
                  if (_fullAccess && a['kind'] == 'recruit') FilledButton(key: Key('alert_recruit_${a['key']}'), style: FilledButton.styleFrom(minimumSize: const Size(0, 40)), onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const ExpansionAdminScreen())), child: const Text('جنّد في المنطقة')),
                  if (_fullAccess && a['kind'] == 'vehicle') FilledButton(key: Key('alert_vehicle_${a['key']}'), style: FilledButton.styleFrom(minimumSize: const Size(0, 40)), onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const VehiclesAdminScreen())), child: const Text('راجع السيارة')),
                  if ('${a['key']}'.startsWith('link:')) FilledButton(key: Key('alert_clear_${a['key']}'), style: FilledButton.styleFrom(minimumSize: const Size(0, 40)), onPressed: () async { await guard(() async => await Api.post('/api/admin/linklog/${'${a['key']}'.substring(5)}/resolve', {})); load(); }, child: const Text('أزل التنبيه')),
                  if (a['kind'] == 'dispute' && a['requestId'] != null) FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 40)), onPressed: () => _resolve(a['requestId']), child: const Text('حلّ')),
                  OutlinedButton(style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)), onPressed: () async { await guard(() async => await Api.post('/api/admin/alerts/snooze', {'key': a['key'], 'minutes': 30})); load(); }, child: const Text('تأجيل 30د')),
                ]),
              ]),
            ),
          ),
      ]),
    );
  }
}

// ───────────────────────── واتساب بضغطة
class _DispatchTab extends StatefulWidget {
  const _DispatchTab();
  @override
  State<_DispatchTab> createState() => _DispatchTabState();
}

class _DispatchTabState extends State<_DispatchTab> with _Live {
  @override
  Set<String> get rtTypes => const {'alerts'};
  List<Map<String, dynamic>>? groups;
  @override
  void initState() {
    super.initState();
    final c = Api.peek('/api/admin/dispatch-queue');
    if (c != null) groups = (c['items'] as List).cast();
    startLive(15);
  }

  @override
  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/dispatch-queue');
      if (mounted) setState(() => groups = (j['items'] as List).cast());
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _send(Map<String, dynamic> it) async {
    try {
      await openExternal((it['app'] ?? it['wa']).toString());
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('تعذّر فتح واتساب. تأكد أنه مثبّت على جوالك.')));
      return;                                                  // لا نُعلّمها مُرسلة إن لم تُفتح
    }
    await guard(() async => await Api.post('/api/admin/outbox/${it['id']}/mark', {}));
    if (mounted) setState(() => it['sent'] = true);
  }

  @override
  Widget build(BuildContext context) {
    if (groups == null) return Center(child: err != null ? Text(err!) : const CircularProgressIndicator());
    if (groups!.isEmpty) return _empty('لا رسائل بانتظارك');
    final cs = Theme.of(context).colorScheme;
    return RefreshIndicator(
      onRefresh: load,
      child: ListView(padding: const EdgeInsets.all(12), children: [
        Container(padding: const EdgeInsets.all(10), decoration: BoxDecoration(color: cs.primaryContainer, borderRadius: BorderRadius.circular(12)), child: const Text('اضغط «واتساب» أمام كل محل: يفتح واتساب برسالة جاهزة فيها رابط الترشيح، ثم اضغط «إرسال» هناك. وتُعلَّم الرسالة تلقائياً.', style: TextStyle(height: 1.6))),
        const SizedBox(height: 8),
        for (final g in groups!) _group(g, cs),
      ]),
    );
  }

  Widget _group(Map<String, dynamic> g, ColorScheme cs) {
    final items = (g['items'] as List).cast<Map<String, dynamic>>();
    final left = items.where((x) => x['sent'] != true).length;
    final mins = ((DateTime.now().millisecondsSinceEpoch - (g['createdAt'] as num)) / 60000).round();
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Text('طلب ${craftName(g['craft'])}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
            const SizedBox(width: 8),
            Text('منذ $mins د', style: const TextStyle(color: Colors.black54, fontSize: 12)),
            const Spacer(),
            Text(left > 0 ? 'بقي $left من ${items.length}' : 'أُرسلت كلها ✓', style: TextStyle(fontWeight: FontWeight.w700, color: left > 0 ? Colors.black87 : const Color(0xFF2E7D32))),
          ]),
          Align(alignment: AlignmentDirectional.centerStart, child: TextButton(key: Key('ops_open_${g['requestId']}'), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => OpsRequestScreen(requestId: g['requestId'].toString()))), child: const Text('تفاصيل الطلب ومحلاته'))),
          if ((g['desc'] ?? '').toString().isNotEmpty) Padding(padding: const EdgeInsets.only(top: 2), child: Text(g['desc'], style: const TextStyle(color: Colors.black54))),
          const Divider(),
          for (final it in items)
            ListTile(
              contentPadding: EdgeInsets.zero, dense: true,
              title: Text(it['shop'], style: TextStyle(fontWeight: FontWeight.w700, color: it['sent'] == true ? Colors.black38 : null)),
              subtitle: Text('${it['km']} كم'),
              trailing: it['sent'] == true
                  ? const Icon(Icons.check_circle, color: Color(0xFF5CB85C))
                  : FilledButton.icon(style: FilledButton.styleFrom(minimumSize: const Size(104, 40), backgroundColor: const Color(0xFF25D366), foregroundColor: Colors.white), onPressed: () => _send(it), icon: const Icon(Icons.chat, size: 18), label: const Text('واتساب')),
            ),
          if (left > 0) Align(alignment: AlignmentDirectional.centerStart, child: TextButton(onPressed: () async { await guard(() async => await Api.post('/api/admin/outbox/mark-request', {'requestId': g['requestId']})); load(); }, child: const Text('علّمها كلها مُرسلة'))),
        ]),
      ),
    );
  }
}

// ───────────────────────── المحادثات
class _ConvosTab extends StatefulWidget {
  const _ConvosTab();
  @override
  State<_ConvosTab> createState() => _ConvosTabState();
}

class _ConvosTabState extends State<_ConvosTab> with _Live {
  @override
  Set<String> get rtTypes => const {'convo'};
  List<Map<String, dynamic>>? items;
  @override
  void initState() {
    super.initState();
    final c = Api.peek('/api/admin/convos');
    if (c != null) items = (c['items'] as List).cast();
    startLive();
  }

  @override
  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/convos');
      if (mounted) setState(() => items = (j['items'] as List).cast());
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  static const _role = {'shop': 'محل', 'customer': 'عميل', 'worker': 'فني', 'unknown': 'غير معروف'};

  /// الاسم إن وُجد وإلا الرقم (الاسم قد يكون فارغاً لجهة غير معروفة)
  static String _label(Map<String, dynamic> c) {
    final n = (c['name'] ?? '').toString().trim();
    return n.isNotEmpty ? n : (c['phone'] ?? '؟').toString();
  }

  @override
  Widget build(BuildContext context) {
    if (items == null) return Center(child: err != null ? Text(err!) : const CircularProgressIndicator());
    if (items!.isEmpty) return _empty('لا محادثات بعد', icon: Icons.forum_outlined);
    return RefreshIndicator(
      onRefresh: load,
      child: ListView(children: [
        for (final c in items!)
          ListTile(
            leading: CircleAvatar(child: Text(_label(c).characters.first)),
            title: Text(_label(c), style: const TextStyle(fontWeight: FontWeight.w700)),
            subtitle: Text('${c['lastBy'] == 'user' ? '👤' : '🤖'} ${c['last']}', maxLines: 1, overflow: TextOverflow.ellipsis),
            trailing: Column(mainAxisAlignment: MainAxisAlignment.center, children: [Text(_role[c['role']] ?? '', style: const TextStyle(fontSize: 11)), if (c['needsHuman'] == true) const Icon(Icons.priority_high, color: Color(0xFFFF7043))]),
            onTap: () async { await Navigator.push(context, MaterialPageRoute(builder: (_) => _ConvoScreen(phone: c['phone']))); load(); },
          ),
      ]),
    );
  }
}

class _ConvoScreen extends StatefulWidget {
  final String phone;
  const _ConvoScreen({required this.phone});
  @override
  State<_ConvoScreen> createState() => _ConvoScreenState();
}

class _ConvoScreenState extends State<_ConvoScreen> with _Live {
  @override
  Set<String> get rtTypes => const {'convo'};
  Map<String, dynamic>? c;
  final _t2 = TextEditingController();
  @override
  void initState() {
    super.initState();
    startLive(6);
  }

  @override
  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/convos/${widget.phone}');
      if (mounted) setState(() => c = j);
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final msgs = ((c?['msgs'] ?? []) as List).cast<Map<String, dynamic>>();
    return Scaffold(
      appBar: AppBar(title: Text(widget.phone, textDirection: TextDirection.ltr), actions: [IconButton(onPressed: () => openExternal('tel:+${widget.phone}'), icon: const Icon(Icons.call))]),
      body: Column(children: [
        if (c?['needsHuman'] == true) Container(width: double.infinity, color: cs.tertiary.withValues(alpha: .2), padding: const EdgeInsets.all(10), child: Row(children: [Expanded(child: Text('يحتاج تدخلاً: ${c?['handoffReason'] ?? ''}')), TextButton(onPressed: () async { await guard(() async => await Api.post('/api/admin/convos/${widget.phone}/resolve', {})); load(); }, child: const Text('أعِده للوكيل'))])),
        Expanded(
          child: ListView(reverse: true, padding: const EdgeInsets.all(12), children: [
            for (final m in msgs.reversed)
              Align(
                alignment: m['r'] == 'user' ? AlignmentDirectional.centerStart : AlignmentDirectional.centerEnd,
                child: Container(margin: const EdgeInsets.symmetric(vertical: 4), padding: const EdgeInsets.all(10), constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * .78), decoration: BoxDecoration(color: m['r'] == 'user' ? Colors.white : cs.primaryContainer, borderRadius: BorderRadius.circular(12)), child: Text('${m['t']}${m['by'] != null ? '\n(${m['by']})' : ''}')),
              ),
          ]),
        ),
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(10, 4, 10, 8),
            child: Row(children: [
              Expanded(child: TextField(controller: _t2, decoration: InputDecoration(hintText: 'اكتب ردّك (يُرسل من رقم معلم)', filled: true, fillColor: Colors.white, border: OutlineInputBorder(borderRadius: BorderRadius.circular(24), borderSide: BorderSide.none)))),
              const SizedBox(width: 8),
              IconButton.filled(onPressed: () async { final t = _t2.text.trim(); if (t.isEmpty) return; await guard(() async => await Api.post('/api/admin/convos/${widget.phone}/reply', {'text': t})); _t2.clear(); load(); }, icon: const Icon(Icons.send)),
            ]),
          ),
        ),
      ]),
    );
  }
}

// ───────────────────────── الطلبات
class _RequestsTab extends StatefulWidget {
  const _RequestsTab();
  @override
  State<_RequestsTab> createState() => _RequestsTabState();
}

class _RequestsTabState extends State<_RequestsTab> with _Live {
  // الأزرار التي تفتح شاشات الإدارة الكاملة (الطلب بتفاصيله، التوسع، السيارات) لمدير التشغيل والمالك فقط: الخادم يمنعها عن غيرهما
  bool get _fullAccess => const ['owner', 'ops'].contains(session.user?['staff']?['role']);

  @override
  Set<String> get rtTypes => const {'alerts'};
  List<Map<String, dynamic>>? items;
  String _f = 'live';          // live | all | done | cancelled
  bool _tests = false;         // المالك فقط: إظهار طلبات الاختبار
  bool get _owner => session.user?['staff']?['role'] == 'owner';
  static const _closed = ['done', 'cancelled'];
  @override
  void initState() {
    super.initState();
    final c = Api.peek('/api/admin/requests');
    if (c != null) items = (c['items'] as List).cast();
    startLive(12);
  }

  @override
  Future<void> load() async {
    try {
      final j = await Api.get(_tests ? '/api/admin/requests?tests=1' : '/api/admin/requests');
      if (mounted) setState(() => items = (j['items'] as List).cast());
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (items == null) return Center(child: err != null ? Text(err!) : const CircularProgressIndicator());
    if (items!.isEmpty && !_owner) return _empty('لا طلبات بعد', icon: Icons.assignment_outlined);
    final live = items!.where((r) => !_closed.contains(r['status'])).length;
    final shown = items!.where((r) => switch (_f) { 'live' => !_closed.contains(r['status']), 'done' => r['status'] == 'done', 'cancelled' => r['status'] == 'cancelled', _ => true }).toList();
    return RefreshIndicator(
      onRefresh: load,
      child: ListView(padding: const EdgeInsets.all(12), children: [
        SizedBox(width: double.infinity, child: SegmentedButton<String>(
          showSelectedIcon: false,
          style: const ButtonStyle(visualDensity: VisualDensity.standard, minimumSize: WidgetStatePropertyAll(Size(48, 48)), padding: WidgetStatePropertyAll(EdgeInsets.symmetric(horizontal: 4))),
          segments: [
            for (final f in const [('live', 'جارية'), ('all', 'الكل'), ('done', 'منتهية'), ('cancelled', 'ملغاة')])
              ButtonSegment(value: f.$1, label: Text(f.$1 == 'live' ? '${f.$2} ($live)' : f.$2, key: Key('rf_${f.$1}'), style: const TextStyle(fontSize: 13))),
          ],
          selected: {_f},
          onSelectionChanged: (v) => setState(() => _f = v.first),
        )),
        const SizedBox(height: 6),
        if (shown.isEmpty) Padding(padding: const EdgeInsets.symmetric(vertical: 40), child: _f == 'live'
            ? _empty('لا طلبات جارية الآن', icon: Icons.assignment_turned_in_outlined)
            : const Center(child: Text('لا طلبات', style: TextStyle(color: Colors.black54)))),
        for (final r in shown)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [Text(craftName(r['craft']), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)), const SizedBox(width: 8), Chip(label: Text(_status[r['status']] ?? r['status'], style: const TextStyle(fontSize: 12)), visualDensity: VisualDensity.compact), if (r['test'] == true) const Padding(padding: EdgeInsetsDirectional.only(start: 4), child: Chip(label: Text('اختبار', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800)), backgroundColor: Color(0xFFFFE9B5), side: BorderSide.none, visualDensity: VisualDensity.compact)), const Spacer(), Text(_ago(r['createdAt']), style: TextStyle(color: _stale(r) ? const Color(0xFFC5392B) : Colors.black54, fontWeight: _stale(r) ? FontWeight.w800 : FontWeight.w400, fontSize: 12))]),
                if (r['district'] != null || r['customerName'] != null) Padding(padding: const EdgeInsets.only(top: 2), child: Text([if (r['district'] != null) 'حي ${r['district']}', if (r['customerName'] != null) 'العميل: ${r['customerName']}'].join(' · '), style: const TextStyle(color: Colors.black54, fontSize: 13))),
                if ((r['desc'] ?? '').toString().isNotEmpty) Text(r['desc']),
                if (r['lastAt'] != null && !_closed.contains(r['status'])) Padding(padding: const EdgeInsets.only(top: 2), child: Text('آخر تغيّر ${_ago(r['lastAt'])}', style: TextStyle(fontSize: 12, color: _stale(r) ? const Color(0xFFC5392B) : Colors.black54))),
                if (r['worker'] != null || r['price'] != null || ((r['offers'] ?? []) as List).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 4), child: Text([if (r['worker'] != null) 'الفني: ${r['worker']['name']}', if (r['price'] != null) '${money(r['price'])} ريال', if (r['worker'] == null && ((r['offers'] ?? []) as List).isNotEmpty) '${(r['offers'] as List).length} عروض'].join(' · '), style: const TextStyle(fontWeight: FontWeight.w700))),
                if ((r['disputes'] as List).any((d) => d['resolved'] != true)) Padding(padding: const EdgeInsets.only(top: 4), child: Text('نزاع: ${(r['disputes'] as List).firstWhere((d) => d['resolved'] != true)['text']}', style: const TextStyle(color: Color(0xFFFF7043), fontWeight: FontWeight.w700))),
                const SizedBox(height: 6),
                Wrap(spacing: 8, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
                  if (r['customerPhone'] != null) OutlinedButton.icon(style: OutlinedButton.styleFrom(minimumSize: const Size(0, 36)), onPressed: () => openExternal('tel:+${r['customerPhone']}'), icon: const Icon(Icons.call, size: 16), label: const Text('العميل')),
                  if (_fullAccess && r['recruit'] != null && r['test'] != true && const ['searching', 'open', 'waiting'].contains(r['status']))
                    FilledButton.icon(
                      key: Key('recruit_${r['id']}'),
                      style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
                      onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const ExpansionAdminScreen())),
                      icon: const Icon(Icons.person_add_alt_1_outlined, size: 18),
                      label: Text('ابحث عن فني (عندك ${r['recruit']['have']} من ${r['recruit']['min']})'),
                    ),
                ]),
              ]),
            ),
          ),
        if (_owner) SwitchListTile(key: const Key('rf_tests'), dense: true, contentPadding: EdgeInsets.zero, title: Text('إظهار طلبات الاختبار والمراجعة', style: TextStyle(fontSize: 13, color: Theme.of(context).colorScheme.onSurfaceVariant)), value: _tests, onChanged: (v) { setState(() => _tests = v); load(); }),
      ]),
    );
  }

  /// طلب جارٍ تأخّر أكثر من 30 دقيقة: يُلوَّن وقته بالأحمر ليُلتقط بنظرة
  bool _stale(Map<String, dynamic> r) => !_closed.contains(r['status']) && DateTime.now().millisecondsSinceEpoch - (r['createdAt'] as num) > 30 * 60000;

  String _ago(num t) {
    final m = ((DateTime.now().millisecondsSinceEpoch - t) / 60000).round();
    return m < 60 ? 'منذ $m د' : m < 1440 ? 'منذ ${m ~/ 60} س' : 'منذ ${m ~/ 1440} ي';
  }
}

// ───────────────────────── الفنيون
class _WorkersTab extends StatefulWidget {
  const _WorkersTab();
  @override
  State<_WorkersTab> createState() => _WorkersTabState();
}

class _WorkersTabState extends State<_WorkersTab> with _Live {
  List<Map<String, dynamic>>? items;
  String get _role => canonStaffRole((session.user?['staff']?['role'] ?? 'owner') as String);
  @override
  void initState() {
    super.initState();
    final c = Api.peek('/api/admin/workers');
    if (c != null) items = _sortedWorkers(c);
    startLive(15);
  }

  List<Map<String, dynamic>> _sortedWorkers(Map<String, dynamic> j) {
    final l = (j['items'] as List).cast<Map<String, dynamic>>();
    l.sort((a, b) => (a['verified'] == true ? 1 : 0).compareTo(b['verified'] == true ? 1 : 0));
    return l;
  }

  @override
  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/workers');
      if (mounted) setState(() => items = _sortedWorkers(j));
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (items == null) return Center(child: err != null ? Text(err!) : const CircularProgressIndicator());
    if (items!.isEmpty) return _empty('لا فنيين بعد', icon: Icons.engineering_outlined);
    final canVerify = _role == 'owner' || _role == 'ops';
    final canSuspend = canVerify || _role == 'quality';
    return RefreshIndicator(
      onRefresh: load,
      child: ListView(padding: const EdgeInsets.all(12), children: [
        for (final w in items!)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Text(w['name'] ?? '', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                  const SizedBox(width: 8),
                  Text(craftName(w['craft'] ?? '')),
                  const Spacer(),
                  Chip(label: Text(w['verified'] == true ? 'موثّق' : 'غير موثّق', style: TextStyle(fontSize: 12, color: w['verified'] == true ? const Color(0xFF2E7D32) : const Color(0xFFFF7043))), visualDensity: VisualDensity.compact),
                ]),
                if ((w['ratingCount'] ?? 0) > 0 || (w['jobs'] ?? 0) > 0 || w['shopName'] != null || w['worksFor'] != null)
                  Text([if ((w['ratingCount'] ?? 0) > 0) '${(w['rating'] as num).toStringAsFixed(1)} ★', if ((w['jobs'] ?? 0) > 0) '${w['jobs']} عمل', if (w['shopName'] != null) w['shopName'], if (w['worksFor'] != null) w['worksFor']].join(' · '), style: const TextStyle(color: Colors.black54)),
                const SizedBox(height: 6),
                Row(children: [
                  // الإجراء المطلوب (توثيق) هو الأصفر الواسع، والاتصال ثانوي بإطار فقط
                  if (w['verified'] != true && canVerify && w['noShop'] == true) const Expanded(child: Text('ينتظر محلاً', style: TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF8A4B00)))),
                  if (w['verified'] != true && canVerify && w['noShop'] != true) Expanded(child: FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: () async { await guard(() async => await Api.post('/api/admin/workers/${w['id']}/verify', {})); load(); }, child: const Text('توثيق'))),
                  if (w['verified'] != true && canVerify) const SizedBox(width: 8),
                  if (w['phone'] != null) OutlinedButton.icon(style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44)), onPressed: () => openExternal('tel:+${w['phone']}'), icon: const Icon(Icons.call, size: 18), label: const Text('اتصال')),
                  if (w['verified'] == true && canSuspend) ...[const SizedBox(width: 8), OutlinedButton(style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44), foregroundColor: const Color(0xFFFF7043), side: const BorderSide(color: Color(0xFFFF7043))), onPressed: () async { await guard(() async => await Api.post('/api/admin/workers/${w['id']}/suspend', {})); load(); }, child: const Text('إيقاف'))],
                ]),
              ]),
            ),
          ),
      ]),
    );
  }
}

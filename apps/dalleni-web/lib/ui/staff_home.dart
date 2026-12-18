import 'send_invite.dart';
import 'collections.dart';
import 'dart:async';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:shared_preferences/shared_preferences.dart';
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
import 'widgets.dart' show confirmSheet;
import 'case_screen.dart' show openCase;
import 'af_screen.dart' show AfInboxScreen;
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
import 'net/add_people.dart';
import 'net/supervisor_journey.dart';
import 'net/people_list.dart';
import 'net/team_tree.dart';
import 'net/person_card.dart';
import 'hub.dart';
import 'footer.dart' show GlobalFooter;
import 'net/areas.dart';
import 'net/team_person.dart';
import 'net/control_screen.dart' show ControlScreen;
import 'services.dart' show money;
import 'customers_admin.dart';
import 'people_admin.dart';
import 'today.dart';
import 'account.dart';
import 'try_room.dart';
import 'posts_admin.dart';
import 'ops_more.dart';
import 'decision_map.dart';
import 'messages.dart' show MessagesView, ComplaintsScreen;

/// لوحة الموظف داخل التطبيق (بالجوال): التنبيهات، واتساب بضغطة، المحادثات، الطلبات، الفنيون — بحسب دور الحساب.
/// الأدوار القديمة (التطبيق قد يستقبلها من خادم قديم) تُحوَّل لثلاثة: مالك، مشرف منطقة، مالية
String canonStaffRole(String r) => const {'ops': 'owner', 'disputes': 'owner', 'quality': 'owner', 'support': 'area'}[r] ?? r;

const _tabsByRole = <String, List<String>>{
  'owner': ['today', 'camp', 'requests', 'inbox', 'persons'],
  'ops': ['today', 'camp', 'requests', 'inbox', 'persons'],
  'disputes': ['alerts', 'requests', 'inbox'],
  'quality': ['workers', 'requests'],
  'support': ['alerts', 'convos', 'customers', 'requests'],
  'area': ['today', 'camp', 'requests', 'inbox', 'persons'],
  'marketer': ['work'],
  'finance': ['today', 'work'],
};
String _shopSentPath(String id) => '/api/admin/invites/$id/sent';

/// «الأشخاص»: الأدوار الأربعة (مشرف، محل، فني، مؤسسة) ثم العملاء؛ لكل اسم زر خطوته التالية
List<String> _segsFor(String role) => switch (role) {
      'owner' || 'ops' => const ['team', 'supervisors', 'shops', 'workers', 'ests', 'customers', 'people'],   // أدوار التوظيف أولاً
      _ => const ['team', 'shops', 'workers', 'ests', 'customers'],
    };

const _segLabel = {'team': 'فريقي', 'supervisors': 'مشرف', 'shops': 'محل', 'workers': 'فني', 'ests': 'مؤسسة', 'customers': 'العملاء', 'people': 'كل المسجلين'};

/// للغلاف الجديد: الشاشات الأصلية للإدارة نفسها (الطلبات الجارية، الأشخاص) بلا تغيير
class StaffRequestsView extends StatelessWidget {
  const StaffRequestsView({super.key});
  @override
  Widget build(BuildContext context) => const _RequestsTab();
}

class StaffPeopleView extends StatelessWidget {
  const StaffPeopleView({super.key});
  @override
  Widget build(BuildContext context) {
    final role = canonStaffRole('${session.user?['staff']?['role'] ?? 'owner'}');
    return _PeopleTab(segs: _segsFor(role), initial: 'workers');
  }
}

class _PeopleTab extends StatefulWidget {
  final List<String> segs;
  final String initial;
  const _PeopleTab({super.key, required this.segs, required this.initial});
  @override
  State<_PeopleTab> createState() => _PeopleTabState();
}

class _PeopleTabState extends State<_PeopleTab> {
  /// غير المدير يبدأ من «محل» (عمله إضافة المحلات)، لا من «فني» الفارغ
  late String _s = widget.segs.contains('team') && widget.initial == 'workers' ? 'team' : widget.segs.contains(widget.initial) && !(widget.initial == 'workers' && !widget.segs.contains('supervisors')) ? widget.initial : (widget.segs.contains('supervisors') ? 'supervisors' : widget.segs.first);

  @override
  void initState() {
    super.initState();
    _showPicked();
    _restore();
  }

  /// يتذكر آخر قسم فتحه المدير فلا يضغط عليه كل مرة (إلا إن جاء من رابط يحدد قسماً)
  Future<void> _restore() async {
    if (widget.initial != 'workers' || widget.segs.contains('team')) return;   // «فريقي» أولاً دائماً
    try {
      final v = (await SharedPreferences.getInstance()).getString('people_seg');
      if (v != null && v != _s && widget.segs.contains(v) && mounted) { setState(() => _s = v); _showPicked(); }
    } catch (_) {}
  }

  final _segKeys = <String, GlobalKey>{};

  /// القسم المختار ينزلق إلى منتصف الشريط فلا يبقى خارج الشاشة
  void _showPicked() => WidgetsBinding.instance.addPostFrameCallback((_) {
        final c = _segKeys[_s]?.currentContext;
        if (c != null && c.mounted) Scrollable.ensureVisible(c, alignment: .5, duration: const Duration(milliseconds: 200));
      });

  void _pick(String k) {
    _showPicked();
    setState(() => _s = k);
    SharedPreferences.getInstance().then((p) => p.setString('people_seg', k)).catchError((_) => false);
  }

  @override
  Widget build(BuildContext context) {
    final owner = widget.segs.contains('supervisors');
    return Column(children: [
      SingleChildScrollView(
        key: const Key('people_seg'),
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.fromLTRB(14, 10, 14, 4),
        child: Row(children: [
          for (final k in widget.segs)
            Padding(key: _segKeys.putIfAbsent(k, GlobalKey.new), padding: const EdgeInsetsDirectional.only(end: 6), child: ChoiceChip(key: Key('seg_$k'), showCheckmark: false, label: Text(_segLabel[k]!), selected: _s == k, onSelected: (_) => _pick(k))),
        ]),
      ),
      Expanded(
          child: switch (_s) {
        'team' => const TeamTree(key: ValueKey('team'), path: '/api/admin/team', embedded: true),
        'people' => const PeopleAdminView(),
        'customers' => const CustomersAdminView(),
        'supervisors' => const RolePeople(key: ValueKey('supervisor'), role: 'supervisor'),
        'shops' => RolePeople(key: const ValueKey('shop'), role: 'shop', owner: owner),
        'ests' => RolePeople(key: const ValueKey('est'), role: 'est', owner: owner),
        _ => RolePeople(key: const ValueKey('worker'), role: 'worker', owner: owner),
      }),
    ]);
  }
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
  'inbox': ('الرسائل', Icons.chat_bubble_outline),
  'camp': ('الحملة', Icons.campaign_outlined),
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

/// لوحة الإدارة معروضة فعلاً؟ المشرف صاحب المحل يرى «حيّي» داخل صفحة محله، فلا «اليوم» يُرجع إليه
int _dashboards = 0;

/// إشعار أو بطاقة عن شخص (محل/فني/مشرف/مؤسسة/عميل) يفتح تبويب «الأشخاص» في الشريط السفلي على دوره
/// قرار المالك 2026-12-10: لا قسم أشخاص داخل «اليوم»
String? _pendingSeg;
final ValueNotifier<int> _segReq = ValueNotifier<int>(0);
bool _openInPersons(String go) {
  if (_dashboards == 0) return false;
  final role = canonStaffRole('${session.user?['staff']?['role'] ?? 'owner'}');
  final tabs = _tabsByRole[role] ?? const [];
  final k = go == 'follow' ? (session.isOwner ? 'supervisors' : 'shops') : go;
  if (!tabs.contains('persons') || !_segsFor(role).contains(k)) return false;
  _pendingSeg = k;
  staffTab.value = tabs.indexOf('persons');
  _segReq.value++;
  return true;
}

/// إجراءات السكرتير التي تفتح الصفحات الجديدة: الطلب محادثةً، الحي بحملته، ملف الشخص ببطاقته
/// (لا الصفحات القديمة). يُستعمل من «اليوم» ومن الجرس ومن سكرتير المحل المشرف.
bool _openNew(BuildContext context, String go) {
  void push(Widget w) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => w));
  if (go.startsWith('case:') || go.startsWith('request:')) { openCase(context, go.substring(go.indexOf(':') + 1)); return true; }
  if (go.startsWith('area:')) { push(AreaScreen(id: go.substring(5))); return true; }
  if (go.startsWith('person:')) {
    final a = go.split(':');
    if (a.length < 3) return false;
    final role = a[1], id = a[2], name = a.length > 3 ? a.sublist(3).join(':') : '';
    push(role == 'customer'
        ? Scaffold(appBar: AppBar(title: Text(name)), body: ControlScreen(role: role, id: id, name: name, embedded: true))
        : TeamPerson(role: role, id: id, name: name));
    return true;
  }
  const toTab = {'areas': 'camp', 'support': 'inbox'};   // الحملة والرسائل الجديدتان بدل صفحتيهما القديمتين
  if (toTab.containsKey(go)) {
    final role = canonStaffRole('${session.user?['staff']?['role'] ?? 'owner'}');
    final tabs = _tabsByRole[role] ?? const [];
    final k = toTab[go]!;
    if (tabs.contains(k) && _dashboards > 0) { Navigator.of(context).popUntil((x) => x.isFirst); staffTab.value = tabs.indexOf(k); return true; }
  }
  return false;
}

/// موضع تنفيذ بطاقة «اليوم»، من البطاقة أو من الجرس
void staffGo(BuildContext context, String go) {
  if (_openNew(context, go)) return;
  // إشعارات الأشخاص تفتح تبويب «الأشخاص»
  if (_openInPersons(go)) {
    Navigator.of(context).popUntil((x) => x.isFirst);
    return;
  }
  Widget page(String t, Widget b) => Scaffold(appBar: AppBar(title: Text(t)), body: b);
  final Widget? w = switch (go) {
    'alerts' => page('التنبيهات', const _AlertsTab()),
    'dispatch' => page('واتساب', const _DispatchTab()),
    'convos' => page('المحادثات', const _ConvosTab()),
    'requests' => page('الطلبات', const _RequestsTab()),
    'workers' || 'persons' => page('الفنيون', RolePeople(key: const ValueKey('worker'), role: 'worker', owner: session.isOwner)),
    'support' => const SupportAdminScreen(),
    'tickets' => const ComplaintsScreen(),
    'finance' => const FinanceAdminScreen(),
    'collect' => const CollectionsScreen(),
    'areas' => const AreasScreen(),
    'identities' => const IdentityAdminScreen(),
    'vehicles' => const VehiclesAdminScreen(),
    'shops' => const ShopsAdminScreen(),
    'posts' || 'post' => const PostsAdminScreen(),
    'journeys' => const JourneysAdminScreen(),
    'stage' => const StageAdminScreen(),
    'addworker' => AddPeopleScreen(title: 'أضف فنيين', only: 'worker', extra: const {'type': 'worker'}, listPath: '/api/admin/invites', addPath: '/api/admin/invites', sentPath: (id) => '/api/admin/invites/$id/sent', cards: PersonCards(path: '/api/admin/people/worker', role: 'worker', owner: session.isOwner)),
    'expansion' => const ExpansionAdminScreen(),
    'services' => const ServicesAdminScreen(),
    'journey' => const JourneyPage(),
    'addshop' => AddPeopleScreen(title: 'أضف محلات', only: 'shop', extra: const {'type': 'shop'}, listPath: '/api/admin/invites', addPath: '/api/admin/invites', sentPath: _shopSentPath, cards: PersonCards(path: '/api/admin/people/shop', role: 'shop', api: PersonApi.admin('shop'))),
    'follow' => page(session.isOwner ? 'المشرفون' : 'محلاتي المدعوة', RolePeople(role: session.isOwner ? 'supervisor' : 'shop', owner: session.isOwner)),
    _ => null,
  };
  if (w == null) {
    Navigator.of(context).popUntil((x) => x.isFirst);
    return;
  }
  Navigator.of(context).push(MaterialPageRoute(builder: (_) => w));
}

/// شريط الإدارة نفسه لشاشة تُفتح فوق اللوحة. null لغير الإدارة
Widget? staffNavBar(BuildContext context) => GlobalFooter.active ? null : buildStaffNav(context);

/// يبني شريط الإدارة نفسه (الشريط العام في الأسفل يستعمله حين تُفتح صفحة فوق اللوحة)
Widget? buildStaffNav(BuildContext context, {bool global = false}) {
  if (!session.staffMode || !session.isStaff || (!global && HubScope.of(context))) return null;
  final tabs = _tabsByRole[canonStaffRole('${session.user?['staff']?['role'] ?? 'owner'}')] ?? const ['alerts'];
  return NavigationBar(
    selectedIndex: staffTab.value.clamp(0, tabs.length),
    onDestinationSelected: (i) {
      (global ? navKey.currentState! : Navigator.of(context)).popUntil((x) => x.isFirst);
      staffTab.value = i;
    },
    destinations: [
      for (final t in tabs) NavigationDestination(icon: Icon(_meta[t]!.$2), label: _meta[t]!.$1),
      NavigationDestination(icon: Icon(Icons.grid_view_rounded), label: tr('المزيد')),
    ],
  );
}

class _StaffHomeState extends State<StaffHome> {
  int _i = 0;
  void _fromBar() { if (mounted) setState(() { _i = staffTab.value; final p = _pendingSeg; if (p != null) { _pendingSeg = null; _seg = p; _segN++; } }); }
  Map<String, dynamic> _o = {};
  int _act = 0;
  String _seg = 'workers';
  int _segN = 0;
  /// رحلة المشرف الأولى (إضافة ثلاثة محلات): تظهر وحدها حتى تنتهي أو يختار «لاحقاً»
  Map<String, dynamic>? _journey;
  bool _showJourney = false;
  Timer? _t;
  StreamSubscription<RtEvent>? _rt;
  String get _role => canonStaffRole((session.user?['staff']?['role'] ?? 'owner') as String);
  List<String> get _tabs => _tabsByRole[_role] ?? const ['alerts'];

  @override
  void initState() {
    super.initState();
    staffTab.value = 0;
    staffTab.addListener(_fromBar);
    _segReq.addListener(_fromBar);
    _dashboards++;
    if (_role == 'area') _loadJourney();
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

  Future<void> _loadJourney() async {
    try {
      final j = await Api.get('/api/admin/journey');
      if (mounted && j['done'] != true && (j['goal'] as num? ?? 0) > 0) setState(() { _journey = j; _showJourney = true; });
    } catch (_) {}
  }

  @override
  void dispose() {
    staffTab.removeListener(_fromBar);
    _segReq.removeListener(_fromBar);
    _dashboards--;
    _t?.cancel();
    _rt?.cancel();
    super.dispose();
  }

  /// تحميل مسبق لكل صفحات الإدارة بحسب الدور لتُفتح فوراً من المخبأ (الأهم أولاً)
  void _prefetch() {
    final tabs = _tabs;
    const byTab = {'today': '/api/admin/actions?v=2&cap=2', 'alerts': '/api/admin/alerts', 'dispatch': '/api/admin/dispatch-queue', 'convos': '/api/admin/convos', 'requests': '/api/admin/requests', 'workers': '/api/admin/workers', 'persons': '/api/admin/workers', 'customers': '/api/admin/customers'};
    final full = _role == 'owner' || _role == 'ops';
    Api.prefetch([
      for (final t in tabs) if (byTab[t] != null) byTab[t]!,
      if (_role == 'owner') ...const ['/api/admin/staff', '/api/admin/owner-emails'],
      if (full) ...const ['/api/admin/customers', '/api/admin/ads', '/api/admin/tickets?status=all', '/api/admin/support', '/api/admin/finance', '/api/admin/metrics', '/api/admin/control', '/api/admin/shops', '/api/admin/partners', '/api/admin/districts', '/api/admin/hubs', '/api/admin/expansion', '/api/admin/rollout', '/api/admin/identities', '/api/admin/vehicles', '/api/admin/services?status=pending'],
    ]);
  }

  Future<void> _pollActions() async {
    try {
      final j = await Api.get('/api/admin/actions?v=2&cap=2');
      final n = ((j['cards'] ?? []) as List).fold<int>(0, (a, c) => a + ((c as Map)['count'] as int));
      Native.setBadge(n);
      if (mounted) setState(() => _act = n);
    } catch (_) {}
  }

  /// بطاقة «اليوم» تفتح الشاشة التي يُنفَّذ فيها الإجراء (تبويب أو شاشة كاملة)، وبعد العودة يُعاد الحساب
  Future<void> _goAction(String go) async {
    if (go == 'journey') { await _loadJourney(); return; }
    const toTab = {'areas': 'camp', 'support': 'inbox'};
    if (toTab.containsKey(go) && _tabs.contains(toTab[go])) { setState(() => _i = _tabs.indexOf(toTab[go]!)); return; }
    if (_openNew(context, go)) { _pollActions(); return; }
    final tabs = _tabs;
    void push(Widget w) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => w)).then((_) => _pollActions());
    Widget page(String t, Widget b) => Scaffold(appBar: AppBar(title: Text(t)), body: b);
    final pi = tabs.indexOf('persons');
    final tgt = go == 'follow' ? (_segsFor(_role).contains('supervisors') ? 'supervisors' : 'shops') : go;   // المتابعة صارت بطاقات «الأشخاص»
    if (pi >= 0 && const ['workers', 'people', 'customers', 'supervisors', 'shops', 'ests'].contains(tgt) && _segsFor(_role).contains(tgt)) { setState(() { _seg = tgt; _segN++; _i = pi; }); return; }
    final i = tabs.indexOf(go);
    if (i >= 0) { setState(() => _i = i); return; }
    switch (go) {
      case 'alerts': push(page('التنبيهات', const _AlertsTab()));
      case 'dispatch': push(page('واتساب', const _DispatchTab()));
      case 'convos': push(page('المحادثات', const _ConvosTab()));
      case 'support': push(const SupportAdminScreen());
      case 'tickets': push(const ComplaintsScreen());
      case 'finance': push(const FinanceAdminScreen());
      case 'identities': push(const IdentityAdminScreen());
      case 'vehicles': push(const VehiclesAdminScreen());
      case 'shops': push(const ShopsAdminScreen());
      case 'posts': push(const PostsAdminScreen());
      case 'journeys': push(const JourneysAdminScreen());
      case 'stage': push(const StageAdminScreen());
      case 'collect': push(const CollectionsScreen());
      case 'areas': push(const AreasScreen());
      case 'addshop': push(AddPeopleScreen(title: 'أضف محلات', only: 'shop', extra: const {'type': 'shop'}, listPath: '/api/admin/invites', addPath: '/api/admin/invites', sentPath: _shopSentPath, cards: PersonCards(path: '/api/admin/people/shop', role: 'shop', api: PersonApi.admin('shop'))));
      case 'addworker': push(AddPeopleScreen(title: 'أضف فنيين', only: 'worker', extra: const {'type': 'worker'}, listPath: '/api/admin/invites', addPath: '/api/admin/invites', sentPath: (id) => '/api/admin/invites/$id/sent', cards: PersonCards(path: '/api/admin/people/worker', role: 'worker', owner: session.isOwner)));
      case 'expansion': push(const ExpansionAdminScreen());
      case 'services': push(const ServicesAdminScreen());
      default:
        if (go.startsWith('case:')) { openCase(context, go.substring(5)); return; }   // الطلب محادثةً بكل إجراءاته ومن نفّذها
        if (go.startsWith('request:')) { openCase(context, go.substring(8)); return; }   // محادثة الطلب الجديدة لا الصفحة القديمة
        if (go.startsWith('area:')) { push(AreaScreen(id: go.substring(5))); return; }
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
    if (_showJourney && _journey != null) {
      return SupervisorJourney(journey: _journey!, onExit: () => setState(() => _showJourney = false), onLater: () => setState(() => _showJourney = false));
    }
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
        'today' => TodayView(onGo: _goAction, secretary: true),
        'alerts' => const _AlertsTab(),
        'dispatch' => const _DispatchTab(),
        'convos' => const _ConvosTab(),
        'requests' => const _RequestsTab(),
        'inbox' => const MessagesView(),
        'camp' => canonStaffRole('${session.user?['staff']?['role'] ?? 'owner'}') == 'owner' ? const CampTab(owner: true) : const CampTab(),
        'persons' => _PeopleTab(key: ValueKey('persons$_segN'), segs: _segsFor(_role), initial: _seg),
        'customers' => const CustomersAdminView(),
        'work' => const _WorkTab(),
        'people' => const PeopleAdminView(),
        _ => RolePeople(key: const ValueKey('worker'), role: 'worker', owner: session.isOwner),
      },
      bottomNavigationBar: NavigationBar(
        selectedIndex: _i,
        onDestinationSelected: (i) { staffTab.value = i; setState(() => _i = i); },
        destinations: [
          for (final t in tabs) NavigationDestination(icon: _badge(t, Icon(_meta[t]!.$2)), label: _meta[t]!.$1),
          NavigationDestination(icon: _badge('more', const Icon(Icons.grid_view_rounded, key: Key('nav_more'))), label: tr('المزيد')),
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
          subtitle: Text(sub, style: const TextStyle(fontSize: 13)),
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
        const _Stats(),
        _item('الفيديوهات والمنشورات', 'فيديوهات التسويق وأوصافها: حمّل وانسخ وانشر ثم علّم «تم النشر»', Icons.movie_outlined, () => go(const PostsAdminScreen())),
        _item('المسارات والتجنيد', 'كل المرشحين ومرحلة كل واحد، والرسائل الجاهزة لواتساب', Icons.route_outlined, () => go(const JourneysAdminScreen())),
        _item('الميدان', 'كل المناطق والمرشحون والمستثمرون وتجار الحي', Icons.map_outlined, () => go(const FieldAdminScreen())),
        _item('تغطية المحلات', 'محل معتمد كل 5 كم', Icons.share_location_outlined, () => go(const CoverageAdminScreen())),
      ],
      if (role == 'finance') ...[
        _item('المالية', 'المستحقات والحوالات وحصص المشرفين', Icons.account_balance_wallet_outlined, () => go(const FinanceAdminScreen())),
        _item('حسابات المحلات', 'مبالغ المحلات وتسويتها', Icons.handshake_outlined, () => go(const PartnersAdminScreen())),
      ],
    ]);
  }
}

/// أرقام المسوّق في أعلى «عملي»
class _Stats extends StatefulWidget {
  const _Stats();
  @override
  State<_Stats> createState() => _StatsState();
}

class _StatsState extends State<_Stats> {
  List<Map<String, dynamic>> s = const [];
  @override
  void initState() {
    super.initState();
    Api.get('/api/admin/actions?v=2&cap=2').then((j) { if (mounted) setState(() => s = ((j['stats'] ?? []) as List).cast<Map<String, dynamic>>()); }).catchError((_) {});
  }

  @override
  Widget build(BuildContext context) => s.isEmpty ? const SizedBox.shrink() : StatTiles(s);
}

/// المزيد: أقسام الإدارة مجمّعة ببطاقات واضحة، وتبديل الدور والخروج
class _MoreTab extends StatelessWidget {
  const _MoreTab();

  Widget _item(BuildContext c, String title, String sub, IconData icon, VoidCallback on, {Color? color}) => Card(
        margin: const EdgeInsets.only(bottom: 8),
        child: ListTile(
          leading: CircleAvatar(backgroundColor: const Color(0xFFE3E8F3), child: Icon(icon, color: color ?? const Color(0xFF233D7B))),
          title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800)),
          subtitle: Text(sub, style: const TextStyle(fontSize: 13)),
          trailing: const Icon(Icons.chevron_left),
          onTap: on,
        ),
      );

  Widget _h(String t) => Padding(padding: const EdgeInsets.fromLTRB(4, 14, 4, 6), child: Text(t, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15, color: Color(0xFF454E66))));

  List<Widget> _sections(BuildContext c, String role, {Set<String>? only}) {
    // موظف المال: المال في «عملي» فلا يتكرر هنا
    final all = _moreSections(role).where((e) => !(role == 'finance' && e.$1 == 'المال') && (only == null || only.contains(e.$1))).toList();
    if (all.isEmpty) return [];
    void open((String, String, IconData, List<(String, Widget)>) e) => Navigator.of(c).push(MaterialPageRoute(
        builder: (ctx) => e.$4.length == 1 ? e.$4.first.$2 : HubScreen(title: e.$1, tabs: e.$4, bar: staffNavBar(ctx))));
    return [
      _h('الأقسام'),
      Card(
          margin: const EdgeInsets.only(bottom: 8),
          clipBehavior: Clip.antiAlias,
          child: Column(children: [
            for (final e in all)
              ListTile(
                key: Key('sec_${e.$1}'),
                dense: true,
                visualDensity: VisualDensity.standard,
                leading: Icon(e.$3, color: const Color(0xFF233D7B)),
                title: Text(e.$1, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                subtitle: Text(e.$2, style: const TextStyle(fontSize: 13), maxLines: 1, overflow: TextOverflow.ellipsis),
                trailing: const Icon(Icons.chevron_left),
                onTap: () => open(e),
              ),
          ])),
    ];
  }

  /// «المزيد» للمالك ومدير التشغيل: قائمة واحدة بعناوين، كل أداة بضغطة أو ضغطتين. الأدوات النادرة تحت «الأحياء والتوسع»
  List<Widget> _flat(BuildContext c, String role) {
    final owner = role == 'owner';
    final hasMarketer = session.user?['staff']?['hasMarketer'] == true;
    void push(WidgetBuilder b) => Navigator.of(c).push(MaterialPageRoute(builder: b));
    Widget row(String key, String title, String sub, IconData icon, WidgetBuilder b) => Card(
          margin: const EdgeInsets.only(bottom: 6),
          child: ListTile(key: Key('tool_$key'), leading: CircleAvatar(backgroundColor: const Color(0xFFE3E8F3), child: Icon(icon, color: const Color(0xFF233D7B))), title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800)), subtitle: Text(sub, style: const TextStyle(fontSize: 13)), trailing: const Icon(Icons.chevron_left), onTap: () => push(b)),
        );
    WidgetBuilder hubOf(String title, List<(String, Widget)> tabs) => (ctx) => HubScreen(title: title, tabs: tabs, bar: staffNavBar(ctx));
    return [
      _h('المتابعة'),
      row('decisions', 'خريطة القرارات', 'كل خطوة واحتمالاتها والقرار الصائب لكل دور', Icons.account_tree_outlined, (_) => const DecisionMapScreen()),
      row('livemap', 'الخريطة الحية', 'الطلبات والفنيون الآن', Icons.map_outlined, (_) => const LiveMapScreen()),
      row('numbers', 'الأرقام والتغطية', 'الآن، المقاييس، الانتشار', Icons.speed_outlined, hubOf('الأرقام', [('الآن', const LiveAdminScreen()), ('المقاييس', const MetricsScreen()), ('الانتشار', const RolloutAdminScreen()), ('التغطية', const CoverageAdminScreen())])),
      row('control', 'الضمان والمشتبه بهم', 'رصيد الضمان ومؤشرات الشك', Icons.shield_outlined, (_) => const ControlAdminScreen()),
      _h('المال والاعتمادات'),
      row('money', 'المالية والتحصيل', 'الحوالات والمستحقات وحسابات المحلات', Icons.account_balance_wallet_outlined, hubOf('المال', [('المالية', const FinanceAdminScreen()), ('التحصيل', const CollectionsScreen()), ('حسابات المحلات', const PartnersAdminScreen())])),
      row('approvals', 'الاعتمادات', 'الهويات والسيارات والخدمات', Icons.fact_check_outlined, hubOf('الاعتمادات', [('الهويات', const IdentityAdminScreen()), ('السيارات', const VehiclesAdminScreen()), ('الخدمات', const ServicesAdminScreen())])),
      row('tickets', 'البلاغات', 'الشكاوى والتعويض', Icons.flag_outlined, (_) => const ComplaintsScreen()),
      _h('التجنيد'),
      row('journeys', 'المسارات والميدان', 'المرشحون ومسار كل دور', Icons.alt_route, hubOf('التجنيد', [('المسارات', const JourneysAdminScreen()), ('الميدان', const FieldAdminScreen())])),
      if (hasMarketer) row('posts', 'الفيديوهات والمنشورات', 'خطة النشر اليومية', Icons.campaign_outlined, (_) => const PostsAdminScreen()),
      row('hubs', 'مراكز الخريطة', 'نقاط التجنيد على الخريطة', Icons.place_outlined, (_) => const HubsAdminScreen()),
      _h('الإدارة'),
      if (owner) row('team', 'الفريق وصلاحياته', 'الموظفون وأدوارهم', Icons.groups_outlined, (_) => const TeamAdminScreen()),
      if (owner) row('system', 'النظام', 'الصحة والسجل والرسائل والذكاء', Icons.settings_outlined, hubOf('النظام', [('صحة النظام', const HealthAdminScreen()), ('السجل', const AuditAdminScreen()), ('الصادر', const OutboxAdminScreen()), ('الذكاء الاصطناعي', const AiAdminScreen())])),
      row('other', 'الأحياء والتوسع', 'التغطية وفتح الأحياء، ومحادثات واتساب', Icons.more_horiz, (_) => Scaffold(appBar: AppBar(title: const Text('الأحياء والتوسع')), body: ListView(padding: const EdgeInsets.all(14), children: _sections(c, role, only: const {'المكان', 'الوارد'})))),
    ];
  }

  @override
  Widget build(BuildContext context) {
    void go(Widget w) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => w));
    final role = (session.user?['staff']?['role'] ?? '') as String;
    final owner = role == 'owner';
    return ListView(padding: const EdgeInsets.all(14), children: [
      if (owner && session.tryLabel == null) _item(context, 'بيئة التجربة', 'جرّب أي دور بضغطة بلا خروج ولا دخول', Icons.science_outlined, () => go(const TryRoomScreen())),
      if (role == 'owner' || role == 'ops') ..._flat(context, role) else ..._sections(context, role),
      if (role == 'area') _item(context, 'خريطة القرارات', 'القرار الصائب لك في كل حالة صعبة', Icons.account_tree_outlined, () => go(const DecisionMapScreen())),
      _h('حسابي'),
      _item(context, 'حسابي', 'صورتك وبياناتك', Icons.person_outline, () => go(const AccountScreen())),
      _item(context, 'تسجيل الخروج', 'الخروج من هذا الحساب', Icons.logout, () => session.logout(), color: Colors.redAccent),
    ]);
  }
}

/// أقسام «المزيد»: (العنوان، الوصف، الأيقونة، صفحاته). قسم بصفحة واحدة يفتحها مباشرة
List<(String, String, IconData, List<(String, Widget)>)> _moreSections(String role) {
  final owner = role == 'owner';
  final full = owner || role == 'ops';
  final area = role == 'area';
  Widget page(String t, Widget b) => Builder(builder: (c) => Scaffold(appBar: hubBar(c, AppBar(title: Text(t))), body: b));
  final hasMarketer = session.user?['staff']?['hasMarketer'] == true;
  return [
    ('بانتظار اعتمادك', 'الهويات والسيارات والخدمات والضمان', Icons.fact_check_outlined, [
      if (full) ('الهويات', const IdentityAdminScreen()),
      if (full) ('السيارات', const VehiclesAdminScreen()),
      if (full) ('الخدمات', const ServicesAdminScreen()),
      if (full) ('الضمان', const ControlAdminScreen()),
    ]),
    ('المال', 'المالية والتحصيل وحسابات المحلات', Icons.account_balance_wallet_outlined, [
      if (full) ('المالية', const FinanceAdminScreen()),
      if (full || area) ('التحصيل', const CollectionsScreen()),
      if (full || role == 'finance') ('حسابات المحلات', const PartnersAdminScreen()),
    ]),
    ('الوارد', 'البلاغات والرسائل والمحادثات', Icons.inbox_outlined, [
      if (full || area) ('البلاغات', const ComplaintsScreen()),
      if (area) ('رسائل العملاء', const SupportAdminScreen()),   // المالك ومدير التشغيل: كل عميل سطر في تبويب «الرسائل»
      if (full) ('المحادثات', page('المحادثات', const _ConvosTab())),
      if (full) ('واتساب', page('واتساب', const _DispatchTab())),
    ]),
    ('المكان', 'الأحياء والتغطية والتوسع', Icons.map_outlined, [
      if (full) ('الأحياء', const DistrictsAdminScreen()),
      if (full) ('التغطية', const CoverageAdminScreen()),
      if (full) ('التوسع', const ExpansionAdminScreen()),
      if (full) ('الميدان', const FieldAdminScreen()),
      if (full) ('الانتشار', const RolloutAdminScreen()),
      if (full) ('مراكز الخريطة', const HubsAdminScreen()),
    ]),
    ('التجنيد والتسويق', 'مسارات المرشحين والمنشورات', Icons.campaign_outlined, [
      if (full) ('المسارات', const JourneysAdminScreen()),
      if (full && hasMarketer) ('المنشورات', const PostsAdminScreen()),
    ]),
    ('المتابعة', 'الخريطة الحية والأرقام والعملاء', Icons.speed_outlined, [
      if (full) ('الخريطة الحية', const LiveMapScreen()),
      if (full) ('الآن', const LiveAdminScreen()),
      if (full) ('المقاييس', const MetricsScreen()),
      if (full || area) ('العملاء بالمنطقة', const CustomersAdminScreen()),
    ]),
    ('النظام', 'الفريق والصحة والسجل', Icons.settings_outlined, [
      if (owner) ('الفريق', const TeamAdminScreen()),
      if (owner) ('صحة النظام', const HealthAdminScreen()),
      if (owner) ('السجل', const AuditAdminScreen()),
      if (owner) ('الصادر', const OutboxAdminScreen()),
      if (owner) ('الذكاء الاصطناعي', const AiAdminScreen()),
    ]),
  ].where((e) => e.$4.isNotEmpty).toList();
}

// ───────────────────────── مساعدات
Widget _empty(String t, {IconData icon = Icons.check_circle_outline}) => Center(child: Padding(padding: const EdgeInsets.all(32), child: Column(mainAxisSize: MainAxisSize.min, children: [Icon(icon, size: 56, color: const Color(0xFF5CB85C)), const SizedBox(height: 10), Text(t, textAlign: TextAlign.center, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700))])));

Widget _callBtn(String label, String? phone) => phone == null ? const SizedBox.shrink() : FilledButton.tonalIcon(style: FilledButton.styleFrom(minimumSize: const Size(0, 40)), onPressed: () => openExternal(waUrl('$phone')), icon: const Icon(Icons.chat, size: 18), label: Text(label));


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

  final Set<String> _busy = {};
  Future<void> _fix(Map<String, dynamic> a) async {
    final f = (a['fix'] as Map).cast<String, dynamic>();
    final key = '${a['key']}';
    switch (f['op']) {
      case 'call': await openExternal(waUrl('${f['phone']}')); return;
      case 'resolve': if (a['requestId'] != null) await _resolve(a['requestId']); return;
      case 'open':
        Widget page(String t, Widget b) => Scaffold(appBar: AppBar(title: Text(t)), body: b);
        final Widget? w = switch (f['screen']) {
          'expansion' => const ExpansionAdminScreen(), 'support' => const SupportAdminScreen(), 'vehicles' => const VehiclesAdminScreen(), 'shops' => const ShopsAdminScreen(),
          'dispatch' => page('واتساب', const _DispatchTab()), 'convos' => page('المحادثات', const _ConvosTab()),
          'workers' => page('الفنيون', const _PeopleTab(segs: ['workers'], initial: 'workers')), _ => null };
        if (w != null) { await Navigator.push(context, MaterialPageRoute(builder: (_) => w)); load(); }
        return;
      case 'post':
        if (f['confirm'] != null && !await confirmSheet(context, '${f['confirm']}')) return;
        setState(() => _busy.add(key));
        try {
          await Api.post('${f['path']}', (f['body'] as Map?)?.cast<String, dynamic>() ?? const {});
          if (mounted && f['done'] != null) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('${f['done']}')));
        } on ApiError catch (e) {
          if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
        } finally {
          if (mounted) setState(() => _busy.remove(key));
        }
        load();
    }
  }

  Future<void> _resolve(String reqId) async {
    final c = TextEditingController();
    final ok = await showDialog<bool>(context: context, builder: (_) => AlertDialog(title: const Text('حلّ النزاع'), content: TextField(controller: c, maxLines: 2, decoration: InputDecoration(hintText: tr('ملاحظة القرار'))), actions: [TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('إلغاء')), FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(90, 44)), onPressed: () => Navigator.pop(context, true), child: const Text('حُلّ'))]));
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
                if ((a['detail'] ?? '').toString().isNotEmpty) Padding(padding: const EdgeInsets.only(top: 3), child: Text(a['detail'], style: const TextStyle(color: Color(0xFF454E66)))),
                if (a['fix'] is Map && (_fullAccess || !const ['expansion', 'vehicles', 'shops'].contains(a['fix']['screen']))) ...[
                  const SizedBox(height: 10),
                  SizedBox(width: double.infinity, child: FilledButton.icon(key: Key('alert_fix_${a['key']}'), style: FilledButton.styleFrom(minimumSize: const Size(0, 52), backgroundColor: a['sev'] == 'critical' ? cs.error : cs.primary), onPressed: _busy.contains(a['key']) ? null : () => _fix(a), icon: _busy.contains(a['key']) ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Icon(Icons.bolt), label: Text('${a['fix']['label']}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900)))),
                  if ('${a['fix']['why'] ?? ''}'.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 4), child: Text('${a['fix']['why']}', style: const TextStyle(fontSize: 12.5, color: Color(0xFF6B7280)))),
                ],
                // البدائل مخفية: الحل المقترح هو الزر الوحيد الظاهر
                Theme(data: Theme.of(context).copyWith(dividerColor: Colors.transparent), child: ExpansionTile(key: Key('alert_more_${a['key']}'), initiallyExpanded: a['fix'] is! Map, tilePadding: EdgeInsets.zero, childrenPadding: const EdgeInsets.only(bottom: 4), title: const Text('خيارات أخرى', style: TextStyle(fontSize: 13.5, color: Color(0xFF6B7280))), children: [
                Align(alignment: AlignmentDirectional.centerStart, child: Wrap(spacing: 8, runSpacing: 8, children: [
                  _callBtn('اتصل بالعميل', a['customerPhone']),
                  _callBtn('اتصل بالعامل', a['workerPhone']),
                  if (_fullAccess && a['requestId'] != null) OutlinedButton(key: Key('alert_open_${a['key']}'), style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => OpsRequestScreen(requestId: a['requestId']))), child: const Text('افتح الطلب')),
                  OutlinedButton(style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)), onPressed: () async { await guard(() async => await Api.post('/api/admin/alerts/snooze', {'key': a['key'], 'minutes': 30})); load(); }, child: const Text('تأجيل 30د')),
                ])),
                ])),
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
    if (!mounted || !await confirmDidSend(context, '${it['name'] ?? ''}')) return;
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
            Text('منذ $mins د', style: const TextStyle(color: Color(0xFF454E66), fontSize: 13)),
            const Spacer(),
            Text(left > 0 ? 'بقي $left من ${items.length}' : 'أُرسلت كلها ✓', style: TextStyle(fontWeight: FontWeight.w700, color: left > 0 ? Colors.black87 : const Color(0xFF2E7D32))),
          ]),
          Align(alignment: AlignmentDirectional.centerStart, child: TextButton(key: Key('ops_open_${g['requestId']}'), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => OpsRequestScreen(requestId: g['requestId'].toString()))), child: const Text('تفاصيل الطلب ومحلاته'))),
          if ((g['desc'] ?? '').toString().isNotEmpty) Padding(padding: const EdgeInsets.only(top: 2), child: Text(g['desc'], style: const TextStyle(color: Color(0xFF454E66)))),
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
            trailing: Column(mainAxisAlignment: MainAxisAlignment.center, children: [Text(_role[c['role']] ?? '', style: const TextStyle(fontSize: 12)), if (c['needsHuman'] == true) const Icon(Icons.priority_high, color: Color(0xFFFF7043))]),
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
      appBar: AppBar(title: Text(widget.phone, textDirection: TextDirection.ltr), actions: [IconButton(onPressed: () => openExternal(waUrl('${widget.phone}')), icon: const Icon(Icons.chat))]),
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
              Expanded(child: TextField(controller: _t2, decoration: InputDecoration(hintText: tr('اكتب ردّك (يُرسل من رقم معلم)'), filled: true, fillColor: Colors.white, border: OutlineInputBorder(borderRadius: BorderRadius.circular(24), borderSide: BorderSide.none)))),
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
  String _f = 'live';          // live | closed | red | all  (الرضا: قرار المالك 2026-12-10)
  bool _tests = false;         // المالك فقط: إظهار طلبات الاختبار
  bool get _owner => session.user?['staff']?['role'] == 'owner';
  static const _closed = ['done', 'cancelled', 'expired'];
  static const _satColor = {'green': Color(0xFF12805C), 'amber': Color(0xFFB7791F), 'red': Color(0xFFC5392B), 'grey': Color(0xFF8A93A6)};
  static String _lvl(Map r) => '${(r['sat'] as Map?)?['level'] ?? 'grey'}';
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
    final red = items!.where((r) => _lvl(r) == 'red').length;
    final shown = items!.where((r) => switch (_f) { 'live' => !_closed.contains(r['status']), 'closed' => _closed.contains(r['status']), 'red' => _lvl(r) == 'red', _ => true }).toList();
    return RefreshIndicator(
      onRefresh: load,
      child: ListView(padding: const EdgeInsets.all(12), children: [
        Card(color: const Color(0xFFFFF3CD), child: ListTile(key: const Key('af_inbox'), leading: const Icon(Icons.flag_outlined), title: const Text('الشكاوى: عليّ الدور'), subtitle: const Text('ملف إجراء لكل شكوى'), trailing: const Icon(Icons.chevron_left), onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const AfInboxScreen())))),
        SizedBox(width: double.infinity, child: SegmentedButton<String>(
          showSelectedIcon: false,
          style: const ButtonStyle(visualDensity: VisualDensity.standard, minimumSize: WidgetStatePropertyAll(Size(48, 48)), padding: WidgetStatePropertyAll(EdgeInsets.symmetric(horizontal: 4))),
          segments: [
            for (final f in const [('live', 'جارية'), ('closed', 'مغلقة'), ('red', 'غير راضٍ'), ('all', 'الكل')])
              ButtonSegment(value: f.$1, label: FittedBox(child: Text(f.$1 == 'live' ? '${f.$2} ($live)' : f.$1 == 'red' ? '${f.$2} ($red)' : f.$2, key: Key('rf_${f.$1}'), style: TextStyle(fontSize: 13, color: f.$1 == 'red' && red > 0 ? const Color(0xFFC5392B) : null, fontWeight: f.$1 == 'red' && red > 0 ? FontWeight.w800 : null)))),
          ],
          selected: {_f},
          onSelectionChanged: (v) => setState(() => _f = v.first),
        )),
        const SizedBox(height: 6),
        if (shown.isEmpty) Padding(padding: const EdgeInsets.symmetric(vertical: 40), child: _f == 'live'
            ? _empty('لا طلبات جارية الآن', icon: Icons.assignment_turned_in_outlined)
            : const Center(child: Text('لا طلبات', style: TextStyle(color: Color(0xFF454E66))))),
        for (final r in shown)
          Card(
            clipBehavior: Clip.antiAlias,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: BorderSide(color: _satColor[_lvl(r)]!.withValues(alpha: _lvl(r) == 'grey' ? .25 : .9), width: _lvl(r) == 'grey' ? 1 : 2)),
            child: InkWell(
              key: Key('req_open_${r['id']}'),
              onTap: () => openCase(context, '${r['id']}'),   // الطلب محادثة واحدة بأسماء الجميع وعروضهم؛ غرفة المحلات من زرّها داخله
              child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [Text(craftName(r['craft']), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)), const SizedBox(width: 8), Chip(label: Text(_status[r['status']] ?? r['status'], style: const TextStyle(fontSize: 13)), visualDensity: VisualDensity.compact), if (r['test'] == true) const Padding(padding: EdgeInsetsDirectional.only(start: 4), child: Chip(label: Text('اختبار', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800)), backgroundColor: Color(0xFFFFE9B5), side: BorderSide.none, visualDensity: VisualDensity.compact)), const Spacer(), Text(_ago(r['createdAt']), style: TextStyle(color: _stale(r) ? const Color(0xFFC5392B) : Color(0xFF454E66), fontWeight: _stale(r) ? FontWeight.w800 : FontWeight.w400, fontSize: 13))]),
                if (r['district'] != null || r['customerName'] != null) Padding(padding: const EdgeInsets.only(top: 2), child: Text([if (r['district'] != null) 'حي ${r['district']}', if (r['customerName'] != null) 'العميل: ${r['customerName']}'].join(' · '), style: const TextStyle(color: Color(0xFF454E66), fontSize: 13))),
                if (r['sat'] is Map && (_closed.contains(r['status']) || _lvl(r) != 'grey')) Padding(padding: const EdgeInsets.only(top: 4), child: Row(key: Key('sat_${r['id']}'), crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Container(width: 12, height: 12, margin: const EdgeInsets.only(top: 3, left: 6), decoration: BoxDecoration(color: _satColor[_lvl(r)], shape: BoxShape.circle)),
                  Expanded(child: Text('${r['sat']['label']}: ${((r['sat']['why'] ?? []) as List).join(' · ')}', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: _satColor[_lvl(r)]))),
                ])),
                if (r['closedBy'] is Map) Text('أغلقه ${r['closedBy']['name']} (${r['closedBy']['role']})', style: const TextStyle(fontSize: 12.5, color: Color(0xFF454E66))),
                if ((r['desc'] ?? '').toString().isNotEmpty) Text(r['desc']),
                if (r['lastAt'] != null && !_closed.contains(r['status'])) Padding(padding: const EdgeInsets.only(top: 2), child: Text('آخر تغيّر ${_ago(r['lastAt'])}', style: TextStyle(fontSize: 13, color: _stale(r) ? const Color(0xFFC5392B) : Color(0xFF454E66)))),
                if (r['worker'] != null || r['price'] != null || ((r['offers'] ?? []) as List).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 4), child: Text([if (r['worker'] != null) 'الفني: ${r['worker']['name']}', if (r['price'] != null) '${money(r['price'])} ريال', if (r['worker'] == null && ((r['offers'] ?? []) as List).isNotEmpty) '${(r['offers'] as List).length} عروض'].join(' · '), style: const TextStyle(fontWeight: FontWeight.w700))),
                if (r['recruit'] != null && r['test'] != true && const ['searching', 'open', 'waiting'].contains(r['status']))
                  Padding(padding: const EdgeInsets.only(top: 4), child: Text('ينقص فني متصل: عندك ${r['recruit']['have']} من ${r['recruit']['min']}', key: Key('need_${r['id']}'), style: const TextStyle(color: Color(0xFFC5392B), fontWeight: FontWeight.w800))),
                if ((r['disputes'] as List).any((d) => d['resolved'] != true)) Padding(padding: const EdgeInsets.only(top: 4), child: Text('نزاع: ${(r['disputes'] as List).firstWhere((d) => d['resolved'] != true)['text']}', style: const TextStyle(color: Color(0xFFFF7043), fontWeight: FontWeight.w700))),
                const SizedBox(height: 6),
                Wrap(spacing: 8, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
                  if (r['customerPhone'] != null) OutlinedButton.icon(style: OutlinedButton.styleFrom(minimumSize: const Size(0, 36)), onPressed: () => openExternal(waUrl('${r['customerPhone']}')), icon: const Icon(Icons.chat, size: 16), label: const Text('العميل')),
                  if (_fullAccess && r['recruit'] != null && r['test'] != true && const ['searching', 'open', 'waiting'].contains(r['status']))
                    FilledButton.icon(
                      key: Key('recruit_${r['id']}'),
                      style: FilledButton.styleFrom(minimumSize: const Size(0, 40), backgroundColor: const Color(0xFFFFD13C), foregroundColor: const Color(0xFF1A2033)),
                      onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const ExpansionAdminScreen())),
                      icon: const Icon(Icons.how_to_reg_outlined, size: 18),
                      label: const Text('جنّد فنياً لحيّه', style: TextStyle(fontWeight: FontWeight.w900)),
                    ),
                ]),
              ]),
            ),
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

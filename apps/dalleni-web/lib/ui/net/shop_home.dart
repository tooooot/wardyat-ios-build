// صفحة المحل، ومعها «حيّي» إن كان صاحبه مشرف منطقة: اليوم · فريقي · عمولاتي · المزيد
import 'team_build.dart';
import '../case_screen.dart';
import '../collections.dart';
import 'dart:async';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../../main.dart' show session, navy;
import '../ext.dart';
import '../menus.dart';
import '../today.dart' show actionCards;
import '../staff_home.dart' show staffGo;
import '../notices.dart';
import 'add_people.dart';
import 'person_card.dart';
import 'add_customers.dart';
import 'areas.dart';
import '../send_invite.dart';
import '../account.dart';
import 'common.dart';
import 'team_tree.dart';
import 'shop_more.dart';
import '../tickets_admin.dart';
import '../threads_screen.dart';
import '../support_admin.dart';
import '../messages.dart' show MessagesView, inboxIcon;
import '../task_flow.dart';

/// رمز لوحة المحل من رابطها
String? shopToken(Object? panel) => RegExp(r'/p/([a-f0-9]{32}|[A-Za-z0-9_-]+)$').firstMatch('${panel ?? ''}')?.group(1);

/// يفتح لوحة محل داخل التطبيق (للإدارة)
void openShopPanel(BuildContext context, Object? panel, String name) {
  final t = shopToken(panel);
  if (t == null) return toast(context, 'لا لوحة لهذا المحل');
  Navigator.of(context).push(MaterialPageRoute(builder: (_) => ShopHome(viewToken: t, viewName: name)));
}

class ShopHome extends StatefulWidget {
  const ShopHome({super.key, this.viewToken, this.viewName});
  final String? viewToken;
  final String? viewName;
  @override
  State<ShopHome> createState() => _ShopHomeState();
}

class _ShopHomeState extends State<ShopHome> {
  int tab = 0;
  int seg = 0;
  bool segTouched = false;   // المشرف يفتح على «حيّي»؛ إن اختار بيده بقي اختياره
  List<Map<String, dynamic>> shopPeople = [];
  List<String> reasons = [];
  Map<String, dynamic>? st;
  List<Map<String, dynamic>> tickets = [], team = [], mine = [], collect = [], hoodCards = [], teamInvites = [];
  int hoodTickets = 0, hoodUnread = 0;
  int? secN, hoodSecN;   // مهام «السكرتير» للمحل وللحي؛ null = لم تُجلب (خادم أقدم) فتبقى البطاقات القديمة
  String? err;
  Timer? timer;

  bool get viewing => widget.viewToken != null;
  String get token => widget.viewToken ?? '${session.net?['shop']?['token']}';
  String get shopName => widget.viewName ?? '${session.net?['shop']?['name'] ?? 'محلي'}';
  Map<String, dynamic>? get sup => viewing || session.net?['supervisor'] == null ? null : Map<String, dynamic>.from(session.net!['supervisor']);

  @override
  void initState() {
    super.initState();
    load();
    shopTab.value = tab;
    shopTab.addListener(_fromFooter);
    timer = Timer.periodic(const Duration(seconds: 30), (_) => load());
  }

  @override
  void dispose() {
    timer?.cancel();
    shopTab.removeListener(_fromFooter);
    super.dispose();
  }

  void _fromFooter() { if (mounted && tab != shopTab.value) setState(() => tab = shopTab.value); }

  Future<void> load() async {
    try {
      final a = await Api.get('/api/partner/$token/state');
      final b = await Api.get('/api/partner/$token/tickets');
      var col = <Map<String, dynamic>>[];
      if (!viewing) {
        try {
          col = maps((await Api.get('/api/me/collections'))['items']);
        } on ApiError catch (_) {}
      }
      // دعوات فنييه بطاقات متابعة: يُجلب وحده فلا يمنعه تعثّر غيره
      try {
        final tp = await Api.get('/api/partner/$token/people');
        teamInvites = maps(tp['items']).where((x) => x['state'] != 'linked' && x['state'] != 'tasked').toList();
        reasons = ((tp['reasons'] as List?) ?? const []).cast<String>();
      } catch (_) {}
      Map<String, dynamic>? c;
      if (sup != null) {
        try {
          c = await Api.get('/api/admin/invites');
          await session.loadNet();
        } catch (_) {}
        // محلاته بطاقات: يُجلب وحده فلا يمنعه تعثّر غيره
        try {
          final pp = await Api.get('/api/admin/people/shop');
          shopPeople = maps(pp['items']);
          reasons = ((pp['reasons'] as List?) ?? const []).cast<String>();
        } catch (_) {}
        // «حيّي» بترتيب «اليوم» نفسه الذي يراه المشرف بلا محل
        try {
          hoodCards = maps((await Api.get('/api/admin/actions?v=2&cap=2'))['cards']);
          hoodTickets = maps((await Api.get('/api/admin/tickets?status=open'))['items']).length;
          hoodUnread = maps((await Api.get('/api/admin/support'))['threads']).where((x) => ((x['unread'] ?? 0) as num) > 0).length;
        } catch (_) {}
      }
      if (!mounted) return;
      setState(() {
        st = a;
        collect = col;
        tickets = maps(b['items']);
        team = maps(b['team']);
        if (c != null) mine = maps(c['items']).where((i) => i['type'] == 'shop').toList();
        err = null;
        if (sup != null && !segTouched) seg = 1;
      });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  List<Map<String, dynamic>> get workers => maps(st?['workers']);
  List<Map<String, dynamic>> get pending => workers.where((w) => w['verified'] != true && w['claimed'] == true).toList();
  List<Map<String, dynamic>> get open => tickets.where((t) => t['canResolve'] == true).toList();

  // الخاص بمحلي: ما وصل مرحلتي ولم يُرفع إيصاله
  List<Map<String, dynamic>> get mineToCollect => collect.where((x) => x['as'] == 'shop' && x['yours'] == true).toList();

  bool hidePhotoTip = false;

  void _push(Widget w) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => w)).then((_) => load());

  void _addWorkers() => _push(AddPeopleScreen(title: 'أضف فنيين', listPath: '/api/partner/$token/invites', addPath: '/api/partner/$token/invites', sentPath: (id) => '/api/partner/$token/invites/$id/sent', cards: PersonCards(path: '/api/partner/$token/people', role: 'worker', api: PersonApi.partner(token))));
  void _addShops() => _push(AddPeopleScreen(title: 'أضف محلات', only: 'shop', extra: const {'type': 'shop'}, listPath: '/api/admin/invites', addPath: '/api/admin/invites', sentPath: (id) => '/api/admin/invites/$id/sent', cards: PersonCards(path: '/api/admin/people/shop', role: 'shop', api: PersonApi.admin('shop'))));
  void _pending(Map<String, dynamic> w) => _push(PendingWorkerScreen(token: token, worker: w));
  void _ticket(Map<String, dynamic> t) => _push(ShopTicketScreen(token: token, ticket: t, team: team));

  // ───── اليوم
  List<Widget> _today() {
    final out = <Widget>[];
    // «السكرتير» للمحل: مهمة واحدة بما حدث والمطلوب وزر الحل (قبول فني، بلاغ، رد على عميل، تجنيد فني)
    if (!viewing) out.add(TaskFlow(key: const Key('shop_secretary'), path: '/api/partner/$token/tasks', onChanged: load, onCount: (n) { if (mounted && n != secN) setState(() => secN = n); }, onGo: (go) {
      if (go == 'addworker') { _addWorkers(); } else if (go == 'tickets' && open.isNotEmpty) { _ticket(open.first); } else if (go == 'tickets') { setState(() { tab = 4; }); }
    }));
    final online = workers.where((w) => w['online'] == true).length;
    final verified = workers.where((w) => w['verified'] == true).length;
    // مهمة واحدة بارزة بالأولوية: بلاغ ← فني ينتظر ← أضف فنيين
    final Widget task;
    if (open.isNotEmpty) {
      task = TaskCard(key: const Key('task_ticket'), icon: Icons.flag, title: 'بلاغ: ${open.first['categoryName'] ?? ''}', sub: '${open.first['workerName'] ?? ''} · رد قبل انتهاء المهلة', onTap: () => _ticket(open.first));
    } else if (mineToCollect.isNotEmpty) {
      final x = mineToCollect.first;
      task = TaskCard(key: const Key('task_collect'), icon: Icons.receipt_long, title: 'حصّل إيصال ${x['name']}', sub: '${x['amount']} ريال · ${x['daysLeft'] == null ? 'متأخر' : 'باقي ${x['daysLeft']} يوم'}', onTap: () => _push(const CollectionsScreen()));
    } else if (pending.isNotEmpty) {
      task = TaskCard(key: const Key('task_pending'), icon: Icons.person_add, title: '${pending.first['name']} ينتظر قبولك', sub: '${pending.first['craft'] ?? ''}', onTap: () => _pending(pending.first));
    } else {
      task = TaskCard(key: const Key('task_add'), icon: Icons.person_add_alt_1, title: workers.isEmpty ? 'أضف أول فني' : 'أضف فنيين', sub: 'من جهات الاتصال، ثم دعوة بالواتساب', onTap: _addWorkers);
    }
    if (workers.isNotEmpty) out.add(_teamNow());
    final near = maps(st?['openRequests']).length;
    if (near > 0) out.add(Padding(padding: const EdgeInsets.only(bottom: 6), child: Text('طلبات قربك الآن: $near، ومتصل من فريقك: $online', key: const Key('shop_demand'), style: const TextStyle(fontWeight: FontWeight.w900, color: Color(0xFFA14F00)))));
    final ready = [workers.isNotEmpty, verified > 0, online > 0].where((x) => x).length;
    // بطاقة واحدة للإعداد: الصورة الاختيارية لا تزاحم حتى يجهز المحل
    if (ready == 3 && !hidePhotoTip && !viewing && session.user?['photo'] == null && session.worker?['photo'] == null) {
      out.add(Card(key: const Key('photo_tip'), child: ListTile(
        leading: const Icon(Icons.add_a_photo_outlined),
        title: const Text('أضف صورتك (اختياري)'),
        subtitle: const Text('العملاء يثقون بمن يرونه'),
        onTap: () => _push(const AccountScreen()),
        trailing: IconButton(key: const Key('photo_tip_close'), icon: const Icon(Icons.close), onPressed: () => setState(() => hidePhotoTip = true)),
      )));
    }
    if (ready < 3) out.add(Progress(title: ready == 3 ? 'محلك جاهز للطلبات' : 'جهّز محلك للطلبات', done: ready, total: 3, hint: workers.isEmpty ? 'أول خطوة: فني واحد' : verified == 0 ? 'اقبل فنييك' : online == 0 ? 'اطلب من فنييك تفعيل «متصل»' : 'تستقبل الطلبات الآن'));
    final partner = Map<String, dynamic>.from((st?['partner'] ?? {}) as Map);
    if (partner['status'] == 'suspended') out.add(InfoRow(icon: Icons.block, title: 'حسابك موقوف', sub: '${partner['suspendReason'] ?? 'تواصل مع الإدارة'}'));
    if ((secN ?? 0) == 0) out.add(task);   // السكرتير في الأعلى يغني عن البطاقة الواحدة القديمة
    if (collect.isNotEmpty && (open.isNotEmpty || mineToCollect.isEmpty)) out.add(InfoRow(key: const Key('shop_collect'), icon: Icons.receipt_long_outlined, title: 'التحصيل (${collect.length})', sub: 'عمولات فنييك المستحقة', onTap: () => _push(const CollectionsScreen())));
    for (final r in maps(st?['openRequests'])) {
      out.add(InfoRow(key: Key('open_${r['ref']}'), icon: Icons.home_repair_service_outlined, title: 'طلب ${r['craft']} ينتظر ترشيحك', sub: '${r['km'] ?? '—'} كم · يتبقى ${r['minutesLeft']} دقيقة', onTap: () => _push(NominateScreen(token: token, request: r, team: workers.where((w) => w['verified'] == true && w['paused'] != true).toList()))));
    }
    for (final t in open.skip(1)) {
      out.add(InfoRow(icon: Icons.flag_outlined, title: 'بلاغ: ${t['categoryName'] ?? ''}', sub: '${t['workerName'] ?? ''}', onTap: () => _ticket(t)));
    }
    for (final w in pending.skip(open.isEmpty ? 1 : 0)) {
      out.add(InfoRow(icon: Icons.person_outline, title: '${w['name']} ينتظر قبولك', sub: '${w['craft'] ?? ''}', onTap: () => _pending(w)));
    }
    if (open.isNotEmpty || pending.isNotEmpty) out.add(InfoRow(icon: Icons.person_add_alt, title: 'أضف فنيين', onTap: _addWorkers));
    final qr = '${st?['qr']?['link'] ?? ''}';
    if (ready == 3 && workers.isNotEmpty && qr.isNotEmpty) out.add(InfoRow(key: const Key('add_customers'), icon: Icons.group_add_outlined, title: 'أضف عملاءك', sub: 'دعوة باسم محلك من واتساب', onTap: () => _push(AddCustomersScreen(shopName: shopName, link: qr))));
    return out;
  }

  /// فريقك الآن: المتصل أولاً، ثم من في عمل، ثم غير المتصل بزر تذكير ترسله بيدك
  Widget _teamNow() {
    int rank(Map<String, dynamic> w) => w['busy'] == true ? 1 : w['online'] == true ? 0 : 2;
    final list = [...workers]..sort((a, b) => rank(a) - rank(b));
    int n(int r) => list.where((w) => rank(w) == r).length;
    const colors = [Color(0xFF12805C), Color(0xFFA14F00), Color(0xFF6B7280)];
    const names = ['متصل', 'في عمل', 'غير متصل'];
    return Card(
      key: const Key('team_now'),
      child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const Text('فريقك الآن', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w900)),
        const SizedBox(height: 8),
        Row(children: [
          for (var r = 0; r < 3; r++)
            Expanded(child: Column(children: [
              Text('${n(r)}', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w900, color: colors[r])),
              Text(names[r], style: const TextStyle(fontWeight: FontWeight.w700)),
            ])),
        ]),
        for (final w in list.take(6))
          Padding(padding: const EdgeInsets.only(top: 6), child: Row(children: [
            Icon(Icons.circle, size: 12, color: colors[rank(w)]),
            const SizedBox(width: 8),
            Expanded(child: Text('${w['name']}', style: const TextStyle(fontWeight: FontWeight.w700))),
            if (rank(w) == 2 && w['claimed'] == true && w['verified'] == true)
              TextButton(key: Key('remind_${w['id']}'), onPressed: () => sendAndAsk(context, 'https://wa.me/${w['phone']}?text=${Uri.encodeComponent('${w['name']}، فعّل «متصل» في معلم لتصلك الطلبات القريبة.')}', name: '${w['name']}'), child: const Text('ذكّره'))
            else
              Text(w['claimed'] != true ? 'لم يدخل بعد' : w['verified'] != true ? 'ينتظر قبولك' : names[rank(w)], style: TextStyle(color: colors[rank(w)])),
          ])),
      ])),
    );
  }

  // ───── حيّي (مشرف المنطقة)
  List<Widget> _hood() {
    final income = Map<String, dynamic>.from((session.net?['supervisor']?['income'] ?? {}) as Map);
    return [
      TaskFlow(key: const Key('hood_secretary'), onChanged: load, onCount: (n) { if (mounted && n != hoodSecN) setState(() => hoodSecN = n); }, onGo: (go) => staffGo(context, go)),
      if ((hoodSecN ?? 0) == 0) ...actionCards(hoodCards, (go) {
        staffGo(context, go);
      }),
      // محلاتك التي أضفتها: بطاقة لكل محل بمرحلته وأزراره (تذكير، اتصال، ماذا حصل، حذف الدعوة)
      Padding(padding: const EdgeInsets.only(top: 6, bottom: 6), child: Text('محلاتك${shopPeople.isEmpty ? '' : ' (${shopPeople.length})'}', key: const Key('hood_shops_title'), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 18))),
      if (shopPeople.isEmpty) const Padding(padding: EdgeInsets.only(bottom: 8), child: Text('لم تُضف محلاً بعد. اضغط «أضف محلات» أو اختر من «محلات مرشحة في حيّك».', style: TextStyle(color: muted))),
      for (final p in shopPeople) PersonActionCard(key: ValueKey('${p['id']}:${p['state']}:${p['stage']}'), role: 'shop', i: p, reasons: reasons, owner: false, onChanged: load),
      InfoRow(key: const Key('task_shops'), icon: Icons.add_business, title: 'أضف محلات', sub: 'دعوة بالواتساب برسالة ومقطع', onTap: _addShops),
      InfoRow(key: const Key('hood_collect'), icon: Icons.receipt_long_outlined, title: 'التحصيل في حيّك', sub: collect.where((x) => x['as'] == 'supervisor').isEmpty ? 'لا عمولات مستحقة' : '${collect.where((x) => x['as'] == 'supervisor' && x['yours'] == true).length} تنتظر متابعتك', onTap: () => _push(const CollectionsScreen())),
      InfoRow(key: const Key('hood_tickets'), icon: Icons.flag_outlined, title: 'بلاغات حيّك', sub: hoodTickets == 0 ? 'لا شكاوى مفتوحة' : '$hoodTickets مفتوحة', onTap: () => _push(const TicketsAdminScreen())),
      InfoRow(key: const Key('hood_messages'), icon: Icons.forum_outlined, title: 'رسائل العملاء', sub: hoodUnread == 0 ? 'لا جديد' : '$hoodUnread تنتظر ردّك', onTap: () => _push(const SupportAdminScreen())),
      InfoRow(key: const Key('hood_candidates'), icon: Icons.map_outlined, title: 'محلات مرشحة في حيّك', sub: 'من الخريطة، الأكبر أولاً', onTap: () => _push(const AreasScreen())),
      InfoRow(icon: Icons.payments_outlined, title: 'دخلك من الحي: ${income['total'] ?? 0} ريال', sub: 'استلمت ${income['paid'] ?? 0} ريال · ${income['perOrder'] ?? 2} ريال عن كل طلب من محلاتك · ${income['orders'] ?? 0} طلباً'),
    ];
  }

  List<Widget> _teamTab() => [
        GuideButton('أضف فنيين', key: const Key('team_add_btn'), onPressed: _addWorkers),
        const SizedBox(height: 8),
        FilledButton.icon(key: const Key('shop_grow'), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52), backgroundColor: const Color(0xFF25D366)), onPressed: () => _push(TeamBuildScreen(shopToken: token)), icon: const Icon(Icons.group_add_outlined), label: const Text('كبّر فريقك', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800))),
        const SizedBox(height: 8),
        OutlinedButton.icon(key: const Key('team_tree_btn'), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => TeamTree(path: '/api/partner/$token/team'))), icon: const Icon(Icons.account_tree_outlined), label: const Text('فريقي: شجرة وقائمة وخريطة')),
        const SizedBox(height: 8),
        if (teamInvites.isNotEmpty) ...[
          const Padding(padding: EdgeInsets.only(top: 6, bottom: 8), child: Text('فنيون دعوتهم', key: Key('team_invites_title'), style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18))),
          for (final p in teamInvites) PersonActionCard(key: ValueKey('${p['id']}:${p['state']}:${p['stage']}'), role: 'worker', i: p, reasons: reasons, owner: false, api: PersonApi.partner(token), onChanged: load),
        ],
        if (workers.isEmpty && teamInvites.isEmpty) const Padding(padding: EdgeInsets.all(30), child: Center(child: Text('لا فنيين بعد'))),
        for (final w in workers)
          InfoRow(
            leading: CircleAvatar(backgroundColor: navy, foregroundColor: Colors.white, child: Text('${w['name']}'.isEmpty ? '؟' : '${w['name']}'.substring(0, 1))),
            title: '${w['name']} · ${w['craft'] ?? ''}',
            sub: w['verified'] == true ? (w['paused'] == true ? 'موقوف منك' : w['online'] == true ? 'متصل' : 'غير متصل') : (w['claimed'] == true ? 'ينتظر قبولك' : 'لم يدخل التطبيق بعد'),
            onTap: () => w['verified'] != true && w['claimed'] == true ? _pending(w) : _push(ShopWorkerScreen(token: token, worker: w)),
          ),
      ];

  List<Widget> _money() {
    final m = Map<String, dynamic>.from((st?['money'] ?? {}) as Map);
    return [
      Card(child: Padding(padding: const EdgeInsets.all(18), child: Column(children: [const Text('المستحق لمحلك (يُصرف بعد نهاية الشهر)', style: TextStyle(color: muted)), Text('${m['accrued'] ?? 0} ريال', style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w800, color: navy))]))),
      InfoRow(icon: Icons.check_circle_outline, title: 'مصروف', trailing: Text('${m['paid'] ?? 0} ريال')),
      InfoRow(icon: Icons.lock_clock_outlined, title: 'محجوز لبلاغات', trailing: Text('${m['held'] ?? 0} ريال')),
      InfoRow(icon: Icons.receipt_long_outlined, title: 'طلبات محتسبة', trailing: Text('${m['jobs'] ?? 0}')),
    ];
  }

  List<Widget> _more() {
    final q = Map<String, dynamic>.from((st?['quality'] ?? {}) as Map);
    final unread = (st?['supportUnread'] ?? 0) as num;
    return [
      InfoRow(key: const Key('more_threads'), icon: Icons.forum_outlined, title: 'محادثات الطلبات', sub: 'شكاوى وناجحة ملوّنة', onTap: () => _push(const ThreadsScreen())),
      InfoRow(key: const Key('more_tickets'), icon: Icons.flag_outlined, title: 'الشكاوى', sub: 'مفتوحة ومتأخرة ومغلقة', onTap: () => _push(TicketsAdminScreen(shopToken: token, onShopTicket: (c, t, team) => Navigator.of(c).push(MaterialPageRoute(builder: (_) => ShopTicketScreen(token: token, ticket: t, team: team)))))),
      InfoRow(key: const Key('more_live'), icon: Icons.my_location, title: 'فريقي الآن', sub: 'من متصل ومن في عمل، وبلاغات الضمان', onTap: () => _push(ShopLive(token: token))),
      InfoRow(key: const Key('more_messages'), icon: Icons.chat_outlined, title: 'رسائل العملاء', sub: unread > 0 ? '$unread محادثة جديدة' : '', onTap: () => _push(ShopMessages(token: token))),
      InfoRow(key: const Key('more_statement'), icon: Icons.receipt_long_outlined, title: 'كشف الحساب', onTap: () => _push(ShopStatement(token: token))),
      InfoRow(key: const Key('more_prices'), icon: Icons.sell_outlined, title: 'أسعار المحل', onTap: () => _push(ShopPrices(token: token))),
      InfoRow(key: const Key('more_poster'), icon: Icons.qr_code_2, title: 'ملصق محلك', sub: 'كل عميل يمسحه يُحسب لك', onTap: () => _push(ShopPoster(token: token))),
      InfoRow(key: const Key('more_add_workers'), icon: Icons.person_add_alt_1, title: 'أضف فنيين', sub: 'دعوة شخصية تضمّه لفريقك', onTap: _addWorkers),
      if (st?['quality'] != null) InfoRow(icon: Icons.verified_outlined, title: (q['strikes'] ?? 0) == 0 ? 'لا ملاحظات على فريقك' : 'ملاحظات على فريقك: ${q['strikes']}', sub: (q['strikes'] ?? 0) == 0 ? '' : 'يوقف المحل عند ${q['limit']}'),
      if (!viewing) ...[
        InfoRow(key: const Key('more_account'), icon: Icons.person_outline, title: 'حسابي', sub: 'صورتك، حالتك، وسجلك', onTap: () => _push(const AccountScreen())),
        if (session.isOwner) InfoRow(icon: Icons.admin_panel_settings_outlined, title: 'لوحة الإشراف الكاملة', onTap: () => session.openStaff()),
        InfoRow(icon: Icons.logout, title: 'تسجيل الخروج', onTap: () => session.logout()),
      ],
    ];
  }

  @override
  Widget build(BuildContext context) {
    final List<Widget> body;
    if (st == null) {
      body = [Padding(padding: const EdgeInsets.all(40), child: Center(child: err == null ? const CircularProgressIndicator() : Column(children: [Text(err!), TextButton(onPressed: load, child: const Text('أعد المحاولة'))])))];
    } else {
      body = switch (tab) {
        0 => [
            if (sup != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: SegmentedButton<int>(
                  segments: const [ButtonSegment(value: 0, label: Text('محلي')), ButtonSegment(value: 1, label: Text('حيّي (مشرف)'))],
                  selected: {seg},
                  showSelectedIcon: false,
                  onSelectionChanged: (v) => setState(() { seg = v.first; segTouched = true; }),
                ),
              ),
            ...(sup != null && seg == 1 ? _hood() : _today()),
          ],
        1 => _teamTab(),
        2 => _money(),
        3 => [const MessagesView(embedded: true)],
        _ => _more(),
      };
    }
    return Scaffold(
      appBar: AppBar(
        title: Text(shopName),
        leading: viewing ? const BackButton() : Padding(padding: const EdgeInsets.all(10), child: ClipRRect(borderRadius: BorderRadius.circular(8), child: Image.asset('assets/brand/logo.png'))),
        actions: viewing ? null : const [NoticesButton(), AppMenuButton()],
      ),
      body: RefreshIndicator(onRefresh: load, child: ListView(key: const Key('shop_home'), padding: const EdgeInsets.all(14), children: body)),
      bottomNavigationBar: NavigationBar(
        selectedIndex: tab,
        onDestinationSelected: (i) => setState(() { tab = i; shopTab.value = i; }),
        destinations: shopDestinations(),
      ),
    );
  }
}

/// تبويب المحل الحالي: يشاركه الشريط السفلي تحت الصفحات المفتوحة
final ValueNotifier<int> shopTab = ValueNotifier<int>(0);

List<NavigationDestination> shopDestinations() => [
          NavigationDestination(icon: Icon(Icons.home_outlined), label: tr('اليوم')),
          NavigationDestination(icon: Icon(Icons.engineering_outlined), label: tr('فريقي')),
          NavigationDestination(icon: Icon(Icons.payments_outlined), label: tr('عمولاتي')),
          NavigationDestination(icon: inboxIcon(), label: tr('الرسائل')),
          NavigationDestination(icon: Icon(Icons.menu), label: tr('المزيد')),
    ];

/// فني ينتظر: قبول بضغطة
class PendingWorkerScreen extends StatelessWidget {
  const PendingWorkerScreen({super.key, required this.token, required this.worker});
  final String token;
  final Map<String, dynamic> worker;

  Future<void> _act(BuildContext context, String a) async {
    final j = await call(context, () => Api.post('/api/partner/$token/workers/${worker['id']}/$a', {}));
    if (j != null && context.mounted) {
      toast(context, a == 'approve' ? 'صار ضمن فريقك' : 'رُفض الطلب');
      Navigator.pop(context);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('فني جديد')),
        body: ListView(padding: const EdgeInsets.all(18), children: [
          const SizedBox(height: 30),
          const Icon(Icons.person, size: 90, color: navy),
          Center(child: Text('${worker['name']} · ${worker['craft'] ?? ''}', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800))),
          Center(child: Text(ltr(worker['phone']), style: const TextStyle(color: muted))),
          const Padding(padding: EdgeInsets.all(12), child: Text('بقبوله تكون مسؤولاً عن عمله.', textAlign: TextAlign.center)),
          GuideButton('أقبله', key: const Key('approve_worker'), onPressed: () => _act(context, 'approve')),
          TextButton(key: const Key('reject_worker'), onPressed: () => _act(context, 'reject'), child: const Text('لا أعرفه')),
        ]),
      );
}

class ShopWorkerScreen extends StatelessWidget {
  const ShopWorkerScreen({super.key, required this.token, required this.worker});
  final String token;
  final Map<String, dynamic> worker;

  Future<void> _act(BuildContext context, String a, String done) async {
    final j = await call(context, () => Api.post('/api/partner/$token/workers/${worker['id']}/$a', {}));
    if (j != null && context.mounted) {
      toast(context, done);
      Navigator.pop(context);
    }
  }

  @override
  Widget build(BuildContext context) {
    final paused = worker['paused'] == true;
    return Scaffold(
      appBar: AppBar(title: Text('${worker['name']}')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        InfoRow(icon: Icons.build_outlined, title: '${worker['craft'] ?? ''}', sub: '${worker['jobs'] ?? 0} عملاً · التقييم ${worker['rating'] ?? '—'}'),
        InfoRow(icon: Icons.call, title: 'اتصل به', sub: ltr(worker['phone']), onTap: () => safeOpen(context, 'tel:+${worker['phone']}')),
        InfoRow(key: const Key('edit_worker'), icon: Icons.edit_outlined, title: 'عدّل بياناته', onTap: () async {
          final ok = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => EditWorkerScreen(token: token, worker: worker)));
          if (ok == true && context.mounted) Navigator.pop(context);
        }),
        if (worker['claimed'] != true && worker['share'] != null) GuideButton('أرسل له الدعوة بالواتساب', color: const Color(0xFF25D366), onPressed: () async { await sendInvite(context, '${worker['share']}'); if (context.mounted) await confirmDidSend(context, '${worker['name'] ?? ''}'); }),
        if (worker['claimed'] != true && worker['share'] != null && inviteVideo('${worker['share']}') != null)
          OutlinedButton.icon(key: const Key('worker_intro_vid'), onPressed: () => sendGuideVideo(context, name: '${worker['name']}', phone: '${worker['phone']}', asset: inviteVideo('${worker['share']}')!.asset), icon: const Icon(Icons.play_circle_outline), label: const Text('أرسل الفيديو التعريفي')),
        TextButton(onPressed: () => _act(context, paused ? 'resume' : 'pause', paused ? 'عاد للعمل' : 'أوقفته مؤقتاً'), child: Text(paused ? 'أعده للعمل' : 'أوقفه مؤقتاً')),
        TextButton(onPressed: () => _act(context, 'remove', 'أُزيل من فريقك'), child: const Text('أزله من فريقي', style: TextStyle(color: guideRed))),
      ]),
    );
  }
}

/// بلاغ ضمان: الحل بضغطة
class ShopTicketScreen extends StatelessWidget {
  const ShopTicketScreen({super.key, required this.token, required this.ticket, required this.team});
  final String token;
  final Map<String, dynamic> ticket;
  final List<Map<String, dynamic>> team;

  Future<void> _resolve(BuildContext context, Map<String, dynamic> body) async {
    final j = await call(context, () => Api.post('/api/partner/$token/tickets/${ticket['id']}/resolve', body));
    if (j != null && context.mounted) {
      toast(context, 'سُجّل الحل');
      Navigator.pop(context);
    }
  }

  Future<void> _replacement(BuildContext context) async {
    final id = await showDialog<String>(context: context, builder: (ctx) => SimpleDialog(title: const Text('من ترسل؟'), children: [for (final w in team) SimpleDialogOption(onPressed: () => Navigator.pop(ctx, '${w['id']}'), child: Text('${w['name']}'))]));
    if (id != null && context.mounted) await _resolve(context, {'action': 'replacement', 'workerId': id});
  }

  Future<void> _compensate(BuildContext context) async {
    final amount = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('تعويض من حصتك'),
        content: TextField(controller: amount, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: tr('المبلغ (ريال)'))),
        actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('تأكيد'))],
      ),
    );
    if (ok == true && context.mounted) await _resolve(context, {'action': 'compensate', 'amount': num.tryParse(amount.text.trim()) ?? 0});
  }

  @override
  Widget build(BuildContext context) {
    final can = ticket['canResolve'] == true;
    return Scaffold(
      appBar: AppBar(title: const Text('بلاغ')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        InfoRow(icon: Icons.flag, title: '${ticket['categoryName'] ?? ''}', sub: '${ticket['text'] ?? ''}'),
        InfoRow(icon: Icons.person_outline, title: 'العميل: ${ticket['customerName'] ?? ''}', sub: 'الفني: ${ticket['workerName'] ?? ''} · ${ticket['price'] ?? 0} ريال'),
        for (final l in maps(ticket['log'])) InfoRow(icon: Icons.history, title: '${l['text'] ?? ''}'),
        if (ticket['requestId'] != null) OutlinedButton.icon(key: const Key('shop_case'), onPressed: () => openCase(context, '${ticket['requestId']}'), icon: const Icon(Icons.folder_open_outlined), label: const Text('ملف المشكلة (كل ما جرى)')),
        if (can) ...[
          const Padding(padding: EdgeInsets.only(top: 16, bottom: 8), child: Text('كيف تحله؟', style: TextStyle(fontSize: 21, fontWeight: FontWeight.w800))),
          TaskCard(key: const Key('redo_same'), icon: Icons.build, title: 'نفس الفني يصلحه مجاناً', onTap: () => _resolve(context, {'action': 'redo_same'})),
          InfoRow(icon: Icons.group_outlined, title: 'أرسل فنياً آخر', onTap: () => _replacement(context)),
          InfoRow(icon: Icons.payments_outlined, title: 'أعوّض العميل من حصتي', onTap: () => _compensate(context)),
        ],
      ]),
    );
  }
}

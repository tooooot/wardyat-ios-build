// المؤسسة (صاحبة الإقامة): عمالي · البلاغات · حسابي
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../../main.dart' show session, navy;
import 'add_people.dart';
import 'person_card.dart';
import '../ext.dart';
import 'common.dart';
import '../notices.dart';
import '../threads_screen.dart';

/// تبويب المؤسسة وشريطها: يبقى ظاهراً في الصفحات المفتوحة فوق رئيسيتها
final estTab = ValueNotifier<int>(0);
List<NavigationDestination> estDestinations() => [
      NavigationDestination(icon: Icon(Icons.groups_outlined), label: tr('عمالي')),
      NavigationDestination(icon: Icon(Icons.flag_outlined), label: tr('البلاغات')),
      NavigationDestination(icon: Icon(Icons.person_outline), label: tr('حسابي')),
    ];

class EstHome extends StatefulWidget {
  const EstHome({super.key, this.initialTab = 0, this.embedded = false});
  final int initialTab;   // 0 عمالي، 1 البلاغات
  final bool embedded;    // داخل الغلاف الجديد: بلا شريط ولا تبويب سفلي
  @override
  State<EstHome> createState() => _EstHomeState();
}

class _EstHomeState extends State<EstHome> {
  late int tab = widget.initialTab;
  Map<String, dynamic>? st;
  String? err;
  List<Map<String, dynamic>> workerInvites = [];
  List<String> reasons = [];

  String get token => '${session.net?['est']?['token']}';

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final a = await Api.get('/api/est/$token/state');
      // دعوات عمّالها بطاقات متابعة: يُجلب وحده فلا يمنعه تعثّر غيره
      try {
        final pp = await Api.get('/api/est/$token/people');
        workerInvites = maps(pp['items']).where((x) => x['state'] != 'linked' && x['state'] != 'tasked').toList();
        reasons = ((pp['reasons'] as List?) ?? const []).cast<String>();
      } catch (_) {}
      if (mounted) setState(() => st = a);
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _act(Map<String, dynamic> w, String a) async {
    final j = await call(context, () => Api.post('/api/est/$token/workers/${w['id']}/$a', {}));
    if (j != null) await load();
  }

  Map<String, dynamic>? _workerById(Object? id) => maps(st?['workers']).where((w) => w['id'] == id).firstOrNull;

  Future<void> _notMine(Map<String, dynamic> w) async {
    final ok = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(title: Text('${w['name']}'), content: const Text('ليس من عمالك؟ يُفك ربطه بمؤسستك.'), actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('رجوع')), TextButton(key: const Key('est_not_mine_ok'), onPressed: () => Navigator.pop(ctx, true), child: const Text('ليس من عمالي'))]));
    if (ok == true) await _act(w, 'reject');
  }

  static List<List<Widget>> _pairs(List<Widget> w) => [for (var i = 0; i < w.length; i += 2) w.sublist(i, i + 2 > w.length ? w.length : i + 2)];

  List<Widget> _actions(Map<String, dynamic> w) => [
        if (w['phone'] != null) OutlinedButton.icon(onPressed: () => safeOpen(context, 'tel:+${w['phone']}'), icon: const Icon(Icons.call, size: 18), label: const Text('اتصل بالعامل')),
        if (w['shopPhone'] != null) OutlinedButton.icon(onPressed: () => safeOpen(context, 'tel:+${w['shopPhone']}'), icon: const Icon(Icons.storefront_outlined, size: 18), label: const Text('اتصل بالمحل')),
        OutlinedButton(onPressed: () => _act(w, w['paused'] == true ? 'resume' : 'pause'), child: Text(w['paused'] == true ? 'تشغيل' : 'إيقاف')),
      ];

  Future<void> _ticket(Map<String, dynamic> t) async {
    final w = _workerById(t['workerId']);
    await showModalBottomSheet<void>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('${t['category']} · ${t['worker']}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
            if ('${t['text'] ?? ''}'.isNotEmpty) Text('${t['text']}'),
            Text('${t['status']}', style: const TextStyle(color: muted)),
            const SizedBox(height: 10),
            if (w != null) Wrap(spacing: 8, runSpacing: 8, children: _actions(w)),
          ]),
        ),
      ),
    );
  }

  Future<void> _add() async {
    final shops = maps(st?['shops']);
    if (shops.isEmpty) return toast(context, 'لا محلات متاحة بعد');
    final id = await showDialog<String>(context: context, builder: (ctx) => SimpleDialog(title: const Text('تحت أي محل؟'), children: [for (final s in shops) SimpleDialogOption(onPressed: () => Navigator.pop(ctx, '${s['id']}'), child: Text('${s['name']}'))]));
    if (id == null || !mounted) return;
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => AddPeopleScreen(title: 'أضف عمالاً', extra: {'shopId': id}, listPath: '/api/est/$token/state', addPath: '/api/est/$token/invites', sentPath: (i) => '/api/est/$token/invites/$i/sent', cards: PersonCards(path: '/api/est/$token/people', role: 'worker', api: PersonApi.est(token)))));
    await load();
  }

  @override
  Widget build(BuildContext context) {
    final ws = maps(st?['workers']);
    final tk = maps(st?['tickets']);
    final openTk = tk.where((t) => t['open'] == true).toList();
    
    final List<Widget> body;
    if (st == null) {
      body = [Padding(padding: const EdgeInsets.all(40), child: Center(child: err == null ? const CircularProgressIndicator() : Text(err!)))];
    } else if (tab == 0) {
      body = [
        // مهمة واحدة: الشكوى، ثم دعوة لم تكتمل، ثم الإضافة
        if (openTk.isNotEmpty)
          TaskCard(key: const Key('est_ticket'), icon: Icons.flag, title: 'شكوى على ${openTk.first['worker']}', sub: '${openTk.first['category']}', onTap: () => _ticket(openTk.first))
        else
          TaskCard(key: const Key('est_add'), icon: Icons.person_add_alt_1, title: 'أضف عمالاً', sub: 'تختار المحل ثم ترسل الدعوة', onTap: _add),
        if (openTk.isNotEmpty || workerInvites.isNotEmpty) InfoRow(key: const Key('est_add'), icon: Icons.person_add_alt_1, title: 'أضف عمالاً', onTap: _add),
        if (workerInvites.isNotEmpty) ...[
          const Padding(padding: EdgeInsets.only(top: 6, bottom: 8), child: Text('عمال دعوتهم', key: Key('est_invites_title'), style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18))),
          for (final p in workerInvites) PersonActionCard(key: ValueKey('${p['id']}:${p['state']}:${p['stage']}'), role: 'worker', i: p, reasons: reasons, owner: false, api: PersonApi.est(token), onChanged: load),
        ],
        if (ws.isEmpty) const Padding(padding: EdgeInsets.all(30), child: Center(child: Text('لا عمال بعد'))),
        for (final w in ws)
          Card(
            key: Key('est_w_${w['id']}'),
            child: Padding(
              padding: const EdgeInsets.all(10),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('${w['name']} · ${w['craft']}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                Text('${w['shop'] ?? 'بلا محل'} · ${w['status']}', style: const TextStyle(color: muted)),
                const SizedBox(height: 6),
                for (final row in _pairs([..._actions(w), OutlinedButton(key: Key('est_not_${w['id']}'), onPressed: () => _notMine(w), child: const Text('ليس من عمالي'))]))
                  Padding(padding: const EdgeInsets.only(bottom: 6), child: Row(children: [for (var k = 0; k < row.length; k++) ...[if (k > 0) const SizedBox(width: 8), Expanded(child: row[k])]])),
              ]),
            ),
          ),
      ];
    } else if (tab == 1) {
      body = [
        InfoRow(key: const Key('est_threads'), icon: Icons.forum_outlined, title: 'محادثات طلبات عمالك', sub: 'للاطلاع: الناجحة والمشتكى عليها', onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const ThreadsScreen()))),
        if (tk.isEmpty) const Padding(padding: EdgeInsets.all(30), child: Center(child: Text('لا بلاغات'))),
        for (final t in tk) InfoRow(key: Key('est_t_${t['id']}'), icon: Icons.flag_outlined, title: '${t['category']} · ${t['worker']}', sub: '${t['status']}', onTap: () => _ticket(t)),
      ];
    } else {
      body = [
        InfoRow(icon: Icons.apartment, title: '${st?['name'] ?? ''}'),
        InfoRow(icon: Icons.logout, title: 'تسجيل الخروج', onTap: () => session.logout()),
      ];
    }
    if (widget.embedded) return ColoredBox(color: const Color(0xFFF4F1EA), child: RefreshIndicator(onRefresh: load, child: ListView(key: const Key('est_home'), padding: const EdgeInsets.all(14), children: body)));
    return Scaffold(
      appBar: AppBar(title: Text('${session.net?['est']?['name'] ?? 'مؤسستي'}'), leading: const Icon(Icons.apartment, color: Colors.white), backgroundColor: navy, actions: const [NoticesButton()]),
      body: RefreshIndicator(onRefresh: load, child: ListView(key: const Key('est_home'), padding: const EdgeInsets.all(14), children: body)),
      bottomNavigationBar: NavigationBar(
        selectedIndex: tab,
        onDestinationSelected: (i) => setState(() => tab = i),
        destinations: estDestinations(),
      ),
    );
  }
}

// «المناطق»: المدير يعرض الإشراف على أكبر محلات الحي، والمشرف يدعو محلات حيّه. كل دعوة يرسلها صاحبها بيده من واتساب.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../ext.dart';
import '../send_invite.dart';
import 'common.dart';
import 'add_supervisor.dart';
import '../staff_home.dart' show staffNavBar;
import '../../main.dart' show session;

const _status = {'new': 'لم تُرسل', 'sent': 'أُرسلت · لم يفتح', 'opened': 'فتح الرابط · لم يدخل', 'setup': 'دخل · لم يكمل', 'linked': 'مرتبط ✓'};

/// بطاقة أعلى «اليوم»: تقدّم الأحياء وأفضل حي بلا مشرف. تختفي إن تعذّر جلبها.
class AreasBanner extends StatefulWidget {
  const AreasBanner({super.key});
  @override
  State<AreasBanner> createState() => _AreasBannerState();
}

class _AreasBannerState extends State<AreasBanner> {
  Map<String, dynamic>? data;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/areas');
      if (mounted) setState(() => data = j);
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final d = data;
    if (d == null || d['total'] == null) return const SizedBox.shrink();
    final best = d['best'] == null ? null : Map<String, dynamic>.from(d['best'] as Map);
    void open(Widget w) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => w)).then((_) => load());
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (best != null) TaskCard(key: const Key('areas_best'), icon: Icons.map_outlined, title: 'عيّن مشرف ${best['name']}', sub: 'اختر من أكبر محلاته وأرسل الدعوة', onTap: () => open(AreaScreen(id: '${best['id']}'))),
      InfoRow(key: const Key('areas_all'), icon: Icons.dashboard_outlined, title: 'لوحة الإدارة', sub: 'أحياء مقفلة ${d['closed'] ?? 0} من ${d['total']} · المشرفون وكل المناطق', onTap: () => open(const AreasScreen())),
      const SizedBox(height: 10),
    ]);
  }
}

class AreasScreen extends StatefulWidget {
  const AreasScreen({super.key});
  @override
  State<AreasScreen> createState() => _AreasState();
}

class _AreasState extends State<AreasScreen> {
  Map<String, dynamic>? data;
  String? err;
  int _t = 0;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/areas');
      if (mounted) setState(() { data = j; err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final d = data;
    return Scaffold(
      appBar: AppBar(title: const Text('المناطق')),
      bottomNavigationBar: staffNavBar(context),
      body: d == null
          ? Center(child: err == null ? const CircularProgressIndicator() : Text(err!))
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(key: const Key('areas_list'), padding: const EdgeInsets.all(14), children: [
                Progress(title: 'أحياء مقفلة', done: (d['closed'] ?? 0) as int, total: d['total'] as int, hint: 'المقفل: له مشرف، وفيه محل بفني اتصل. لها مشرف: ${d['covered']}'),
                if (session.isOwner) InfoRow(key: const Key('areas_add_self'), icon: Icons.person_add_alt_1, title: 'أضيف مشرفاً بنفسي', sub: 'باسمه وجواله، وتختار حيّه', onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const AddSupervisorScreen()))),
                for (final r in [...maps(d['items'])]..sort((a, b) => ((a['supervisor'] == null ? 0 : 1) - (b['supervisor'] == null ? 0 : 1)) != 0 ? ((a['supervisor'] == null ? 0 : 1) - (b['supervisor'] == null ? 0 : 1)) : ((b['reachable'] ?? 0) as num).compareTo((a['reachable'] ?? 0) as num)))
                  InfoRow(
                    key: Key('area_${r['id']}'),
                    icon: r['closed'] == true ? Icons.check_circle : r['supervisor'] != null ? Icons.badge_outlined : Icons.location_on_outlined,
                    title: '${r['name']}',
                    sub: r['supervisor'] != null
                        ? '${r['closed'] == true ? 'مقفل ✓' : 'لم يُقفل'} · المشرف: ${r['supervisor']}'
                        : (r['invited'] as num) > 0
                            ? 'دعوة تنتظر القبول'
                            : (r['reachable'] as num) > 0 ? '${shopsAr(r['reachable'] as num)} بجوال · بلا مشرف' : 'لا محلات محفوظة بجوال',
                    trailing: r['supervisor'] == null && (r['invited'] as num) == 0 && (r['reachable'] as num) > 0
                        ? FilledButton(key: Key('area_assign_${r['id']}'), style: FilledButton.styleFrom(minimumSize: const Size(64, 40), padding: const EdgeInsets.symmetric(horizontal: 14), backgroundColor: const Color(0xFFFFD13C), foregroundColor: const Color(0xFF1A2033)), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => AreaScreen(id: '${r['id']}'))).then((_) => load()), child: const Text('عيّن', style: TextStyle(fontWeight: FontWeight.w900)))
                        : null,
                    onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => AreaScreen(id: '${r['id']}'))).then((_) => load()),
                  ),
              ]),
            ),
    );
  }
}

/// مرشحو الحي: الأكبر أولاً، والمطلوب الآن أول من لم يُراسل
class AreaScreen extends StatefulWidget {
  const AreaScreen({super.key, required this.id, this.embedded = false});
  final String id;
  /// داخل تبويب «الحملة»: بلا شريط علوي ولا سفلي
  final bool embedded;
  @override
  State<AreaScreen> createState() => _AreaState();
}

class _AreaState extends State<AreaScreen> {
  Map<String, dynamic>? data;
  String? err;
  int _t = 0;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/areas/${widget.id}');
      if (mounted) setState(() { data = j; err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _send(Map<String, dynamic> s) async {
    var inv = s['invite'] == null ? null : Map<String, dynamic>.from(s['invite'] as Map);
    if (inv == null) {
      final j = await call(context, () => Api.post('/api/admin/areas/${widget.id}/invite', {'shopId': s['shopId']}));
      if (j == null || !mounted) return;
      inv = Map<String, dynamic>.from(j['invite'] as Map);
    }
    await sendInvite(context, '${inv['wa']}');
    if (!mounted || !await confirmDidSend(context, '${inv['name'] ?? ''}')) return;
    await call(context, () => Api.post('/api/admin/invites/${inv!['id']}/sent', {}));
    if (mounted) await load();
  }

  Widget _row(Map<String, dynamic> s, bool next) {
    final inv = s['invite'] == null ? null : Map<String, dynamic>.from(s['invite'] as Map);
    final linked = s['partner'] == true || inv?['status'] == 'linked';
    final facts = [
      if ('${s['craft']}'.isNotEmpty) '${s['craft']}',
      if (s['rating'] != null) '★ ${s['rating']}',
      if ((s['reviews'] as num) > 0) '${s['reviews']} تقييماً',
    ].join(' · ');
    final stage = s['byOther'] != null ? 'دعاه ${s['byOther']} من قبل: لا تراسله' : s['byOwner'] == true ? 'راسله المالك من قبل: لا تراسله' : s['lost'] == true ? 'لم يرد خلال 48 ساعة، حلّ محلّه بديل' : linked ? 'مرتبط ✓' : inv == null ? (s['phone'] == null ? 'لا جوال محفوظ' : 'لم يُراسل') : (_status[inv['status']] ?? '');
    return Card(
      key: Key('cand_${s['shopId']}'),
      color: next ? taskFill : null,
      margin: const EdgeInsets.symmetric(vertical: 4),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text('${s['name']}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
            if (next) const GuideDot(),
          ]),
          if (facts.isNotEmpty) Text(facts, style: const TextStyle(color: muted)),
          Text(stage, style: const TextStyle(color: Color(0xFF8A4B00), fontWeight: FontWeight.w700)),
          Wrap(alignment: WrapAlignment.end, spacing: 8, children: [
            if (s['mapUrl'] != null) TextButton(onPressed: () => safeOpen(context, '${s['mapUrl']}'), child: const Text('الخريطة')),
            if (s['phone'] != null && !linked && s['byOwner'] != true && s['byOther'] == null)
              FilledButton(
                key: Key('invite_${s['shopId']}'),
                style: FilledButton.styleFrom(backgroundColor: const Color(0xFF25D366), foregroundColor: Colors.white, minimumSize: const Size(96, 48)),
                onPressed: () => _send(s),
                child: Text(inv?['status'] == 'sent' || inv?['status'] == 'opened' ? 'ذكّره' : 'واتساب'),
              ),
          ]),
        ]),
      ),
    );
  }

  bool _sentOf(Map<String, dynamic> s) { final i = s['invite']; return i is Map && i['status'] != 'new'; }

  /// حملة المشرف: قائمة لكل مهنة، وبطاقة واحدة للمحل التالي (رسالة ثم فيديو) وزر واحد
  Widget _campaign(List<Map<String, dynamic>> groups) {
    if (_t >= groups.length) _t = 0;
    final g = groups[_t];
    List<Map<String, dynamic>> live(Map<String, dynamic> x) => maps(x['items']).where((s) => s['lost'] != true && s['byOwner'] != true && s['byOther'] == null).toList();
    bool isDone(Map<String, dynamic> s) => s['partner'] == true || _sentOf(s);
    List<Map<String, dynamic>> todo(Map<String, dynamic> x) => live(x).where((s) => s['phone'] != null && !isDone(s)).toList();
    final mine = live(g);
    final doneN = mine.where(isDone).length;
    final td = todo(g);
    final nextIdx = [for (var k = 1; k <= groups.length; k++) (_t + k) % groups.length].where((k) => todo(groups[k]).isNotEmpty).firstOrNull;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
        for (var k = 0; k < groups.length; k++)
          Padding(
            padding: const EdgeInsetsDirectional.only(end: 6),
            child: ChoiceChip(
              key: Key('camp_tab_${groups[k]['craft']}'),
              showCheckmark: false,
              selected: k == _t,
              label: Text('${groups[k]['name']} ${live(groups[k]).where(isDone).length}/${live(groups[k]).length}'),
              onSelected: (_) => setState(() => _t = k),
            ),
          ),
      ])),
      const SizedBox(height: 8),
      LinearProgressIndicator(value: mine.isEmpty ? 0 : doneN / mine.length, minHeight: 8),
      const SizedBox(height: 10),
      Card(
        key: const Key('camp_card'),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('قائمة ${g['name']} · $doneN من ${mine.length}', style: const TextStyle(fontWeight: FontWeight.w800)),
            const SizedBox(height: 8),
            if (td.isEmpty) ...[
              Text(mine.isEmpty ? 'لا محلات جاهزة لهذه المهنة الآن.' : 'انتهت قائمة ${g['name']} ✓', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              if (nextIdx != null)
                Padding(
                  padding: const EdgeInsets.only(top: 10),
                  child: FilledButton(key: const Key('camp_next_trade'), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54)), onPressed: () => setState(() => _t = nextIdx), child: Text('ابدأ قائمة ${groups[nextIdx]['name']}')),
                ),
            ] else ...[
              Text('${td.first['name']}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900)),
              Text([if (td.first['rating'] != null) '★ ${td.first['rating']}', '${td.first['km']} كم'].join(' · '), style: const TextStyle(color: muted)),
              const SizedBox(height: 10),
              const Text('١) الرسالة تُفتح في محادثته مباشرة. ٢) ثم الفيديو: يصير أول محادثة في واتساب.', style: TextStyle(color: muted)),
              const SizedBox(height: 10),
              FilledButton(
                key: const Key('camp_go'),
                style: FilledButton.styleFrom(backgroundColor: const Color(0xFF25D366), foregroundColor: Colors.white, minimumSize: const Size.fromHeight(60)),
                onPressed: () => _send(td.first),
                child: const Text('أرسل الرسالة والفيديو', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              ),
            ],
          ]),
        ),
      ),
      for (final s in maps(g['items']).where((s) => s['byOther'] != null || s['byOwner'] == true))
        Padding(padding: const EdgeInsets.only(top: 4), child: Text('${s['name']}: ${s['byOther'] != null ? 'دعاه ${s['byOther']}' : 'راسله المالك'}', style: const TextStyle(color: muted, fontSize: 13))),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final d = data;
    final groups = maps(d?['groups']).where((g) => maps(g['items']).isNotEmpty || (g['short'] as num? ?? 0) > 0).toList();
    final list = groups.isNotEmpty ? [for (final g in groups) ...maps(g['items'])] : maps(d?['items']);
    final next = list.where((s) => s['lost'] != true && s['byOwner'] != true).where((s) => s['phone'] != null && s['invite'] == null && s['partner'] != true).firstOrNull;
    final sup = d?['type'] == 'supervisor';
    final content = d == null
          ? Center(child: err == null ? const CircularProgressIndicator() : Text(err!))
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(key: const Key('area_screen'), padding: const EdgeInsets.all(14), children: [
                Text(sup ? 'أكبر المحلات أولاً. اختر واحداً مشرفاً.' : 'محلات حيّك، الأكبر أولاً.', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                if (d['supervisor'] != null) Text('للحي مشرف: ${d['supervisor']}', style: const TextStyle(color: muted)),
                const SizedBox(height: 6),
                if (session.isOwner) OutlinedButton.icon(key: const Key('area_add_self'), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => AddSupervisorScreen(district: {'id': widget.id, 'name': d['district']['name'], 'reachable': list.where((s) => s['phone'] != null).length}))).then((_) => load()), icon: const Icon(Icons.person_add_alt_1), label: const Text('أضيف مشرفاً باسمه وجواله')),
                const SizedBox(height: 6),
                if (list.isEmpty) const Padding(padding: EdgeInsets.all(30), child: Center(child: Text('لا محلات محفوظة في هذا الحي. أضف محلاً من جهات اتصالك.', textAlign: TextAlign.center))),
                if (!sup && groups.isNotEmpty) _campaign(groups) else ...[
                if (groups.isEmpty) for (final s in list) _row(s, identical(s, next)),
                  for (final g in groups) ...[
                    Padding(
                      key: Key('group_${g['craft']}'),
                      padding: const EdgeInsets.only(top: 14, bottom: 4),
                      child: Text('${g['name']} · ${maps(g['items']).where((s) => s['lost'] != true && s['partner'] != true).length} للمراسلة${(g['joined'] as num) > 0 ? ' · انضم ${g['joined']}' : ''}${(g['reserve'] as num) > 0 ? ' · بدلاء ${g['reserve']}' : ''}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                    ),
                    if ((g['short'] as num) > 0) Text('ينقص ${g['short']} محلات: لا يوجد في الحي أكثر من هذا العدد.', style: const TextStyle(color: muted)),
                    for (final s in maps(g['items'])) _row(s, identical(s, next)),
                  ],
                ],
              ]),
            );
    if (widget.embedded) return content;
    return Scaffold(
      appBar: AppBar(title: Text(d == null ? 'الحي' : '${d['district']['name']}')),
      bottomNavigationBar: staffNavBar(context),
      body: content,
    );
  }
}

/// تبويب «الحملة» للمشرف: قوائم حيّه بمهنها، تُفتح مباشرة بلا بطاقة سكرتير
class CampTab extends StatefulWidget {
  const CampTab({super.key, this.owner = false});
  final bool owner;
  @override
  State<CampTab> createState() => _CampTabState();
}

class _CampTabState extends State<CampTab> {
  List<Map<String, dynamic>>? rows;
  String? err;

  @override
  void initState() {
    super.initState();
    () async {
      try {
        final j = await Api.get('/api/admin/areas');
        if (mounted) setState(() => rows = maps(j['items']));
      } on ApiError catch (e) {
        if (mounted) setState(() => err = e.message);
      }
    }();
  }

  @override
  Widget build(BuildContext context) {
    final r = rows;
    if (r == null) return Center(child: err == null ? const CircularProgressIndicator() : Text(err!));
    if (r.isEmpty) return const Center(child: Padding(padding: EdgeInsets.all(30), child: Text('لم يُسند إليك حي بعد.', textAlign: TextAlign.center)));
    final pick = r.firstWhere((x) => x['launch'] == true, orElse: () => r.first);
    final area = AreaScreen(key: ValueKey('camp${pick['id']}'), id: '${pick['id']}', embedded: true);
    if (!widget.owner) return area;
    return Column(children: [
      Padding(padding: const EdgeInsets.fromLTRB(12, 8, 12, 0), child: Row(children: [
        Expanded(child: Text('حملة حي ${pick['name']}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
        OutlinedButton(key: const Key('camp_all_areas'), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const AreasScreen())), child: const Text('كل الأحياء')),
      ])),
      Expanded(child: area),
    ]);
  }
}

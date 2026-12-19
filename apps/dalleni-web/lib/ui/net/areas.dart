// «المناطق»: المدير يعرض الإشراف على أكبر محلات الحي، والمشرف يدعو محلات حيّه. كل دعوة يرسلها صاحبها بيده من واتساب.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../ext.dart';
import '../send_invite.dart';
import '../env_stub.dart' if (dart.library.js_interop) '../env_web.dart' show inCapacitor;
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
  int _cur = -1;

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

  /// video=false: رسالة الدعوة ثم عرض التالي (الفيديو). video=true: يرسل الفيديو نفسه ملفاً (أندرويد) أو رابطه، ويسجّله «فيديو» لا «رسالة»
  Future<void> _send(Map<String, dynamic> s, {bool video = false}) async {
    var inv = s['invite'] == null ? null : Map<String, dynamic>.from(s['invite'] as Map);
    if (inv == null) {
      final j = await call(context, () => Api.post('/api/admin/areas/${widget.id}/invite', {'shopId': s['shopId']}));
      if (j == null || !mounted) return;
      inv = Map<String, dynamic>.from(j['invite'] as Map);
    }
    final name = '${inv['name'] ?? ''}';
    if (video) {
      final v = inviteVideo('${inv['wa']}');
      if (v == null) { await sendInvite(context, '${inv['wa']}'); return; }
      final ok = await sendGuideVideo(context, name: name, phone: v.phone, asset: v.asset, fallbackUrl: '${inv['wa']}');
      if (!ok || !mounted) return;
      await call(context, () => Api.post('/api/admin/invites/${inv!['id']}/sent', {'kind': 'video'}));
      if (mounted) await load();
      return;
    }
    await sendInvite(context, '${inv['wa']}');
    if (!mounted || !await confirmDidSend(context, name)) return;
    final res = await call(context, () => Api.post('/api/admin/invites/${inv!['id']}/sent', {}));
    if (mounted) await load();
    // داخل التطبيق تظهر ورقة الخطوات بعد الرسالة، فلا يُسأل مرتين
    if (mounted && !inCapacitor) await offerNextStage(context, res, name, '/api/admin/invites/${inv['id']}/sent');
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

  /// حالة المحل في الرحلة: 0 لم يُراسَل، 1 وصلته الرسالة، 2 وصله الفيديو، 3 سجّل
  int _st(Map<String, dynamic> s) {
    if (s['partner'] == true) return 3;
    final i = s['invite'];
    if (i is! Map) return 0;
    if (i['status'] == 'linked') return 3;
    final n = ((i['stg'] is Map ? i['stg']['n'] : null) as num?)?.toInt() ?? 1;
    return n >= 5 ? 3 : n >= 3 ? 2 : n == 2 ? 1 : 0;
  }

  static const _ink = Color(0xFF1A2033), _ink2 = Color(0xFF262E47), _cream = Color(0xFFF4F1EA);
  static const _dot = [Color(0xFFCFCABD), Color(0xFFE8A600), Color(0xFF8A5CF6), Color(0xFF1F7A4D)];

  /// حملة الحي بتصميم النموذج المعتمد: رأس داكن بشريط تقدّم، تبويبات المهن، دوائر الرحلة، بطاقة واحدة وزر واحد
  Widget _campaign(List<Map<String, dynamic>> groups) {
    if (_t >= groups.length) _t = 0;
    final g = groups[_t];
    List<Map<String, dynamic>> live(Map<String, dynamic> x) => maps(x['items']).where((s) => s['lost'] != true && s['byOwner'] != true && s['byOther'] == null).toList();
    final mine = live(g);
    final doneN = mine.where((s) => _st(s) >= 2).length;
    bool fin(Map<String, dynamic> x) { final l = live(x); return l.isNotEmpty && l.every((s) => _st(s) >= 2); }
    final first0 = mine.indexWhere((s) => s['phone'] != null && _st(s) == 0);
    if (_cur >= mine.length || _cur < 0) _cur = first0 >= 0 ? first0 : 0;
    final cur = mine.isEmpty ? null : mine[_cur];
    final nextIdx = [for (var k = 1; k <= groups.length; k++) (_t + k) % groups.length].where((k) => live(groups[k]).isNotEmpty && !fin(groups[k])).firstOrNull;
    final allN = groups.fold<int>(0, (a, x) => a + live(x).length), allDone = groups.fold<int>(0, (a, x) => a + live(x).where((s) => _st(s) >= 2).length);
    Widget nextBtn() => nextIdx == null
        ? Container(margin: const EdgeInsets.only(top: 10), padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFEFE9FF), borderRadius: BorderRadius.circular(12)), child: const Text('كل القوائم الجاهزة انتهت. ننتظر سحب محلات جديدة.'))
        : Padding(padding: const EdgeInsets.only(top: 10), child: FilledButton(key: const Key('camp_next_trade'), style: FilledButton.styleFrom(backgroundColor: _ink, minimumSize: const Size.fromHeight(56)), onPressed: () => setState(() { _t = nextIdx; _cur = -1; }), child: Text('ابدأ قائمة ${groups[nextIdx]['name']} ←', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800))));
    final steps = ['الرسالة', 'الفيديو', 'ينتظر تسجيله'];
    final st = cur == null ? 0 : _st(cur);
    return Container(
      decoration: BoxDecoration(color: _cream, borderRadius: BorderRadius.circular(20)),
      clipBehavior: Clip.antiAlias,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Container(
          color: _ink,
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('قائمة ${g['name']} · $doneN من ${mine.length} أُرسل له', style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w800)),
            Text('كل المهن: $allDone من $allN', style: const TextStyle(color: Color(0xFFB9C0D4), fontSize: 12)),
            const SizedBox(height: 8),
            ClipRRect(borderRadius: BorderRadius.circular(6), child: LinearProgressIndicator(value: allN == 0 ? 0 : allDone / allN, minHeight: 10, backgroundColor: const Color(0xFF5B6478), color: const Color(0xFF25D366))),
          ]),
        ),
        Container(
          color: _ink2,
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
          child: SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
            for (var k = 0; k < groups.length; k++)
              Padding(
                padding: const EdgeInsetsDirectional.only(end: 6),
                child: InkWell(
                  key: Key('camp_tab_${groups[k]['craft']}'),
                  borderRadius: BorderRadius.circular(12),
                  onTap: () => setState(() { _t = k; _cur = -1; }),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                    decoration: BoxDecoration(color: k == _t ? Colors.white : fin(groups[k]) ? const Color(0xFF1F7A4D) : const Color(0xFF3A4466), borderRadius: BorderRadius.circular(12)),
                    child: Text('${groups[k]['name']} ${live(groups[k]).where((s) => _st(s) >= 2).length}/${live(groups[k]).length}', style: TextStyle(color: k == _t ? _ink : Colors.white, fontSize: 13, fontWeight: k == _t ? FontWeight.w800 : FontWeight.w500)),
                  ),
                ),
              ),
          ])),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
          child: Wrap(spacing: 10, runSpacing: 4, children: [
            for (final e in const [(0, 'لم يُراسل'), (1, 'وصلته الرسالة'), (2, 'وصله الفيديو'), (3, 'سجّل')])
              Row(mainAxisSize: MainAxisSize.min, children: [Container(width: 12, height: 12, decoration: BoxDecoration(color: _dot[e.$1], shape: BoxShape.circle)), const SizedBox(width: 4), Text(e.$2, style: const TextStyle(fontSize: 12))]),
          ]),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 4),
          child: Wrap(spacing: 6, runSpacing: 6, children: [
            for (var i = 0; i < mine.length; i++)
              GestureDetector(
                key: Key('camp_dot_$i'),
                onTap: () => setState(() => _cur = i),
                child: Container(
                  width: 30, height: 30, alignment: Alignment.center,
                  decoration: BoxDecoration(color: _dot[_st(mine[i])], shape: BoxShape.circle, border: Border.all(color: i == _cur ? _ink : Colors.transparent, width: 3)),
                  child: Text('${i + 1}', style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700)),
                ),
              ),
          ]),
        ),
        Container(
          key: const Key('camp_card'),
          margin: const EdgeInsets.fromLTRB(16, 8, 16, 8),
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), boxShadow: const [BoxShadow(color: Color(0x22000000), blurRadius: 8, offset: Offset(0, 2))]),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4), decoration: BoxDecoration(color: _ink, borderRadius: BorderRadius.circular(10)), child: Text('${g['name']}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700))),
            if (cur == null) ...[
              const SizedBox(height: 12),
              const Text('لا محلات جاهزة لهذه المهنة الآن: ننتظر سحب محلات جديدة من الخرائط.'),
              nextBtn(),
            ] else if (fin(g) && st >= 2) ...[
              const SizedBox(height: 12),
              Container(padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFDFF3E6), borderRadius: BorderRadius.circular(12)), child: Text('انتهت قائمة ${g['name']} ✓ أُرسل لـ ${mine.length} محلات.', style: const TextStyle(fontWeight: FontWeight.w800))),
              nextBtn(),
            ] else ...[
              Padding(padding: const EdgeInsets.only(top: 8, bottom: 4), child: Text('${cur['name']}', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800))),
              Text([if (cur['rating'] != null) '★ ${cur['rating']}', '${cur['km']} كم'].join(' · '), style: const TextStyle(color: muted)),
              const SizedBox(height: 10),
              Row(children: [
                for (var k = 0; k < 3; k++)
                  Expanded(child: Container(
                    margin: const EdgeInsets.symmetric(horizontal: 3), padding: const EdgeInsets.symmetric(vertical: 8), alignment: Alignment.center,
                    decoration: BoxDecoration(color: k < st ? const Color(0xFFCFE9D9) : k == st ? _ink : const Color(0xFFEEEEEE), borderRadius: BorderRadius.circular(10)),
                    child: Text('${k + 1}. ${steps[k]}', style: TextStyle(fontSize: 12, color: k == st ? Colors.white : null, fontWeight: k == st ? FontWeight.w700 : null)),
                  )),
              ]),
              if (st == 1) Container(margin: const EdgeInsets.only(top: 10), padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFE3EDFF), borderRadius: BorderRadius.circular(12)), child: const Text('المحل صار أول محادثة في واتساب: اختره من أعلى القائمة وأرسل الفيديو بلا بحث.')),
              if (st >= 2) Container(margin: const EdgeInsets.only(top: 10), padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFEFE9FF), borderRadius: BorderRadius.circular(12)), child: Text(st == 3 ? 'سجّل المحل وانضم ✓' : 'انتهيت من هذا المحل. ينتظر أن يسجّل بالرابط.'))
              else if (cur['phone'] == null) const Padding(padding: EdgeInsets.only(top: 10), child: Text('لا جوال لهذا المحل.', style: TextStyle(color: muted)))
              else ...[
                const SizedBox(height: 10),
                FilledButton(
                  key: const Key('camp_go'),
                  style: FilledButton.styleFrom(backgroundColor: const Color(0xFF25D366), foregroundColor: Colors.white, minimumSize: const Size.fromHeight(62), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
                  onPressed: () => _send(cur, video: st == 1),
                  child: Text(st == 1 ? 'أكمل: الفيديو' : 'أرسل الرسالة والفيديو', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
                ),
              ],
            ],
          ]),
        ),
        for (final s in maps(g['items']).where((s) => s['byOther'] != null || s['byOwner'] == true))
          Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 6), child: Text('${s['name']}: ${s['byOther'] != null ? 'دعاه ${s['byOther']}' : 'راسله المالك'}', style: const TextStyle(color: muted, fontSize: 12))),
      ]),
    );
  }

  /// طلبات تنتظر فنياً في هذا الحي (كانت في «غرفة التوسع»): العميل ينتظر، فاختر المحل أو وسّع البحث
  Widget _waiting(List<Map<String, dynamic>> w) {
    String ago(num t) { final h = (DateTime.now().millisecondsSinceEpoch - t) / 3.6e6; return h < 1 ? 'منذ دقائق' : h < 48 ? 'منذ ${h.round()} ساعة' : 'منذ ${(h / 24).round()} يوماً'; }
    final keys = {for (final r in w) if (r['widenKey'] != null) '${r['widenKey']}'};
    return Container(
      key: const Key('area_waiting'),
      margin: const EdgeInsets.only(bottom: 10), padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: const Color(0xFFFFF3CD), borderRadius: BorderRadius.circular(14), border: Border.all(color: const Color(0xFFE8A600))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text('⏳ ${w.length} طلب ينتظر فنياً في هذا الحي', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
        for (final r in w) Text('${r['craftName']}${'${r['desc']}'.isEmpty ? '' : ' · ${r['desc']}'} · ${ago(r['createdAt'] as num)}', style: const TextStyle(color: muted)),
        const SizedBox(height: 4),
        const Text('كلما انضم محل بفني اتصل، يصله الطلب. ابدأ بالمحل الأول في القائمة أدناه.', style: TextStyle(fontSize: 13)),
        if (session.isOwner && keys.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: OutlinedButton.icon(
          key: const Key('area_widen'),
          onPressed: () async {
            final ok = await showDialog<bool>(context: context, builder: (c) => AlertDialog(title: const Text('توسيع البحث؟'), content: const Text('يسحب محلات جديدة من الخرائط حول موقع الطلب (يُحتسب من سقف الخرائط).'), actions: [TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('لا')), FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text('نعم، وسّع'))]));
            if (ok != true || !mounted) return;
            for (final k in keys) { await call(context, () => Api.post('/api/admin/expansion/widen', {'key': k})); }
            if (mounted) await load();
          },
          icon: const Icon(Icons.travel_explore, size: 18), label: const Text('وسّع البحث'))),
      ]),
    );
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
                if (maps(d['waiting']).isNotEmpty) _waiting(maps(d['waiting'])),
                Text(sup ? 'أكبر المحلات أولاً. اختر واحداً مشرفاً.' : 'محلات حيّك، الأكبر أولاً.', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                if (d['supervisor'] != null) Text('للحي مشرف: ${d['supervisor']}', style: const TextStyle(color: muted)),
                const SizedBox(height: 6),
                if (session.isOwner) OutlinedButton.icon(key: const Key('area_add_self'), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => AddSupervisorScreen(district: {'id': widget.id, 'name': d['district']['name'], 'reachable': list.where((s) => s['phone'] != null).length}))).then((_) => load()), icon: const Icon(Icons.person_add_alt_1), label: const Text('أضيف مشرفاً باسمه وجواله')),
                const SizedBox(height: 6),
                if (list.isEmpty) const Padding(padding: EdgeInsets.all(30), child: Center(child: Text('لا محلات محفوظة في هذا الحي. أضف محلاً من جهات اتصالك.', textAlign: TextAlign.center))),
                if (groups.isNotEmpty) _campaign(groups) else ...[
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

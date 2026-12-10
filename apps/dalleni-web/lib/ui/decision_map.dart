import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'case_screen.dart' show openCase;

/// خريطة القرارات (أمر المالك 2026-12-10): دليل كل دور إلى القرار الصائب في الحالات الصعبة، لطلبات مكتملة خضراء.
/// المحتوى من الخادم (lib/decisionmap.js) مأخوذ من الكود؛ مرشِّح الدور يُظهر لكل دور خطواته وقراره.
class DecisionMapScreen extends StatefulWidget {
  const DecisionMapScreen({super.key});
  @override
  State<DecisionMapScreen> createState() => _DecisionMapScreenState();
}

class _DecisionMapScreenState extends State<DecisionMapScreen> {
  Map<String, dynamic>? _d;
  String? _err;
  String _role = 'all';
  String _view = 'cases';   // أحوال الناس أولاً، ومراحل الطلب ثانياً
  static const navy = Color(0xFF1F3A7A);
  static const tone = {'ok': Color(0xFF12805C), 'warn': Color(0xFFB7791F), 'bad': Color(0xFFC5392B)};
  static const roleColor = {'c': Color(0xFF12805C), 't': Color(0xFF8A5A00), 's': Color(0xFF5B3CC4), 'a': Color(0xFF00695C), 'm': Color(0xFFC5392B), 'sys': Color(0xFF555555)};

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final j = await Api.get('/api/admin/decision-map');
      if (mounted) setState(() { _d = j; _err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => _err = e.message);
    }
  }

  Widget _chip(String r) => Container(
        margin: const EdgeInsetsDirectional.only(end: 4),
        padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1),
        decoration: BoxDecoration(color: (roleColor[r] ?? navy).withValues(alpha: .12), borderRadius: BorderRadius.circular(99)),
        child: Text('${(_d!['who'] as Map)[r] ?? r}', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: roleColor[r] ?? navy)),
      );

  /// موقف واقعي: ما يفعله التطبيق اليوم، والثغرة وما يحتاج قرارك، والقرار الصائب لكل دور
  Widget _case(Map<String, dynamic> x) {
    final best = ((x['best'] ?? {}) as Map).cast<String, dynamic>();
    final mine = _role == 'all' ? best.entries.toList() : best.entries.where((e) => e.key == _role).toList();
    final gap = x['gap'] != null && x['fixed'] == null;
    Widget box(Color c, IconData i, String t, {Key? key}) => Container(key: key, margin: const EdgeInsets.only(top: 6), padding: const EdgeInsets.all(8), decoration: BoxDecoration(color: c.withValues(alpha: .08), borderRadius: BorderRadius.circular(8), border: Border.all(color: c.withValues(alpha: .5))),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Icon(i, size: 18, color: c), const SizedBox(width: 6), Expanded(child: Text(t, style: TextStyle(fontSize: 13.5, height: 1.45, color: c == navy ? const Color(0xFF1A2033) : c, fontWeight: c == navy ? FontWeight.w500 : FontWeight.w700)))]));
    return Card(
      key: Key('dm_case_${x['id']}'),
      margin: const EdgeInsets.only(bottom: 10),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: BorderSide(color: gap ? tone['bad']! : Colors.transparent, width: gap ? 1.5 : 0)),
      child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [_chip('${x['who']}'), const SizedBox(width: 4), Expanded(child: Text('${x['title']}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15)))]),
        if (x['seen'] != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text('حدث فعلاً: ${x['seen']}', style: const TextStyle(fontSize: 12.5, color: Color(0xFF454E66), fontStyle: FontStyle.italic))),
        box(navy, Icons.phone_android, 'التطبيق اليوم: ${x['today']}'),
        if (x['fixed'] != null) box(tone['ok']!, Icons.check_circle, '${x['fixed']}', key: Key('dm_fixed_${x['id']}')),
        if (gap) box(tone['bad']!, Icons.warning_amber, 'ثغرة: ${x['gap']}', key: Key('dm_gap_${x['id']}')),
        if (gap && x['decide'] != null) box(tone['warn']!, Icons.help_outline, 'يحتاج قرارك: ${x['decide']}'),
        if (mine.isNotEmpty) Container(margin: const EdgeInsets.only(top: 6), padding: const EdgeInsets.all(8), decoration: BoxDecoration(color: const Color(0xFFE8F5EE), borderRadius: BorderRadius.circular(8)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('القرار الصائب', style: TextStyle(fontWeight: FontWeight.w900, color: Color(0xFF12805C))),
              for (final e in mine) Padding(padding: const EdgeInsets.only(top: 4), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [_chip(e.key), Expanded(child: Text('${e.value}', style: const TextStyle(fontSize: 13.5, height: 1.45)))])),
            ])),
      ])),
    );
  }

  /// مراجعة طلب حقيقي: ما حدث والنقد، وزر يفتح الطلب، وزر يذهب للحالة وحلّها
  Widget _review(Map<String, dynamic> x, List<Map<String, dynamic>> cases) {
    final c = {'red': tone['bad']!, 'amber': tone['warn']!, 'green': tone['ok']!}['${x['level']}'] ?? Colors.grey;
    final fix = cases.where((k) => k['id'] == x['fix']).toList();
    return Card(
      key: Key('dm_rev_${x['id']}'),
      margin: const EdgeInsets.only(bottom: 10),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: BorderSide(color: c, width: 1.5)),
      child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [Icon(Icons.circle, size: 12, color: c), const SizedBox(width: 6), Expanded(child: Text('#${x['id']} · ${x['who']}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14.5)))]),
        Padding(padding: const EdgeInsets.only(top: 6), child: Text('${x['what']}', style: const TextStyle(fontSize: 13.5, height: 1.45))),
        Padding(padding: const EdgeInsets.only(top: 6), child: Text('النقد: ${x['critique']}', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: c))),
        if (fix.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text('الحل: ${fix.first['decide'] ?? fix.first['fixed'] ?? ''}', style: const TextStyle(fontSize: 13.5, height: 1.45))),
        const SizedBox(height: 8),
        Wrap(spacing: 8, runSpacing: 6, children: [
          FilledButton.tonalIcon(key: Key('dm_open_${x['id']}'), onPressed: () => openCase(context, '${x['id']}'), icon: const Icon(Icons.open_in_new, size: 18), label: const Text('افتح الطلب')),
          if (fix.isNotEmpty) OutlinedButton.icon(key: Key('dm_tofix_${x['id']}'), onPressed: () => setState(() { _view = 'cases'; _role = 'all'; }), icon: const Icon(Icons.rule, size: 18), label: const Text('الحالة في الخريطة')),
        ]),
      ])),
    );
  }

  Widget _step(Map<String, dynamic> s) {
    final ways = ((s['ways'] ?? []) as List).cast<Map<String, dynamic>>();
    final best = ((s['best'] ?? {}) as Map).cast<String, dynamic>();
    final mine = _role == 'all' ? best.entries.toList() : best.entries.where((e) => e.key == _role).toList();
    final n = (s['now'] as num?) ?? 0;
    return Card(
      key: Key('dm_step_${s['id']}'),
      margin: const EdgeInsets.only(bottom: 10),
      clipBehavior: Clip.antiAlias,
      child: ExpansionTile(
        key: Key('dm_exp_${s['id']}_$_role'),   // يُفتح من جديد عند اختيار دور
        initiallyExpanded: _role != 'all',
        tilePadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 2),
        leading: CircleAvatar(backgroundColor: navy, child: Text('${s['n']}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900))),
        title: Text('${s['title']}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15.5)),
        subtitle: Padding(padding: const EdgeInsets.only(top: 4), child: Wrap(runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
          for (final r in ((s['who'] ?? []) as List)) _chip('$r'),
          if (n > 0) Container(key: Key('dm_now_${s['id']}'), padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1), decoration: BoxDecoration(color: navy, borderRadius: BorderRadius.circular(99)), child: Text('الآن: $n', style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w800))),
        ])),
        childrenPadding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
        expandedCrossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('${s['what']}', style: const TextStyle(fontSize: 14, height: 1.5)),
          if (s['wait'] != null) Padding(padding: const EdgeInsets.only(top: 6), child: Row(children: [const Icon(Icons.timer_outlined, size: 18, color: navy), const SizedBox(width: 4), Expanded(child: Text('${s['wait']}', style: const TextStyle(fontWeight: FontWeight.w800, color: navy)))])),
          const SizedBox(height: 8),
          for (final w in ways)
            Container(
              margin: const EdgeInsets.only(bottom: 6),
              padding: const EdgeInsets.fromLTRB(10, 6, 10, 6),
              decoration: BoxDecoration(border: BorderDirectional(start: BorderSide(color: tone[w['tone']] ?? navy, width: 4)), color: (tone[w['tone']] ?? navy).withValues(alpha: .06), borderRadius: BorderRadius.circular(6)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('إذا ${w['if']}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14)),
                Text('← ${w['then']}', style: const TextStyle(fontSize: 14, height: 1.45)),
                Padding(padding: const EdgeInsets.only(top: 3), child: Wrap(crossAxisAlignment: WrapCrossAlignment.center, children: [
                  _chip('${w['who']}'),
                  if (w['card'] != null) Text('بطاقة: ${w['card']}', style: const TextStyle(fontSize: 12, color: Color(0xFF454E66))),
                ])),
              ]),
            ),
          if (mine.isNotEmpty) Container(
            key: Key('dm_best_${s['id']}'),
            margin: const EdgeInsets.only(top: 4),
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(color: const Color(0xFFE8F5EE), borderRadius: BorderRadius.circular(10), border: Border.all(color: const Color(0xFF12805C))),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Row(children: [Icon(Icons.verified, color: Color(0xFF12805C), size: 20), SizedBox(width: 6), Text('القرار الصائب', style: TextStyle(fontWeight: FontWeight.w900, color: Color(0xFF12805C)))]),
              for (final e in mine) Padding(padding: const EdgeInsets.only(top: 4), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [_chip(e.key), Expanded(child: Text('${e.value}', style: const TextStyle(fontSize: 14, height: 1.45)))])),
            ]),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final d = _d;
    final steps = d == null ? const <Map<String, dynamic>>[] : ((d['steps'] ?? []) as List).cast<Map<String, dynamic>>();
    final shown = _role == 'all' ? steps : steps.where((s) => ((s['who'] ?? []) as List).contains(_role) || ((s['best'] ?? {}) as Map).containsKey(_role)).toList();
    final cases = d == null ? const <Map<String, dynamic>>[] : ((d['cases'] ?? []) as List).cast<Map<String, dynamic>>();
    final review = d == null ? const <Map<String, dynamic>>[] : ((d['review'] ?? []) as List).cast<Map<String, dynamic>>();
    final casesShown = _role == 'all' ? cases : cases.where((x) => x['who'] == _role || ((x['best'] ?? {}) as Map).containsKey(_role)).toList();
    final c = d == null ? const {} : (d['colors'] ?? {}) as Map;
    Widget kpi(String k, String label, Color col) => Expanded(child: Container(margin: const EdgeInsets.symmetric(horizontal: 3), padding: const EdgeInsets.symmetric(vertical: 8), decoration: BoxDecoration(color: col, borderRadius: BorderRadius.circular(10)),
        child: Column(children: [Text('${c[k] ?? 0}', key: Key('dm_kpi_$k'), style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w900)), Text(label, style: const TextStyle(color: Colors.white, fontSize: 12))])));
    return Scaffold(
      appBar: AppBar(title: const Text('خريطة القرارات')),
      body: d == null
          ? Center(child: _err != null ? Text(_err!) : const CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(padding: const EdgeInsets.all(12), children: [
                const Text('الغاية: كل طلب يكتمل أخضر. لكل خطوة احتمالاتها من الكود، ومن يقرر، والمهلة، والقرار الصائب لكل دور.', style: TextStyle(fontSize: 14, height: 1.5)),
                const SizedBox(height: 8),
                Row(children: [kpi('green', 'راضٍ', const Color(0xFF12805C)), kpi('amber', 'متوسط', const Color(0xFFB7791F)), kpi('red', 'غير راضٍ', const Color(0xFFC5392B)), kpi('grey', 'لم يُعرف', const Color(0xFF8A93A6))]),
                const SizedBox(height: 10),
                SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
                  for (final r in const [('all', 'الكل'), ('s', 'المحل'), ('a', 'المشرف'), ('m', 'المالك'), ('t', 'الفني'), ('c', 'العميل')])
                    Padding(padding: const EdgeInsetsDirectional.only(end: 6), child: ChoiceChip(key: Key('dm_role_${r.$1}'), label: Text(r.$2), selected: _role == r.$1, onSelected: (_) => setState(() => _role = r.$1))),
                ])),
                const SizedBox(height: 10),
                SingleChildScrollView(scrollDirection: Axis.horizontal, child: SegmentedButton<String>(
                  showSelectedIcon: false,
                  segments: [
                    ButtonSegment(value: 'cases', label: Text('أحوال الناس (${cases.length})', key: const Key('dm_view_cases'))),
                    ButtonSegment(value: 'review', label: Text('مراجعة الطلبات (${review.length})', key: const Key('dm_view_review'))),
                    ButtonSegment(value: 'steps', label: Text('مراحل الطلب (${steps.length})', key: const Key('dm_view_steps'))),
                  ],
                  selected: {_view}, onSelectionChanged: (v) => setState(() => _view = v.first),
                )),
                if (_view == 'cases' && (d['gaps'] ?? 0) > 0) Padding(padding: const EdgeInsets.only(top: 8), child: Text('${d['gaps']} ثغرات تحتاج قرارك (بإطار أحمر)', key: const Key('dm_gaps'), style: const TextStyle(color: Color(0xFFC5392B), fontWeight: FontWeight.w900))),
                const SizedBox(height: 10),
                if (_view == 'cases') for (final x in casesShown) _case(x),
                if (_view == 'steps') for (final s in shown) _step(s),
                if (_view == 'review') for (final x in review) _review(x, cases),
              ]),
            ),
    );
  }
}

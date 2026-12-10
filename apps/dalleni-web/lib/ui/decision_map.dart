import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';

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
                for (final s in shown) _step(s),
              ]),
            ),
    );
  }
}

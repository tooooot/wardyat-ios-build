import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'hub.dart';

/// خطة الانتشار: أين وصلنا من جدة؟ شريط تقدم عام، ثم المراحل الخمس، ثم كل حرفة، ثم كل حي
class RolloutAdminScreen extends StatefulWidget {
  const RolloutAdminScreen({super.key});

  @override
  State<RolloutAdminScreen> createState() => _RolloutAdminScreenState();
}

const _stLabel = {'none': 'لا مشرف', 'shop': 'مشرف بلا فريق', 'team': 'فريق جاهز', 'live': 'يعمل'};
const _stColor = {'none': Color(0xFFE0E3EC), 'shop': Color(0xFFFFE08A), 'team': Color(0xFFFBAA3A), 'live': Color(0xFF2E9B57)};

class _RolloutAdminScreenState extends State<RolloutAdminScreen> {
  Map<String, dynamic>? r;
  String? err;

  @override
  void initState() {
    super.initState();
    final c = Api.peek('/api/admin/rollout');
    if (c != null) _apply(c);
    load();
  }

  void _apply(Map<String, dynamic> j) => setState(() { r = j; err = null; });

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/rollout');
      if (mounted) _apply(j);
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Widget _bar(num pct, {double h = 10, Color? color}) => ClipRRect(borderRadius: BorderRadius.circular(8), child: LinearProgressIndicator(value: pct / 100, minHeight: h, backgroundColor: const Color(0xFFE3E8F3), color: color ?? const Color(0xFF233D7B)));

  Widget _h(String t) => Padding(padding: const EdgeInsets.fromLTRB(4, 18, 4, 6), child: Text(t, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16)));

  @override
  Widget build(BuildContext context) {
    final x = r;
    return Scaffold(
      appBar: hubBar(context, AppBar(title: const Text('خطة الانتشار'), actions: [IconButton(onPressed: load, icon: const Icon(Icons.refresh))])),
      body: x == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(padding: const EdgeInsets.all(14), children: [
                Card(child: Padding(padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('تغطية جدة: ${x['overall']}%', key: const Key('rollout_overall'), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
                  const SizedBox(height: 8),
                  _bar(x['overall'] as num, h: 14),
                  const SizedBox(height: 8),
                  Text('${(x['districts'] as List).length} حياً × ${(x['crafts'] as List).length} حرف = ${x['total']} خانة. الخانة تكتمل حين يكون فيها مشرف وفريق وطلبات منجزة.', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
                ]))),
                _h('المراحل'),
                for (final p in (x['phases'] as List).cast<Map<String, dynamic>>())
                  Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Icon(p['done'] == true ? Icons.check_circle : Icons.radio_button_unchecked, color: p['done'] == true ? const Color(0xFF2E9B57) : Colors.black38),
                      const SizedBox(width: 8),
                      Expanded(child: Text('${p['id']}. ${p['title']}', key: Key('phase_${p['id']}'), style: const TextStyle(fontWeight: FontWeight.w800))),
                      Text('${p['pct']}%', style: const TextStyle(fontWeight: FontWeight.w900)),
                    ]),
                    const SizedBox(height: 6),
                    _bar(p['pct'] as num, color: p['done'] == true ? const Color(0xFF2E9B57) : null),
                    const SizedBox(height: 4),
                    Text(p['goal'].toString(), style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
                  ]))),
                _h('الحرف'),
                for (final c in (x['crafts'] as List).cast<Map<String, dynamic>>())
                  Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Expanded(child: Text('${c['name']}${c['active'] == true ? '  · مفتوحة للعملاء' : ''}', style: const TextStyle(fontWeight: FontWeight.w800))),
                      Text('${c['pct']}%', style: const TextStyle(fontWeight: FontWeight.w900)),
                    ]),
                    const SizedBox(height: 6),
                    _bar(c['pct'] as num),
                    const SizedBox(height: 4),
                    Text('تعمل ${c['live']} · فريق جاهز ${c['team']} · مشرف بلا فريق ${c['shop']} · بلا مشرف ${c['none']}', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
                  ]))),
                _h('الأحياء'),
                for (final d in (x['districts'] as List).cast<Map<String, dynamic>>())
                  Card(child: Padding(padding: const EdgeInsets.all(10), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(d['name'].toString(), style: const TextStyle(fontWeight: FontWeight.w800)),
                    const SizedBox(height: 6),
                    Wrap(spacing: 6, runSpacing: 4, children: [
                      for (final c in (x['crafts'] as List).cast<Map<String, dynamic>>())
                        Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3), decoration: BoxDecoration(color: _stColor[(d['slots'] as Map)[c['id']]], borderRadius: BorderRadius.circular(12)), child: Text('${c['name']}: ${_stLabel[(d['slots'] as Map)[c['id']]]}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700))),
                    ]),
                  ]))),
              ]),
            ),
    );
  }
}

import 'dart:async';
import 'package:flutter/material.dart';
import 'net/supervisor_money.dart';
import 'net/common.dart' show actionsAr;
import '../api.dart';
import 'net/areas.dart';

const _icons = <String, IconData>{
  'assignment_late': Icons.assignment_late_outlined, 'gavel': Icons.gavel, 'forum': Icons.forum_outlined, 'campaign': Icons.campaign_outlined, 'movie': Icons.movie_outlined, 'alarm': Icons.alarm, 'flag': Icons.flag_outlined,
  'payments': Icons.payments_outlined, 'volunteer_activism': Icons.volunteer_activism_outlined, 'badge': Icons.badge_outlined,
  'engineering': Icons.engineering_outlined, 'directions_car': Icons.directions_car_outlined, 'storefront': Icons.storefront_outlined,
  'chat': Icons.chat_outlined, 'support_agent': Icons.support_agent, 'how_to_reg': Icons.how_to_reg_outlined, 'dns': Icons.dns_outlined,
  'phone_in_talk': Icons.phone_in_talk_outlined,
};

/// «اليوم»: ما ينتظر إجراءك الآن. العدّاد يُحسب في الخادم من حالة البيانات، فلا يزول إلا بتنفيذ الإجراء نفسه.
class TodayView extends StatefulWidget {
  final void Function(String go) onGo;
  const TodayView({super.key, required this.onGo});

  @override
  State<TodayView> createState() => _TodayViewState();
}

class _TodayViewState extends State<TodayView> {
  List<Map<String, dynamic>>? _cards;
  String? _err;
  Timer? _t;

  @override
  void initState() {
    super.initState();
    _load();
    _t = Timer.periodic(const Duration(seconds: 20), (_) => _load());
  }

  @override
  void dispose() {
    _t?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final j = await Api.get('/api/admin/actions');
      if (mounted) setState(() { _cards = ((j['cards'] ?? []) as List).cast<Map<String, dynamic>>(); _err = null; });
    } on ApiError catch (e) {
      if (mounted && _cards == null) setState(() => _err = e.message);
    }
  }

  Color _color(String sev) => switch (sev) { 'critical' => const Color(0xFFE53935), 'warn' => const Color(0xFFF57C00), _ => Colors.blueGrey };

  @override
  Widget build(BuildContext context) {
    final cards = _cards;
    if (cards == null) return Center(child: _err != null ? Padding(padding: const EdgeInsets.all(24), child: Text(_err!, textAlign: TextAlign.center)) : const CircularProgressIndicator());
    if (cards.isEmpty) {
      return RefreshIndicator(onRefresh: _load, child: ListView(padding: const EdgeInsets.all(14), children: const [
        SupervisorIncome(),
        AreasBanner(),
        SizedBox(height: 60),
        Icon(Icons.check_circle_outline, size: 72, color: Color(0xFF5CB85C)),
        SizedBox(height: 12),
        Center(child: Text('كل شيء تمام', key: Key('today_empty'), style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800))),
        Center(child: Padding(padding: EdgeInsets.all(8), child: Text('لا شيء ينتظر إجراءك الآن'))),
      ]));
    }
    final total = cards.fold<int>(0, (a, c) => a + (c['count'] as int));
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(key: const Key('today_list'), padding: const EdgeInsets.all(14), children: [
        const SupervisorIncome(),
        const AreasBanner(),
        Padding(padding: const EdgeInsets.fromLTRB(4, 0, 4, 10), child: Text('ينتظرك ${actionsAr(total)}', key: const Key('today_total'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900))),
        for (final c in cards) _card(c),
      ]),
    );
  }

  Widget _card(Map<String, dynamic> c) {
    final col = _color('${c['sev']}');
    final tops = ((c['tops'] ?? []) as List).map((e) => '$e').where((e) => e.trim().isNotEmpty).toList();
    return Card(
      key: Key('act_${c['key']}'),
      margin: const EdgeInsets.symmetric(vertical: 5),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: BorderSide(color: col, width: 2)),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: () async { widget.onGo(const ['post', 'postlate', 'weekvideos'].contains(c['key']) ? 'posts' : const ['nominees', 'field'].contains(c['key']) ? 'journeys' : '${c['go']}'); },
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(children: [
            Container(width: 48, height: 48, decoration: BoxDecoration(color: col.withValues(alpha: .12), borderRadius: BorderRadius.circular(12)), child: Icon(_icons['${c['icon']}'] ?? Icons.notifications_active_outlined, color: col, size: 28)),
            const SizedBox(width: 12),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${c['title']}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
              if (tops.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 3), child: Text(tops.join(' · '), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, color: Colors.black54))),
            ])),
            const SizedBox(width: 8),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
              decoration: BoxDecoration(color: col, borderRadius: BorderRadius.circular(99)),
              child: Text('${c['count']}', key: Key('act_n_${c['key']}'), style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 18)),
            ),
          ]),
        ),
      ),
    );
  }
}

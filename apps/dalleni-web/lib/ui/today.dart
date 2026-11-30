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
  'phone_in_talk': Icons.phone_in_talk_outlined, 'hourglass_bottom': Icons.hourglass_bottom, 'trending_up': Icons.trending_up, 'link_off': Icons.link_off,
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
      final j = await Api.get('/api/admin/actions?v=2');
      if (mounted) setState(() { _cards = ((j['cards'] ?? []) as List).cast<Map<String, dynamic>>(); _err = null; });
    } on ApiError catch (e) {
      if (mounted && _cards == null) setState(() => _err = e.message);
    }
  }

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
        Padding(padding: const EdgeInsets.fromLTRB(4, 0, 4, 10), child: Text(total > 0 ? 'ينتظرك ${actionsAr(total)}' : 'لا شيء متأخر', key: const Key('today_total'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900))),
        ...actionCards(cards, widget.onGo),
        // المهمة أولاً، والتقدّم والدخل بعدها
        const SizedBox(height: 10),
        const SupervisorIncome(),
        const AreasBanner(),
      ]),
    );
  }
}

Color _color(String sev) => switch (sev) { 'critical' => const Color(0xFFE53935), 'warn' => const Color(0xFFF57C00), _ => Colors.blueGrey };

/// مهمة واحدة كبيرة «ابدأ بهذه»، والبقية قائمة قصيرة. الترتيب من الخادم. تستعملها «اليوم» و«حيّي».
List<Widget> actionCards(List<Map<String, dynamic>> cards, void Function(String) onGo) => [for (var i = 0; i < cards.length; i++) _ActionCard(card: cards[i], first: i == 0, onGo: onGo)];

class _ActionCard extends StatelessWidget {
  const _ActionCard({required this.card, required this.first, required this.onGo});
  final Map<String, dynamic> card;
  final bool first;
  final void Function(String) onGo;

  @override
  Widget build(BuildContext context) {
    final c = card;
    final col = _color('${c['sev']}');
    final n = (c['count'] ?? 0) as num;
    final tops = ((c['tops'] ?? []) as List).map((e) => '$e').where((e) => e.trim().isNotEmpty).toList();
    return Card(
      key: Key('act_${c['key']}'),
      margin: EdgeInsets.symmetric(vertical: first ? 8 : 3),
      color: first ? const Color(0xFFFFF4CC) : null,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: BorderSide(color: first ? col : const Color(0xFFD6DBE8), width: first ? 2.5 : 1)),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: () => onGo(const ['post', 'postlate', 'weekvideos'].contains(c['key']) ? 'posts' : const ['nominees', 'field'].contains(c['key']) ? 'journeys' : '${c['go']}'),
        child: Padding(
          padding: EdgeInsets.all(first ? 18 : 10),
          child: Row(children: [
            Icon(_icons['${c['icon']}'] ?? Icons.notifications_active_outlined, color: col, size: first ? 36 : 22),
            const SizedBox(width: 12),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              if (first) Text('ابدأ بهذه', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w900, color: col)),
              Text('${c['title']}', style: TextStyle(fontWeight: FontWeight.w800, fontSize: first ? 20 : 15)),
              if (first && tops.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 3), child: Text(tops.join(' · '), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, color: Colors.black54))),
            ])),
            if (n > 0) ...[
              const SizedBox(width: 8),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
                decoration: BoxDecoration(color: col, borderRadius: BorderRadius.circular(99)),
                child: Text('$n', key: Key('act_n_${c['key']}'), style: TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: first ? 18 : 14)),
              ),
            ],
          ]),
        ),
      ),
    );
  }
}

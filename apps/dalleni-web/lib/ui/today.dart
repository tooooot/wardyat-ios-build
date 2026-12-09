import 'dart:async';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'net/supervisor_money.dart';
import 'net/common.dart' show actionsAr;
import '../api.dart';
import 'net/areas.dart';
import 'net/people_list.dart';
import '../main.dart' show session;
import 'ext.dart' show openExternal;

const _icons = <String, IconData>{
  'assignment_late': Icons.assignment_late_outlined, 'gavel': Icons.gavel, 'forum': Icons.forum_outlined, 'campaign': Icons.campaign_outlined, 'movie': Icons.movie_outlined, 'alarm': Icons.alarm, 'flag': Icons.flag_outlined,
  'payments': Icons.payments_outlined, 'volunteer_activism': Icons.volunteer_activism_outlined, 'badge': Icons.badge_outlined,
  'engineering': Icons.engineering_outlined, 'directions_car': Icons.directions_car_outlined, 'storefront': Icons.storefront_outlined,
  'chat': Icons.chat_outlined, 'support_agent': Icons.support_agent, 'how_to_reg': Icons.how_to_reg_outlined, 'dns': Icons.dns_outlined,
  'phone_in_talk': Icons.phone_in_talk_outlined, 'hourglass_bottom': Icons.hourglass_bottom, 'trending_up': Icons.trending_up, 'link_off': Icons.link_off,
};

/// «اليوم»: ما ينتظر إجراءك الآن. العدّاد يُحسب في الخادم من حالة البيانات، فلا يزول إلا بتنفيذ الإجراء نفسه.
/// القسم المفتوح من الأشخاص في «اليوم»: يضبطه الإشعار أو البطاقة
final ValueNotifier<String?> todayPeople = ValueNotifier<String?>(null);
const _roleOf = {'supervisors': 'supervisor', 'shops': 'shop', 'workers': 'worker', 'ests': 'est'};
const _roleLabel = {'supervisors': 'مشرف', 'shops': 'محل', 'workers': 'فني', 'ests': 'مؤسسة'};

class TodayView extends StatefulWidget {
  final void Function(String go) onGo;
  const TodayView({super.key, required this.onGo});

  @override
  State<TodayView> createState() => _TodayViewState();
}

class _TodayViewState extends State<TodayView> {
  List<Map<String, dynamic>>? _cards;
  List<Map<String, dynamic>> _stats = const [];
  String? _err;
  Timer? _t;

  @override
  void initState() {
    super.initState();
    _load();
    todayPeople.addListener(_picked);
    _t = Timer.periodic(const Duration(seconds: 20), (_) => _load());
  }

  @override
  void dispose() {
    _t?.cancel();
    todayPeople.removeListener(_picked);
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final j = await Api.get('/api/admin/actions?v=2&cap=2');
      if (mounted) setState(() { _cards = ((j['cards'] ?? []) as List).cast<Map<String, dynamic>>(); _stats = ((j['stats'] ?? []) as List).cast<Map<String, dynamic>>(); _err = null; });
    } on ApiError catch (e) {
      if (mounted && _cards == null) setState(() => _err = e.message);
    }
  }

  void _picked() {
    if (mounted) setState(() {});
  }

  /// كل الأشخاص من «اليوم»: اختر الدور فتظهر بطاقاتهم بكل إجراءاتها
  List<Widget> _people() {
    if (!session.isStaff) return const [];
    final owner = session.isOwner;
    final keys = [if (owner) 'supervisors', 'shops', 'workers', 'ests'];
    final sel = keys.contains(todayPeople.value) ? todayPeople.value : null;
    return [
      const Padding(padding: EdgeInsets.fromLTRB(4, 14, 4, 6), child: Text('الأشخاص', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800))),
      Wrap(spacing: 8, runSpacing: 6, children: [
        for (final k in keys) ChoiceChip(key: Key('today_$k'), showCheckmark: false, label: Text(_roleLabel[k]!), selected: sel == k, onSelected: (on) => todayPeople.value = on ? k : null),
        ActionChip(key: const Key('today_customers'), label: const Text('العملاء'), onPressed: () => widget.onGo('customers')),
      ]),
      if (sel != null) Padding(padding: const EdgeInsets.only(top: 10), child: RolePeople(key: ValueKey('today_list_$sel'), role: _roleOf[sel]!, owner: owner, embedded: true)),
    ];
  }

  /// «مهامي الآن»: أهم ثلاث مهام في بطاقة واحدة بترتيب الأولوية، وضغطة تفتح كل واحدة. الباقي في القائمة تحتها
  List<Widget> _mine(List<Map<String, dynamic>> cards) {
    final top = cards.where((c) => c['key'] != 'waiting' && (c['sev'] == 'critical' || c['sev'] == 'warn')).take(3).toList();
    if (top.isEmpty) return const [];
    return [
      Card(key: const Key('my_tasks'), color: const Color(0xFFFFF8E1), child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('مهامي الآن', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
        const SizedBox(height: 6),
        for (var i = 0; i < top.length; i++) InkWell(
          key: Key('my_task_${top[i]['key']}'), onTap: () => widget.onGo('${top[i]['go']}'),
          child: Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: Row(children: [
            CircleAvatar(radius: 13, backgroundColor: const Color(0xFFFFB300), child: Text('${i + 1}', style: const TextStyle(fontWeight: FontWeight.w800, color: Colors.white))),
            const SizedBox(width: 10),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${top[i]['title']}${(top[i]['count'] ?? 0) > 0 ? ' · ${top[i]['count']}' : ''}', style: const TextStyle(fontWeight: FontWeight.w800)),
              if (((top[i]['tops'] ?? []) as List).isNotEmpty) Text(((top[i]['tops'] as List)).take(3).join(' · '), style: const TextStyle(fontSize: 13, color: Color(0xFF666666))),
            ])),
            const Icon(Icons.chevron_left),
          ])),
        ),
        Text(cards.length > top.length ? 'وبعدها ${cards.length - top.length} بنود أقل أهمية في القائمة تحتها' : 'لا شيء غيرها', style: const TextStyle(fontSize: 12, color: Color(0xFF8A8A8A))),
      ]))),
      const SizedBox(height: 8),
    ];
  }

  List<Widget> _statRows() => [if (_stats.isNotEmpty) StatTiles(_stats)];

  @override
  Widget build(BuildContext context) {
    final cards = _cards;
    if (cards == null) return Center(child: _err != null ? Padding(padding: const EdgeInsets.all(24), child: Text(_err!, textAlign: TextAlign.center)) : const CircularProgressIndicator());
    if (cards.isEmpty) {
      return RefreshIndicator(onRefresh: _load, child: ListView(padding: const EdgeInsets.all(14), children: [
        ..._statRows(),
        ..._people(),
        const SupervisorIncome(),
        const AreasBanner(),
        const SizedBox(height: 60),
        const Icon(Icons.check_circle_outline, size: 72, color: Color(0xFF5CB85C)),
        const SizedBox(height: 12),
        const Center(child: Text('كل شيء تمام', key: Key('today_empty'), style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800))),
        const Center(child: Padding(padding: EdgeInsets.all(8), child: Text('لا شيء ينتظر إجراءك الآن'))),
      ]));
    }
    final total = cards.fold<int>(0, (a, c) => a + (c['count'] as int));
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(key: const Key('today_list'), padding: const EdgeInsets.all(14), children: [
        Padding(padding: const EdgeInsets.fromLTRB(4, 0, 4, 10), child: Text(total > 0 ? 'ينتظرك ${actionsAr(total)}' : 'لا شيء متأخر', key: const Key('today_total'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900))),
        // إن فُتح قسم من إشعار ظهر أولاً
        if (todayPeople.value != null) ..._people(),
        ..._mine(cards),
        ...actionCards(cards, widget.onGo),
        if (todayPeople.value == null) ..._people(),
        ..._statRows(),
        // المهمة أولاً، والتقدّم والدخل بعدها
        const SizedBox(height: 10),
        const SupervisorIncome(),
        const AreasBanner(),
      ]),
    );
  }
}

class StatTiles extends StatelessWidget {
  const StatTiles(this.stats, {super.key});
  final List<Map<String, dynamic>> stats;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 8),
        child: IntrinsicHeight(child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          for (final s in stats)
            Expanded(child: Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(children: [
              Text('${s['value']}', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: Color(0xFF233D7B))),
              Text('${s['label']}', textAlign: TextAlign.center, style: const TextStyle(fontSize: 14)),
            ])))),
        ])),
      );
}

Color _color(String sev) => switch (sev) { 'critical' => const Color(0xFFE53935), 'warn' => const Color(0xFFF57C00), _ => Colors.blueGrey };

/// مهمة واحدة كبيرة «ابدأ بهذه»، والبقية قائمة قصيرة. الترتيب من الخادم. تستعملها «اليوم» و«حيّي».
List<Widget> actionCards(List<Map<String, dynamic>> cards, void Function(String) onGo) => [for (var i = 0; i < cards.length; i++) cards[i]['key'] == 'waiting' ? _WaitingCard(card: cards[i], onGo: onGo) : _ActionCard(card: cards[i], first: i == 0, onGo: onGo)];

/// العميل المنتظر بلا فني: اسمه وحيّه ودقائقه، وزرّ يحلّ المشكلة وآخر للاتصال به
class _WaitingCard extends StatelessWidget {
  const _WaitingCard({required this.card, required this.onGo});
  final Map<String, dynamic> card;
  final void Function(String) onGo;

  @override
  Widget build(BuildContext context) {
    final req = (card['req'] ?? {}) as Map<String, dynamic>;
    final tops = ((card['tops'] ?? []) as List).map((e) => '$e').toList();
    final n = (card['count'] ?? 1) as num;
    return Card(
      key: const Key('act_waiting'),
      margin: const EdgeInsets.symmetric(vertical: 8),
      color: const Color(0xFFFFF4CC),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: Color(0xFFE53935), width: 2.5)),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            const Text('ابدأ بهذه', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w900, color: Color(0xFFE53935))),
            const Spacer(),
            if (n > 1) Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2), decoration: BoxDecoration(color: const Color(0xFFE53935), borderRadius: BorderRadius.circular(99)), child: Text('$n ينتظرون', key: const Key('act_n_waiting'), style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 13))),
          ]),
          Text('${card['title']}', key: const Key('waiting_title'), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 20)),
          if (tops.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 3), child: Text(tops.join(' · '), style: const TextStyle(fontSize: 14, color: Color(0xFF454E66)))),
          const SizedBox(height: 10),
          Wrap(spacing: 8, runSpacing: 6, children: [
            FilledButton.icon(key: const Key('waiting_solve'), style: FilledButton.styleFrom(minimumSize: const Size(0, 46), backgroundColor: const Color(0xFFFFD13C), foregroundColor: const Color(0xFF1A2033)), onPressed: () => onGo('expansion'), icon: const Icon(Icons.person_add_alt_1_outlined, size: 20), label: const Text('جنّد فنياً لحيّه', style: TextStyle(fontWeight: FontWeight.w900))),
            if (req['phone'] != null) OutlinedButton.icon(key: const Key('waiting_call'), style: OutlinedButton.styleFrom(minimumSize: const Size(0, 46)), onPressed: () => openExternal('tel:+${req['phone']}'), icon: const Icon(Icons.call, size: 18), label: const Text('اتصال')),
            if (req['id'] != null) OutlinedButton(key: const Key('waiting_open'), style: OutlinedButton.styleFrom(minimumSize: const Size(0, 46)), onPressed: () => onGo('request:${req['id']}'), child: const Text('افتح الطلب أو أغلقه')),
          ]),
        ]),
      ),
    );
  }
}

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
              if (first && tops.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 3), child: Text(tops.join(' · '), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, color: Color(0xFF454E66)))),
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

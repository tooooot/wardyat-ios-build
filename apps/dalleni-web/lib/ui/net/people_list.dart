// «الأشخاص» حسب الدور: كل اسم بحالته وزر واحد للخطوة التالية. الإرسال بيدك في واتساب.
import 'dart:async';
import 'package:flutter/material.dart' hide Text;
import '../../realtime.dart';
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../shops_admin.dart';
import 'add_people.dart';
import 'add_supervisor.dart';
import 'common.dart';
import 'network_admin.dart';
import 'person_card.dart';

class RolePeople extends StatefulWidget {
  const RolePeople({super.key, required this.role, this.owner = true, this.embedded = false});
  /// داخل «اليوم»: بلا تمرير خاص
  final bool embedded;
  final String role; // supervisor | shop | worker | est
  final bool owner;
  @override
  State<RolePeople> createState() => _RolePeopleState();
}

class _RolePeopleState extends State<RolePeople> {
  Map<String, dynamic>? data;
  bool showHidden = false;
  String q = '';
  String get path => '/api/admin/people/${widget.role}${showHidden ? '?hidden=1' : ''}';

  StreamSubscription<RtEvent>? _rt;
  @override
  void initState() {
    super.initState();
    _rt = Realtime.events.listen((e) { if (mounted && e.type == 'people') load(); });
    load();
  }

  @override
  void dispose() {
    _rt?.cancel();
    super.dispose();
  }

  Future<void> load() async {
    final j = await call(context, () => Api.get(path));
    if (j != null && mounted) setState(() => data = j);
  }

  Future<void> _open(Widget w) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => w));
    if (mounted) await load();
  }

  List<Widget> _tools() {
    Widget bigAdd(String key, String label, IconData icon, Widget w) => FilledButton.icon(key: Key(key), style: FilledButton.styleFrom(minimumSize: const Size(0, 48), backgroundColor: const Color(0xFF12805C), foregroundColor: Colors.white), onPressed: () => _open(w), icon: Icon(icon, size: 20), label: Text(label));
    Widget b(String key, String label, IconData icon, Widget w) => OutlinedButton.icon(key: Key(key), style: OutlinedButton.styleFrom(minimumSize: const Size(0, 42)), onPressed: () => _open(w), icon: Icon(icon, size: 18), label: Text(label));
    return switch (widget.role) {
      'supervisor' => [
          b('add_supervisor', 'أضف مشرفاً', Icons.person_add_alt_1, const AddSupervisorScreen()),
          b('people_net', 'المناطق وأخطاء الربط', Icons.map_outlined, const NetworkAdminScreen()),
        ],
      'shop' => [
          bigAdd('add_shop', 'أضف محلاً (اسمه وجواله)', Icons.add_business, AddPeopleScreen(title: 'أضف محلات', only: 'shop', extra: const {'type': 'shop'}, listPath: '/api/admin/invites', addPath: '/api/admin/invites', sentPath: (id) => '/api/admin/invites/$id/sent', cards: PersonCards(path: '/api/admin/people/shop', role: 'shop', owner: widget.owner))),
          if (widget.owner) b('people_map_shops', 'محلات الخريطة', Icons.storefront_outlined, const ShopsAdminScreen()),
          if (!widget.owner) b('people_net', 'المناطق', Icons.map_outlined, const NetworkAdminScreen()),
        ],
      'worker' || 'est' => [
          if (widget.owner) bigAdd('add_${widget.role}', widget.role == 'worker' ? 'أنشئ رابط فني (اسمه وجواله)' : 'أنشئ رابط مؤسسة (اسمها وجوالها)', widget.role == 'worker' ? Icons.build_outlined : Icons.apartment, AddPeopleScreen(title: widget.role == 'worker' ? 'أضف فنيين' : 'أضف مؤسسات', only: widget.role, extra: {'type': widget.role}, listPath: '/api/admin/invites', addPath: '/api/admin/invites', sentPath: (id) => '/api/admin/invites/$id/sent', cards: PersonCards(path: '/api/admin/people/${widget.role}', role: widget.role, owner: widget.owner))),
        ],
      _ => [],
    };
  }

  /// ملخّص بالكلمات في سطر واحد: كم ينتظر قرارك، وكم في الطريق، وكم جاهز
  Widget _summary(List<Map<String, dynamic>> items) {
    int n(bool Function(String) f) => items.where((x) => f('${x['state']}')).length;
    final wait = n((s) => s == 'signup'), sent = n((s) => const {'new', 'sent', 'opened', 'setup'}.contains(s)), ready = n((s) => s == 'linked' || s == 'tasked'), panel = n((s) => s == 'panel');
    Widget chip(String key, int c, String t, Color col) => Container(
          key: Key(key),
          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
          decoration: BoxDecoration(color: col.withValues(alpha: .1), borderRadius: BorderRadius.circular(10)),
          child: Text('$t $c', style: TextStyle(fontWeight: FontWeight.w800, color: col, fontSize: 13)),
        );
    return Padding(
      padding: const EdgeInsets.only(top: 8, bottom: 10),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(children: [
          if (wait > 0) ...[chip('sum_wait', wait, 'ينتظر قرارك', const Color(0xFF12805C)), const SizedBox(width: 6)],
          if (sent > 0) ...[chip('sum_sent', sent, 'في الطريق', const Color(0xFFE67700)), const SizedBox(width: 6)],
          if (panel > 0) ...[chip('sum_panel', panel, 'بلا دخول', const Color(0xFF6D4C41)), const SizedBox(width: 6)],
          if (ready > 0) chip('sum_ready', ready, 'جاهزون', const Color(0xFF1565C0)),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final d = data;
    if (d == null) return const Center(child: CircularProgressIndicator());
    final all = maps(d['items']);
    // الأنشط تفاعلاً أولاً (الترتيب الأصلي يبقى بين من لا تفاعل لهم)، والبحث بالاسم أو الجوال
    final ix = {for (var k = 0; k < all.length; k++) all[k]: k};
    final sorted = [...all]..sort((a, b) { final x = (a['activeAt'] as num?) ?? 0, y = (b['activeAt'] as num?) ?? 0; return x != y ? y.compareTo(x) : ix[a]!.compareTo(ix[b]!); });
    final nq = q.trim().toLowerCase();
    final items = nq.isEmpty ? sorted : sorted.where((i) => '${i['name'] ?? ''} ${i['phone'] ?? ''}'.toLowerCase().contains(nq)).toList();
    final tools = _tools();
    final rows = <Widget>[
        if (tools.isNotEmpty) Wrap(spacing: 8, runSpacing: 6, children: tools),
        if (all.length > 4) TextField(key: const Key('people_search'), onChanged: (v) => setState(() => q = v), textInputAction: TextInputAction.search,
            decoration: InputDecoration(prefixIcon: const Icon(Icons.search), hintText: 'ابحث بالاسم أو الجوال', helperText: 'الأحدث تفاعلاً أولاً', isDense: true, border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)))),
        if (items.isNotEmpty && !showHidden) _summary(items),
        if (showHidden) const Padding(padding: EdgeInsets.only(top: 8), child: Text('المخفيون: لكل واحد سببه، وتعيده من بطاقته.', style: TextStyle(fontWeight: FontWeight.w800))),
        if (((d['hiddenCount'] as num?) ?? 0) > 0 || showHidden)
          Align(alignment: AlignmentDirectional.centerStart, child: TextButton.icon(key: const Key('toggle_hidden'), onPressed: () { setState(() { showHidden = !showHidden; data = null; }); load(); }, icon: Icon(showHidden ? Icons.arrow_back : Icons.visibility_off_outlined, size: 18), label: Text(showHidden ? 'ارجع للقائمة' : 'المخفيون ${d['hiddenCount']}'))),
        if (items.isEmpty) Padding(padding: const EdgeInsets.all(40), child: Center(child: Text(showHidden ? 'لا مخفيّ' : nq.isNotEmpty ? 'لا نتيجة لـ «$q»' : 'لا أحد بعد'))),
        for (final i in items)
          PersonActionCard(key: ValueKey('${i['id']}:${i['state']}:${i['stage']}'), role: widget.role, i: i, reasons: (d['reasons'] as List? ?? const []).cast<String>(), owner: widget.owner, onChanged: load),
    ];
    if (widget.embedded) return Column(key: Key('role_${widget.role}'), crossAxisAlignment: CrossAxisAlignment.stretch, children: rows);
    return RefreshIndicator(onRefresh: load, child: ListView(key: Key('role_${widget.role}'), padding: const EdgeInsets.all(14), children: rows));
  }
}

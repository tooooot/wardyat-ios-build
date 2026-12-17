// الشجرة الكاملة للمالك: كل المشرفين والمحلات والفنيين والدعوات المعلّقة، ملوّنة بمدى التفاعل.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../ext.dart';
import 'common.dart';
import 'tree_screen.dart';

const kLevelColor = {
  'idle': Color(0xFF9E9E9E), 'sent': Color(0xFFFBC02D), 'opened': Color(0xFFFB8C00), 'setup': Color(0xFF1E88E5),
  'linked': Color(0xFF26A69A), 'hot': Color(0xFF1B5E20), 'warm': Color(0xFF66BB6A), 'cold': Color(0xFFE53935), 'frozen': Color(0xFF424242),
};
const _icon = {'owner': Icons.account_tree, 'supervisor': Icons.badge, 'shop': Icons.storefront, 'worker': Icons.build_outlined, 'est': Icons.apartment, 'group': Icons.folder_outlined};
const _roleAr = {'supervisor': 'مشرف', 'shop': 'محل', 'worker': 'فني', 'est': 'مؤسسة'};

String ago(num? at) {
  if (at == null) return '';
  final m = (DateTime.now().millisecondsSinceEpoch - at) ~/ 60000;
  return m < 2 ? 'الآن' : m < 60 ? 'منذ $m د' : m < 1440 ? 'منذ ${m ~/ 60} س' : 'منذ ${m ~/ 1440} يوم';
}

class TreeAllScreen extends StatefulWidget {
  const TreeAllScreen({super.key, this.embedded = false});
  final bool embedded;   // داخل الغلاف الجديد: بلا شريط
  @override
  State<TreeAllScreen> createState() => _TreeAllState();
}

class _TreeAllState extends State<TreeAllScreen> {
  Map<String, dynamic>? data;
  final Set<String> open = {'owner:owner'};
  String? only;   // تصفية بمستوى واحد
  @override
  void initState() { super.initState(); _load(); }
  Future<void> _load() async {
    final j = await call(context, () => Api.get('/api/admin/people/tree/all'));
    if (j != null && mounted) setState(() => data = j);
  }

  bool _has(Map<String, dynamic> n) => n['level'] == only || maps(n['children']).any(_has);

  Widget _node(Map<String, dynamic> n, int depth) {
    final key = '${n['role']}:${n['id']}';
    final kids = maps(n['children']).where((k) => only == null || _has(k)).toList();
    final lvl = n['level'] as String?;
    final color = lvl == null ? Colors.blueGrey : kLevelColor[lvl] ?? Colors.grey;
    final inv = n['inv'] is Map ? Map<String, dynamic>.from(n['inv'] as Map) : null;
    final isOpen = open.contains(key) || only != null;
    final isInvite = n['invite'] == true;
    final last = ago(n['last'] as num?);
    return Padding(
      padding: EdgeInsetsDirectional.only(start: depth == 0 ? 0 : 14, top: 3),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Material(
          color: isInvite ? const Color(0xFFFAFAFA) : Colors.white,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: BorderSide(color: color.withOpacity(.55), width: isInvite ? 1 : 1.6)),
          child: InkWell(
            key: Key('ta_$key'), borderRadius: BorderRadius.circular(12),
            onTap: kids.isEmpty ? null : () => setState(() => isOpen ? open.remove(key) : open.add(key)),
            child: Padding(padding: const EdgeInsets.fromLTRB(10, 8, 10, 8), child: Row(children: [
              Container(width: 12, height: 12, decoration: BoxDecoration(color: color, shape: BoxShape.circle)),
              const SizedBox(width: 8),
              Icon(_icon['${n['role']}'] ?? Icons.person_outline, size: 20, color: isInvite ? muted : null),
              const SizedBox(width: 8),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('${n['name']}', style: TextStyle(fontWeight: FontWeight.w800, fontSize: depth == 0 ? 17 : 14, color: isInvite ? muted : null)),
                Text([if (n['role'] != 'owner' && n['role'] != 'group') _roleAr['${n['role']}'] ?? '', if (n['sub'] != null) '${n['sub']}', if (last.isNotEmpty) 'ظهر $last'].where((x) => x.isNotEmpty).join(' · '), style: const TextStyle(color: muted, fontSize: 12)),
                if (inv != null && (inv['total'] ?? 0) > 0)
                  Text('دعواته: ${inv['total']} · أُرسل ${inv['sent']} · فتح ${inv['opened']} · أكمل ${inv['done']}', key: Key('tinv_$key'), style: const TextStyle(color: Color(0xFF8A5A00), fontSize: 12, fontWeight: FontWeight.w700)),
              ])),
              if (!isInvite && const {'supervisor', 'shop', 'worker'}.contains('${n['role']}'))
                IconButton(key: Key('tp_$key'), visualDensity: VisualDensity.compact, icon: const Icon(Icons.account_tree_outlined, size: 20), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => TreeScreen(role: '${n['role']}', id: '${n['id']}', name: '${n['name']}')))),
              if (kids.isNotEmpty) Icon(isOpen ? Icons.expand_less : Icons.expand_more, color: muted),
            ])),
          ),
        ),
        if (isOpen) for (final k in kids) _node(k, depth + 1),
      ]),
    );
  }

  Widget _summary(Map<String, dynamic> d) {
    final inv = Map<String, dynamic>.from(d['invites'] as Map);
    final counts = Map<String, dynamic>.from(d['counts'] as Map);
    final levels = Map<String, dynamic>.from(d['levels'] as Map);
    final bt = Map<String, dynamic>.from(inv['byType'] as Map);
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('الدعوات', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
        const SizedBox(height: 4),
        Text('${inv['total']} دعوة · أُرسل منها ${inv['sent']} · فُتح ${inv['opened']} · اكتمل ${inv['done']} · لم تُرسل ${inv['unsent']}', key: const Key('tree_inv_total'), style: const TextStyle(fontWeight: FontWeight.w700)),
        if (bt.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 4), child: Text(bt.entries.map((e) => '${_roleAr[e.key] ?? e.key}: ${e.value['total']} (اكتمل ${e.value['done']})').join(' · '), style: const TextStyle(color: muted, fontSize: 13))),
      ]))),
      const SizedBox(height: 6),
      Wrap(spacing: 6, runSpacing: 6, children: [
        for (final e in levels.entries)
          FilterChip(
            key: Key('lv_${e.key}'), selected: only == e.key, showCheckmark: false,
            avatar: CircleAvatar(radius: 6, backgroundColor: kLevelColor[e.key]),
            label: Text('${e.value} · ${counts[e.key] ?? 0}', style: const TextStyle(fontSize: 12)),
            onSelected: (v) => setState(() => only = v ? e.key : null),
          ),
      ]),
      if (d['trackingSince'] == null) const Padding(padding: EdgeInsets.only(top: 6), child: Text('آخر ظهور لم يبدأ تسجيله بعد: تتلوّن العقد بالنشاط ابتداءً من اليوم.', style: TextStyle(color: muted, fontSize: 12))),
      const SizedBox(height: 6),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final d = data;
    return Scaffold(
      backgroundColor: widget.embedded ? const Color(0xFFF4F1EA) : null,
      appBar: widget.embedded ? null : AppBar(title: const Text('الشجرة الكاملة')),
      body: d == null
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(onRefresh: _load, child: ListView(key: const Key('tree_all'), padding: const EdgeInsets.all(12), children: [
              _summary(d),
              _node(Map<String, dynamic>.from(d['root'] as Map), 0),
            ])),
    );
  }
}

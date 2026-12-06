// شجرة الشخص (للمالك): من فوقه ومن تحته. اضغط أي عقدة لتفتح شجرتها هي.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../ext.dart';
import 'common.dart';

const _icon = {'supervisor': Icons.badge, 'shop': Icons.storefront, 'worker': Icons.build_outlined, 'est': Icons.apartment};
const _roleAr = {'supervisor': 'مشرف', 'shop': 'محل', 'worker': 'فني', 'est': 'مؤسسة'};

class TreeScreen extends StatefulWidget {
  const TreeScreen({super.key, required this.role, required this.id, required this.name});
  final String role, id, name;
  @override
  State<TreeScreen> createState() => _TreeState();
}

class _TreeState extends State<TreeScreen> {
  Map<String, dynamic>? data;
  @override
  void initState() { super.initState(); _load(); }
  Future<void> _load() async {
    final j = await call(context, () => Api.get('/api/admin/people/tree/${widget.role}/${Uri.encodeComponent(widget.id)}'));
    if (j != null && mounted) setState(() => data = j);
  }

  void _open(Map<String, dynamic> n) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => TreeScreen(role: '${n['role']}', id: '${n['id']}', name: '${n['name']}')));

  Widget _node(Map<String, dynamic> n, {int depth = 0, bool root = false}) {
    final kids = maps(n['children']);
    return Padding(
      padding: EdgeInsetsDirectional.only(start: depth * 18.0, top: 4),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Material(
          color: root ? const Color(0xFFE8F1FF) : Colors.white, borderRadius: BorderRadius.circular(12),
          child: InkWell(
            key: Key('tn_${n['role']}_${n['id']}'), borderRadius: BorderRadius.circular(12), onTap: root ? null : () => _open(n),
            child: Padding(padding: const EdgeInsets.all(10), child: Row(children: [
              Icon(_icon['${n['role']}'], size: 22),
              const SizedBox(width: 10),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('${n['name']}', style: TextStyle(fontWeight: FontWeight.w800, fontSize: root ? 18 : 15)),
                Text([_roleAr['${n['role']}'], if (n['sub'] != null) '${n['sub']}', if (n['est'] != null) 'مؤسسة ${n['est']}'].join(' · '), style: const TextStyle(color: muted, fontSize: 12.5)),
              ])),
              if (!root) const Icon(Icons.chevron_left, color: muted),
            ])),
          ),
        ),
        for (final k in kids) _node(k, depth: depth + 1),
      ]),
    );
  }

  @override
  Widget build(BuildContext context) {
    final d = data;
    return Scaffold(
      appBar: AppBar(title: Text('شجرة ${widget.name}')),
      body: d == null
          ? const Center(child: CircularProgressIndicator())
          : ListView(key: const Key('tree_view'), padding: const EdgeInsets.all(14), children: [
              if (maps(d['up']).isNotEmpty) const Padding(padding: EdgeInsets.only(bottom: 4), child: Text('من فوقه', style: TextStyle(fontWeight: FontWeight.w800, color: muted))),
              for (final u in maps(d['up'])) _node(u),
              const SizedBox(height: 6),
              _node(Map<String, dynamic>.from(d['root'] as Map), root: true),
              if (d['root']['extra'] != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text('${d['root']['extra']}', style: const TextStyle(color: muted))),
              if (maps(d['root']['children']).isEmpty) const Padding(padding: EdgeInsets.all(24), child: Center(child: Text('لا أحد تحته بعد', style: TextStyle(color: muted)))),
            ]),
    );
  }
}

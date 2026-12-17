import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'ds.dart';

/// «شجرة فريقي» للفني: أنت في الجذر وتحتك من دعوتهم بمرحلة كل منهم (من /api/worker/team).
class ShellTechTree extends StatefulWidget {
  const ShellTechTree({super.key});
  @override
  State<ShellTechTree> createState() => _ShellTechTreeState();
}

class _ShellTechTreeState extends State<ShellTechTree> {
  Map<String, dynamic>? _d;
  String? _err;

  @override
  void initState() {
    super.initState();
    Api.get('/api/worker/team').then((j) { if (mounted) setState(() => _d = j); }).catchError((_) { if (mounted) setState(() => _err = 'تعذّر التحميل'); return <String, dynamic>{}; });
  }

  (String, Color, Color) _stage(Map x) {
    final st = '${x['status']}';
    final n = ((x['stg'] is Map ? x['stg']['n'] : null) as num?)?.toInt() ?? 1;
    if (st == 'linked' || n >= 5) return ('سجّل', const Color(0xFFE3F4EC), Ds.ok);
    if (n >= 3) return ('وصله الفيديو', const Color(0xFFEFE9FF), const Color(0xFF6B3FD4));
    if (st != 'new') return ('وصلته الرسالة', const Color(0xFFFFF0C2), const Color(0xFF8A5A00));
    return ('لم تراسله', const Color(0xFFEEEEEE), Ds.mut);
  }

  @override
  Widget build(BuildContext context) {
    final d = _d;
    if (d == null) return Center(child: _err == null ? const CircularProgressIndicator() : Text(_err!));
    final items = ((d['items'] ?? []) as List).whereType<Map>().toList();
    return ListView(key: const Key('tech_tree'), padding: const EdgeInsets.only(bottom: 24), children: [
      ShCard(child: Row(children: [
        const Text('🌳', style: TextStyle(fontSize: 26)),
        const SizedBox(width: 10),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('أنت', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
          Text('${items.length} في شجرتك', style: const TextStyle(fontSize: 12, color: Ds.mut)),
        ])),
      ])),
      if (items.isEmpty) const Padding(padding: EdgeInsets.all(30), child: Center(child: Text('لا أحد بعد: ادعُ أول زميل وسيظهر هنا', style: TextStyle(color: Ds.mut)))),
      for (final x in items)
        Builder(builder: (_) {
          final (t, bg, fg) = _stage(x);
          return ShCard(
            margin: const EdgeInsetsDirectional.fromSTEB(28, 4, 12, 4),
            side: fg,
            child: Row(children: [
              const Text('👷', style: TextStyle(fontSize: 22)),
              const SizedBox(width: 10),
              Expanded(child: Text('${x['name'] ?? ''}', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800))),
              ShTag(t, bg: bg, fg: fg),
            ]),
          );
        }),
    ]);
  }
}

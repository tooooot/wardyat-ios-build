import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'case_screen.dart';
import 'hub.dart';

/// محادثات الطلبات: كل طلب محادثة بلونها، ومن يفتحها يقرأها من أولها
const _tones = {
  'escalated': ('شكوى مصعّدة', Color(0xFFB3261E), Color(0xFFFDE0DC)),
  'complaint': ('شكوى', Color(0xFFC8321E), Color(0xFFFFF0EE)),
  'low': ('تقييم منخفض', Color(0xFFA14F00), Color(0xFFFFF1DC)),
  'good': ('ناجح بتقييم عالٍ', Color(0xFF12805C), Color(0xFFE6F6EE)),
  'settled': ('شكوى محسومة', Color(0xFF6A3FA0), Color(0xFFF1EAFB)),
  'closed': ('مغلق', Color(0xFF454E66), Colors.white),
  'live': ('جارٍ', Color(0xFF233D7B), Color(0xFFE9EEFF)),
};

class ThreadsScreen extends StatefulWidget {
  const ThreadsScreen({super.key});
  @override
  State<ThreadsScreen> createState() => _ThreadsState();
}

class _ThreadsState extends State<ThreadsScreen> {
  List<Map<String, dynamic>>? items;
  String? err;
  String filter = 'all';

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/me/threads');
      if (mounted) setState(() { items = ((j['items'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList(); err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  bool _in(String f, Map<String, dynamic> t) => f == 'all' || (f == 'complaint' ? t['tone'] == 'complaint' || t['tone'] == 'escalated' : t['tone'] == f);

  @override
  Widget build(BuildContext context) {
    final all = items ?? [];
    final shown = all.where((t) => _in(filter, t)).toList();
    return Scaffold(
      appBar: hubBar(context, AppBar(title: const Text('محادثات الطلبات'))),
      body: items == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(padding: const EdgeInsets.all(12), children: [
                Wrap(spacing: 6, children: [
                  for (final f in const [('all', 'الكل'), ('complaint', 'شكاوى'), ('low', 'تقييم منخفض'), ('good', 'ناجحة'), ('live', 'جارية')])
                    ChoiceChip(key: Key('th_${f.$1}'), showCheckmark: false, label: Text('${tr(f.$2)} ${all.where((t) => _in(f.$1, t)).length}'), selected: filter == f.$1, onSelected: (_) => setState(() => filter = f.$1)),
                ]),
                if (shown.isEmpty) const Padding(padding: EdgeInsets.all(40), child: Center(child: Text('لا محادثات'))),
                for (final t in shown) _row(t),
              ]),
            ),
    );
  }

  Widget _row(Map<String, dynamic> t) {
    final tone = _tones['${t['tone']}'] ?? _tones['closed']!;
    return Card(
      key: Key('thread_${t['requestId']}'),
      color: tone.$3,
      margin: const EdgeInsets.only(top: 8),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => openCase(context, '${t['requestId']}').then((_) => load()),
        child: Container(
          decoration: BoxDecoration(border: BorderDirectional(start: BorderSide(color: tone.$2, width: 6))),
          padding: const EdgeInsets.all(12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(child: Text('${t['title']}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15))),
              if (t['rating'] != null) Text('★ ${t['rating']}', style: TextStyle(fontWeight: FontWeight.w900, color: tone.$2)),
            ]),
            Text('${t['last']}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
            const SizedBox(height: 4),
            Text('${tr(tone.$1)}${t['with'] != null ? ' · ${tr('عند')} ${t['with']}' : ''} · ${t['craft']}', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: tone.$2)),
          ]),
        ),
      ),
    );
  }
}

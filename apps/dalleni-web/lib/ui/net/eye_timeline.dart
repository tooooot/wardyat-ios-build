// الخط الزمني لمستخدم (للمالك): أين كان وماذا ضغط وأين تعثّر. أسماء شاشات وأزرار فقط.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../ext.dart';
import 'common.dart';

const _kind = {
  'screen': (Icons.web_asset, 'فتح شاشة', Color(0xFF233D7B)), 'tap': (Icons.touch_app, 'ضغط', Color(0xFF455A64)),
  'rage': (Icons.warning_amber, 'ضغطات متكررة بلا استجابة', Color(0xFFD32F2F)), 'idle': (Icons.hourglass_bottom, 'ساكن ٤٥ ثانية', Color(0xFFE67700)),
  'fg': (Icons.visibility, 'عاد للتطبيق', Color(0xFF2E7D32)), 'bg': (Icons.visibility_off, 'خرج من التطبيق', Color(0xFF757575)),
};

String clock(num t) {
  final d = DateTime.fromMillisecondsSinceEpoch(t.toInt());
  String two(int n) => n.toString().padLeft(2, '0');
  return '${d.day}/${d.month} ${two(d.hour)}:${two(d.minute)}:${two(d.second)}';
}

class EyeTimelineScreen extends StatefulWidget {
  const EyeTimelineScreen({super.key, required this.userId, required this.name});
  final String userId, name;
  @override
  State<EyeTimelineScreen> createState() => _EyeState();
}

class _EyeState extends State<EyeTimelineScreen> {
  Map<String, dynamic>? data;
  @override
  void initState() { super.initState(); _load(); }
  Future<void> _load() async {
    final j = await call(context, () => Api.get('/api/admin/eye/${Uri.encodeComponent(widget.userId)}'));
    if (j != null && mounted) setState(() => data = j);
  }

  @override
  Widget build(BuildContext context) {
    final d = data;
    final evs = d == null ? <Map<String, dynamic>>[] : maps(d['events']).reversed.toList();
    final s = d == null ? const <String, dynamic>{} : Map<String, dynamic>.from(d['summary'] as Map);
    return Scaffold(
      appBar: AppBar(title: Text('خط ${widget.name} الزمني')),
      body: d == null
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(onRefresh: _load, child: ListView(key: const Key('eye_view'), padding: const EdgeInsets.all(12), children: [
              Card(child: Padding(padding: const EdgeInsets.all(12), child: Text(
                '${s['screens'] ?? 0} شاشة · ${s['taps'] ?? 0} ضغطة · ${s['rage'] ?? 0} ضغطة ميتة · ${s['idle'] ?? 0} سكون · ${s['devices'] ?? 0} جهاز${s['lastScreen'] != null ? '\nآخر شاشة: ${s['lastScreen']}' : ''}',
                key: const Key('eye_summary'), style: const TextStyle(fontWeight: FontWeight.w700)))),
              if (evs.isEmpty) const Padding(padding: EdgeInsets.all(30), child: Center(child: Text('لا أحداث بعد. تظهر هنا بعد أن يستعمل التطبيق بالإصدار الجديد.', style: TextStyle(color: muted)))),
              for (final e in evs) _row(e),
            ])),
    );
  }

  Widget _row(Map<String, dynamic> e) {
    final k = '${e['k']}';
    final info = _kind[k];
    final isErr = RegExp(r'fail|err|reject|denied').hasMatch(k);
    final color = isErr ? const Color(0xFFD32F2F) : info?.$3 ?? muted;
    final label = info?.$2 ?? (isErr ? 'عطل' : k);
    final name = '${e['n'] ?? ''}';
    return Padding(padding: const EdgeInsets.symmetric(vertical: 3), child: Row(children: [
      Icon(info?.$1 ?? (isErr ? Icons.error_outline : Icons.circle), size: 18, color: color),
      const SizedBox(width: 8),
      Expanded(child: Text('$label${name.isNotEmpty ? ' · $name' : ''}', style: TextStyle(color: color, fontWeight: k == 'screen' || k == 'rage' || isErr ? FontWeight.w800 : FontWeight.w500, fontSize: 14))),
      Text(clock(e['t'] as num), textDirection: TextDirection.ltr, style: const TextStyle(color: muted, fontSize: 11)),
    ]));
  }
}

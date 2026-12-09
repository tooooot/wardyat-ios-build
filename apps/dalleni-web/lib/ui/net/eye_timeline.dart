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
  final n = DateTime.now();
  String two(int v) => v.toString().padLeft(2, '0');
  final hm = '${two(d.hour)}:${two(d.minute)}:${two(d.second)}';
  return d.year == n.year && d.month == n.month && d.day == n.day ? hm : '$hm · ${d.day}/${d.month}';
}

const _words = {
  'accept': 'قبول', 'tab': 'تبويب', 'requests': 'الطلبات', 'request': 'طلب', 'people': 'الأشخاص', 'today': 'اليوم', 'more': 'المزيد', 'save': 'حفظ',
  'send': 'إرسال', 'open': 'فتح', 'account': 'حسابي', 'tree': 'الشجرة', 'shop': 'محل', 'worker': 'فني', 'invite': 'دعوة', 'call': 'اتصال',
  'control': 'تحكّم', 'back': 'رجوع', 'cancel': 'إلغاء', 'confirm': 'تأكيد', 'next': 'التالي', 'login': 'دخول', 'chat': 'محادثة', 'pay': 'دفع',
  'edit': 'تعديل', 'add': 'إضافة', 'share': 'مشاركة', 'help': 'مساعدة', 'task': 'مهمة', 'tasks': 'المهام', 'my': 'مهامي', 'eye': 'الخط الزمني',
  'supervisor': 'مشرف', 'est': 'مؤسسة', 'tp': 'بطاقة', 'ta': 'عقدة الشجرة', 'lv': 'مستوى', 'done': 'تم', 'start': 'ابدأ', 'skip': 'تخطَّ', 'menu': 'القائمة',
};

/// يترجم مفتاح الزر إلى كلمات عربية يفهمها المالك؛ ما لا يعرفه يتركه كما هو
String friendly(String key) => key.split('_').where((x) => x.isNotEmpty).map((x) => _words[x] ?? x).join(' ');

/// يدمج الأحداث المتتالية المتطابقة: «ضغط قبول ×٣»
List<Map<String, dynamic>> mergeRuns(List<Map<String, dynamic>> evs) {
  final out = <Map<String, dynamic>>[];
  for (final e in evs) {
    if (out.isNotEmpty && out.last['k'] == e['k'] && out.last['n'] == e['n'] && (e['k'] == 'tap')) {
      out.last['count'] = (out.last['count'] as int) + 1;
    } else {
      out.add({...e, 'count': 1});
    }
  }
  return out;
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
    final evs = d == null ? <Map<String, dynamic>>[] : mergeRuns(maps(d['events']).reversed.toList());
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
    final raw = '${e['n'] ?? ''}';
    final name = k == 'tap' || k == 'rage' ? friendly(raw) : raw;
    final cnt = (e['count'] as int?) ?? 1;
    return Padding(padding: const EdgeInsets.symmetric(vertical: 3), child: Row(children: [
      Icon(info?.$1 ?? (isErr ? Icons.error_outline : Icons.circle), size: 18, color: color),
      const SizedBox(width: 8),
      Expanded(child: Text('$label${name.isNotEmpty ? ' · $name' : ''}${cnt > 1 ? ' ×$cnt' : ''}', style: TextStyle(color: color, fontWeight: k == 'screen' || k == 'rage' || isErr ? FontWeight.w800 : FontWeight.w500, fontSize: 14))),
      Text(clock(e['t'] as num), textDirection: TextDirection.ltr, style: const TextStyle(color: muted, fontSize: 11)),
    ]));
  }
}

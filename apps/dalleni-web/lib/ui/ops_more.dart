import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../api.dart';
import 'ext.dart';

/// أقسام كانت في لوحة الويب فقط وانتقلت إلى التطبيق (1.3.0): الوساطة، التغطية، المسارات والميدان،
/// النظرة المباشرة، الذكاء الاصطناعي، الصحة، السجل، الصادر. كلها فوق واجهات /api/admin نفسها.

typedef _Json = Map<String, dynamic>;

List<_Json> _l(dynamic v) => ((v ?? []) as List).cast<_Json>();

/// هيكل مشترك: تحميل، سحب للتحديث، رسالة خطأ، وإجراء بتأكيد اختياري.
abstract class _AdminState<T extends StatefulWidget> extends State<T> {
  _Json? data;
  String? err;
  String get path;
  String get title;

  @override
  void initState() {
    super.initState();
    data = Api.peek(path);
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get(path);
      if (mounted) setState(() { data = j; err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  void say(String m) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(m)));

  Future<bool> act(String p, [Object? body, String? confirm]) async {
    if (confirm != null) {
      final ok = await showDialog<bool>(context: context, builder: (_) => AlertDialog(content: Text(confirm), actions: [
        TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('إلغاء')),
        FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => Navigator.pop(context, true), child: const Text('نعم')),
      ]));
      if (ok != true) return false;
    }
    try {
      final r = await Api.post(p, body ?? {});
      if (r['error'] != null) { say('${r['error']}'); return false; }
      await load();
      return true;
    } on ApiError catch (e) {
      say(e.message);
      return false;
    }
  }

  void copy(String t, [String what = 'النص']) {
    Clipboard.setData(ClipboardData(text: t));
    say('نُسخ $what');
  }

  Widget body(_Json d);

  @override
  Widget build(BuildContext context) {
    final d = data;
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: d == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : RefreshIndicator(onRefresh: load, child: body(d)),
    );
  }
}

Widget _note(String t) => Card(color: const Color(0xFFFFF6D6), child: Padding(padding: const EdgeInsets.all(12), child: Text(t, style: const TextStyle(fontSize: 13, height: 1.6))));
Widget _h(String t) => Padding(padding: const EdgeInsets.fromLTRB(4, 14, 4, 6), child: Text(t, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)));
Widget _okBox(String t) => Card(color: const Color(0xFFE8F5E9), child: Padding(padding: const EdgeInsets.all(12), child: Text(t)));
String _when(dynamic ms) {
  if (ms is! num) return '';
  final t = DateTime.fromMillisecondsSinceEpoch(ms.toInt());
  String two(int n) => n.toString().padLeft(2, '0');
  return '${t.year}-${two(t.month)}-${two(t.day)} ${two(t.hour)}:${two(t.minute)}';
}

// ───────────────────────── الوساطة (المحل ← الكفيل ← شيخ الجالية)
class MediationAdminScreen extends StatefulWidget {
  const MediationAdminScreen({super.key});
  @override
  State<MediationAdminScreen> createState() => _MediationState();
}

class _MediationState extends _AdminState<MediationAdminScreen> {
  @override
  String get path => '/api/admin/mediation';
  @override
  String get title => 'الوساطة والنزاعات';

  @override
  Widget body(_Json d) {
    final pending = _l(d['pending']), cases = _l(d['cases']), active = _l(d['active']);
    return ListView(key: const Key('mediation_list'), padding: const EdgeInsets.all(12), children: [
      _note('السلطات الثلاث: المحل أولاً (مهلته 4 ساعات)، ثم الكفيل، ثم شيخ الجالية. يردّون برابط خاص ولا يرون بيانات العميل، وقرار البلاغ يبقى للإدارة. أرسل الروابط يدوياً بواتساب.'),
      _h('وسطاء بانتظار الاعتماد (${pending.length})'),
      if (pending.isEmpty) _okBox('لا أحد بانتظار الاعتماد'),
      for (final m in pending)
        Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${m['name']} · ${m['roleName']}', style: const TextStyle(fontWeight: FontWeight.w800)),
          Text('${m['phone']} ${m['nationality'] ?? ''}', textDirection: TextDirection.ltr),
          Text('عماله: ${((m['workers'] ?? []) as List).join('، ')}', style: const TextStyle(fontSize: 12)),
          const Text('اتصل به وتأكد من هويته قبل الاعتماد.', style: TextStyle(fontSize: 12, color: Colors.black54)),
          Row(children: [
            FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => act('/api/admin/mediation/${m['id']}/approve', {'yes': true}), child: const Text('اعتماد')),
            const SizedBox(width: 8),
            OutlinedButton(onPressed: () => act('/api/admin/mediation/${m['id']}/approve', {'yes': false}, 'رفض هذا الوسيط؟'), child: const Text('رفض')),
            const Spacer(),
            IconButton(onPressed: () => openExternal('tel:+${m['phone']}'), icon: const Icon(Icons.call)),
          ]),
        ]))),
      _h('بلاغات مفتوحة (${cases.length})'),
      if (cases.isEmpty) _okBox('لا بلاغات مفتوحة'),
      for (final c in cases)
        Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${c['workerName']} · ${c['categoryName']} · ${c['price']} ريال', style: const TextStyle(fontWeight: FontWeight.w800)),
          Text(c['status'] == 'open_supervisor' ? 'عند مشرف المنطقة' : 'عند الإدارة', style: const TextStyle(fontSize: 12)),
          if ((c['refusals'] ?? 0) > 0) Text('رفض الوساطة ${c['refusals']} مرة', style: const TextStyle(color: Colors.red, fontSize: 12)),
          for (final x in _l(c['chain']))
            Padding(padding: const EdgeInsets.only(top: 6), child: Row(children: [
              Expanded(child: Text('${x['label']}: ${x['name'] ?? 'غير محدد'}${x['status'] == 'pending' ? ' (بانتظار الاعتماد)' : ''}${x['answer'] != null ? '\nالرد: ${x['answer']['outcome']}${(x['answer']['note'] ?? '') != '' ? ' — ${x['answer']['note']}' : ''}' : ''}', style: TextStyle(fontSize: 13, color: x['answer'] != null ? Colors.green.shade800 : null))),
              if (x['phone'] != null) IconButton(onPressed: () => openExternal('tel:+${x['phone']}'), icon: const Icon(Icons.call, size: 20)),
              if (x['role'] != 'shop' && x['wa'] != null) IconButton(onPressed: () => openExternal('${x['wa']}'), icon: const Icon(Icons.send, size: 20)),
            ])),
        ]))),
      _h('الوسطاء المعتمدون (${active.length})'),
      for (final m in active)
        ListTile(
          title: Text('${m['name']} · ${m['roleName']}'),
          subtitle: Text('${m['nationality'] ?? ''} · عماله ${m['workers']}'),
          trailing: IconButton(onPressed: () => copy('${m['link']}', 'رابطه'), icon: const Icon(Icons.copy)),
        ),
    ]);
  }
}

// ───────────────────────── التغطية (محل شريك كل 5 كم)
class CoverageAdminScreen extends StatefulWidget {
  const CoverageAdminScreen({super.key});
  @override
  State<CoverageAdminScreen> createState() => _CoverageState();
}

class _CoverageState extends _AdminState<CoverageAdminScreen> {
  @override
  String get path => '/api/admin/coverage';
  @override
  String get title => 'تغطية المحلات';

  @override
  Widget body(_Json d) {
    final plan = _l(d['plan']), rows = _l(d['rows']);
    return ListView(key: const Key('coverage_list'), padding: const EdgeInsets.all(12), children: [
      _note('الهدف: محل شريك نشط على بعد ${d['targetKm']} كم أو أقل من كل حي. القياس على مراكز الأحياء المسجّلة (تقريبي).'),
      Card(child: Padding(padding: const EdgeInsets.all(14), child: Row(mainAxisAlignment: MainAxisAlignment.spaceAround, children: [
        Column(children: [Text('${d['covered']}/${d['districts']}', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900)), const Text('حي مغطى')]),
        Column(children: [Text('${plan.length}', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900)), const Text('محل يلزم تجنيده')]),
      ]))),
      _h('المحلات المقترح تجنيدها'),
      if (plan.isEmpty) _okBox('كل الأحياء مغطاة'),
      for (final c in plan)
        Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text('${c['name']} · ${c['craft']}', style: const TextStyle(fontWeight: FontWeight.w800))),
            if (c['contactedAt'] != null) const Chip(label: Text('تم التواصل', style: TextStyle(fontSize: 11)), visualDensity: VisualDensity.compact),
          ]),
          Text('يغطي: ${((c['covers'] ?? []) as List).join('، ')}', style: const TextStyle(fontSize: 12)),
          Wrap(spacing: 6, children: [
            if (c['text'] != null) OutlinedButton.icon(onPressed: () => copy('${c['text']}', 'الرسالة'), icon: const Icon(Icons.copy, size: 16), label: const Text('نسخ الرسالة')),
            if (c['wa'] != null) FilledButton.icon(style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => openExternal('${c['wa']}'), icon: const Icon(Icons.send, size: 16), label: const Text('واتساب')),
            if (c['mapUrl'] != null) TextButton(onPressed: () => openExternal('${c['mapUrl']}'), child: const Text('الخريطة')),
            if (c['id'] != null) TextButton(onPressed: () => act('/api/admin/coverage/${c['id']}/contacted', {if (c['contactedAt'] != null) 'undo': true}), child: Text(c['contactedAt'] != null ? 'تراجع' : 'تم التواصل')),
          ]),
        ]))),
      _h('الأحياء'),
      for (final r in rows)
        ListTile(dense: true, title: Text('${r['name']}'), subtitle: Text('${r['nearest'] ?? '—'}${r['nearestKm'] == null ? '' : ' · ${r['nearestKm']} كم'}'), trailing: Text(r['covered'] == true ? '✅' : '⚠️')),
    ]);
  }
}

// ───────────────────────── المسارات: تجنيد الأدوار ومهام المسوّق
class JourneysAdminScreen extends StatefulWidget {
  const JourneysAdminScreen({super.key});
  @override
  State<JourneysAdminScreen> createState() => _JourneysState();
}

class _JourneysState extends _AdminState<JourneysAdminScreen> {
  @override
  String get path => '/api/admin/journeys';
  @override
  String get title => 'المسارات والتجنيد';

  Future<void> _add(_Json d) async {
    final name = TextEditingController(), phone = TextEditingController(), craft = TextEditingController(), area = TextEditingController();
    final roles = _l(d['roles']);
    String role = roles.isNotEmpty ? '${roles.first['role']}' : '';
    final ok = await showDialog<bool>(context: context, builder: (_) => StatefulBuilder(builder: (ctx, set) => AlertDialog(
      title: const Text('إضافة شخص إلى مسار'),
      content: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [
        TextField(controller: name, decoration: const InputDecoration(labelText: 'الاسم')),
        TextField(controller: phone, keyboardType: TextInputType.phone, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'الجوال')),
        DropdownButtonFormField<String>(value: role, items: [for (final r in roles) DropdownMenuItem(value: '${r['role']}', child: Text('${r['name']}'))], onChanged: (v) => set(() => role = v ?? role)),
        TextField(controller: craft, decoration: const InputDecoration(labelText: 'الحرفة')),
        TextField(controller: area, decoration: const InputDecoration(labelText: 'الحي/المدينة')),
      ])),
      actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => Navigator.pop(ctx, true), child: const Text('إضافة'))],
    )));
    if (ok == true) await act('/api/admin/journeys', {'name': name.text, 'phone': phone.text, 'role': role, 'craft': craft.text, 'area': area.text});
  }

  @override
  Widget body(_Json d) {
    final items = _l(d['items']);
    return ListView(key: const Key('journeys_list'), padding: const EdgeInsets.all(12), children: [
      _note('لكل دور مسار خطوات: انسخ الرسالة أو افتح واتساب جاهزاً وأرسلها بيدك، وحين يردّ الشخص اضغط «وافق ← التالي». لا إرسال آلي.'),
      Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: FilledButton.icon(onPressed: () => _add(d), icon: const Icon(Icons.person_add_alt), label: const Text('إضافة شخص'))),
      _h('المتابعة (${items.length})'),
      if (items.isEmpty) const Padding(padding: EdgeInsets.all(20), child: Center(child: Text('لا أحد بعد'))),
      for (final c in items) _card(c),
      _h('مسار كل دور'),
      for (final r in _l(d['roles']))
        Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${r['name']}', style: const TextStyle(fontWeight: FontWeight.w800)),
          for (final e in _l(r['steps']).asMap().entries) Text('${e.key + 1}. ${e.value['title']}', style: const TextStyle(fontSize: 13)),
        ]))),
    ]);
  }

  Widget _card(_Json c) {
    final done = c['done'] == true; final cur = (c['current'] ?? {}) as Map;
    final text = '${cur['text'] ?? ''}';
    return Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text('${c['name']} · ${c['roleName']}', style: const TextStyle(fontWeight: FontWeight.w800)),
      Text('${c['phone'] ?? ''}', textDirection: TextDirection.ltr, style: const TextStyle(fontSize: 12)),
      Text(done ? '✓ اكتمل' : 'الخطوة ${(c['step'] ?? 0) + 1} من ${c['total']} — ${cur['title']}', style: const TextStyle(fontSize: 13)),
      if (!done && cur['awaits'] != null) Text('بانتظار: ${cur['awaits']}', style: const TextStyle(fontSize: 12, color: Colors.black54)),
      if (!done && text.isNotEmpty) Container(margin: const EdgeInsets.only(top: 6), padding: const EdgeInsets.all(8), decoration: BoxDecoration(color: const Color(0xFFEEF6EE), borderRadius: BorderRadius.circular(10)), child: Text(text, style: const TextStyle(fontSize: 13, height: 1.6))),
      Wrap(spacing: 6, children: [
        if (!done && text.isNotEmpty) OutlinedButton(onPressed: () => copy(text, 'الرسالة'), child: const Text('نسخ')),
        if (!done && c['phone'] != null) FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => openExternal('https://wa.me/${c['phone']}?text=${Uri.encodeComponent(text)}'), child: const Text('واتساب')),
        if (!done) FilledButton.tonal(style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => act('/api/admin/journeys/${c['id']}/next'), child: const Text('وافق ← التالي')),
        if ((c['step'] ?? 0) > 0) TextButton(onPressed: () => act('/api/admin/journeys/${c['id']}/back'), child: const Text('رجوع')),
        TextButton(onPressed: () => act('/api/admin/journeys/${c['id']}/delete', {}, 'حذف من المتابعة؟'), child: const Text('حذف', style: TextStyle(color: Colors.red))),
      ]),
    ])));
  }
}

// ───────────────────────── الميدان: مناطق المسوّق ومشرفوها
class FieldAdminScreen extends StatefulWidget {
  const FieldAdminScreen({super.key});
  @override
  State<FieldAdminScreen> createState() => _FieldState();
}

class _FieldState extends _AdminState<FieldAdminScreen> {
  String? did;
  @override
  String get path => did == null ? '/api/admin/field' : '/api/admin/field?district=$did';
  @override
  String get title => 'الميدان';

  @override
  Widget body(_Json d) {
    final dists = _l(d['districts']); final dd = d['district'] as Map<String, dynamic>?;
    return ListView(key: const Key('field_list'), padding: const EdgeInsets.all(12), children: [
      _note('اختر المنطقة لترى كل حرفة فيها ومشرفها. مهام التجنيد نفسها (الرسائل والمتابعة) في شاشة «المسارات والتجنيد».'),
      _h('المناطق'),
      Wrap(spacing: 6, runSpacing: 6, children: [
        for (final x in dists)
          ChoiceChip(label: Text('${x['name']} · ${x['filled']}/${x['total']} مشرفاً · ${x['reqs']} طلب'), selected: x['id'] == did, onSelected: (_) { setState(() { did = '${x['id']}'; data = null; }); load(); }),
      ]),
      if (dd != null) ...[
        _h('${dd['name']}'),
        for (final c in _l(dd['crafts']))
          Card(child: ListTile(
            title: Text('${c['name']}'),
            subtitle: Text(c['supervisor'] != null ? 'المشرف: ${c['supervisor']['shop']}' : (c['pending'] == true ? 'مرشَّح بانتظار الاعتماد' : 'لا مشرف بعد')),
            trailing: Icon(c['supervisor'] != null ? Icons.check_circle : Icons.radio_button_unchecked, color: c['supervisor'] != null ? Colors.green : Colors.black38),
          )),
      ],
    ]);
  }
}

// ───────────────────────── النظرة المباشرة (أرقام اللحظة ومفتاح الرسائل)
class LiveAdminScreen extends StatefulWidget {
  const LiveAdminScreen({super.key});
  @override
  State<LiveAdminScreen> createState() => _LiveState();
}

class _LiveState extends _AdminState<LiveAdminScreen> {
  @override
  String get path => '/api/admin/overview';
  @override
  String get title => 'نظرة مباشرة';

  Widget _stat(String l, dynamic v, {Color? c}) => Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(mainAxisSize: MainAxisSize.min, children: [
    Text('${v ?? 0}', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w900, color: c)), Text(l, style: const TextStyle(fontSize: 12), textAlign: TextAlign.center)])));

  @override
  Widget body(_Json o) {
    return ListView(key: const Key('live_list'), padding: const EdgeInsets.all(12), children: [
      if (o['messagingPaused'] == true) Card(color: const Color(0xFFFFE0E0), child: const Padding(padding: EdgeInsets.all(12), child: Text('⏸ الرسائل الخارجية موقوفة (مفتاح الإيقاف).'))),
      if (o['whatsappLive'] == false) _note('واتساب في الوضع التجريبي: لا تُرسل رسائل حقيقية.'),
      GridView.count(crossAxisCount: 3, shrinkWrap: true, physics: const NeverScrollableScrollPhysics(), childAspectRatio: 1.15, children: [
        _stat('عمال فارغون', o['free']), _stat('عمال مشغولون', o['busy']), _stat('متصلون', o['online']),
        _stat('طلبات نشطة', o['active']), _stat('بلا تغطية', o['waiting']), _stat('منتهية', o['done']),
        _stat('محلات مسجّلة', o['shopsRegistered']), _stat('مهتمّون', o['waitlist']),
        _stat('بانتظار التوثيق', o['pendingWorkers'], c: (o['pendingWorkers'] ?? 0) > 0 ? Colors.orange : null),
        _stat('نزاعات', o['disputes'], c: (o['disputes'] ?? 0) > 0 ? Colors.red : null),
      ]),
      if (o['joinUrl'] != null) ...[
        _h('رابط تسجيل الفنيين'),
        Card(child: ListTile(title: Text('${o['joinUrl']}', textDirection: TextDirection.ltr, style: const TextStyle(fontSize: 12)), trailing: Wrap(children: [
          IconButton(onPressed: () => copy('${o['joinUrl']}', 'الرابط'), icon: const Icon(Icons.copy)),
          IconButton(onPressed: () => openExternal('https://wa.me/?text=${Uri.encodeComponent('سجّل كفني في تطبيق معلم لتصلك طلبات صيانة قريبة منك، مجاناً: ${o['joinUrl']}')}'), icon: const Icon(Icons.send)),
        ]))),
      ],
    ]);
  }
}

// ───────────────────────── الذكاء الاصطناعي (حالة الوكيل وتعليماته)
class AiAdminScreen extends StatefulWidget {
  const AiAdminScreen({super.key});
  @override
  State<AiAdminScreen> createState() => _AiState();
}

class _AiState extends State<AiAdminScreen> {
  _Json? m;
  final text = TextEditingController();
  String? err;
  bool saving = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final r = await Future.wait([Api.get('/api/admin/messenger'), Api.get('/api/admin/ai/instructions')]);
      if (mounted) setState(() { m = r[0]; text.text = '${r[1]['text'] ?? ''}'; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _save() async {
    setState(() => saving = true);
    try {
      final r = await Api.post('/api/admin/ai/instructions', {'text': text.text});
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('${r['error'] ?? 'تم الحفظ، وتسري من الرسالة التالية'}')));
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
    if (mounted) setState(() => saving = false);
  }

  Widget _flag(bool ok, String l) => Chip(avatar: Icon(ok ? Icons.check_circle : Icons.cancel, size: 18, color: ok ? Colors.green : Colors.red), label: Text(l, style: const TextStyle(fontSize: 12)));

  @override
  Widget build(BuildContext context) {
    final d = m;
    return Scaffold(
      appBar: AppBar(title: const Text('الذكاء الاصطناعي')),
      body: d == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : ListView(key: const Key('ai_list'), padding: const EdgeInsets.all(12), children: [
              Wrap(spacing: 6, children: [_flag(d['ai'] == true, 'نموذج DeepSeek'), _flag(d['configured'] == true, 'Green API'), _flag(d['webhook'] == true, 'الويب هوك'), _flag(d['enabled'] == true, 'الإرسال الفعلي')]),
              Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text('الطابور ${d['queue']} · أُرسل اليوم ${d['sentToday']} / ${d['cap']}')),
              _h('تعليمات الوكيل'),
              const Text('هذا الملف يحدد ما يقوله الوكيل وما لا يقوله. أي تعديل يسري على الرسالة التالية. تُحفظ نسخة سابقة تلقائياً.', style: TextStyle(fontSize: 12, color: Colors.black54)),
              const SizedBox(height: 8),
              TextField(controller: text, maxLines: 18, decoration: const InputDecoration(border: OutlineInputBorder())),
              const SizedBox(height: 8),
              FilledButton(onPressed: saving ? null : _save, style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)), child: const Text('حفظ التعليمات')),
            ]),
    );
  }
}

// ───────────────────────── الصحة ومفتاح إيقاف الرسائل
class HealthAdminScreen extends StatefulWidget {
  const HealthAdminScreen({super.key});
  @override
  State<HealthAdminScreen> createState() => _HealthState();
}

class _HealthState extends _AdminState<HealthAdminScreen> {
  @override
  String get path => '/api/admin/health';
  @override
  String get title => 'صحة النظام';

  @override
  Widget body(_Json h) {
    String ago(dynamic t) => t is num ? '${((DateTime.now().millisecondsSinceEpoch - t) / 3600000).round()} ساعة' : 'لا توجد';
    final low = h['diskFreeMB'] is num && h['diskFreeMB'] < 2048;
    final paused = h['messagingPaused'] == true;
    Widget kv(String k, String v, {Color? c}) => ListTile(dense: true, title: Text(k), trailing: Text(v, style: TextStyle(fontWeight: FontWeight.w800, color: c)));
    return ListView(key: const Key('health_list'), padding: const EdgeInsets.all(12), children: [
      kv('مساحة القرص الحرة', h['diskFreeMB'] is num ? '${(h['diskFreeMB'] / 1024).toStringAsFixed(1)} GB' : '?', c: low ? Colors.red : null),
      kv('عمر آخر نسخة احتياطية', ago(h['lastBackup'])),
      kv('مدة التشغيل', '${h['uptimeMin']} د'),
      kv('حجم القاعدة', '${h['dbKB']} KB'),
      kv('رسائل هذا الشهر', '${h['outboxThisMonth']}'),
      _h('مفتاح الإيقاف'),
      Text(paused ? 'الرسائل الخارجية موقوفة.' : 'الرسائل الخارجية تعمل (وضع واتساب: ${h['whatsappLive'] == true ? 'حقيقي' : 'تجريبي'}).'),
      const SizedBox(height: 8),
      FilledButton(
        style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48), backgroundColor: paused ? null : Colors.red.shade700),
        onPressed: () => act('/api/admin/settings', {'messagingPaused': !paused}, paused ? 'استئناف الرسائل؟' : 'إيقاف كل الرسائل الخارجية؟'),
        child: Text(paused ? 'استئناف الرسائل' : 'إيقاف كل الرسائل الخارجية'),
      ),
      _h('آخر الأخطاء'),
      if (_l(h['errors']).isEmpty) _okBox('لا أخطاء مسجّلة'),
      for (final x in _l(h['errors'])) ListTile(dense: true, title: Text('${x['msg']}', style: const TextStyle(fontSize: 12)), subtitle: Text(_when(x['at']))),
    ]);
  }
}

// ───────────────────────── سجل العمليات
class AuditAdminScreen extends StatefulWidget {
  const AuditAdminScreen({super.key});
  @override
  State<AuditAdminScreen> createState() => _AuditState();
}

class _AuditState extends _AdminState<AuditAdminScreen> {
  @override
  String get path => '/api/admin/audit';
  @override
  String get title => 'سجل العمليات';

  @override
  Widget body(_Json d) {
    final items = _l(d['items']);
    if (items.isEmpty) return ListView(children: const [Padding(padding: EdgeInsets.all(40), child: Center(child: Text('لا شيء بعد')))]);
    return ListView.separated(key: const Key('audit_list'), padding: const EdgeInsets.all(12), itemCount: items.length, separatorBuilder: (_, __) => const Divider(height: 1), itemBuilder: (_, i) {
      final x = Map<String, dynamic>.of(items[i])..remove('at')..remove('what');
      return ListTile(dense: true, title: Text('${items[i]['what']}', style: const TextStyle(fontWeight: FontWeight.w700)), subtitle: Text('${_when(items[i]['at'])}\n${x.isEmpty ? '' : x.toString()}', style: const TextStyle(fontSize: 11)));
    });
  }
}

// ───────────────────────── الصادر (رسائل المحلات المسجّلة)
class OutboxAdminScreen extends StatefulWidget {
  const OutboxAdminScreen({super.key});
  @override
  State<OutboxAdminScreen> createState() => _OutboxState();
}

class _OutboxState extends _AdminState<OutboxAdminScreen> {
  @override
  String get path => '/api/admin/outbox';
  @override
  String get title => 'الرسائل الصادرة';

  @override
  Widget body(_Json d) {
    final items = _l(d['items']);
    return ListView(key: const Key('outbox_list'), padding: const EdgeInsets.all(12), children: [
      _note('رسائل مسجّلة للمحلات. الوضع التجريبي لا يرسل شيئاً فعلياً.'),
      if (items.isEmpty) const Padding(padding: EdgeInsets.all(30), child: Center(child: Text('لا رسائل'))),
      for (final o in items)
        ListTile(dense: true, title: Text('${o['to']} · ${o['template']}'), subtitle: Text(_when(o['at'])), trailing: Text(o['error'] != null ? '${o['error']}' : (o['live'] == true ? 'أُرسل' : 'تجريبي'), style: TextStyle(fontSize: 12, color: o['error'] != null ? Colors.red : null))),
    ]);
  }
}

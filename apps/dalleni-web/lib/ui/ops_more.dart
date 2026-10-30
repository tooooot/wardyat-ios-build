import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:flutter/services.dart';
import '../api.dart';
import '../native.dart';
import '../main.dart' show session;
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'dmap.dart';
import 'ext.dart';

/// أقسام كانت في لوحة الويب فقط وانتقلت إلى التطبيق (1.3.0): الوساطة، التغطية، المسارات والميدان،
/// النظرة المباشرة، الذكاء الاصطناعي، الصحة، السجل، الصادر. كلها فوق واجهات /api/admin نفسها.

typedef _Json = Map<String, dynamic>;

bool get _isOwner { final r = '${session.user?['staff']?['role'] ?? ''}'; return r == 'owner' || r == 'ops'; }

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
        OutlinedButton.icon(key: const Key('pick_contact'), onPressed: () async {
          final c = await Native.pickContactFn();
          if (c == null) { if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('اختيار جهة الاتصال متاح في التطبيق على الجوال فقط'))); return; }
          set(() { name.text = c['name'] ?? ''; phone.text = c['phone'] ?? ''; });
        }, icon: const Icon(Icons.contacts_outlined), label: const Text('من جهات الاتصال')),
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
        if (!done && cur['kind'] == 'nominate' && c['nominated'] == null) FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => act('/api/admin/journeys/${c['id']}/nominate', {}, 'ترشيح «${c['name']}» ليستلم المنطقة؟'), child: const Text('رشّحه مشرفاً')),
        if (c['nominated'] != null && (c['nominated'] as Map)['approvedAt'] == null && _isOwner) FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(88, 44), backgroundColor: Colors.green.shade700), onPressed: () => act('/api/admin/journeys/${c['id']}/approve', {}, 'اعتماد «${c['name']}» مشرفاً؟ يصبح شريكاً ويستقبل طلبات المنطقة.'), child: const Text('اعتمده مشرفاً')),
        if (c['nominated'] != null && (c['nominated'] as Map)['approvedAt'] == null && !_isOwner) const Chip(label: Text('رُشّح بانتظار اعتماد المدير', style: TextStyle(fontSize: 11)), visualDensity: VisualDensity.compact),
        if (!done && !(cur['kind'] == 'nominate' && c['nominated'] == null)) FilledButton.tonal(style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => act('/api/admin/journeys/${c['id']}/next'), child: const Text('وافق ← التالي')),
        if (!done) TextButton(onPressed: () => act('/api/admin/journeys/${c['id']}/later'), child: const Text('لاحقاً')),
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
  List<_Json> ivs = [], mcs = [];
  @override
  String get path => did == null ? '/api/admin/field' : '/api/admin/field?district=$did';
  @override
  String get title => 'الميدان';

  @override
  Future<void> load() async {
    await super.load();
    if (did == null) return;
    try {
      final a = await Api.get('/api/admin/investors'); final m = await Api.get('/api/admin/merchants?district=$did');
      if (mounted) setState(() { ivs = _l(a['items']).where((x) => x['districtId'] == did).toList(); mcs = _l(m['items']); });
    } on ApiError catch (e) {
      if (mounted) say(e.message);
    }
  }

  Future<void> _ask(String title, List<(String, bool)> fields, Future<void> Function(List<String>) go, {List<String>? init}) async {
    final cs = [for (var i = 0; i < fields.length; i++) TextEditingController(text: init != null ? init[i] : '')];
    final ok = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(
      title: Text(title),
      content: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [
        for (var i = 0; i < fields.length; i++) TextField(controller: cs[i], keyboardType: fields[i].$2 ? TextInputType.number : TextInputType.text, decoration: InputDecoration(labelText: fields[i].$1)),
      ])),
      actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => Navigator.pop(ctx, true), child: const Text('حفظ'))],
    ));
    if (ok == true) await go([for (final c in cs) c.text.trim()]);
  }

  Widget _cand(_Json x, _Json craft, String dname) {
    final st = (x['stage'] as Map?)?.cast<String, dynamic>();
    final cur = (st?['current'] as Map?) ?? {};
    final text = '${cur['text'] ?? ''}';
    return Padding(padding: const EdgeInsets.only(top: 8), child: Container(padding: const EdgeInsets.all(10), decoration: BoxDecoration(color: const Color(0xFFF4F6FB), borderRadius: BorderRadius.circular(10)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text('${x['name']}', style: const TextStyle(fontWeight: FontWeight.w700)),
      Text('${x['km']} كم${st == null ? '' : st['done'] == true ? ' · اكتمل ✓' : ' · الخطوة ${(st['step'] ?? 0) + 1}/${st['total']} — ${cur['title']}'}', style: const TextStyle(fontSize: 12, color: Colors.black54)),
      if (st != null && st['done'] != true && cur['awaits'] != null) Text('ينتظر: ${cur['awaits']}', style: const TextStyle(fontSize: 12, color: Colors.black54)),
      Wrap(spacing: 6, children: [
        if (st == null) FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => act('/api/admin/journeys', {'name': x['name'], 'phone': x['phone'], 'role': 'area', 'craft': craft['name'], 'area': dname, 'shopId': x['id'], 'districtId': did, 'craftId': craft['id']}), child: const Text('ابدأ مساره')),
        if (st != null && st['done'] != true && text.isNotEmpty) OutlinedButton(onPressed: () => copy(text, 'الرسالة'), child: const Text('نسخ')),
        if (st != null && st['done'] != true && text.isNotEmpty) FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => openExternal('https://wa.me/${x['phone']}?text=${Uri.encodeComponent(text)}'), child: const Text('واتساب')),
        if (st != null && st['done'] != true) FilledButton.tonal(style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => act('/api/admin/journeys/${st['id']}/next'), child: const Text('وافق ← التالي')),
        if (x['mapUrl'] != null) TextButton(onPressed: () => openExternal('${x['mapUrl']}'), child: const Text('الخريطة')),
      ]),
    ])));
  }

  Widget _investor(_Json x) {
    final cac = (x['cac'] ?? {}) as Map, er = (x['earnings'] ?? {}) as Map;
    return Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text('${x['name']}', style: const TextStyle(fontWeight: FontWeight.w800)),
      Text('ميزانية ${x['budget']} ريال/شهر · تكلفة العميل ${cac['used']} · أقصى تكلفة مربحة ${x['breakEvenCac']}${x['losing'] == true ? ' — يخسّر بهذه التكلفة' : ''}', style: TextStyle(fontSize: 12, color: x['losing'] == true ? Colors.red : Colors.black54)),
      Text('عمولته: ${er['orders']} طلب · مستحق ${er['earned']} · سُوّي ${er['paidOut']} · الرصيد ${er['balance']}', style: const TextStyle(fontSize: 13)),
      Wrap(spacing: 6, children: [
        OutlinedButton(onPressed: () => openExternal('${x['panel']}'), child: const Text('لوحته')),
        OutlinedButton(onPressed: () => copy('${x['panel']}', 'الرابط'), child: const Text('نسخ الرابط')),
        TextButton(onPressed: () => _ask('الميزانية الشهرية (ريال)', [('الميزانية', true)], (v) async { await act('/api/admin/investors/${x['id']}/update', {'budget': v[0]}); }, init: ['${x['budget']}']), child: const Text('تعديل الميزانية')),
        TextButton(onPressed: () => _ask('تسجيل صرف إعلان', [('المبلغ المصروف', true), ('القناة', false), ('عملاء جدد', true)], (v) async { await act('/api/admin/investors/${x['id']}/spend', {'amount': v[0], 'channel': v[1], 'newCustomers': v[2]}); }), child: const Text('سجّل الصرف')),
        if (_isOwner && (er['balance'] ?? 0) > 0) FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => act('/api/admin/investors/${x['id']}/payout', {'amount': er['balance']}, 'تسجيل صرف ${er['balance']} ريال للمستثمر؟ (قيد في الدفتر فقط؛ حوّل المبلغ بنفسك)'), child: const Text('سوِّ الرصيد')),
      ]),
    ])));
  }

  @override
  Widget body(_Json d) {
    final dists = _l(d['districts']); final dd = d['district'] as Map<String, dynamic>?;
    final cust = _l(d['customers']);
    return ListView(key: const Key('field_list'), padding: const EdgeInsets.all(12), children: [
      _note('اختر المنطقة: ترى كل حرفة ومرشحيها، ولكل مرشح مرحلته وزر واحد يحرّكه (نسخ أو واتساب يدوي ثم «وافق ← التالي»). لا إرسال تلقائي.'),
      _h('المنطقة'),
      DropdownButtonFormField<String>(
        key: const Key('field_district'), value: did, isExpanded: true, hint: const Text('اختر المنطقة'),
        decoration: const InputDecoration(border: OutlineInputBorder()),
        items: [for (final x in dists) DropdownMenuItem(value: '${x['id']}', child: Text('${x['name']} · ${x['filled']}/${x['total']} مشرفاً · ${x['reqs']} طلب', overflow: TextOverflow.ellipsis))],
        onChanged: (v) { if (v == null) return; setState(() { did = v; data = null; ivs = []; mcs = []; }); load(); },
      ),
      if (dd != null) ...[
        _h('${dd['name']}'),
        for (final c in _l(dd['crafts']))
          Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(child: Text('${c['name']}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15))),
              Icon(c['supervisor'] != null ? Icons.check_circle : Icons.radio_button_unchecked, color: c['supervisor'] != null ? Colors.green : Colors.black38),
            ]),
            if (c['supervisor'] != null) Text('المشرف: ${c['supervisor']['shop']}${c['supervisor']['stage'] == null ? '' : (c['supervisor']['stage']['done'] == true ? ' · اكتمل مساره ✓' : ' · الخطوة ${(c['supervisor']['stage']['step'] ?? 0) + 1}/${c['supervisor']['stage']['total']}')}', style: const TextStyle(fontSize: 13)),
            if (c['supervisor'] == null && c['pending'] != null) ...[
              Text('مرشَّح بانتظار الاعتماد: ${c['pending']['name']} (رشّحه ${c['pending']['by']})', style: const TextStyle(fontSize: 13)),
              if (_isOwner) FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(88, 44), backgroundColor: Colors.green.shade700), onPressed: () => act('/api/admin/journeys/${c['pending']['id']}/approve', {}, 'اعتماد «${c['pending']['name']}» مشرفاً لهذه الخانة؟'), child: const Text('اعتمده الآن')),
            ],
            if (c['supervisor'] == null) ...[
              if (_l(c['candidates']).isEmpty) const Text('لا مرشحين قريبين', style: TextStyle(fontSize: 12)),
              if (_l(c['candidates']).isNotEmpty) _cand(_l(c['candidates']).first, c, '${dd['name']}'),
              if (_l(c['candidates']).length > 1) ExpansionTile(tilePadding: EdgeInsets.zero, title: Text('مرشحون آخرون (${_l(c['candidates']).length - 1})', style: const TextStyle(fontSize: 13)), children: [for (final x in _l(c['candidates']).skip(1)) _cand(x, c, '${dd['name']}')]),
            ],
          ]))),
        _h('مستثمر الحي'),
        _note('لكل حي مستثمر بلوحة برابط خاص فيها أرقام الحي والتكلفة والأرباح المتوقعة بصراحة. تنفّذ إعلاناته من ميزانيته وتسجّل ما صرفته فعلاً.'),
        if (ivs.isEmpty) const Padding(padding: EdgeInsets.all(8), child: Text('لا مستثمر لهذا الحي بعد')),
        for (final x in ivs) _investor(x),
        OutlinedButton.icon(onPressed: () => _ask('مستثمر جديد لحي ${dd['name']}', [('الاسم', false), ('الجوال', false), ('ميزانية التسويق شهرياً', true)], (v) async { await act('/api/admin/investors', {'name': v[0], 'phone': v[1], 'districtId': did, 'budget': v[2]}); }), icon: const Icon(Icons.add), label: const Text('إنشاء لوحة مستثمر')),
        _h('تجار مرشّحون لاستثمار الحي (${mcs.length})'),
        if (mcs.isNotEmpty) _note('مرتّبون بحجم نشاطهم وقربهم من الحي. لا نعرف رأس مالهم ولا رغبتهم؛ هم أسماء للاتصال فقط.'),
        for (final m in mcs.take(10))
          Card(child: ListTile(
            title: Text('${m['name']}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
            subtitle: Text('${m['kind']} · الدرجة ${m['score']} · ${((m['reasons'] ?? []) as List).join(' · ')}', style: const TextStyle(fontSize: 12)),
            trailing: m['queued'] == true ? const Text('في قائمتك', style: TextStyle(fontSize: 11)) : TextButton(onPressed: () => act('/api/admin/journeys', {'name': m['name'], 'phone': m['phone'], 'role': 'investor', 'craft': '', 'area': dd['name'], 'districtId': did}), child: const Text('رشّحه')),
          )),
        _h('عملاء المنطقة (${cust.length})'),
        if (cust.isEmpty) const Text('لا عملاء بطلبات في هذه المنطقة بعد', style: TextStyle(fontSize: 12)),
        for (final c in cust) ListTile(dense: true, title: Text('${c['name']}'), subtitle: Text('${c['requests']} طلب · ${c['craft'] ?? ''} — ${c['status']}')),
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

// ───────────────────────── الحي الحالي: نُقفله ثم ننتقل للذي بعده، وبجانبه مسار ملاحقة الطلب خارجه
class StageAdminScreen extends StatefulWidget {
  const StageAdminScreen({super.key});
  @override
  State<StageAdminScreen> createState() => _StageState();
}

class _StageState extends _AdminState<StageAdminScreen> {
  @override
  String get path => '/api/admin/stage';
  @override
  String get title => 'إقفال الحي';

  static const _stTxt = {'none': 'لم ينضم محل', 'joined': 'منضم · ينقصه صورة الباركود', 'placed': 'منضم والباركود موضوع'};

  Future<void> _photo(_Json z) async {
    try {
      final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1200, imageQuality: 75);
      if (x == null) return;
      await act('/api/admin/stage/qr', {'shopId': z['shopId'], 'image': 'data:image/jpeg;base64,${base64Encode(await x.readAsBytes())}'});
    } catch (_) {
      say('تعذّر اختيار الصورة');
    }
  }

  Widget _cand(_Json c, String contactPath) {
    final inv = (c['invite'] as Map?)?.cast<String, dynamic>();
    final id = '${c['id'] ?? c['shopId']}';
    return Padding(padding: const EdgeInsets.only(top: 8), child: Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(color: const Color(0xFFF4F6FB), borderRadius: BorderRadius.circular(10)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text('${c['name']}', style: const TextStyle(fontWeight: FontWeight.w700)),
        Text('${c['km']} كم${c['contactedAt'] != null ? ' · تم التواصل' : ''}', style: const TextStyle(fontSize: 12, color: Colors.black54)),
        Wrap(spacing: 6, children: [
          if (inv != null) OutlinedButton.icon(onPressed: () => copy('${inv['text']}', 'الرسالة'), icon: const Icon(Icons.copy, size: 16), label: const Text('نسخ')),
          if (inv != null) FilledButton.icon(style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => openExternal('${inv['wa']}'), icon: const Icon(Icons.send, size: 16), label: const Text('واتساب')),
          if (c['mapUrl'] != null) TextButton(onPressed: () => openExternal('${c['mapUrl']}'), child: const Text('الخريطة')),
          TextButton(onPressed: () => act(contactPath.replaceAll('{id}', id), contactPath.contains('coverage') ? {if (c['contactedAt'] != null) 'undo': true} : {'shopId': id, if (c['contactedAt'] != null) 'sent': false}), child: Text(c['contactedAt'] != null ? 'تراجع' : 'تم التواصل')),
        ]),
      ])));
  }

  @override
  Widget body(_Json d) {
    final cur = d['current'] as Map?;
    final slots = _l(d['slots']), chase = _l(d['chase']), closed = _l(d['closed']), queue = _l(d['queue']);
    return ListView(key: const Key('stage_list'), padding: const EdgeInsets.all(12), children: [
      if (cur == null) _okBox('أُقفلت كل الأحياء') else ...[
        Card(child: Padding(padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('الحي الحالي: ${cur['name']}', key: const Key('stage_current'), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900)),
          const SizedBox(height: 6),
          Text('${d['placed']} من ${d['total5']} حرف مكتملة (محل + باركود) · أُقفل ${d['closedCount']} من ${d['total']} حياً', style: const TextStyle(fontSize: 13)),
          const SizedBox(height: 8),
          ClipRRect(borderRadius: BorderRadius.circular(8), child: LinearProgressIndicator(value: (d['total5'] as num) == 0 ? 0 : (d['placed'] as num) / (d['total5'] as num), minHeight: 10)),
          const SizedBox(height: 10),
          FilledButton(key: const Key('stage_close'), style: FilledButton.styleFrom(minimumSize: const Size(160, 48)), onPressed: d['canClose'] == true ? () => act('/api/admin/stage/close', {}, 'تأكيد إقفال حي ${cur['name']} والانتقال للحي التالي؟') : null, child: const Text('أقفل الحي وانتقل للتالي')),
          if (d['canClose'] != true) const Padding(padding: EdgeInsets.only(top: 6), child: Text('يُفتح الزر حين تكتمل الحرف الخمس', style: TextStyle(fontSize: 12, color: Colors.black54))),
        ]))),
        for (final z in slots)
          Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(child: Text('${z['craftName']}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15))),
              Text(z['state'] == 'placed' ? '✅' : z['state'] == 'joined' ? '🟡' : '⚪'),
            ]),
            Text(_stTxt['${z['state']}'] ?? '', style: const TextStyle(fontSize: 12, color: Colors.black54)),
            if (z['state'] != 'none') ...[
              Text('${z['shop']}', style: const TextStyle(fontWeight: FontWeight.w600)),
              if (z['state'] == 'placed') Padding(padding: const EdgeInsets.only(top: 6), child: ClipRRect(borderRadius: BorderRadius.circular(10), child: Image.network('${Api.base}/api/admin/stage/qr/${z['shopId']}/image?v=${(z['qr'] as Map)['at']}', headers: Api.authHeaders, height: 100, width: double.infinity, fit: BoxFit.cover, errorBuilder: (_, _, _) => const Text('تعذّر عرض الصورة')))),
              Wrap(spacing: 6, children: [
                OutlinedButton.icon(onPressed: () => _photo(z), icon: const Icon(Icons.add_a_photo_outlined, size: 18), label: Text(z['state'] == 'placed' ? 'استبدل الصورة' : 'صورة الباركود في المحل')),
                if (z['state'] == 'placed') TextButton(onPressed: () => act('/api/admin/stage/qr/remove', {'shopId': z['shopId']}, 'حذف الصورة وإرجاع الحرفة إلى «ينقصه صورة»؟'), child: const Text('رفض الصورة')),
              ]),
            ],
            if (z['state'] == 'none') ...[
              if (_l(z['candidates']).isEmpty) const Text('لا محلات مرشحة قريبة من هذا الحي', style: TextStyle(fontSize: 12)),
              if (_l(z['candidates']).isNotEmpty) _cand(_l(z['candidates']).first, '/api/admin/coverage/{id}/contacted'),
              if (_l(z['candidates']).length > 1) ExpansionTile(tilePadding: EdgeInsets.zero, title: Text('مرشحون آخرون (${_l(z['candidates']).length - 1})', style: const TextStyle(fontSize: 13)), children: [for (final c in _l(z['candidates']).skip(1)) _cand(c, '/api/admin/coverage/{id}/contacted')]),
            ],
          ]))),
        if (queue.isNotEmpty) _note('التالي بالترتيب: ${queue.take(3).map((q) => q['name']).join('، ')}'),
      ],
      _h('ملاحقة الطلب خارج الحي'),
      if (chase.isEmpty) _okBox('لا طلبات تنتظر خارج الحي الحالي') else _note('${d['chaseTotal']} طلب في ${chase.length} مجموعة (حي × حرفة). جنّد لها محلاً دون أن يشغلك عن الحي الحالي.'),
      for (final g in chase)
        Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${g['area']} · ${g['craftName']}', style: const TextStyle(fontWeight: FontWeight.w800)),
          Text('${g['count']} طلب ينتظر', style: const TextStyle(fontSize: 12, color: Colors.black54)),
          if (_l(g['candidates']).isEmpty) const Text('لا مرشحون بعد', style: TextStyle(fontSize: 12)),
          if (_l(g['candidates']).isNotEmpty) _cand(_l(g['candidates']).first, '/api/admin/expansion/contact'),
          if (_l(g['candidates']).length > 1) ExpansionTile(tilePadding: EdgeInsets.zero, title: const Text('مرشح آخر', style: TextStyle(fontSize: 13)), children: [for (final c in _l(g['candidates']).skip(1)) _cand(c, '/api/admin/expansion/contact')]),
        ]))),
      if (closed.isNotEmpty) ...[
        _h('الأحياء المقفولة'),
        for (final c in closed) ListTile(dense: true, leading: const Icon(Icons.check_circle, color: Colors.green), title: Text('${c['name']}')),
      ],
    ]);
  }
}

// ───────────────────────── الشركاء: مشرفو المناطق (محلات وأفراد)، إيقاف واستئناف وتسوية الحصة
class PartnersAdminScreen extends StatefulWidget {
  const PartnersAdminScreen({super.key});
  @override
  State<PartnersAdminScreen> createState() => _PartnersState();
}

class _PartnersState extends _AdminState<PartnersAdminScreen> {
  @override
  String get path => '/api/admin/partners';
  @override
  String get title => 'الشركاء';

  Future<void> _add() async {
    final n = TextEditingController(), ph = TextEditingController(), ar = TextEditingController();
    final ok = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(
      title: const Text('إضافة شريك'),
      content: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [
        TextField(controller: n, decoration: const InputDecoration(labelText: 'اسم الشريك / المحل')),
        TextField(controller: ph, keyboardType: TextInputType.phone, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'الجوال 05xxxxxxxx')),
        TextField(controller: ar, decoration: const InputDecoration(labelText: 'المنطقة (مثل: شمال جدة)')),
      ])),
      actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => Navigator.pop(ctx, true), child: const Text('إضافة'))],
    ));
    if (ok == true) await act('/api/admin/partners', {'name': n.text, 'phone': ph.text, 'area': ar.text});
  }

  @override
  Widget body(_Json d) {
    final items = _l(d['items']);
    return ListView(key: const Key('partners_list'), padding: const EdgeInsets.all(12), children: [
      _note('شريك المنطقة (محل أو فرد) يجنّد فنيين برابط خاص ويكفلهم، ويربح ${d['sponsorFlat']} ريالاً على كل طلب مكتمل لأي فني من فريقه، بلا سقف زمني. عمولة المنصة ثابتة ${d['platformFlat']} ريال لكل طلب. الدفتر تراكمي والصرف يدوي.'),
      if (_isOwner) Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: FilledButton.icon(onPressed: _add, icon: const Icon(Icons.add_business_outlined), label: const Text('إضافة شريك'))),
      if (items.isEmpty) const Padding(padding: EdgeInsets.all(20), child: Center(child: Text('لا شركاء بعد'))),
      for (final x in items)
        Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text('${x['name']}${x['shop'] != null ? ' · ${x['shop']}' : ''}', style: const TextStyle(fontWeight: FontWeight.w800))),
            if (x['status'] != 'active') const Chip(label: Text('موقوف', style: TextStyle(fontSize: 11)), visualDensity: VisualDensity.compact),
          ]),
          Text('${x['area'] ?? ''} · الفريق ${x['verified']}/${x['workers']}${(x['pending'] ?? 0) > 0 ? ' · ${x['pending']} بانتظار' : ''} · ${x['jobs']} عمل', style: const TextStyle(fontSize: 12, color: Colors.black54)),
          Text('الحصة المتراكمة ${x['money']['accrued']} ريال · المصروف ${x['money']['paid']} ريال', style: const TextStyle(fontSize: 13)),
          Wrap(spacing: 6, children: [
            if (x['panel'] != null) OutlinedButton(onPressed: () => openExternal('${x['panel']}'), child: const Text('لوحته')),
            if (x['wa'] != null) OutlinedButton(onPressed: () => openExternal('${x['wa']}'), child: const Text('واتساب')),
            if (x['recruit'] != null) TextButton(onPressed: () => copy('${x['recruit']}', 'رابط التجنيد'), child: const Text('رابط التجنيد')),
            if (_isOwner && x['status'] == 'active') TextButton(onPressed: () => act('/api/admin/partners/${x['id']}/suspend', {}, 'إيقاف الشريك؟ يُسحب توثيق عماله غير المقيَّمين.'), child: const Text('إيقاف', style: TextStyle(color: Colors.red))),
            if (_isOwner && x['status'] != 'active') TextButton(onPressed: () => act('/api/admin/partners/${x['id']}/resume'), child: const Text('استئناف')),
            if (_isOwner && (x['money']['accrued'] ?? 0) > 0) FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => act('/api/admin/partners/${x['id']}/settle', {}, 'تعليم ${x['money']['accrued']} ريال كمصروفة؟ (يسجَّل في الدفتر فقط؛ حوّل المبلغ بنفسك)'), child: const Text('تسوية')),
          ]),
        ]))),
    ]);
  }
}

// ───────────────────────── الخريطة الحية: الفنيون والطلبات والمحلات المسجّلة
class LiveMapScreen extends StatefulWidget {
  const LiveMapScreen({super.key});
  @override
  State<LiveMapScreen> createState() => _LiveMapState();
}

class _LiveMapState extends _AdminState<LiveMapScreen> {
  final _mc = MapController();
  @override
  String get path => '/api/admin/map';
  @override
  String get title => 'الخريطة الحية';

  static const _col = {'free': Color(0xFF2E9B57), 'busy': Color(0xFFFBAA3A), 'offline': Color(0xFF9AA3B5)};
  static const _lbl = {'free': 'فارغ', 'busy': 'مشغول', 'offline': 'غير متصل'};

  Marker _dot(num lat, num lng, Color c, double r, VoidCallback? tap) => Marker(point: LatLng(lat.toDouble(), lng.toDouble()), width: r * 2, height: r * 2, child: GestureDetector(onTap: tap, child: Container(decoration: BoxDecoration(color: c, shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 2)))));

  @override
  Widget body(_Json d) {
    final ws = _l(d['workers']), rs = _l(d['requests']), ss = _l(d['shops']).where((s) => s['status'] == 'registered' || s['status'] == 'responsible' || s['status'] == null).take(300).toList();
    return Column(key: const Key('livemap'), children: [
      Expanded(child: DMap(controller: _mc, layers: [
        MarkerLayer(markers: [
          for (final s in ss) if (s['lat'] != null) _dot(s['lat'], s['lng'], const Color(0x88555555), 5, null),
          for (final r in rs) if (r['lat'] != null) _dot(r['lat'], r['lng'], const Color(0xFFD84315), 11, () => say('طلب ${r['craft']} · ${r['status']}')),
          for (final w in ws) _dot(w['lat'], w['lng'], _col['${w['state']}'] ?? _col['offline']!, 9, () => say('${w['name']} · ${_lbl['${w['state']}'] ?? ''}${w['verified'] == true ? ' · موثّق' : ''}')),
        ]),
      ])),
      Padding(padding: const EdgeInsets.all(10), child: Wrap(spacing: 14, children: [
        for (final e in _lbl.entries) Row(mainAxisSize: MainAxisSize.min, children: [Icon(Icons.circle, size: 12, color: _col[e.key]), const SizedBox(width: 4), Text(e.value, style: const TextStyle(fontSize: 12))]),
        const Row(mainAxisSize: MainAxisSize.min, children: [Icon(Icons.circle, size: 12, color: Color(0xFFD84315)), SizedBox(width: 4), Text('طلب', style: TextStyle(fontSize: 12))]),
        Text('${ws.length} فني · ${rs.length} طلب', style: const TextStyle(fontSize: 12, color: Colors.black54)),
      ])),
    ]);
  }
}

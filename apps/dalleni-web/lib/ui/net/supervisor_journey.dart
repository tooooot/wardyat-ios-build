// رحلة المشرف الأولى: خيار واحد على الشاشة، التالي ثم التالي، حتى يرسل دعوات ثلاثة محلات.
// الحالة تأتي من الخادم، فإن انقطع المشرف عاد إلى الخطوة نفسها حين يفتح التطبيق.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../../main.dart' show navy;
import '../../native.dart';
import '../ext.dart';
import '../send_invite.dart';
import 'common.dart';

class SupervisorJourney extends StatefulWidget {
  const SupervisorJourney({super.key, required this.journey, required this.onExit, required this.onLater});
  final Map<String, dynamic> journey;
  /// ينتهي المشرف من الرحلة ويدخل التطبيق كاملاً
  final VoidCallback onExit;
  /// «لاحقاً»: يدخل الآن وتعود إليه الرحلة في المرة القادمة
  final VoidCallback onLater;
  @override
  State<SupervisorJourney> createState() => _SupervisorJourneyState();
}

class _SupervisorJourneyState extends State<SupervisorJourney> {
  late Map<String, dynamic> j = widget.journey;
  bool busy = false;
  int si = 0;   // المقترح المعروض الآن

  int get goal => (j['goal'] as num?)?.toInt() ?? 3;
  int get sent => (j['sent'] as num?)?.toInt() ?? 0;
  List<Map<String, dynamic>> get unsent => maps(j['unsent']);
  bool get done => j['done'] == true;
  List<Map<String, dynamic>> get suggest => maps(j['suggest']);
  Map<String, dynamic>? get shown => suggest.isEmpty ? null : suggest[si % suggest.length];

  Future<void> _refresh() async {
    try {
      final n = await Api.get('/api/admin/journey');
      if (mounted) setState(() => j = n);
    } catch (_) {}
  }

  /// يرسل الدعوة في واتساب ثم يسجّلها مرسلة (الإرسال بيده دائماً)
  Future<void> _send(Map<String, dynamic> inv) async {
    await sendInvite(context, '${inv['wa']}');
    if (!mounted || !await confirmDidSend(context, '${inv['name'] ?? ''}')) return;
    await call(context, () => Api.post('/api/admin/invites/${inv['id']}/sent', {}));
    if (mounted) await _refresh();
  }

  /// محل مقترح من خريطة حيّه: الخادم يجهّز الدعوة، ثم يرسلها المشرف بيده
  Future<void> _inviteSuggested(Map<String, dynamic> s) async {
    setState(() => busy = true);
    final r = await call(context, () => Api.post('/api/admin/areas/${s['district']}/invite', {'shopId': s['shopId']}));
    if (!mounted) return;
    setState(() => busy = false);
    final inv = r?['invite'];
    if (inv is! Map) return;
    await _send(Map<String, dynamic>.from(inv));
  }

  Future<void> _add(String name, String phone) async {
    setState(() => busy = true);
    final r = await call(context, () => Api.post('/api/admin/invites', {'type': 'shop', 'items': [{'name': name, 'phone': phone}]}));
    if (!mounted) return;
    setState(() => busy = false);
    if (r == null) return;
    final added = maps(r['added']);
    if (added.isEmpty) return toast(context, '${maps(r['failed']).firstOrNull?['error'] ?? 'تعذّرت الإضافة'}');
    await _send(added.first);
  }

  Future<void> _pick() async {
    final c = await Native.pickContactFn();
    if (!mounted) return;
    if (c == null) return toast(context, 'لم تُضف جهة اتصال${Native.pickNote.isEmpty ? '' : ' (${Native.pickNote})'}. اكتب الاسم والرقم');
    await _add(c['name'] ?? '', c['phone'] ?? '');
  }

  Future<void> _manual() async {
    final name = TextEditingController(), phone = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('اكتب بيانات المحل'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(key: const Key('jr_name'), controller: name, decoration: InputDecoration(labelText: tr('اسم المحل أو صاحبه'))),
          TextField(key: const Key('jr_phone'), controller: phone, keyboardType: TextInputType.phone, decoration: InputDecoration(labelText: tr('الجوال'), hintText: '05xxxxxxxx')),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
          FilledButton(key: const Key('jr_manual_ok'), onPressed: () => Navigator.pop(ctx, true), child: const Text('التالي')),
        ],
      ),
    );
    if (ok == true && name.text.trim().isNotEmpty && phone.text.trim().length >= 9 && mounted) await _add(name.text.trim(), phone.text.trim());
  }

  Widget _dots() => Row(key: const Key('jr_dots'), mainAxisAlignment: MainAxisAlignment.center, children: [
        for (var k = 0; k < goal; k++)
          Container(margin: const EdgeInsets.symmetric(horizontal: 6), width: 34, height: 10, decoration: BoxDecoration(borderRadius: BorderRadius.circular(6), color: k < sent ? const Color(0xFF2E9E5B) : k == sent && !done ? const Color(0xFFFB8C00) : const Color(0xFFDFE3EE))),
      ]);

  @override
  Widget build(BuildContext context) {
    final String title, sub, button;
    final VoidCallback? action;
    final Key key;
    if (done) {
      title = 'أحسنت! أرسلتَ $goal دعوات';
      sub = 'بقي أن يفتح أصحاب المحلات الرابط. تتبّعهم من «الأشخاص»، ودخلك يظهر في «اليوم».';
      button = 'ادخل إلى التطبيق';
      action = widget.onExit;
      key = const Key('jr_exit');
    } else if (unsent.isNotEmpty) {
      final u = unsent.first;
      title = 'أرسل دعوة ${u['name']}';
      sub = 'أضفتَه ولم تُرسل له الدعوة بعد. اضغط وأرسلها في واتساب.';
      button = 'أرسل الدعوة';
      action = busy ? null : () => _send(u);
      key = const Key('jr_send');
    } else {
      title = sent == 0 ? 'أضف أول محل في حيّك' : 'أضف المحل ${sent + 1} من $goal';
      final sg = shown;
      if (sg != null) {
        sub = '${sg['name']}\n${sg['craft'] ?? ''} · من خريطة ${sg['districtName'] ?? 'حيّك'}\nأرسل له الدعوة بالواتساب، وتأخذ 2 ريال عن كل طلب من محلاتك.';
        button = 'أرسل الدعوة إلى ${sg['name']}';
        action = busy ? null : () => _inviteSuggested(sg);
        key = const Key('jr_suggest');
      } else {
        sub = 'اختر صاحب المحل من جهات اتصالك، وترسل له الدعوة بالواتساب. تأخذ 2 ريال عن كل طلب من محلاتك.';
        button = 'اختر من جهاتي';
        action = busy ? null : _pick;
        key = const Key('jr_add');
      }
    }
    final cur = shown;
    final bool pickMode = !done && unsent.isEmpty && cur != null;
    final Widget content = pickMode ? _pickContent(cur) : Column(children: [
      Icon(done ? Icons.celebration_outlined : Icons.storefront, size: 76, color: navy),
      const SizedBox(height: 18),
      Text(title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w900)),
      const SizedBox(height: 10),
      Text(sub, textAlign: TextAlign.center, style: const TextStyle(fontSize: 16, color: muted, height: 1.5)),
    ]);
    return Scaffold(
      key: const Key('supervisor_journey'),
      appBar: AppBar(title: const Text('أضف محلاتك')),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(22),
          child: Column(children: [
            const SizedBox(height: 12),
            _dots(),
            const SizedBox(height: 6),
            Text('$sent من $goal', style: const TextStyle(color: muted, fontWeight: FontWeight.w700)),
            const SizedBox(height: 10),
            Expanded(child: pickMode ? SingleChildScrollView(child: content) : Center(child: SingleChildScrollView(child: content))),
            const SizedBox(height: 10),
            FilledButton(key: key, style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(60), backgroundColor: const Color(0xFF12805C), foregroundColor: Colors.white, textStyle: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800)), onPressed: action, child: Text(button)),
            const SizedBox(height: 6),
            if (!pickMode && !done) ..._moreLinks(),
          ]),
        ),
      ),
    );
  }

  List<Widget> _moreLinks() => [
        if (suggest.isNotEmpty && unsent.isEmpty) TextButton(key: const Key('jr_pick'), onPressed: busy ? null : _pick, child: const Text('اختر من جهاتي')),
        TextButton(key: const Key('jr_manual'), onPressed: busy ? null : _manual, child: const Text('اكتب الاسم والجوال بدل ذلك')),
        Padding(padding: const EdgeInsets.only(top: 4), child: OutlinedButton.icon(key: const Key('jr_later'), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)), onPressed: widget.onLater, icon: const Icon(Icons.login, size: 18), label: const Text('ادخل التطبيق وأضف لاحقاً'))),
      ];

  /// المرشحون كلهم بطاقات متساوية: اضغط أي بطاقة فتتركّز (إطار أخضر وتفاصيلها ورابط خريطتها) ويصير الزر السفلي لها
  Widget _pickContent(Map<String, dynamic> cur) {
    final total = (j['candidates'] as num?)?.toInt() ?? suggest.length;
    final idx = si % suggest.length;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(sent == 0 ? 'أضف أول محل في حيّك' : 'أضف المحل ${sent + 1} من $goal', textAlign: TextAlign.center, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w900)),
      const SizedBox(height: 8),
      Text('في ${cur['districtName'] ?? 'حيّك'} $total محلاً مرشحاً من الخريطة، الأعلى ترشيحاً أولاً. اضغط أي محل لتختاره، وافتحه على الخريطة وتحقق منه قبل أن ترسل.', key: const Key('jr_total'), textAlign: TextAlign.center, style: const TextStyle(color: muted, height: 1.5)),
      const SizedBox(height: 12),
      for (var k = 0; k < suggest.length; k++) _candCard(k, k == idx),
      const SizedBox(height: 6),
      Wrap(alignment: WrapAlignment.center, children: _moreLinks()),
    ]);
  }

  Widget _candCard(int k, bool on) {
    final c = suggest[k];
    final rating = (c['rating'] as num?)?.toDouble();
    final reviews = (c['reviews'] as num?)?.toInt() ?? 0;
    final facts = [
      if (rating != null) '★ ${rating.toStringAsFixed(1)}${reviews > 0 ? ' من $reviews تقييماً' : ''}',
      if (c['km'] != null) 'يبعد ${c['km']} كم',
    ].join(' · ');
    final map = '${c['mapUrl'] ?? ''}';
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Material(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        child: InkWell(
          key: Key('jr_cand_$k'),
          borderRadius: BorderRadius.circular(14),
          onTap: () => setState(() => si = k),
          child: Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), border: Border.all(color: on ? const Color(0xFF12805C) : const Color(0xFFD5DAE6), width: on ? 2.5 : 1)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                if (k == 0) Container(margin: const EdgeInsetsDirectional.only(end: 8), padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), decoration: BoxDecoration(color: const Color(0xFF12805C), borderRadius: BorderRadius.circular(10)), child: const Text('الأعلى ترشيحاً', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 12))),
                if (on) const Icon(Icons.check_circle, color: Color(0xFF12805C), size: 20),
                const Spacer(),
                Text('${c['score']}%', key: Key('jr_score_$k'), style: TextStyle(fontSize: on ? 24 : 18, fontWeight: FontWeight.w900, color: const Color(0xFF12805C))),
              ]),
              const SizedBox(height: 4),
              Text('${c['name']}', style: TextStyle(fontSize: on ? 19 : 16.5, fontWeight: FontWeight.w900)),
              Text('${c['craft'] ?? ''}${facts.isEmpty ? '' : ' · $facts'}', style: const TextStyle(color: muted, fontSize: 13.5)),
              if (on) ...[
                const SizedBox(height: 6),
                const Text('نسبة الترشيح من تقييم الخريطة وعدد من قيّموه وقربه من مركز الحي.', style: TextStyle(fontSize: 12.5, color: muted)),
                if (map.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: OutlinedButton.icon(key: const Key('jr_map'), onPressed: () => safeOpen(context, map), icon: const Icon(Icons.map_outlined), label: const Text('افتحه على الخريطة وتحقق منه'))),
              ],
            ]),
          ),
        ),
      ),
    );
  }
}

/// تفتح الرحلة من أي بطاقة (اليوم أو «حيّي» في صفحة المحل): تجلب حالتها من الخادم ثم تعرضها
class JourneyPage extends StatefulWidget {
  const JourneyPage({super.key});
  @override
  State<JourneyPage> createState() => _JourneyPageState();
}

class _JourneyPageState extends State<JourneyPage> {
  Map<String, dynamic>? j;
  String? err;

  @override
  void initState() {
    super.initState();
    Api.get('/api/admin/journey').then((v) { if (mounted) setState(() => j = v); }).catchError((Object e) { if (mounted) setState(() => err = '$e'); return <String, dynamic>{}; });
  }

  @override
  Widget build(BuildContext context) => j == null
      ? Scaffold(appBar: AppBar(title: const Text('أضف محلاتك')), body: Center(child: err == null ? const CircularProgressIndicator() : Text(err!)))
      : SupervisorJourney(journey: j!, onExit: () => Navigator.of(context).pop(), onLater: () => Navigator.of(context).pop());
}

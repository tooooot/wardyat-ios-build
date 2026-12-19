// ملف المشكلة: محادثة واحدة للطلب وكل زياراته، وكل دور يرى ما يخصه (الخادم يصفّي).
import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:image_picker/image_picker.dart';
import '../api.dart';
import '../main.dart' show navy, session;
import '../realtime.dart';
import 'ext.dart';
import 'af_screen.dart' show openAf;
import 'ops_request.dart';
import 'net/common.dart';
import 'open_notice.dart';
import 'tickets_admin.dart';
import 'voice_widgets.dart';
import 'widgets.dart' show RequestPhotos;
import 'dm_screen.dart' show openDm, sideColor;
import 'closing_report.dart' show askClosingReport;
import 'location.dart';
import 'chase_screen.dart' show ChaseOrderBar;
import 'services.dart' show showBillSheet;

Future<void> openCase(BuildContext c, String requestId) => Navigator.of(c).push(MaterialPageRoute(builder: (_) => CaseScreen(requestId: requestId)));

/// اختيار صورة للإرسال (قابل للاستبدال في الاختبارات)
Future<String?> Function(ImageSource) pickPhoto = (src) async {
  final x = await ImagePicker().pickImage(source: src, maxWidth: 1024, imageQuality: 70);
  return x == null ? null : 'data:image/jpeg;base64,${base64Encode(await x.readAsBytes())}';
};

Widget casePhoto(BuildContext c, String path, {double size = 150}) {
  final url = '${Api.base}$path';
  return GestureDetector(
    onTap: () => showDialog<void>(context: c, builder: (_) => Dialog(insetPadding: const EdgeInsets.all(12), child: InteractiveViewer(child: Image.network(url, headers: Api.authHeaders, fit: BoxFit.contain)))),
    child: ClipRRect(
      borderRadius: BorderRadius.circular(10),
      child: Image.network(url, headers: Api.authHeaders, width: size, height: size, fit: BoxFit.cover, errorBuilder: (_, _, _) => Container(width: size, height: size, color: Colors.black12, child: const Icon(Icons.image_outlined))),
    ),
  );
}

const _moneyLabel = {'customer_claim': 'أطالب باسترداد مبلغ', 'worker_claim': 'أطالب بأجرتي', 'refund': 'سجّل: رددت للعميل', 'paid_worker': 'سجّل: دفعت للفني'};

class CaseScreen extends StatefulWidget {
  const CaseScreen({super.key, required this.requestId});
  final String requestId;
  @override
  State<CaseScreen> createState() => _CaseState();
}

class _CaseState extends State<CaseScreen> {
  Map<String, dynamic>? data;
  Map<String, dynamic>? _dm;
  String? err;
  int tab = 0;
  bool _note = false, _sending = false;
  final _openGroups = <int>{};
  final _text = TextEditingController();
  final _scroll = ScrollController();
  StreamSubscription<RtEvent>? _sub;
  Timer? _poll;

  String get _path => '/api/me/case/${widget.requestId}';

  /// العميل يحوّل الطلب إلى شكوى: يختار السبب (إجراء لا كتابة حرة) ثم يُفتح ملف الإجراء
  Future<void> _complain(Map<String, dynamic> d) async {
    const cats = {'quality': 'العمل غير مكتمل أو عاد الخلل', 'no_show': 'لم يحضر الفني', 'price': 'خلاف على السعر', 'behavior': 'سلوك غير لائق', 'other': 'أخرى'};
    final pick = await showModalBottomSheet<String>(context: context, builder: (c) => SafeArea(child: Column(mainAxisSize: MainAxisSize.min, children: [
      const Padding(padding: EdgeInsets.all(14), child: Text('ما المشكلة؟', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
      for (final e in cats.entries) ListTile(key: Key('complain_${e.key}'), title: Text(e.value), onTap: () => Navigator.pop(c, e.key)),
    ])));
    if (pick == null || !mounted) return;
    try {
      await Api.post('/api/requests/${d['complainId']}/complain', {'category': pick, 'text': cats[pick]});
      if (!mounted) return;
      await load();
      if (mounted) await openAf(context, widget.requestId);
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  @override
  void initState() {
    super.initState();
    load();
    _poll = Timer.periodic(const Duration(seconds: 20), (_) => load(quiet: true));
    _sub = Realtime.events.listen((e) {
      if (e.type == 'chat' || e.type == 'request') load(quiet: true);
    });
  }

  @override
  void dispose() {
    _poll?.cancel();
    _sub?.cancel();
    _text.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _apply(Map<String, dynamic> j) {
    final grew = data == null || maps(j['items']).length > maps(data!['items']).length;
    setState(() { data = j; err = null; });
    if (grew) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (_scroll.hasClients && tab == 0) _scroll.jumpTo(_scroll.position.maxScrollExtent);
      });
    }
  }

  Future<void> load({bool quiet = false}) async {
    try {
      final j = await Api.get(_path);
      if (mounted) _apply(j);
      final dm = await Api.get('$_path/dm').catchError((_) => <String, dynamic>{});
      if (mounted) setState(() => _dm = dm);
    } on ApiError catch (e) {
      if (mounted && !quiet) setState(() => err = e.message);
    }
  }

  Future<bool> _post(String sub, Map<String, dynamic> body) async {
    setState(() => _sending = true);
    final j = await call(context, () => Api.post('$_path/$sub', body));
    if (!mounted) return false;
    setState(() => _sending = false);
    if (j == null) return false;
    _apply(j);
    return true;
  }

  Future<void> _send({String? photo, String? voice, int? sec}) async {
    final t = _text.text.trim();
    if ((t.isEmpty && photo == null && voice == null) || _sending) return;
    final ok = await _post('msg', {'text': t, 'photo': ?photo, 'voice': ?voice, 'sec': ?sec, if (_note) 'note': true});
    if (ok) _text.clear();
  }

  Future<void> _photo() async {
    final src = await showModalBottomSheet<ImageSource>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          ListTile(leading: const Icon(Icons.photo_camera_outlined), title: const Text('الكاميرا'), onTap: () => Navigator.pop(ctx, ImageSource.camera)),
          ListTile(leading: const Icon(Icons.photo_library_outlined), title: const Text('المعرض'), onTap: () => Navigator.pop(ctx, ImageSource.gallery)),
        ]),
      ),
    );
    if (src == null) return;
    try {
      final p = await pickPhoto(src);
      if (p != null && mounted) await _send(photo: p);
    } catch (_) {
      if (mounted) toast(context, 'تعذّر اختيار الصورة');
    }
  }

  Future<void> _money(String kind) async {
    final team = maps(data!['team']);
    final amount = TextEditingController();
    var who = team.isEmpty ? '' : '${team.last['id']}';
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, set) => AlertDialog(
          title: Text(_moneyLabel[kind]!),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            if (kind == 'paid_worker')
              Wrap(spacing: 6, children: [for (final w in team) ChoiceChip(label: Text('${w['name']}'), selected: who == '${w['id']}', onSelected: (_) => set(() => who = '${w['id']}'))]),
            TextField(key: const Key('case_amount'), controller: amount, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: tr('المبلغ (ريال)'))),
          ]),
          actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(key: const Key('case_amount_ok'), onPressed: () => Navigator.pop(ctx, true), child: const Text('سجّل'))],
        ),
      ),
    );
    if (ok != true || !mounted) return;
    await _post('money', {'kind': kind, 'amount': num.tryParse(amount.text.trim()) ?? 0, if (kind == 'paid_worker') 'workerId': who});
  }

  Future<void> _propose() async {
    var action = 'redo_same';
    final amount = TextEditingController(), note = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, set) => AlertDialog(
          title: const Text('اقتراحك للإدارة'),
          content: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              Wrap(spacing: 6, runSpacing: 6, children: [
                for (final o in const [('redo_same', 'إصلاح من الفني نفسه'), ('replacement', 'فني بديل'), ('refund', 'استرداد مبلغ'), ('reject', 'الشكوى لا تثبت')])
                  ChoiceChip(key: Key('pr_${o.$1}'), label: Text(o.$2), selected: action == o.$1, onSelected: (_) => set(() => action = o.$1)),
              ]),
              if (action == 'refund') TextField(key: const Key('pr_amount'), controller: amount, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: tr('المبلغ (ريال)'))),
              TextField(key: const Key('pr_note'), controller: note, decoration: InputDecoration(labelText: tr('ماذا وجدت؟'))),
            ]),
          ),
          actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(key: const Key('pr_ok'), onPressed: () => Navigator.pop(ctx, true), child: const Text('ارفعه للإدارة'))],
        ),
      ),
    );
    if (ok != true || !mounted) return;
    await _post('propose', {'action': action, 'amount': num.tryParse(amount.text.trim()) ?? 0, 'note': note.text.trim()});
  }

  Widget _chip(String t, {bool red = false}) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(color: red ? guideRed : const Color(0xFFEDF0F7), borderRadius: BorderRadius.circular(14)),
        child: Text(t, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: red ? Colors.white : navy)),
      );

  Widget _header(Map<String, dynamic> d) {
    final h = Map<String, dynamic>.from(d['header'] as Map);
    return Container(
      width: double.infinity,
      color: Colors.white,
      padding: const EdgeInsets.fromLTRB(12, 8, 12, 4),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Wrap(spacing: 6, runSpacing: 6, children: [
          _chip('الزيارات ${h['visits']}'),
          _chip('الفنيون ${h['techs']}'),
          _chip('اليوم ${h['days']}'),
          if (h['complaint'] != null) _chip('${h['complaint']}', red: h['complaint'] != 'شكوى مغلقة'),
        ]),
        if (h['with'] != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text('الآن عند: ${h['with']}', key: const Key('case_with'), style: const TextStyle(fontWeight: FontWeight.w800))),
        if (d['proposal'] != null) Container(key: const Key('case_proposal'), width: double.infinity, margin: const EdgeInsets.only(top: 4), padding: const EdgeInsets.all(8), color: taskFill, child: Text('اقتراح ${(d['proposal'] as Map)['by']}: ${(d['proposal'] as Map)['label']}${'${(d['proposal'] as Map)['note']}'.isEmpty ? '' : ' · ${(d['proposal'] as Map)['note']}'}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13))),
        if (d['sponsor'] != null) SwitchListTile(key: const Key('case_sponsor'), dense: true, contentPadding: EdgeInsets.zero, title: Text('اسمح للكفيل بالإضافة: ${(d['sponsor'] as Map)['name']}', style: const TextStyle(fontSize: 13)), value: (d['sponsor'] as Map)['canWrite'] == true, onChanged: (v) => _post('sponsor', {'allow': v})),
        Row(children: [
          for (final (i, t) in const [(0, 'المحادثة'), (1, 'التسلسل'), (2, 'الزيارات'), (3, 'المال')])
            Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 3, vertical: 4),
                child: ChoiceChip(key: Key('case_tab_$i'), showCheckmark: false, padding: const EdgeInsets.symmetric(horizontal: 2, vertical: 6), labelPadding: EdgeInsets.zero, label: Center(child: FittedBox(fit: BoxFit.scaleDown, child: Text(t, maxLines: 1))), selected: tab == i, onSelected: (_) => setState(() => tab = i)),
              ),
            ),
        ]),
      ]),
    );
  }

  /// «الدور على من الآن»: جملة واحدة أعلى المحادثة، حمراء إن تأخر الأمر
  Widget _turn(Map<String, dynamic> d) {
    final t = d['turn'];
    final wr = d['workerReport'];
    if (wr is Map && wr['open'] == true) {   // بلاغ الفني المفتوح أعلى الطلب لأصحاب القرار والفني
      return Container(key: const Key('case_wreport'), width: double.infinity, padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9), color: const Color(0xFFFDE0DC),
          child: Row(children: [
            const Icon(Icons.report_problem_outlined, size: 22, color: guideRed), const SizedBox(width: 8),
            Expanded(child: Text('بلاغ من الفني: ${wr['category']}${'${wr['text'] ?? ''}'.isNotEmpty ? ' · «${wr['text']}»' : ''}', style: const TextStyle(fontWeight: FontWeight.w800, color: guideRed))),
          ]));
    }
    final s = d['sat'];
    if (s is Map && s['level'] != 'grey') {   // الإدارة: رضا العميل أعلى الطلب بلونه وسببه (قرار المالك 2026-12-10)
      final c = _satColor[s['level']] ?? navy;
      return Container(key: const Key('case_sat'), width: double.infinity, padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9), color: c.withValues(alpha: .12),
          child: Row(children: [
            Icon(s['level'] == 'green' ? Icons.sentiment_satisfied_alt : s['level'] == 'red' ? Icons.sentiment_very_dissatisfied : Icons.sentiment_neutral, size: 22, color: c), const SizedBox(width: 8),
            Expanded(child: Text('رضا العميل: ${s['label']} · ${((s['why'] ?? []) as List).join(' · ')}', style: TextStyle(fontWeight: FontWeight.w800, color: c))),
          ]));
    }
    if (t is! Map || '${t['text']}'.isEmpty) return const SizedBox.shrink();
    final hot = t['hot'] == true;
    final who = '${t['who']}';
    return Container(
      key: const Key('case_turn'), width: double.infinity, padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
      color: hot ? const Color(0xFFFDE0DC) : const Color(0xFFE6ECFF),
      child: Row(children: [
        Icon(hot ? Icons.notifications_active : Icons.flag_outlined, size: 20, color: hot ? guideRed : navy),
        const SizedBox(width: 8),
        Expanded(child: Text(who.isEmpty ? '${t['text']}' : 'الدور على $who: ${t['text']}', style: TextStyle(fontWeight: FontWeight.w800, color: hot ? guideRed : navy))),
      ]),
    );
  }

  /// عرض فني: اسمه ومحله وتقييمه وسعره، ومن اختاره العميل مؤشَّر
  Widget _offer(Map<String, dynamic> m) {
    final rating = m['rating'] == null ? '' : ' · ★ ${(m['rating'] as num).toStringAsFixed(1)}${(m['ratingCount'] ?? 0) > 0 ? ' (${m['ratingCount']})' : ''}';
    return Align(
      alignment: AlignmentDirectional.centerEnd,
      child: Container(
        key: Key('offer_${m['workerId']}'), margin: const EdgeInsets.symmetric(vertical: 4), padding: const EdgeInsets.all(10),
        constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * .82),
        decoration: BoxDecoration(color: m['chosen'] == true ? const Color(0xFFD4F0E0) : Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: m['chosen'] == true ? const Color(0xFF12805C) : const Color(0xFFD5DAEA))),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${m['name']}', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: navy)),
          Text('عرض ${m['price']} ريال', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
          Text('${m['shopName'] != null ? 'محله: ${m['shopName']}' : 'بلا محل'}$rating${(m['jobs'] ?? 0) > 0 ? ' · ${m['jobs']} مهمة' : ''}', style: const TextStyle(fontSize: 12.5, color: Color(0xFF454E66))),
          if (m['chosen'] == true) const Text('✔ اختاره العميل', style: TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF12805C))),
        ]),
      ),
    );
  }

  Widget _item(Map<String, dynamic> m) {
    final type = '${m['type']}';
    final text = '${m['text'] ?? ''}';
    if (type == 'offer') return _offer(m);
    if (type == 'sys' && m['actor'] is Map) {
      final a = m['actor'] as Map; final party = _partyOf('${a['side']}');
      return Center(
        child: InkWell(
          key: Key('act_line_${m['id']}'),
          onTap: party == null ? null : () => _dmTo(party),
          child: Container(
            margin: const EdgeInsets.symmetric(vertical: 4),
            padding: const EdgeInsetsDirectional.fromSTEB(4, 3, 10, 3),
            constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * .9),
            decoration: BoxDecoration(color: m['flag'] == true ? const Color(0xFFFDEDEA) : const Color(0xFFFFFDF4), borderRadius: BorderRadius.circular(16), border: Border.all(color: m['flag'] == true ? const Color(0xFFF3C1BA) : const Color(0xFFF1E3B3))),
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              CircleAvatar(radius: 11, backgroundColor: sideColor('${a['side']}'), child: Text('${a['name']}'.characters.first, style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w800))),
              const SizedBox(width: 6),
              Flexible(child: Text.rich(TextSpan(children: [TextSpan(text: '${a['name']} (${a['role']}): ', style: const TextStyle(fontWeight: FontWeight.w800)), TextSpan(text: text)]), style: const TextStyle(fontSize: 12.5))),
              const SizedBox(width: 6),
              Text(_hm(m['at'] as num?), style: const TextStyle(fontSize: 10.5, color: muted)),
            ]),
          ),
        ),
      );
    }
    if (type == 'sys' || type == 'money') {
      final color = type == 'money' ? taskFill : m['ok'] == true ? const Color(0xFFD4F0E0) : m['flag'] == true ? const Color(0xFFFDE0DC) : const Color(0xFFE3E7F2);
      return Center(
        child: Container(
          margin: const EdgeInsets.symmetric(vertical: 5),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
          decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(10)),
          child: Text(text, textAlign: TextAlign.center, style: const TextStyle(fontSize: 13)),
        ),
      );
    }
    final note = type == 'note', report = type == 'report', mine = m['mine'] == true;
    final bg = note ? const Color(0xFFFFF7D6) : m['from'] == 'admin' ? const Color(0xFFEFE3FF) : m['from'] == 'shop' ? const Color(0xFFE6ECFF) : m['from'] == 'est' ? const Color(0xFFFFE9D6) : mine ? const Color(0xFFDCF3E8) : Colors.white;
    final base = '$_path/file';
    return Align(
      alignment: mine ? AlignmentDirectional.centerStart : AlignmentDirectional.centerEnd,
      child: Container(
        margin: const EdgeInsets.symmetric(vertical: 3),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * .82),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(14), border: note ? Border.all(color: const Color(0xFFD1A400)) : null, boxShadow: const [BoxShadow(color: Colors.black12, blurRadius: 2)]),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          GestureDetector(
            onTap: mine || note ? null : () => _dmTo(_partyOf(_fromSide['${m['from']}'] ?? '', workerId: m['workerId'] as String?)),
            child: Text(note ? 'ملاحظة داخلية · ${m['name']}' : '${m['name']}', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: navy)),
          ),
          if (report) ...[
            const Text('تقرير زيارة', style: TextStyle(fontWeight: FontWeight.w900)),
            if ('${m['fault'] ?? ''}'.isNotEmpty) Text('العطل: ${m['fault']}'),
            Text('النتيجة: ${m['resultName']}', style: TextStyle(fontWeight: FontWeight.w900, color: m['result'] == 'done' ? const Color(0xFF12805C) : guideRed)),
          ],
          if (m['id'] == 'open') RequestPhotos(id: '${m['requestId']}', n: (m['photos'] ?? 0) as int, video: m['video'] == true, size: 96, base: '/api/requests/${m['requestId']}'),
          if (m['photo'] != null) Padding(padding: const EdgeInsets.symmetric(vertical: 3), child: casePhoto(context, '$base/${m['photo']}')),
          if (m['voice'] != null) VoiceBubble(path: '$base/${m['voice']}', sec: (m['sec'] as num?)?.toInt()),
          if (text.isNotEmpty) Text(text, style: const TextStyle(height: 1.4)),
        ]),
      ),
    );
  }

  Widget _visits(Map<String, dynamic> d) => ListView(padding: const EdgeInsets.all(12), children: [
        for (final v in maps(d['visits']))
          Card(
            child: ListTile(
              leading: CircleAvatar(backgroundColor: navy, foregroundColor: Colors.white, child: Text('${v['n']}')),
              title: Text('${v['name']}', style: const TextStyle(fontWeight: FontWeight.w800)),
              subtitle: Text('أرسل: ${v['sent']}'),
              trailing: Text('${v['result']}', style: TextStyle(fontWeight: FontWeight.w900, color: v['good'] == true ? const Color(0xFF12805C) : v['bad'] == true ? guideRed : muted)),
            ),
          ),
      ]);

  Widget _moneyTab(Map<String, dynamic> d) {
    final rows = maps(d['money']);
    return ListView(padding: const EdgeInsets.all(12), children: [
      if (rows.isEmpty) const Padding(padding: EdgeInsets.all(24), child: Center(child: Text('لا مبالغ مسجّلة'))),
      for (final r in rows)
        Card(
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${r['text']}', style: const TextStyle(fontWeight: FontWeight.w800)),
              if (r['kind'] == 'refund' || r['kind'] == 'paid_worker') Text(r['confirmed'] == true ? 'أكّد المستلم ✓' : 'لم يؤكده المستلم بعد', style: const TextStyle(color: muted)),
              if (r['needsMe'] == true) FilledButton(key: Key('case_got_${r['id']}'), onPressed: () => _post('money/${r['id']}', {}), child: const Text('استلمته ✓')),
            ]),
          ),
        ),
      for (final k in (d['moneyKinds'] as List)) Padding(padding: const EdgeInsets.only(top: 6), child: OutlinedButton(key: Key('case_money_$k'), onPressed: () => _money('$k'), child: Text(_moneyLabel[k]!))),
      const Padding(padding: EdgeInsets.only(top: 10), child: Text('التطبيق يسجّل ولا يحوّل مالاً. كل مبلغ يؤكده من استلمه.', style: TextStyle(color: muted, fontSize: 13))),
    ]);
  }

  Widget _bottom(Map<String, dynamic> d) {
    final canSend = d['canSend'] == true, canNote = d['canNote'] == true;
    if (!canSend) _note = canNote;
    final acts = <Widget>[
      if (d['canSendTech'] == true) FilledButton(key: const Key('case_send_tech'), style: FilledButton.styleFrom(minimumSize: const Size(0, 42)), onPressed: () => openNotice(context, {'kind': 'shop_ticket', 'ticketId': d['ticketId']}).then((_) => load()), child: const Text('أرسل فنياً')),
      if (d['canDecide'] == true) FilledButton(key: const Key('case_decide'), style: FilledButton.styleFrom(minimumSize: const Size(0, 42)), onPressed: () => openAf(context, widget.requestId).then((_) => load()), child: const Text('قرار وإغلاق')),
      if (d['canPropose'] == true) FilledButton(key: const Key('case_propose'), style: FilledButton.styleFrom(minimumSize: const Size(0, 42)), onPressed: _propose, child: const Text('اقترح حلاً')),
      for (final c in maps(d['calls'])) OutlinedButton.icon(style: OutlinedButton.styleFrom(minimumSize: const Size(0, 42)), onPressed: () => safeOpen(context, waUrl('${c['phone']}')), icon: const Icon(Icons.chat, size: 18), label: Text('${c['label']}')),
    ];
    return SafeArea(
      top: false,
      child: Container(
        color: Colors.white,
        padding: const EdgeInsets.fromLTRB(8, 4, 8, 6),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          // صف واحد: الأزرار ومعها مفتاح الملاحظة الداخلية
          if (acts.isNotEmpty || (canSend && canNote))
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: Wrap(spacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
                ...acts,
                if (canSend && canNote) FilterChip(key: const Key('case_note'), label: const Text('ملاحظة داخلية'), selected: _note, onSelected: (v) => setState(() => _note = v)),
              ]),
            ),
          // ردود سريعة بنقرة (من المحادثة القديمة): للعميل والفني فقط
          if (canSend && !_note && (d['role'] == 'c' || d['role'] == 't'))
            SizedBox(height: 40, child: ListView(key: const Key('case_quick'), scrollDirection: Axis.horizontal, children: [
              for (final q in (d['role'] == 't' ? const ['في الطريق إليك', 'وصلت', 'أحتاج موقعك بدقة'] : const ['أين أنت الآن؟', 'أنا أمام الباب', 'تمام، بانتظارك']))
                Padding(padding: const EdgeInsetsDirectional.only(end: 8), child: ActionChip(label: Text(q), onPressed: _sending ? null : () { _text.text = q; _send(); })),
            ])),
          if (canSend || canNote)
            Row(children: [
              MicButton(onDone: (data, sec) => _send(voice: data, sec: sec)),
              IconButton(key: const Key('case_photo'), tooltip: tr('إرفاق صورة'), onPressed: _sending ? null : _photo, icon: const Icon(Icons.add_a_photo_outlined)),
              Expanded(
                child: TextField(
                  key: const Key('case_text'),
                  controller: _text,
                  minLines: 1,
                  maxLines: 3,
                  decoration: InputDecoration(hintText: _note ? 'ملاحظة لا يراها العميل ولا الفني' : 'اكتب رسالة…', border: OutlineInputBorder(borderRadius: BorderRadius.circular(22)), contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10)),
                ),
              ),
              const SizedBox(width: 6),
              IconButton.filled(key: const Key('case_send'), onPressed: _sending ? null : _send, icon: const Icon(Icons.send)),
            ]),
        ]),
      ),
    );
  }

  // ===== المراسلة الخاصة: صور المشاركين، وضغطة تفتح محادثة خاصة (قرار المالك 2026-12-10) =====
  static const _fromSide = {'customer': 'c', 'worker': 't', 'shop': 's', 'admin': 'm', 'area': 'a', 'est': 'e'};

  String? _partyOf(String side, {String? workerId}) {
    final ps = maps(_dm?['people']).map((x) => '${x['party']}').toList();
    if (side == 't') return workerId != null && ps.contains('t.$workerId') ? 't.$workerId' : ps.where((p) => p.startsWith('t.')).firstOrNull;
    return ps.contains(side) ? side : null;
  }

  void _dmTo(String? party) {
    if (party == null) return;
    openDm(context, widget.requestId, party).then((_) => load(quiet: true));
  }

  Widget _people() {
    final ps = maps(_dm?['people']); final ev = maps(_dm?['evidence']);
    if (ps.isEmpty && ev.isEmpty) return const SizedBox.shrink();
    return Container(
      key: const Key('case_people'),
      color: Colors.white,
      height: 84,
      child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6), children: [
        for (final p in ps)
          InkWell(
            key: Key('dm_${p['party']}'),
            onTap: () => _dmTo('${p['party']}'),
            child: SizedBox(width: 66, child: Column(children: [
              Badge(isLabelVisible: ((p['unread'] ?? 0) as num) > 0, label: Text('${p['unread']}'), backgroundColor: const Color(0xFF25A35A),
                  child: CircleAvatar(radius: 17, backgroundColor: sideColor('${p['party']}'), child: Text('${p['name']}'.characters.first, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800)))),
              Text('${p['name']}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800)),
              Text('${p['role']}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 10, color: muted)),
            ])),
          ),
        if (ev.isNotEmpty)
          InkWell(
            key: const Key('dm_evidence'),
            onTap: () => showModalBottomSheet(context: context, builder: (c) => SafeArea(child: Column(mainAxisSize: MainAxisSize.min, children: [
                  const Padding(padding: EdgeInsets.all(12), child: Text('محادثات خاصة في هذا الطلب (دليل للشكوى، قراءة فقط)', style: TextStyle(fontWeight: FontWeight.w800))),
                  for (final e in ev) ListTile(key: Key('dm_ev_${e['key']}'), leading: const Icon(Icons.lock_outline), title: Text('${e['names']}'), subtitle: Text('${e['count']} رسالة'), onTap: () { Navigator.pop(c); _dmTo('${e['key']}'); }),
                ]))),
            child: const SizedBox(width: 74, child: Column(children: [CircleAvatar(radius: 17, backgroundColor: Color(0xFFFDE3E0), child: Icon(Icons.lock_outline, color: guideRed, size: 18)), Text('الخاصة', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800)), Text('دليل', style: TextStyle(fontSize: 10, color: muted))])),
          ),
      ]),
    );
  }

  // ===== بطاقات الإجراءات، والتسلسل الزمني، وإجراءات الدور بضغطة (قرار المالك 2026-12-10) =====
  static const _cardEv = {'enroute', 'arrived', 'quoted', 'awaiting_payment', 'done', 'cancelled', 'reassigned', 'expired', 'sat', 'review'};
  static const _satColor = {'green': Color(0xFF12805C), 'amber': Color(0xFFB7791F), 'red': Color(0xFFC5392B), 'grey': Color(0xFF8A93A6)};
  static const _evIcon = {'enroute': Icons.directions_car, 'arrived': Icons.place, 'inspecting': Icons.search, 'quoted': Icons.receipt_long, 'working': Icons.build, 'awaiting_payment': Icons.task_alt, 'done': Icons.payments, 'bill-rejected': Icons.block, 'dispute': Icons.warning_amber, 'resolved': Icons.verified, 'ticket': Icons.flag, 'cancelled': Icons.lock_outline, 'reassigned': Icons.swap_horiz, 'expired': Icons.timer_off_outlined, 'sat': Icons.sentiment_satisfied_alt, 'review': Icons.star_rate};
  static const _evColor = {'enroute': Color(0xFF128C7E), 'arrived': Color(0xFF128C7E), 'quoted': Color(0xFFB7791F), 'awaiting_payment': Color(0xFF12805C), 'done': Color(0xFF1F3A7A), 'ticket': Color(0xFFC5392B), 'dispute': Color(0xFFC5392B), 'cancelled': Color(0xFF454E66), 'reassigned': Color(0xFFB7791F), 'expired': Color(0xFF454E66), 'sat': Color(0xFF12805C), 'review': Color(0xFF12805C)};
  static const _evTitle = {'enroute': 'في الطريق', 'arrived': 'وصل الفني', 'quoted': 'فاتورة', 'awaiting_payment': 'أُنجز العمل', 'done': 'تم الدفع', 'cancelled': 'أُغلق الطلب', 'reassigned': 'سُحب من الفني', 'expired': 'انتهت المهلة', 'sat': 'رأي العميل', 'review': 'تقييم العميل'};

  String _hm(num? at) {
    if (at == null) return '';
    final d = DateTime.fromMillisecondsSinceEpoch(at.toInt());
    return '${d.hour % 12 == 0 ? 12 : d.hour % 12}:${d.minute.toString().padLeft(2, '0')} ${d.hour < 12 ? 'ص' : 'م'}';
  }

  List<Map<String, dynamic>> _actsFor(Map<String, dynamic> d, String card) => maps(d['acts']).where((a) => a['card'] == card).toList();

  Widget _actButton(Map<String, dynamic> a, {bool dense = false}) {
    final kind = '${a['kind']}';
    final style = kind == 'danger'
        ? FilledButton.styleFrom(backgroundColor: const Color(0xFFFDE3E0), foregroundColor: guideRed, minimumSize: Size(0, dense ? 40 : 44))
        : kind == 'secondary'
            ? FilledButton.styleFrom(backgroundColor: const Color(0xFFEEF1F7), foregroundColor: navy, minimumSize: Size(0, dense ? 40 : 44))
            : FilledButton.styleFrom(minimumSize: Size(0, dense ? 40 : 44));
    return FilledButton(key: Key('act_${a['key']}'), style: style, onPressed: a['disabled'] == true || _sending ? null : () => _act(a), child: Text('${a['label']}', style: const TextStyle(fontWeight: FontWeight.w800)));
  }

  Future<Map<String, dynamic>?> _reportDialog(Map<String, dynamic> cats) async {
    var cat = cats.keys.isEmpty ? 'other' : cats.keys.first; final c = TextEditingController();
    final ok = await showDialog<bool>(context: context, builder: (ctx) => StatefulBuilder(builder: (ctx, set) => AlertDialog(
      title: const Text('بلّغ عن مشكلة في هذا الطلب'),
      content: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        for (final e in cats.entries) RadioListTile<String>(key: Key('wr_${e.key}'), dense: true, contentPadding: EdgeInsets.zero, value: e.key, groupValue: cat, onChanged: (v) => set(() => cat = v ?? cat), title: Text('${e.value}')),
        TextField(key: const Key('wr_text'), controller: c, maxLines: 3, decoration: const InputDecoration(hintText: 'ماذا حدث؟ (اختياري)')),
        const SizedBox(height: 6),
        const Text('يصل المشرف ثم المالك، ويُكتب في الطلب باسمك. لا يراه العميل.', style: TextStyle(fontSize: 12.5, color: muted)),
      ])),
      actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('رجوع')), FilledButton(key: const Key('wr_send'), onPressed: () => Navigator.pop(ctx, true), child: const Text('أرسل البلاغ'))],
    )));
    final text = c.text.trim();
    return ok == true ? {'category': cat, 'text': text} : null;
  }

  Future<void> _act(Map<String, dynamic> a) async {
    final d = data; if (d == null) return;
    if (a['confirm'] != null) {
      final ok = await showDialog<bool>(context: context, builder: (c) => AlertDialog(content: Text('${a['confirm']}'), actions: [TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('لا')), FilledButton(key: const Key('act_confirm'), onPressed: () => Navigator.pop(c, true), child: const Text('نعم'))]));
      if (ok != true || !mounted) return;
    }
    Map<String, dynamic>? body = a['body'] == null ? null : Map<String, dynamic>.from(a['body'] as Map);
    String? endpoint = a['endpoint'] as String?;
    switch ('${a['open'] ?? ''}') {
      case 'af':
        await openAf(context, widget.requestId); await load(); return;
      case 'wreport':   // الفني يبلّغ من داخل الطلب: لم يدفع، غير آمن، غير موجود، إساءة، أخرى
        final r = await _reportDialog(((d['reportCats'] ?? const {}) as Map).cast<String, dynamic>());
        if (r == null || !mounted) return;
        body = r;
      case 'complain':
        await _complain(d); return;
      case 'closing':
        final sent = await askClosingReport(context, '${a['rid']}');
        if (!sent || !mounted) return;
        final th = a['then'] as Map?;
        if (th == null) { await load(); return; }
        endpoint = '${th['endpoint']}'; body = Map<String, dynamic>.from(th['body'] as Map);
      case 'bill':
        final bill = await showBillSheet(context, craft: '${a['craft']}', prices: (session.worker?['prices'] ?? {}) as Map, preselected: (a['services'] ?? []) as List, mine: (session.worker?['myServices'] ?? []) as List, order: (session.worker?['serviceOrder'] ?? []) as List);
        if (bill == null || !mounted) return;
        body = {'bill': bill};
      case 'loc':
        final loc = await currentLocation().timeout(const Duration(seconds: 6), onTimeout: () => null).catchError((_) => null);
        body = {...?body, if (loc != null) 'lat': loc.latitude, if (loc != null) 'lng': loc.longitude};
    }
    if (endpoint == null || !mounted) return;
    setState(() => _sending = true);
    final j = await call(context, () => Api.post(endpoint!, body ?? {}));
    if (!mounted) return;
    setState(() => _sending = false);
    if (j != null) await load();
  }

  /// شريط إجراءات الدور: الخطوة التالية فقط بضغطة، فوق خانة الكتابة
  Widget _actBar(Map<String, dynamic> d) {
    final acts = maps(d['acts']).where((a) => a['card'] == null).toList();
    if (acts.isEmpty) return const SizedBox.shrink();
    return Container(
      key: const Key('case_actbar'),
      width: double.infinity,
      color: const Color(0xFFEFEAE2),
      padding: const EdgeInsets.fromLTRB(8, 4, 8, 2),
      child: SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [for (final a in acts) Padding(padding: const EdgeInsetsDirectional.only(end: 6), child: _actButton(a))])),
    );
  }

  /// بطاقة إجراء داخل المحادثة: ترويسة ملوّنة ووقت، والتفاصيل، وأزرار من عليه الدور فيها
  Widget _card({required Color color, required IconData icon, required String title, num? at, required List<Widget> body, List<Map<String, dynamic>> acts = const [], String? done, Key? key}) => Center(
        child: Container(
          key: key,
          width: MediaQuery.of(context).size.width * .86,
          margin: const EdgeInsets.symmetric(vertical: 6),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12), boxShadow: const [BoxShadow(color: Colors.black12, blurRadius: 2)]),
          clipBehavior: Clip.antiAlias,
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Container(color: color, padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6), child: Row(children: [
              Icon(icon, color: Colors.white, size: 18), const SizedBox(width: 6),
              Expanded(child: Text(title, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800))),
              Text(_hm(at), style: const TextStyle(color: Colors.white70, fontSize: 11.5)),
            ])),
            Padding(padding: const EdgeInsets.fromLTRB(10, 8, 10, 6), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: body)),
            if (acts.isNotEmpty) Padding(padding: const EdgeInsets.fromLTRB(10, 0, 10, 10), child: Row(children: [for (final a in acts) Expanded(child: Padding(padding: const EdgeInsets.symmetric(horizontal: 3), child: _actButton(a, dense: true)))])),
            if (done != null) Padding(padding: const EdgeInsets.fromLTRB(10, 0, 10, 8), child: Text(done, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: Color(0xFF12805C)))),
          ]),
        ),
      );

  Widget? _evCard(Map<String, dynamic> m, Map<String, dynamic> d) {
    final ev = '${m['ev'] ?? ''}';
    if (!_cardEv.contains(ev) && m['actor'] is! Map) return null;   // كل إجراء له منفّذ معروف بطاقةٌ باسمه
    final acts = ev == 'quoted' ? _actsFor(d, 'quoted') : ev == 'cancelled' || ev == 'expired' ? _actsFor(d, 'cancelled') : const <Map<String, dynamic>>[];
    final bad = (ev == 'sat' && '${m['text']}'.contains('غير راض')) || (ev == 'review' && ((m['stars'] as num?) ?? 5) <= 2);
    final ask = (ev == 'cancelled' || ev == 'expired') && acts.isNotEmpty;
    return _card(key: Key('card_${m['id']}'), color: bad ? guideRed : _evColor[ev] ?? navy, icon: _evIcon[ev] ?? Icons.info_outline, title: ev == 'quoted' && m['amount'] != null ? 'فاتورة: ${m['amount']} ريال' : _evTitle[ev] ?? (m['actor'] is Map ? '${(m['actor'] as Map)['role']}' : ''), at: m['at'] as num?,
        body: [Text('${m['text'] ?? ''}', style: const TextStyle(fontSize: 13.5)), if (m['actor'] is Map) Text('نفّذه: ${(m['actor'] as Map)['name']} (${(m['actor'] as Map)['role']})', key: Key('actor_${m['id']}'), style: const TextStyle(fontSize: 12, color: muted)), if (ask) const Padding(padding: EdgeInsets.only(top: 6), child: Text('هل أنت راضٍ عن طريقة إنهاء طلبك؟', key: Key('sat_ask'), style: TextStyle(fontWeight: FontWeight.w800)))], acts: acts);
  }

  Widget _reportCard(Map<String, dynamic> m, Map<String, dynamic> d) {
    final base = '$_path/file'; final good = m['result'] == 'done';
    return _card(key: Key('card_${m['id']}'), color: good ? const Color(0xFF12805C) : guideRed, icon: Icons.handyman, title: '${m['name']}: ${m['resultName'] ?? 'تقرير الزيارة'}', at: m['at'] as num?, body: [
      if (m['photo'] != null) ClipRRect(borderRadius: BorderRadius.circular(8), child: casePhoto(context, '$base/${m['photo']}')),
      if ('${m['fault'] ?? ''}'.isNotEmpty) Text('العطل: ${m['fault']}', style: const TextStyle(fontSize: 13)),
      if (m['voice'] != null) VoiceBubble(path: '$base/${m['voice']}', sec: (m['sec'] as num?)?.toInt()),
      if ('${m['text'] ?? ''}'.isNotEmpty) Text('${m['text']}', style: const TextStyle(height: 1.4)),
    ], acts: _actsFor(d, 'report'));
  }

  /// المحادثة: الرسائل والبطاقات، وأحداث النظام المتتالية مطويّة في سطر واحد يُفتح بلمسة
  List<Widget> _chatChildren(List<Map<String, dynamic>> items, Map<String, dynamic> d) {
    final out = <Widget>[]; var run = <Map<String, dynamic>>[]; var g = 0;
    void flush() {
      if (run.isEmpty) return;
      final id = g++; final list = run; run = [];
      if (list.length == 1 || _openGroups.contains(id)) {
        for (final m in list) out.add(_item(m));
        if (list.length > 1) out.add(Center(child: TextButton(onPressed: () => setState(() => _openGroups.remove(id)), child: const Text('إخفاء الأحداث ▲', style: TextStyle(fontSize: 12.5)))));
      } else {
        out.add(Center(child: InkWell(
          key: Key('case_sysg_$id'),
          onTap: () => setState(() => _openGroups.add(id)),
          child: Container(margin: const EdgeInsets.symmetric(vertical: 5), padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(10)),
              child: Text('▼ ${list.length} أحداث: ${list.map((x) => '${x['text']}'.split('،').first).take(3).join(' ← ')}${list.length > 3 ? ' …' : ''}', maxLines: 2, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: const TextStyle(fontSize: 12.5, color: navy, fontWeight: FontWeight.w700))),
        )));
      }
    }
    for (final m in items) {
      final type = '${m['type']}';
      final plain = type == 'sys' && m['flag'] != true && !_cardEv.contains('${m['ev'] ?? ''}') && m['actor'] is! Map;
      if (plain) { run.add(m); continue; }
      flush();
      if (type == 'sys') { out.add(_evCard(m, d) ?? _item(m)); continue; }
      if (type == 'report') { out.add(_reportCard(m, d)); continue; }
      out.add(_item(m));
    }
    flush();
    return out;
  }

  static const _stageOf = {'enroute': 'الوصول', 'arrived': 'الوصول', 'inspecting': 'الكشف والفاتورة', 'quoted': 'الكشف والفاتورة', 'working': 'العمل', 'bill-rejected': 'الكشف والفاتورة', 'awaiting_payment': 'العمل', 'done': 'الدفع', 'ticket': 'الشكوى', 'dispute': 'الشكوى', 'resolved': 'الشكوى'};

  /// التسلسل الزمني: تصميم مستقل (خط عمودي مجمّع بالمرحلة) يُكتب تلقائياً من الأحداث
  Widget _timeline(List<Map<String, dynamic>> items) {
    final evs = items.where((m) => ['sys', 'report', 'money', 'offer'].contains('${m['type']}') || m['id'] == 'open').where((m) => m['type'] != 'offer' || m['chosen'] == true).toList();
    String stage(Map<String, dynamic> m) => m['id'] == 'open' ? 'الطلب' : m['type'] == 'offer' ? 'الطلب' : m['type'] == 'report' ? 'العمل' : m['type'] == 'money' ? 'المال' : m['flag'] == true ? 'الشكوى' : _stageOf['${m['ev'] ?? ''}'] ?? 'الطلب';
    final rows = <Widget>[]; String? last;
    for (final m in evs) {
      final st = stage(m);
      if (st != last) { rows.add(Padding(padding: const EdgeInsets.fromLTRB(4, 12, 4, 4), child: Text(st, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: Color(0xFF5B6478))))); last = st; }
      final ev = '${m['ev'] ?? ''}';
      final color = m['flag'] == true ? guideRed : m['type'] == 'money' ? const Color(0xFFB7791F) : m['type'] == 'report' ? const Color(0xFF12805C) : _evColor[ev] ?? navy;
      final icon = m['id'] == 'open' ? Icons.edit_note : m['type'] == 'report' ? Icons.handyman : m['type'] == 'money' ? Icons.payments : m['type'] == 'offer' ? Icons.handshake : _evIcon[ev] ?? Icons.circle;
      final text = m['id'] == 'open' ? 'فُتح الطلب${'${m['text'] ?? ''}'.isNotEmpty ? ': ${m['text']}' : ''}' : m['type'] == 'report' ? 'تقرير الزيارة: ${m['resultName'] ?? ''}' : m['type'] == 'offer' ? 'قُبل عرض ${m['name']} · ${m['price']} ريال' : '${m['text'] ?? ''}';
      rows.add(IntrinsicHeight(child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Column(children: [CircleAvatar(radius: 14, backgroundColor: color, child: Icon(icon, size: 15, color: Colors.white)), Expanded(child: Container(width: 2, color: const Color(0xFFDCE1EC)))]),
        const SizedBox(width: 10),
        Expanded(child: Padding(padding: const EdgeInsets.only(bottom: 12, top: 4), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(text, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
          if ('${m['name'] ?? ''}'.isNotEmpty && m['type'] != 'offer') Text('${m['name']}', style: const TextStyle(fontSize: 12, color: Color(0xFF5B6478))),
        ]))),
        Padding(padding: const EdgeInsets.only(top: 6), child: Text(_hm(m['at'] as num?), style: const TextStyle(fontSize: 11.5, color: Color(0xFF5B6478)))),
      ])));
    }
    final d = data!; final t = d['turn'];
    return Container(color: const Color(0xFFF7F8FB), child: ListView(key: const Key('case_timeline'), padding: const EdgeInsets.fromLTRB(14, 10, 14, 30), children: [
      if (t is Map && '${t['text'] ?? ''}'.isNotEmpty)
        Container(padding: const EdgeInsets.all(10), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12), border: const BorderDirectional(start: BorderSide(color: Color(0xFFF5C518), width: 4))),
            child: Text('الآن: ${'${t['who'] ?? ''}'.isEmpty ? '' : 'الدور على ${t['who']} · '}${t['text']}', style: const TextStyle(fontWeight: FontWeight.w700))),
      ...rows,
      const Padding(padding: EdgeInsets.only(top: 6), child: Center(child: Text('يُكتب تلقائياً من الأحداث، لا يُكتب يدوياً', style: TextStyle(fontSize: 12, color: Color(0xFF5B6478))))),
    ]));
  }

  @override
  Widget build(BuildContext context) {
    final d = data;
    if (d == null) return Scaffold(appBar: AppBar(title: const Text('ملف المشكلة')), body: Center(child: err == null ? const CircularProgressIndicator() : Text(err!)));
    final items = maps(d['items']);
    return Scaffold(
      appBar: AppBar(title: Text('${d['title']}'), actions: [if (d['canComplain'] == true) TextButton(key: const Key('case_complain'), onPressed: () => _complain(d), child: const Text('تحويل لشكوى')), if (d['hasFile'] == true) IconButton(key: const Key('case_af'), tooltip: 'ملف الإجراء', icon: const Icon(Icons.flag_outlined), onPressed: () => openAf(context, widget.requestId)), if (d['canOps'] == true) IconButton(key: const Key('case_ops'), tooltip: 'المحلات وواتساب', icon: const Icon(Icons.storefront_outlined), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => OpsRequestScreen(requestId: widget.requestId))))]),
      body: Container(
        color: const Color(0xFFEFEAE2),
        child: Column(children: [
          _header(d),
          _turn(d),
          if (tab == 0) _people(),
          Expanded(
            child: switch (tab) {
              1 => _timeline(items),
              2 => _visits(d),
              3 => _moneyTab(d),
              _ => ListView(key: const Key('case_chat'), controller: _scroll, padding: const EdgeInsets.all(12), children: _chatChildren(items, d)),
            },
          ),
          if (d['role'] != 'c') ChaseOrderBar(requestId: widget.requestId),   // ملاحقة الطلب وأزرارها داخله
          if (tab == 0) _actBar(d),
          if (tab == 0) _bottom(d),
        ]),
      ),
    );
  }
}

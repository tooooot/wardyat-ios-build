// «ملف الإجراء»: الشكوى بخط زمني وإجراءات (بلا دردشة). قائمة «عليّ الدور» ثم ملف واحد ببطاقة «المطلوب الآن».
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import '../main.dart' show navy;
import 'case_screen.dart' show casePhoto;
import 'widgets.dart' show RequestPhotos;

const _gold = Color(0xFFFFD13C);
Color _tone(bool late, num pct) => late || pct < 25 ? const Color(0xFFC5392B) : pct < 60 ? const Color(0xFFE67700) : const Color(0xFF12805C);

Future<void> openAf(BuildContext c, String requestId) => Navigator.of(c).push(MaterialPageRoute(builder: (_) => AfFileScreen(requestId: requestId)));

class AfInboxScreen extends StatefulWidget {
  const AfInboxScreen({super.key});
  @override
  State<AfInboxScreen> createState() => _AfInboxState();
}

class _AfInboxState extends State<AfInboxScreen> {
  Map<String, dynamic>? d; String? err;
  @override
  void initState() { super.initState(); _load(); }
  Future<void> _load() async {
    try { final j = await Api.get('/api/me/af'); if (mounted) setState(() => d = j); } on ApiError catch (e) { if (mounted) setState(() => err = e.message); }
  }

  Widget _row(Map<String, dynamic> r, {bool mine = false}) {
    final c = mine ? _tone(r['late'] == true, (r['pct'] ?? 0) as num) : Colors.blueGrey;
    return Card(
      child: InkWell(
        key: Key('af_${r['requestId']}'),
        onTap: () async { await openAf(context, '${r['requestId']}'); _load(); },
        child: Padding(padding: const EdgeInsets.all(12), child: Row(children: [
          if (r['left'] != null) SizedBox(width: 52, height: 52, child: Stack(alignment: Alignment.center, children: [
            CircularProgressIndicator(value: ((r['pct'] ?? 0) as num) / 100, color: c, backgroundColor: Colors.black12, strokeWidth: 5),
            Padding(padding: const EdgeInsets.all(4), child: Text('${r['left']}'.replaceAll('باقي ', ''), textAlign: TextAlign.center, style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800))),
          ])) else const Icon(Icons.check_circle, color: Color(0xFF12805C), size: 40),
          const SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('${r['title']} · ${r['craft']}', style: const TextStyle(fontWeight: FontWeight.w800)),
            if ('${r['sub']}'.isNotEmpty) Text('${r['sub']}', style: const TextStyle(fontSize: 12.5, color: Color(0xFF454E66))),
            Text(r['outcome'] != null ? '${r['outcome']}' : mine ? 'عليك الدور' : 'الدور على ${r['turn']}', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: c)),
          ])),
        ])),
      ),
    );
  }

  Widget _sec(String t) => Padding(padding: const EdgeInsets.fromLTRB(4, 14, 4, 2), child: Text(t, style: const TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF454E66))));

  @override
  Widget build(BuildContext context) {
    final mine = ((d?['mine'] ?? []) as List).cast<Map<String, dynamic>>(); final others = ((d?['others'] ?? []) as List).cast<Map<String, dynamic>>(); final closed = ((d?['closed'] ?? []) as List).cast<Map<String, dynamic>>();
    return Scaffold(
      appBar: AppBar(title: const Text('الشكاوى')),
      body: d == null ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator()) : RefreshIndicator(onRefresh: _load, child: ListView(padding: const EdgeInsets.all(12), children: [
        if (mine.isEmpty && others.isEmpty && closed.isEmpty) const Padding(padding: EdgeInsets.all(40), child: Center(child: Text('لا شكاوى. كل شيء هادئ'))),
        if (mine.isNotEmpty) ...[_sec('عليّ الدور الآن (${mine.length})'), for (final r in mine) _row(r, mine: true)],
        if (others.isNotEmpty) ...[_sec('بانتظار غيري (${others.length})'), for (final r in others) _row(r)],
        if (closed.isNotEmpty) ...[_sec('أُغلقت مؤخراً'), for (final r in closed) _row(r)],
      ])),
    );
  }
}

class AfFileScreen extends StatefulWidget {
  const AfFileScreen({super.key, required this.requestId});
  final String requestId;
  @override
  State<AfFileScreen> createState() => _AfFileState();
}

class _AfFileState extends State<AfFileScreen> {
  Map<String, dynamic>? f; String? err; bool _busy = false; String? _sel; String? _worker; final _amt = TextEditingController(); final _note = TextEditingController();
  @override
  void initState() { super.initState(); _load(); }
  Future<void> _load() async {
    try { final j = await Api.get('/api/me/af/${widget.requestId}'); if (mounted) setState(() => f = j); } on ApiError catch (e) { if (mounted) setState(() => err = e.message); }
  }

  Future<void> _run(Map<String, dynamic> o) async {
    final body = Map<String, dynamic>.from(o['body'] as Map);
    if (o['needs'] == 'worker') { if (_worker == null) return _toast('اختر الفني'); body['workerId'] = _worker; }
    if (o['needs'] == 'amount' || (o['optionalAmount'] == true && _amt.text.isNotEmpty)) {
      final n = int.tryParse(_amt.text.trim());
      if (n == null || n < 1 || (o['max'] != null && n > (o['max'] as num))) { if (o['needs'] == 'amount') return _toast('المبلغ من 1 إلى ${o['max']}'); } else { body['amount'] = n; }
    }
    if (_note.text.trim().isNotEmpty) body['note'] = _note.text.trim();
    setState(() => _busy = true);
    try { await Api.post('${o['endpoint']}', body); _toast('تم، وأُبلغ من عليه الدور'); _sel = null; _note.clear(); _amt.clear(); await _load(); }
    on ApiError catch (e) { _toast(e.message); }
    if (mounted) setState(() => _busy = false);
  }

  void _toast(String m) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(m)));

  Widget _chip(String t, Color bg, Color fg) => Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2), decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12)), child: Text(t, style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: fg)));

  Widget _header(Map<String, dynamic> f) {
    final t = f['turn'] as Map; final mine = t['mine'] == true; final c = _tone(t['late'] == true, (t['pct'] ?? 0) as num);
    final steps = (f['steps'] as List).cast<String>(); final cur = (f['step'] ?? 0) as int;
    return Card(child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text('${f['title']}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
      const SizedBox(height: 6),
      Wrap(spacing: 8, runSpacing: 4, children: [
        _chip('${t['text']}', mine ? const Color(0xFFFDE3E1) : const Color(0xFFE3EBFF), mine ? const Color(0xFFA02018) : navy),
        if ('${t['left'] ?? ''}'.isNotEmpty) _chip('${t['left']}', Colors.white, c),
      ]),
      const SizedBox(height: 10),
      Row(children: [for (var i = 0; i < steps.length; i++) Expanded(child: Container(key: Key('af_step_$i'), margin: const EdgeInsets.symmetric(horizontal: 2), padding: const EdgeInsets.symmetric(vertical: 5), decoration: BoxDecoration(color: i == cur ? _gold : const Color(0xFFF4F6FB), borderRadius: BorderRadius.circular(8), border: Border.all(color: i <= cur ? _gold : Colors.black12)), child: Text(steps[i], textAlign: TextAlign.center, style: TextStyle(fontSize: 11.5, fontWeight: i == cur ? FontWeight.w800 : FontWeight.w500))))]),
      if (f['complaint'] != null && '${(f['complaint'] as Map)['text'] ?? ''}'.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Text('«${(f['complaint'] as Map)['text']}»', style: const TextStyle(color: Color(0xFF454E66)))),
    ])));
  }

  String _when(num? at) {
    if (at == null) return '';
    final d = DateTime.fromMillisecondsSinceEpoch(at.toInt()); final n = DateTime.now();
    return d.year == n.year && d.month == n.month && d.day == n.day ? _hm(at) : '${d.day}/${d.month} ${_hm(at)}';
  }

  String _hm(num? at) { if (at == null) return ''; final d = DateTime.fromMillisecondsSinceEpoch(at.toInt()); return '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}'; }

  Widget _evidence(Map<String, dynamic> f) {
    final e = f['evidence'] as Map; final b = e['before'] as Map?; final a = e['after'] as Map?;
    if (b == null && a == null) return const SizedBox();
    final hasBefore = b != null && ((b['n'] ?? 0) as num) > 0;
    final bUrl = hasBefore ? '${Api.base}${b['path']}' : null;
    final aUrl = a != null ? '${Api.base}/api/me/case/${f['id']}/file/${a['name']}' : null;
    final stamp = a == null ? null : ['صوّرها ${a['by'] ?? 'الفني'}', if (a['at'] != null) _hm(a['at'] as num), if (a['geo'] != null) 'الموقع محفوظ'].join(' · ');
    return Card(child: Padding(padding: const EdgeInsets.all(10), child: Column(key: const Key('af_evidence'), children: [
      if (bUrl != null && aUrl != null) _BeforeAfter(before: bUrl, after: aUrl)
      else if (bUrl != null || aUrl != null) ClipRRect(borderRadius: BorderRadius.circular(12), child: Stack(children: [
        Image.network(bUrl ?? aUrl!, headers: Api.authHeaders, height: 170, width: double.infinity, fit: BoxFit.cover, errorBuilder: (_, _, _) => Container(height: 170, width: double.infinity, color: Colors.black12, child: const Icon(Icons.image_not_supported_outlined))),
        Positioned(top: 6, right: 6, child: _chip(bUrl != null ? 'قبل' : 'بعد', bUrl != null ? const Color(0xFFC5392B) : const Color(0xFF12805C), Colors.white)),
      ])),
      if (b != null && b['video'] == true) Padding(padding: const EdgeInsets.only(top: 6), child: Align(alignment: AlignmentDirectional.centerStart, child: RequestPhotos(id: '${f['id']}', n: 0, video: true, size: 72, base: '/api/requests/${f['id']}'))),
      if (a != null && a['video'] == true) Padding(padding: const EdgeInsets.only(top: 6), child: Align(alignment: AlignmentDirectional.centerStart, child: Row(children: [RequestPhotos(id: '${a['rid']}', n: 0, video: true, worker: true, size: 72, base: '/api/requests/${a['rid']}'), const SizedBox(width: 8), const Text('فيديو الفني بعد العمل', style: TextStyle(fontSize: 12.5))]))),
      if (hasBefore && a == null) const Padding(padding: EdgeInsets.only(top: 6), child: Text('صورة «بعد» من الفني مطلوبة لإقفال الزيارة', style: TextStyle(fontSize: 12.5, color: Color(0xFF8A5200), fontWeight: FontWeight.w700))),
      if (stamp != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(stamp, key: const Key('af_stamp'), style: const TextStyle(fontSize: 12, color: Color(0xFF454E66)))),
    ])));
  }

  Widget _now(Map<String, dynamic> f) {
    final n = f['now'] as Map?; if (n == null) return const SizedBox();
    final opts = (n['options'] as List).cast<Map<String, dynamic>>();
    final cur = opts.where((o) => o['key'] == _sel).firstOrNull;
    return Container(key: const Key('af_now'), margin: const EdgeInsets.symmetric(vertical: 6), padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: _gold, width: 2)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text('${n['who']}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: Color(0xFF8A5200))),
        Text('${n['title']}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
        const SizedBox(height: 6),
        for (final o in opts) Opacity(opacity: o['disabled'] == true ? .45 : 1, child: Card(
          color: _sel == o['key'] ? const Color(0xFFEFFAF4) : null, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: BorderSide(color: _sel == o['key'] ? const Color(0xFF12805C) : Colors.black12, width: 2)),
          child: InkWell(key: Key('af_opt_${o['key']}'), borderRadius: BorderRadius.circular(14), onTap: o['disabled'] == true ? null : () => setState(() { _sel = '${o['key']}'; if (o['suggestAmount'] != null) _amt.text = '${o['suggestAmount']}'; }),
            child: Padding(padding: const EdgeInsets.all(10), child: Row(children: [
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('${o['label']}', style: const TextStyle(fontWeight: FontWeight.w800)),
                Text('${o['why'] ?? o['sub'] ?? ''}', style: const TextStyle(fontSize: 12.5, color: Color(0xFF454E66))),
                if (o['effect'] != null && o['disabled'] != true) Text('الأثر: ${o['effect']}', key: Key('af_effect_${o['key']}'), style: const TextStyle(fontSize: 12, color: Color(0xFF12805C), fontWeight: FontWeight.w700)),
                if (o['star'] == true && o['starWhy'] != null) Text('لماذا: ${o['starWhy']}', style: const TextStyle(fontSize: 12, color: Color(0xFF8A5200), fontWeight: FontWeight.w700)),
              ])),
              if (o['star'] == true) _chip('الأفضل', _gold, const Color(0xFF3A2D00)),
            ]))))),
        if (cur != null) ...[
          if (cur['needs'] == 'worker') DropdownButtonFormField<String>(key: const Key('af_worker'), initialValue: _worker, hint: const Text('اختر الفني'), items: [for (final w in (cur['workers'] as List)) DropdownMenuItem(value: '${w['id']}', child: Text('${w['name']}'))], onChanged: (v) => setState(() => _worker = v)),
          if (cur['needs'] == 'amount' || cur['optionalAmount'] == true && (cur['body'] as Map)['amount'] == null) TextField(key: const Key('af_amount'), controller: _amt, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: cur['needs'] == 'amount' ? 'المبلغ بالريال (حتى ${cur['max']})' : 'مبلغ التعويض (اختياري)')),
          TextField(key: const Key('af_note'), controller: _note, maxLength: 140, decoration: const InputDecoration(labelText: 'ملاحظة مرفقة بالإجراء (اختياري)')),
          SizedBox(width: double.infinity, child: FilledButton(key: const Key('af_go'), style: FilledButton.styleFrom(minimumSize: const Size(0, 48)), onPressed: _busy ? null : () => _run(cur), child: Text(_busy ? '…' : 'نفّذ: ${cur['label']}'))),
        ],
      ]));
  }

  Widget _timeline(Map<String, dynamic> f) {
    final tl = (f['timeline'] as List).cast<Map<String, dynamic>>();
    if (tl.isEmpty) return const SizedBox();
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const Padding(padding: EdgeInsets.fromLTRB(4, 12, 4, 4), child: Text('الخط الزمني', style: TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF454E66)))),
      for (final e in tl) Card(key: const Key('af_ev'), child: ListTile(dense: true,
        leading: Icon(e['kind'] == 'ok' ? Icons.check_circle : e['kind'] == 'bad' ? Icons.error : e['kind'] == 'money' ? Icons.payments_outlined : Icons.circle, size: 18, color: e['kind'] == 'ok' ? const Color(0xFF12805C) : e['kind'] == 'bad' ? const Color(0xFFC5392B) : navy),
        title: Text('${e['text']}', style: const TextStyle(fontSize: 13.5)), subtitle: Text([if ('${e['who'] ?? ''}'.isNotEmpty) '${e['who']}', _when(e['at'] as num?)].where((x) => x.isNotEmpty).join(' · '), style: const TextStyle(fontSize: 11.5)))),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('ملف الإجراء')),
      body: f == null ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator()) : RefreshIndicator(onRefresh: _load, child: ListView(padding: const EdgeInsets.all(12), children: [
        _header(f!), _evidence(f!),
        if (f!['status'] == 'closed') Card(color: const Color(0xFFE3F6EC), child: Padding(padding: const EdgeInsets.all(12), child: Text('أُغلقت: ${f!['outcome']}', style: const TextStyle(fontWeight: FontWeight.w800)))),
        if (f!['status'] == 'none') const Card(child: Padding(padding: EdgeInsets.all(12), child: Text('لا شكوى على هذا الطلب'))),
        _now(f!), _timeline(f!),
      ])),
    );
  }
}

/// منزلق قبل ⇄ بعد: اسحب الخط لترى الصورتين فوق بعضهما
class _BeforeAfter extends StatefulWidget {
  const _BeforeAfter({required this.before, required this.after});
  final String before, after;
  @override
  State<_BeforeAfter> createState() => _BeforeAfterState();
}

class _BeforeAfterState extends State<_BeforeAfter> {
  double _p = .5;
  Widget _img(String u) => Image.network(u, headers: Api.authHeaders, fit: BoxFit.cover, width: double.infinity, height: 190, errorBuilder: (_, _, _) => Container(width: double.infinity, height: 190, color: Colors.black12, child: const Icon(Icons.image_not_supported_outlined)));
  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (c, box) {
      final w = box.maxWidth;
      return GestureDetector(
        key: const Key('af_slider'),
        onHorizontalDragUpdate: (d) => setState(() => _p = (_p + d.delta.dx / w).clamp(0.0, 1.0)),
        onTapDown: (d) => setState(() => _p = (d.localPosition.dx / w).clamp(0.0, 1.0)),
        child: ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(width: double.infinity, height: 190, child: Stack(children: [
          Positioned.fill(child: _img(widget.before)),
          Positioned.fill(child: ClipRect(clipper: _Cut(_p), child: _img(widget.after))),
          Positioned(left: w * _p - 1.5, top: 0, bottom: 0, child: Container(width: 3, color: Colors.white)),
          Positioned(left: w * _p - 15, top: 80, child: const CircleAvatar(radius: 15, backgroundColor: Colors.white, child: Icon(Icons.compare_arrows, size: 18, color: navy))),
          Positioned(top: 6, left: 6, child: _lab('بعد', const Color(0xFF12805C))),
          Positioned(top: 6, right: 6, child: _lab('قبل', const Color(0xFFC5392B))),
        ]))),
      );
    });
  }

  Widget _lab(String t, Color c) => Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2), decoration: BoxDecoration(color: c, borderRadius: BorderRadius.circular(10)), child: Text(t, style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w800)));
}

class _Cut extends CustomClipper<Rect> {
  _Cut(this.p);
  final double p;
  @override
  Rect getClip(Size s) => Rect.fromLTWH(0, 0, s.width * p, s.height);
  @override
  bool shouldReclip(_Cut o) => o.p != p;
}

import 'dart:async';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'footer.dart' show GlobalFooter;
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import '../api.dart';
import '../realtime.dart';
import 'case_screen.dart';
import 'chat.dart';
import 'voice_widgets.dart';
import 'services.dart';
import '../native.dart';
import 'dmap.dart';
import 'tracking.dart';
import 'ext.dart';
import 'widgets.dart';
import 'package:image_picker/image_picker.dart' show ImageSource;

const _steps = [
  ['assigned', 'تم القبول'],
  ['enroute', 'في الطريق'],
  ['arrived', 'وصل'],
  ['inspecting', 'الكشف'],
  ['working', 'العمل'],
  ['done', 'الدفع'],
];
/// الحالة في الخادم ← موضعها في شريط المراحل (الفاتورة بعد الكشف، والإنجاز بانتظار الدفع ضمن مرحلة العمل)
const _stageOf = {'assigned': 0, 'enroute': 1, 'arrived': 2, 'inspecting': 3, 'quoted': 3, 'working': 4, 'awaiting_payment': 4, 'done': 5};

/// «الأفضل» هو ترتيب الخادم كما وصل. المجاني أرخص من أي سعر.
List<Map<String, dynamic>> sortOffers(List<Map<String, dynamic>> offers, String by) {
  if (by == 'best') return offers;
  num price(Map<String, dynamic> o) => o['free'] == true ? 0 : (o['price'] as num? ?? 1 << 30);
  num rating(Map<String, dynamic> o) => ((o['worker'] as Map?)?['rating'] as num?) ?? 0;
  return [...offers]..sort((a, b) => switch (by) {
        'price' => price(a).compareTo(price(b)),
        'eta' => ((a['etaMin'] as num?) ?? 1 << 30).compareTo((b['etaMin'] as num?) ?? 1 << 30),
        _ => rating(b).compareTo(rating(a)),
      });
}

/// مرّت عشرون دقيقة على الطلب بلا فني
bool slowSearch(Map<String, dynamic> r) => r['createdAt'] is num && DateTime.now().millisecondsSinceEpoch - (r['createdAt'] as num) > 20 * 60000;

class RequestScreen extends StatefulWidget {
  final String requestId;
  const RequestScreen({super.key, required this.requestId});

  @override
  State<RequestScreen> createState() => _RequestScreenState();
}

class _RequestScreenState extends State<RequestScreen> {
  final _map = MapController();
  Map<String, dynamic>? _r;
  Timer? _t, _clock;
  StreamSubscription<RtEvent>? _rt;
  StreamSubscription<bool>? _rtc;
  String? _err;
  bool _busy = false;
  RouteInfo? _route;   // مسافة ووقت الطريق الحقيقي: نفس رقم شريحة الخريطة في عنوان الورقة
  double _wRate = 0, _sRate = 0;   // فارغة حتى يختار العميل، فلا يُرسل تقييم لم يقصده
  final _comment = TextEditingController();
  String _sort = 'best';   // ترتيب العروض
  bool _note = false;      // أظهر الملاحظة وتقييم المحل

  @override
  void initState() {
    super.initState();
    _load();
    if (Uri.base.queryParameters['open'] == 'worker') Future<void>.delayed(const Duration(seconds: 6), () { final w = _r?['worker']; if (mounted && w != null) openWorkerProfile(context, Map<String, dynamic>.from(w)); });   // للمعاينة واللقطات فقط
    if (Uri.base.queryParameters['go'] == 'cancel') Future<void>.delayed(const Duration(seconds: 5), () { if (mounted) _cancelWithReason(); });   // للمعاينة واللقطات فقط
    _t = Timer.periodic(const Duration(seconds: 10), (_) => _load());      // احتياط فقط: الدفع اللحظي هو الأساس
    _rt = Realtime.events.listen(_onRt);
    _rtc = Realtime.connection.listen((_) { if (mounted) setState(() {}); });
    _clock = Timer.periodic(const Duration(seconds: 1), (_) { if (mounted && _r != null && ['searching', 'waiting'].contains(_r!['status'])) setState(() {}); });
  }

  @override
  void dispose() {
    _t?.cancel();
    _clock?.cancel();
    _rt?.cancel();
    _rtc?.cancel();
    super.dispose();
  }

  void _onRt(RtEvent e) {
    if (!mounted) return;
    if (e.type == 'request' && e.data['id'] == widget.requestId) {
      final before = ((_r?['offers'] ?? []) as List).length, after = ((e.data['offers'] ?? []) as List).length;
      if (after > before) { Realtime.alert(); Native.notify('وصلك عرض جديد', 'افتح الطلب لاختيار الأنسب'); }
      setState(() { _r = e.data; _err = null; });
    } else if (e.type == 'chat' && e.data['requestId'] == widget.requestId && e.data['msg']['from'] == 'worker' && ModalRoute.of(context)?.isCurrent == true) {
      Realtime.alert();
      Native.notify('رسالة من الفني', '${e.data['msg']['text']}');
      showMsgToast(context, 'رسالة: ${e.data['msg']['text']}', () => openCase(context, widget.requestId));
    } else if (e.type == 'workerLocation' && e.data['requestId'] == widget.requestId && _r != null && _r!['worker'] != null) {
      setState(() {
        final w = Map<String, dynamic>.from(_r!['worker']);
        w['lat'] = e.data['lat'];
        w['lng'] = e.data['lng'];
        w['distanceKm'] = e.data['distanceKm'];
        w['etaMin'] = e.data['etaMin'];
        _r = {..._r!, 'worker': w};
      });
    }
  }

  void _home() => Navigator.of(context).popUntil((r) => r.isFirst);

  Future<void> _load() async {
    try {
      final j = await Api.get('/api/requests/${widget.requestId}');
      if (mounted) setState(() { _r = j; _err = null; });
    } on ApiError catch (e) {
      if (mounted && e.status != 0) setState(() => _err = e.message);
    }
  }

  Future<void> _notSolved() async {
    final other = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('من تريد أن يصلحها؟'),
        content: const Text('بلا أي كلفة عليك'),
        actions: [
          TextButton(key: const Key('ns_other'), onPressed: () => Navigator.pop(ctx, true), child: const Text('لا أريد الفني نفسه')),
          FilledButton(key: const Key('ns_same'), onPressed: () => Navigator.pop(ctx, false), child: const Text('الفني نفسه')),
        ],
      ),
    );
    if (other != null && mounted) _act('solved', {'solved': false, 'otherWorker': other});
  }

  /// «غير راضٍ»: سطر اختياري عمّا حدث ثم يُرسل
  Future<void> _satNo() async {
    final c = TextEditingController();
    final ok = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(
      title: const Text('ما الذي لم يعجبك؟'),
      content: TextField(key: const Key('sat_note'), controller: c, maxLines: 3, decoration: const InputDecoration(hintText: 'اختياري')),
      actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('رجوع')), FilledButton(key: const Key('sat_send'), onPressed: () => Navigator.pop(ctx, true), child: const Text('أرسل'))],
    ));
    final note = c.text.trim();   // لا dispose هنا: الحوار ما زال يُغلق بحركته
    if (ok == true && mounted) await _act('satisfaction', {'ok': false, 'note': note});
  }

  Future<void> _act(String action, [Map<String, dynamic>? body]) async {
    setState(() => _busy = true);
    try {
      final j = await Api.post('/api/requests/${widget.requestId}/$action', body ?? {});
      if (mounted) setState(() => _r = j);
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// بعد تأكيد التراجع: سؤال واحد عن السبب (يُحفظ في الخادم لفهم سبب ترك الطلبات)، والتخطي مسموح فيُسجَّل «العميل»
  static const _cancelReasons = {
    'price': 'السعر مرتفع', 'too_slow': 'تأخّر العرض', 'found_other': 'وجدت فنياً آخر',
    'mistake': 'طلبته بالخطأ', 'customer': 'غيّرت رأيي', 'other': 'سبب آخر',
  };

  Future<void> _cancelWithReason() async {
    final why = await showDialog<String>(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => SimpleDialog(
        key: const Key('cancel_reason_dialog'),
        title: const Text('ما سبب التراجع؟'),
        children: [
          for (final e in _cancelReasons.entries) SimpleDialogOption(key: Key('why_${e.key}'), onPressed: () => Navigator.pop(ctx, e.key), child: Text(e.value)),
          SimpleDialogOption(key: const Key('why_skip'), onPressed: () => Navigator.pop(ctx, ''), child: Text('تخطي', style: TextStyle(color: Theme.of(ctx).colorScheme.onSurfaceVariant))),
        ],
      ),
    );
    if (!mounted) return;
    await _act('cancel', why == null || why.isEmpty ? null : {'reason': why});
    // بعد الإلغاء نعود للرئيسية مباشرة: لا شاشة وسيطة ولا زر إضافي
    if (mounted && _r?['status'] == 'cancelled') {
      final m = ScaffoldMessenger.of(context);
      _home();
      m.showSnackBar(const SnackBar(content: Text('أُلغي الطلب'), duration: Duration(seconds: 2)));
    }
  }

  Future<void> _dispute() async {
    final c = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('فتح نزاع'),
        content: TextField(controller: c, maxLines: 3, decoration: InputDecoration(hintText: tr('اشرح المشكلة'))),
        actions: dlgActions(context, yesKey: const Key('dispute_send'), yes: 'أرسل', yesIcon: Icons.send),
      ),
    );
    if (ok == true && c.text.trim().isNotEmpty) {
      await _act('dispute', {'text': c.text.trim()});
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('وصل بلاغك، وسيتواصل معك فريق الدعم')));
    }
  }

  Future<void> _warranty() async {
    final c = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('ضمان الخدمة'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          const Text('إن عاد العطل خلال مدة الضمان نصلحه لك دون مقابل.', style: TextStyle(fontSize: 13)),
          const SizedBox(height: 8),
          TextField(key: const Key('warranty_text'), controller: c, maxLines: 3, decoration: InputDecoration(hintText: tr('ماذا عاد من العطل؟'))),
        ]),
        actions: dlgActions(context, yesKey: const Key('warranty_send'), yes: 'أرسل', yesIcon: Icons.send),
      ),
    );
    if (ok == true && c.text.trim().isNotEmpty) {
      await _act('warranty', {'text': c.text.trim()});
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('وصل بلاغك، ونتابعه معك')));
    }
  }

  static const _cats = {'no_show': 'لم يحضر الفني', 'quality': 'العمل غير مكتمل أو عاد الخلل', 'damage': 'ضرر في الممتلكات', 'behavior': 'سلوك غير لائق', 'price': 'خلاف على السعر', 'other': 'أخرى'};

  /// بلاغ عام على الفني: يصل فريق معلم وتتولاه الجهة المسؤولة عن الفني. العميل لا يدفع شيئاً.
  Future<void> _report() async {
    final c = TextEditingController();
    String cat = 'quality';
    final photos = <String>[];
    final ok = await showDialog<bool>(
      context: context,
      builder: (_) => StatefulBuilder(
        builder: (ctx, set) => AlertDialog(
          title: const Text('أبلغ عن مشكلة'),
          content: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('نتابع بلاغك بسرعة، وإن ثبتت المشكلة نصلحها أو نعوّضك.', style: TextStyle(fontSize: 13)),
              const SizedBox(height: 8),
              Wrap(spacing: 6, children: [for (final e in _cats.entries) ChoiceChip(key: Key('cat_${e.key}'), label: Text(e.value), selected: cat == e.key, onSelected: (_) => set(() => cat = e.key))]),
              const SizedBox(height: 8),
              TextField(key: const Key('report_text'), controller: c, maxLines: 3, decoration: InputDecoration(hintText: tr('اشرح لنا باختصار'))),
              if (cat == 'damage') ...[
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  key: const Key('report_photo'),
                  onPressed: () async {
                    try { final p = await pickPhoto(ImageSource.camera); if (p != null) set(() => photos.add(p)); } catch (_) {}
                  },
                  icon: Icon(photos.isEmpty ? Icons.add_a_photo_outlined : Icons.check_circle),
                  label: Text(photos.isEmpty ? 'صوّر الضرر (إلزامي)' : 'أُرفقت ${photos.length} صورة، أضف أخرى'),
                ),
              ],
            ]),
          ),
          actions: dlgActions(ctx, yesKey: const Key('report_send'), yes: 'أرسل', yesIcon: Icons.send),
        ),
      ),
    );
    if (ok == true) {
      if (cat == 'damage' && photos.isEmpty) { if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('صوّر الضرر أولاً'))); return; }
      await _act('complain', {'category': cat, 'text': c.text.trim(), if (photos.isNotEmpty) 'photos': photos});
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('وصل بلاغك، ونتابعه معك')));
    }
  }

  /// تقرير الفني ثم سؤال «انحلت؟»
  Widget _reportCard(Map<String, dynamic> r) {
    final p = Map<String, dynamic>.from(r['report'] as Map);
    final base = '/api/me/case/${widget.requestId}/file';
    return Card(
      key: const Key('report_card'),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('تقرير الفني: ${p['resultName']}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 17)),
          if ('${p['text'] ?? ''}'.isNotEmpty) Text('${p['text']}'),
          if (p['voice'] != null) Align(alignment: AlignmentDirectional.centerStart, child: VoiceBubble(path: '$base/${p['voice']}', sec: (p['sec'] as num?)?.toInt())),
          if (p['photo'] != null) Align(alignment: AlignmentDirectional.centerStart, child: casePhoto(context, '$base/${p['photo']}', size: 120)),
          if (r['askSolved'] == true) ...[
            const SizedBox(height: 10),
            const Text('هل انحلت المشكلة؟', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 20)),
            const SizedBox(height: 8),
            FilledButton.icon(key: const Key('solved_yes'), style: FilledButton.styleFrom(backgroundColor: const Color(0xFF1E8E3E), foregroundColor: Colors.white, minimumSize: const Size.fromHeight(52)), onPressed: _busy ? null : () => _act('solved', {'solved': true}), icon: const Icon(Icons.check), label: const Text('انحلت')),
            const SizedBox(height: 8),
            FilledButton.icon(key: const Key('solved_no'), style: FilledButton.styleFrom(backgroundColor: const Color(0xFFC8321E), foregroundColor: Colors.white, minimumSize: const Size.fromHeight(52)), onPressed: _busy ? null : _notSolved, icon: const Icon(Icons.close), label: const Text('ما انحلت')),
          ],
          if (r['solved'] == true) const Text('أكدت أنها انحلت ✓', style: TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF1E8E3E))),
          if (r['solved'] == false) const Text('سجّلنا أنها ما انحلت، ونتابعها معك', style: TextStyle(fontWeight: FontWeight.w800)),
        ]),
      ),
    );
  }

  /// الفني يقول لم يصله حقه: العميل يجيب بضغطة
  Widget _unpaidCard() => Card(
        key: const Key('unpaid_card'),
        color: const Color(0xFFFFF0C2),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const Text('الفني يفيد أن أجرته لم تصله. هل دفعت؟', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17)),
            const SizedBox(height: 10),
            FilledButton(key: const Key('unpaid_cash'), onPressed: _busy ? null : () => _act('unpaid', {'answer': 'cash'}), child: const Text('دفعت كاش')),
            const SizedBox(height: 6),
            FilledButton.tonal(
              key: const Key('unpaid_transfer'),
              onPressed: _busy ? null : () async {
                String? p;
                try { p = await pickPhoto(ImageSource.gallery); } catch (_) {}
                await _act('unpaid', {'answer': 'transfer', if (p != null) 'photo': p});
              },
              child: const Text('دفعت تحويل (أرفق الإيصال)'),
            ),
            const SizedBox(height: 6),
            OutlinedButton(key: const Key('unpaid_not'), onPressed: _busy ? null : () => _act('unpaid', {'answer': 'not'}), child: const Text('لم أدفع بعد')),
          ]),
        ),
      );

  Widget? _ticketCard(Map<String, dynamic> r) {
    final t = r['ticket'] as Map<String, dynamic>?;
    if (t == null) return null;
    final res = t['resolution'] as Map<String, dynamic>?;
    final extra = r['warrantyJob'] == true ? null : switch (res?['type']) {
      'replacement' => 'فني آخر في طريقه إليك بلا أي كلفة عليك',
      'redo_same' => 'سيصلح الفني المشكلة مجاناً، وسيتواصل معك',
      'upheld' => (res?['amount'] ?? 0) > 0 ? 'عُوّضت بمبلغ ${res!['amount']} ريال' : 'نتابع معك لإنهاء المشكلة',
      _ => null,
    };
    final closed = t['status'] == 'rejected';
    return Card(
      key: const Key('ticket_card'),
      color: closed ? const Color(0xFFEDEDED) : const Color(0xFFFFF0C2),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [const Icon(Icons.support_agent_outlined), const SizedBox(width: 8), Expanded(child: Text(t['label'].toString(), style: const TextStyle(fontWeight: FontWeight.w800)))]),
          if (extra != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(extra, style: const TextStyle(height: 1.5))),
          if (t['canEscalate'] == true) Align(alignment: AlignmentDirectional.centerStart, child: TextButton(key: const Key('ticket_escalate'), onPressed: _busy ? null : () => _act('ticket', {}), child: const Text('لم تُحل المشكلة؟ أبلغنا'))),
        ]),
      ),
    );
  }

  Future<void> _receipt() async {
    try {
      final j = await Api.get('/api/requests/${widget.requestId}/receipt');
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text('إيصال ${j['number']}', key: const Key('receipt_title')),
          content: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('${j['craft']} · ${j['worker']}', style: const TextStyle(fontWeight: FontWeight.w700)),
            Text(DateTime.fromMillisecondsSinceEpoch((j['at'] as num).toInt()).toString().substring(0, 16), style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
            const Divider(),
            for (final x in (j['items'] as List).cast<Map<String, dynamic>>()) Padding(padding: const EdgeInsets.symmetric(vertical: 2), child: Row(children: [Expanded(child: Text('${x['name']} × ${x['qty']}')), Text('${money((x['price'] as num) * (x['qty'] as num))} ريال')])),
            const Divider(),
            Row(children: [const Expanded(child: Text('الإجمالي', style: TextStyle(fontWeight: FontWeight.w900))), Text('${money(j['total'])} ريال', style: const TextStyle(fontWeight: FontWeight.w900))]),
            Text('الدفع: ${j['method']}', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
          ])),
          actions: [
            TextButton.icon(
              key: const Key('receipt_share'),
              onPressed: () => safeOpen(context, 'https://wa.me/?text=${Uri.encodeComponent(['إيصال معلم ${j['number']}', '${j['craft']} · ${j['worker']}', for (final x in (j['items'] as List)) '${x['name']} × ${x['qty']}', 'الإجمالي: ${money(j['total'])} ريال · ${j['method']}'].join('\n'))}'),
              icon: const Icon(Icons.share_outlined),
              label: const Text('شارك'),
            ),
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('إغلاق')),
          ],
        ),
      );
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  Widget? _paidBox(Map<String, dynamic> r) {
    if (r['paidAsk'] != true) return null;
    return Card(
      color: const Color(0xFFFFF6D6),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('هل دفعت ${r['bill'] != null ? money(r['bill']['total']) : ''} ريال كاشاً للفني؟', key: const Key('paid_ask'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
          const SizedBox(height: 10),
          SizedBox(width: double.infinity, child: FilledButton.icon(key: const Key('paid_yes'), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50), backgroundColor: const Color(0xFF1E8E3E), foregroundColor: Colors.white), onPressed: _busy ? null : () => _act('paid', {'paid': true}), icon: const Icon(Icons.check), label: const Text('نعم، دفعت', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)))),
          const SizedBox(height: 6),
          Center(child: TextButton(key: const Key('paid_no'), onPressed: _busy ? null : () => _act('paid', {'paid': false}), child: const Text('لم أدفع بعد'))),
        ]),
      ),
    );
  }

  Widget? _warrantyBox(Map<String, dynamic> r) {
    final until = r['warrantyUntil'];
    if (until == null || r['paymentMethod'] != 'cash') return null;
    final left = DateTime.fromMillisecondsSinceEpoch((until as num).toInt()).difference(DateTime.now()).inDays;
    if (r['warrantyOpen'] == true) return const Padding(padding: EdgeInsets.only(top: 8), child: Text('بلاغ الضمان قيد المتابعة', key: Key('warranty_open'), style: TextStyle(fontWeight: FontWeight.w700)));
    if (left < 0) return null;
    return Card(child: ListTile(key: const Key('warranty_card'), title: const Text('عليها ضمان خدمة'), subtitle: Text('متبقٍ ${left + 1} يوم. إن عاد العطل بلّغ ليصلحه المحل مجاناً'), trailing: TextButton(key: const Key('warranty_btn'), onPressed: _warranty, child: const Text('بلّغ'))));
  }

  @override
  Widget build(BuildContext context) {
    final r = _r;
    final cs = Theme.of(context).colorScheme;
    if (r == null) {
      return Scaffold(appBar: AppBar(), body: Center(child: _err != null ? Text(_err!) : const CircularProgressIndicator()));
    }
    final me = LatLng((r['lat'] as num).toDouble(), (r['lng'] as num).toDouble());
    final w = r['worker'] as Map<String, dynamic>?;
    final status = r['status'] as String;
    final tracking = w != null && w['lat'] != null && ['assigned', 'enroute', 'arrived'].contains(status);
    final offers = ((r['offers'] ?? []) as List);
    // قرار مطلوب من العميل (فاتورة، دفع، تقييم، اختيار عرض): الورقة أعلى. غير ذلك: ورقة منخفضة تُبقي الخريطة والفني ظاهرَين
    final decision = status == 'quoted' || status == 'awaiting_payment' || (status == 'done' && r['reviewed'] != true) || (w == null && status == 'open' && offers.isNotEmpty);
    final init = decision ? (w == null ? (.3 + .17 * offers.length).clamp(.45, .7).toDouble() : .66) : (tracking ? .38 : .42);
    return Scaffold(
      bottomNavigationBar: GlobalFooter.active ? null : CustomerNavBar(index: 1, onTap: (v) { customerTab.value = v; Navigator.of(context).popUntil((x) => x.isFirst); }),
      appBar: AppBar(title: Row(mainAxisSize: MainAxisSize.min, children: [Flexible(child: Text('طلب ${craftName(r['craft'])}', overflow: TextOverflow.ellipsis)), if (Realtime.connected) ...[const SizedBox(width: 8), const Icon(Icons.circle, size: 9, color: Color(0xFF5CB85C)), const SizedBox(width: 3), const Text('مباشر', style: TextStyle(fontSize: 12))]]), centerTitle: true, actions: [if (w == null && const ['searching', 'open', 'waiting'].contains(status)) PopupMenuButton<String>(key: const Key('req_menu'), tooltip: tr('المزيد'), onSelected: (_) async { if (await confirmSheet(context, 'تتراجع عن الطلب؟', yes: 'ألغِ الطلب', no: 'أبقِه')) _cancelWithReason(); }, itemBuilder: (_) => [PopupMenuItem<String>(key: const Key('cancel_request'), value: 'cancel', enabled: !_busy, child: const Text('إلغاء الطلب', style: TextStyle(fontWeight: FontWeight.w700, color: Color(0xFFC5392B))))]), if (w == null) IconButton(key: const Key('support_btn'), tooltip: tr('راسلنا'), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => ChatScreen(requestId: '', worker: false, peer: 'راسلنا', support: true, extra: {'lat': r['lat'], 'lng': r['lng'], 'craft': r['craft']}))), icon: const Icon(Icons.chat_bubble_outline)), if (w != null && r['warrantyJob'] != true) IconButton(key: const Key('report_btn'), tooltip: tr('أبلغ عن مشكلة'), onPressed: _report, icon: const Icon(Icons.flag_outlined)), IconButton(tooltip: tr('الرئيسية'), onPressed: _home, icon: const Icon(Icons.home_outlined))]),
      body: Stack(children: [
        // الخريطة بملء الشاشة دائماً، والكاميرا تُضبط فوق الورقة؛ سحب الورقة للأسفل يكشف مزيداً منها
        Positioned.fill(
          child: tracking
              ? TrackingMap(me: me, him: LatLng((w['lat'] as num).toDouble(), (w['lng'] as num).toDouble()), image: craftImage(w['craft']), showEta: status != 'arrived', bottomFraction: init, onRoute: (i) { if (mounted && (_route?.km != i.km || _route?.min != i.min)) setState(() => _route = i); }, fallbackMin: (w['etaMin'] as num?)?.toInt(), fallbackKm: (w['distanceKm'] as num?)?.toDouble())
              : Stack(children: [DMap(controller: _map, center: LatLng(me.latitude - init * MediaQuery.of(context).size.height * .4 * 8.9 / 111320, me.longitude), zoom: 14, layers: [
                  MarkerLayer(markers: [
                    dot(me, const Color(0xFF1565C0)),
                    if (w != null && w['lat'] != null) pin(LatLng((w['lat'] as num).toDouble(), (w['lng'] as num).toDouble()), Icons.build, cs.primary, image: craftImage(w['craft']), size: 44),
                  ]),
                ]), if (w == null && ['searching', 'waiting', 'open'].contains(status)) Positioned.fill(child: RadarPulse(color: cs.primary))]),
        ),
        DraggableScrollableSheet(
          key: ValueKey('sheet_${status}_${offers.length}_${(r['bill'] ?? const {})['version']}'),
          initialChildSize: init, minChildSize: .16, maxChildSize: .92, snap: true, snapSizes: [if (init > .22) .22, init, if (init < .9) .9],
          builder: (ctx, sc) => Material(
            key: tracking ? const Key('track_sheet') : const Key('track_panel'),
            elevation: 14,
            borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
            child: ListView(controller: sc, padding: const EdgeInsets.fromLTRB(16, 8, 16, 20), children: [
              Center(child: Container(width: 40, height: 4, decoration: BoxDecoration(color: Colors.black26, borderRadius: BorderRadius.circular(2)))),
              const SizedBox(height: 10),
              ..._rows(r, status, w, cs),
            ]),
          ),
        ),
      ]),
    );
  }

  static const _headline = {'assigned': 'الفني قبل طلبك', 'enroute': 'الفني في الطريق إليك', 'arrived': 'وصل الفني', 'inspecting': 'الفني يعاين المشكلة', 'working': 'الفني يعمل الآن'};

  List<Widget> _rows(Map<String, dynamic> r, String status, Map<String, dynamic>? w, ColorScheme cs) {
    final decision = ['quoted', 'awaiting_payment', 'done'].contains(status);
    final live = w != null && status != 'cancelled' && status != 'done';
    final chips = ((r['services'] ?? []) as List).isNotEmpty && status != 'cancelled';
    return [
      if (live && !decision && _headline[status] != null) ...[
        Text(_headline[status]!, key: const Key('stage_headline'), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900)),
        if (['assigned', 'enroute'].contains(status)) Padding(padding: const EdgeInsets.only(top: 2), child: Text('على بعد ${(_route?.km ?? (w['distanceKm'] as num?))?.toStringAsFixed(1)} كم · يصل خلال نحو ${_route?.min ?? w['etaMin']} دقيقة', style: TextStyle(color: cs.primary, fontWeight: FontWeight.w700))),
        const SizedBox(height: 10),
        _workerRow(r, w, cs),
        const SizedBox(height: 8),
      ],
      if (r['unpaidAsk'] == true) _unpaidCard(),
      if (_ticketCard(r) != null) _ticketCard(r)!,
      if (r['report'] != null) _reportCard(r),
      ..._body(r, status, w, cs),
      if (chips && w == null) Padding(padding: const EdgeInsets.only(top: 12), child: Row(children: [Expanded(child: ServiceChips(r['services'], size: 28)), if (status != 'done' && r['bill'] == null) Text('${money(((r['services'] as List).fold<num>(0, (a, x) => a + (x['price'] as num))))} ريال', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900, color: Color(0xFF1E8E3E)))])),
      if (chips && w != null && status != 'done') Card(child: Padding(padding: const EdgeInsets.all(12), child: Row(children: [Expanded(child: ServiceChips(r['services'], size: 26)), const SizedBox.shrink()]))),
      if (_err != null) Text(_err!, style: TextStyle(color: cs.error)),
      if (w != null)
        Padding(
          padding: const EdgeInsets.only(top: 8),
          child: FilledButton.icon(
            key: const Key('open_file'),
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
            onPressed: () => openCase(context, widget.requestId).then((_) => _load()),
            icon: const Icon(Icons.forum_outlined),
            label: const Text('ملف الطلب والمحادثة', style: TextStyle(fontWeight: FontWeight.w800)),
          ),
        ),
    ];
  }

  /// بطاقة الفني المختصرة: صورته وتقييمه (تفتح ملفه الكامل) وأزرار الاتصال والمحادثة
  Widget _workerRow(Map<String, dynamic> r, Map<String, dynamic> w, ColorScheme cs) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        InkWell(
          key: const Key('worker_card'),
          borderRadius: BorderRadius.circular(12),
          onTap: () => openWorkerProfile(context, w),
          child: Row(children: [
            Avatar(photo: w['photo'], name: w['name'] ?? '', size: 48, craft: w['craft']),
            const SizedBox(width: 12),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(w['name'], style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
              Reputation(w),
              if (w['shopName'] != null) Text('مرشَّح من ${w['shopName']}', style: const TextStyle(fontSize: 13)),
            ])),
            const Icon(Icons.chevron_left, color: Colors.black38),
          ]),
        ),
        const SizedBox(height: 10),
        Row(children: [
          Expanded(child: FilledButton.icon(onPressed: () => safeOpen(context, 'tel:+${w['phone']}', error: 'تعذّر فتح الاتصال'), icon: const Icon(Icons.call), label: const FittedBox(fit: BoxFit.scaleDown, child: Text('اتصال بالفني')))),
          const SizedBox(width: 8),
          Expanded(child: OutlinedButton.icon(key: const Key('req_chat'), onPressed: () => openCase(context, widget.requestId), icon: const Icon(Icons.chat_bubble_outline), label: const Text('محادثة'))),
        ]),
      ]);

  List<Widget> _body(Map<String, dynamic> r, String status, Map<String, dynamic>? w, ColorScheme cs) {
    final nominated = (r['nominated'] as List).cast<Map<String, dynamic>>();
    final offers = (r['offers'] as List).cast<Map<String, dynamic>>();

    if (status == 'cancelled' || status == 'expired') {
      final sat = r['satisfaction'];
      return [
        Text(r['closeNote'] != null ? 'أُغلق طلبك' : 'أُلغي الطلب', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
        if (r['closeNote'] != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text('${r['closeNote']}', key: const Key('close_note'), style: const TextStyle(fontSize: 15))),
        // «هل أنت راضٍ؟» بعد إغلاق لم يُقيَّم: الجواب يلوّن الطلب عند المالك، و«غير راضٍ» يصله مهمة (قرار المالك 2026-12-10)
        if (r['satAsk'] == true) Card(key: const Key('sat_card'), margin: const EdgeInsets.only(top: 14), child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Text('هل أنت راضٍ عن طريقة إنهاء طلبك؟', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
          const SizedBox(height: 10),
          Row(children: [
            Expanded(child: FilledButton.icon(key: const Key('sat_yes'), style: FilledButton.styleFrom(minimumSize: const Size(0, 48)), onPressed: _busy ? null : () => _act('satisfaction', {'ok': true}), icon: const Icon(Icons.sentiment_satisfied_alt), label: const Text('راضٍ'))),
            const SizedBox(width: 8),
            Expanded(child: OutlinedButton.icon(key: const Key('sat_no'), style: OutlinedButton.styleFrom(minimumSize: const Size(0, 48), foregroundColor: const Color(0xFFC5392B)), onPressed: _busy ? null : _satNo, icon: const Icon(Icons.sentiment_dissatisfied), label: const Text('غير راضٍ'))),
          ]),
        ]))),
        if (sat is Map) Padding(padding: const EdgeInsets.only(top: 12), child: Text(sat['ok'] == true ? 'شكراً لك، سجّلنا رضاك' : 'وصل رأيك للمالك وسيتواصل معك', key: const Key('sat_done'), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700))),
        const SizedBox(height: 12),
        Center(child: ActionIcon(key: const Key('back_home'), icon: Icons.home_outlined, label: 'الرئيسية', big: true, onTap: _home)),
      ];
    }

    if (status == 'done') return _done(r, w, cs);

    if (w != null) return _assigned(r, status, w, cs);

    final out = <Widget>[];
    if (nominated.isNotEmpty) {
      for (final n in nominated) {
        out.add(Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('وجدنا لك حرفياً مرشَّحاً', style: TextStyle(color: cs.primary, fontWeight: FontWeight.w800)),
              const SizedBox(height: 6),
              Row(children: [
                Avatar(photo: n['photo'], name: n['workerName'], size: 56, craft: r['craft']),
                const SizedBox(width: 12),
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(n['workerName'], style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
                  Reputation({'rating': n['rating'], 'ratingCount': n['ratingCount'], 'jobs': n['jobs'], 'verified': n['verified']}),
                ])),
              ]),
              const SizedBox(height: 6),
              Text('رشّحه ${n['shopName']} · يصل خلال ${n['etaMin']} دقيقة'),
              const SizedBox(height: 12),
              Row(children: [
                Expanded(child: Center(child: ActionIcon(key: const Key('nom_accept'), icon: Icons.check, label: 'أرسله', tone: ActionTone.ok, big: true, onTap: _busy ? null : () => _act('accept', {'referralId': n['referralId']})))),
                Expanded(child: Center(child: ActionIcon(key: const Key('nom_reject'), icon: Icons.close, label: 'لا', tone: ActionTone.quiet, big: true, onTap: _busy ? null : () => _act('reject', {'referralId': n['referralId']})))),
              ]),
            ]),
          ),
        ));
      }
    }
    if (status == 'open') {
      out.add(Text(offers.isEmpty ? 'بانتظار عروض الفنيين القريبين' : 'وصلك ${offers.length == 1 ? 'عرض' : 'عروض'}، اختر الفني المناسب', key: const Key('offers_heading'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)));
      out.add(const SizedBox(height: 8));
      if (offers.isEmpty) out.add(Text(slowSearch(r) ? 'لم يصل عرض بعد. طلبك قائم، ويمكنك مراسلة الإدارة من أيقونة المحادثة أعلى الشاشة.' : 'أرسلنا طلبك للفنيين المتاحين قربك، وستظهر العروض هنا.', style: const TextStyle(height: 1.6)));
      if (offers.length > 1) {
        out.add(SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
          for (final e in const {'best': 'المقترح', 'price': 'الأرخص', 'eta': 'الأسرع', 'rating': 'التقييم'}.entries)
            Padding(padding: const EdgeInsetsDirectional.only(end: 8), child: ChoiceChip(key: Key('sort_${e.key}'), label: Text(e.value), selected: _sort == e.key, onSelected: (_) => setState(() => _sort = e.key))),
        ])));
      }
      for (final o in sortOffers(offers, _sort)) {
        final ow = o['worker'] as Map<String, dynamic>?;
        out.add(Card(
          shape: o['best'] == true ? RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: BorderSide(color: cs.primary, width: 2)) : null,
          child: ListTile(
            leading: Avatar(photo: ow?['photo'], name: ow?['name'] ?? '', size: 46, craft: ow?['craft']),
            title: Row(children: [Flexible(child: Text(ow?['name'] ?? 'فني', style: const TextStyle(fontWeight: FontWeight.w800))), if (o['best'] == true) Container(margin: const EdgeInsetsDirectional.only(start: 8), padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), decoration: BoxDecoration(color: cs.secondary, borderRadius: BorderRadius.circular(99)), child: Text('الأفضل', style: TextStyle(color: cs.onSecondary, fontSize: 12, fontWeight: FontWeight.w800)))]),
            subtitle: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [o['free'] == true ? const Text('كشف مجاني · بسيارته', style: TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF1E8E3E))) : Text('${money(o['price'])} ريال', style: const TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF1E8E3E))), Text('يصل خلال ${o['etaMin']} دقيقة'), if (ow != null) Reputation(ow)]),
            onTap: ow == null ? null : () => showWorkerSheet(context, ow),
            trailing: FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(80, 40)), onPressed: _busy ? null : () => _act('accept', {'offerId': o['id']}), child: const Text('اختيار')),
          ),
        ));
      }
    } else if (nominated.isEmpty) {
      out.add(_searchCard(r, status, cs));
    }
    out.add(const SizedBox(height: 12));
    // «الخريطة» محذوفة (الرئيسية في الشريط العلوي)، و«إلغاء الطلب» في قائمة ⋯ أعلى الشاشة: لا يُضغط بالخطأ
    return out;
  }

  Widget _searchCard(Map<String, dynamic> r, String status, ColorScheme cs) {
    // حين يطول الانتظار: سبب واضح ومخرج، لا دوران صامت
    final late = status == 'waiting' || slowSearch(r);
    return Card(
      key: const Key('wait_card'),
      color: cs.primaryContainer,
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Row(children: [
            SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 3)),
            SizedBox(width: 14),
            Expanded(child: Text('نبحث عن فني لك', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800))),
          ]),
          if (late) ...[
            const SizedBox(height: 8),
            const Text('لا فني متاح الآن. طلبك مسجّل ونخبرك فور توفره.', key: Key('no_tech'), style: TextStyle(height: 1.5)),
            TextButton.icon(key: const Key('ask_admin'), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => ChatScreen(requestId: '', worker: false, peer: 'راسلنا', support: true, extra: {'lat': r['lat'], 'lng': r['lng'], 'craft': r['craft']}))), icon: const Icon(Icons.support_agent), label: const Text('راسل الإدارة')),
          ],
        ]),
      ),
    );
  }

  List<Widget> _assigned(Map<String, dynamic> r, String status, Map<String, dynamic> w, ColorScheme cs) {
    final idx = _stageOf[status] ?? 0;
    final decision = ['quoted', 'awaiting_payment'].contains(status);
    return [
      ..._billActions(r, status),
      if (decision) ...[_workerRow(r, w, cs), const SizedBox(height: 12)],
      Row(children: [
        for (var i = 0; i < _steps.length; i++) ...[
          Expanded(
            child: Column(children: [
              Icon(i <= idx ? Icons.check_circle : Icons.radio_button_unchecked, color: i <= idx ? cs.primary : Colors.black26, size: 18),
              const SizedBox(height: 2),
              Text(_steps[i][1], style: TextStyle(fontSize: 12, fontWeight: i == idx ? FontWeight.w800 : FontWeight.w400)),
            ]),
          ),
        ],
      ]),
      const SizedBox(height: 8),
      if (r['arrivalCode'] != null)
        Card(
          color: const Color(0xFFFFF6D6),
          child: ListTile(
            key: const Key('arrival_code'),
            dense: true,
            title: Text('رمز الوصول: ${r['arrivalCode']}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900, letterSpacing: 2)),
            subtitle: const Text('للفني الذي قبلته وحده، عند وصوله', style: TextStyle(fontSize: 13)),
          ),
        ),
      if (r['bill'] != null && !['quoted', 'working', 'awaiting_payment'].contains(status)) BillView(r['bill']) else if (r['freeInspection'] == true) const Text('كشف مجاني', style: TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF1E8E3E))) else if (r['price'] != null) Text('السعر المتفق عليه: ${money(r['price'])} ريال'),
    ];
  }

  /// مرحلة الفاتورة والدفع للعميل: موافقة أو رفض، ثم متابعة العمل، ثم الدفع كاشاً
  List<Widget> _billActions(Map<String, dynamic> r, String status) {
    final bill = r['bill'] as Map<String, dynamic>?;
    if (bill == null) return const [];
    final total = money(bill['total'] as num);
    if (status == 'quoted') {
      return [
        const Text('فاتورة الفني بانتظار موافقتك', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        BillView(bill),
        const SizedBox(height: 10),
        // قرار مالي: زران نصيان عريضان بدل أيقونتين
        FilledButton.icon(
          key: const Key('bill_approve'),
          style: FilledButton.styleFrom(backgroundColor: const Color(0xFF1E8E3E), foregroundColor: Colors.white, minimumSize: const Size.fromHeight(52), textStyle: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
          onPressed: _busy ? null : () => _act('bill', {'approve': true}),
          icon: const Icon(Icons.check),
          label: Text('أوافق على الفاتورة · ${money(bill['total'])} ريال'),
        ),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          key: const Key('bill_reject'),
          style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48), textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
          onPressed: _busy ? null : _rejectBill,
          icon: const Icon(Icons.edit_note),
          label: const Text('أطلب تعديل الفاتورة'),
        ),
        const SizedBox(height: 14),
      ];
    }
    if (status == 'working') return [const Text('الفني يعمل الآن', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)), const SizedBox(height: 6), BillView(bill), const SizedBox(height: 14)];
    if (status == 'awaiting_payment') {
      return [
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(color: const Color(0xFFD7F0DD), borderRadius: BorderRadius.circular(16)),
          child: Column(children: [
            const Text('أُنجز العمل', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
            const SizedBox(height: 4),
            Text('ادفع $total ريال كاشاً للفني', key: const Key('pay_cash'), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: Color(0xFF1E8E3E))),
            const Text('سيؤكد الفني استلامه ثم تقيّم الخدمة', style: TextStyle(fontSize: 13, color: Color(0xFF454E66))),
          ]),
        ),
        const SizedBox(height: 10),
        BillView(bill),
        const SizedBox(height: 14),
      ];
    }
    return const [];
  }

  Future<void> _rejectBill() async {
    const reasons = ['السعر مرتفع', 'خدمة لم أطلبها', 'كمية غير صحيحة'];
    final note = await showDialog<String>(
      context: context,
      builder: (ctx) => SimpleDialog(title: const Text('ما سبب طلب التعديل؟'), children: [for (final x in reasons) SimpleDialogOption(onPressed: () => Navigator.pop(ctx, x), child: Text(x))]),
    );
    if (note != null) await _act('bill', {'approve': false, 'note': note});
  }

  /// نجمة 4 أو 5 تعني أنها انحلت: ضغطة واحدة بدل «انحلت» ثم التقييم (النفي والتقييم المنخفض يبقيان صريحين)
  Future<void> _rateAndSolve(Map<String, dynamic> r, Map<String, dynamic>? w, double v) async {
    if (r['askSolved'] == true && r['solved'] == null && v >= 4 && !_busy) await _act('solved', {'solved': true});
    await _review(w);
  }

  Future<void> _review(Map<String, dynamic>? w) async {
    if (_busy) return;
    await _act('review', {'workerRating': _wRate, if (w?['shopName'] != null && _sRate > 0) 'shopRating': _sRate, 'comment': _comment.text});
  }

  /// مدخل واحد للمشكلة بعد الانتهاء: داخل الضمان يختار نوعها، وخارجه يكتبها للإدارة
  Future<void> _problem(Map<String, dynamic> r) async {
    final left = r['warrantyUntil'] == null ? 0 : (r['warrantyUntil'] as num).toInt() - DateTime.now().millisecondsSinceEpoch;
    if (left <= 0 || r['paymentMethod'] != 'cash' || r['warrantyOpen'] == true) return _dispute();
    final k = await showModalBottomSheet<String>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          const Padding(padding: EdgeInsets.all(12), child: Text('ما المشكلة؟', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800))),
          for (final e in const {'warranty': ('رجع العطل', Icons.replay), 'price': ('السعر', Icons.payments_outlined), 'behavior': ('سلوك غير لائق', Icons.report_outlined), 'other': ('شيء آخر', Icons.edit_outlined)}.entries)
            ListTile(key: Key('problem_${e.key}'), leading: Icon(e.value.$2), title: Text(e.value.$1), onTap: () => Navigator.pop(ctx, e.key)),
        ]),
      ),
    );
    if (k == null || !mounted) return;
    if (k == 'warranty') return _warranty();
    if (k == 'other') return _dispute();
    await _act('complain', {'category': k});
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('وصل بلاغك، ونتابعه معك')));
  }

  List<Widget> _done(Map<String, dynamic> r, Map<String, dynamic>? w, ColorScheme cs) {
    final billWidget = r['bill'] != null ? [BillView(r['bill']), if (r['paymentMethod'] == 'cash') const Padding(padding: EdgeInsets.only(top: 6), child: Text('أكّد الفني استلام المبلغ كاشاً', style: TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF1E8E3E)))), const SizedBox(height: 14)] : <Widget>[];
    if (r['reviewed'] == true) {
      return [...billWidget, Center(child: ActionIcon(key: const Key('receipt_btn'), icon: Icons.receipt_long_outlined, label: 'الإيصال', onTap: _receipt)), if (_paidBox(r) != null) _paidBox(r)!, if (_warrantyBox(r) != null) _warrantyBox(r)!, const Text('شكراً لتقييمك', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)), const SizedBox(height: 12), Center(child: ActionIcon(key: const Key('back_home'), icon: Icons.home_outlined, label: 'الرئيسية', big: true, onTap: _home))];
    }
    Widget stars(String label, double v, void Function(double) on) => Row(children: [
          SizedBox(width: 90, child: Text(label, style: const TextStyle(fontWeight: FontWeight.w700))),
          for (var i = 1; i <= 5; i++) IconButton(key: Key('star_${label == 'قيّم الفني' ? 'w' : 's'}_$i'), onPressed: () => setState(() => on(i.toDouble())), icon: Icon(i <= v ? Icons.star : Icons.star_border, color: Colors.amber[700])),
        ]);
    // قرار واحد في كل مرة: «انحلت؟» (في بطاقة التقرير) ثم «دفعت؟» ثم التقييم؛ لا تتكدس الثلاثة في ورقة واحدة
    if (r['askSolved'] == true && r['solved'] == null) return const [];
    if (_paidBox(r) != null) return [_paidBox(r)!];
    return [
      const Text('انتهت الخدمة. كيف كانت؟', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
      const SizedBox(height: 8),
      const Text('لمسة النجمة ترسل تقييمك', style: TextStyle(color: Color(0xFF454E66))),
      stars('قيّم الفني', _wRate, (v) { _wRate = v; _rateAndSolve(r, w, v); }),
      if (!_note)
        Center(child: TextButton(key: const Key('add_note'), onPressed: () => setState(() => _note = true), child: Text(w?['shopName'] != null ? 'أضف ملاحظة أو قيّم المحل أولاً' : 'أضف ملاحظة أولاً')))
      else ...[
        if (w?['shopName'] != null) stars(w!['shopName'], _sRate, (v) => _sRate = v),
        TextField(key: const Key('review_note'), controller: _comment, maxLines: 2, decoration: InputDecoration(labelText: tr('ملاحظة (اختياري)'), border: OutlineInputBorder())),
      ],
      const SizedBox(height: 14),
      ...billWidget,
      Center(child: ActionIcon(key: const Key('receipt_btn'), icon: Icons.receipt_long_outlined, label: 'الإيصال', onTap: _receipt)),
      if (_warrantyBox(r) != null) _warrantyBox(r)!,
      Center(child: ActionIcon(key: const Key('dispute_btn'), icon: Icons.flag_outlined, label: 'عندي مشكلة', tone: ActionTone.danger, onTap: () => _problem(r))),
    ];
  }
}

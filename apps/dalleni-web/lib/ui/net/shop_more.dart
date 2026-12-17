// ما كان في لوحة المحل على الويب: الطلبات المحوَّلة، رسائل العملاء، كشف الحساب، الأسعار، متابعة الفريق، تعديل الفني، ملصق الباركود.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:latlong2/latlong.dart';
import 'package:flutter_map/flutter_map.dart';
import '../../api.dart';
import '../../main.dart' show navy, sun;
import '../dmap.dart';
import '../ext.dart';
import 'common.dart';

/// شاشة تجلب مساراً واحداً وتعرضه، مع إعادة المحاولة والسحب للتحديث
class _Load extends StatefulWidget {
  const _Load({required this.title, required this.path, required this.builder, this.embedded = false});
  final bool embedded;   // داخل الغلاف الجديد: بلا شريط (الغلاف يضيفه)
  final String title;
  final String path;
  final List<Widget> Function(BuildContext, Map<String, dynamic>, Future<void> Function()) builder;
  @override
  State<_Load> createState() => _LoadState();
}

class _LoadState extends State<_Load> {
  Map<String, dynamic>? data;
  String? err;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get(widget.path);
      if (mounted) setState(() { data = j; err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: widget.embedded ? const Color(0xFFF4F1EA) : null,
        appBar: widget.embedded ? null : AppBar(title: Text(widget.title)),
        body: data == null
            ? Center(child: err == null ? const CircularProgressIndicator() : Column(mainAxisSize: MainAxisSize.min, children: [Text(err!), TextButton(onPressed: load, child: const Text('أعد المحاولة'))]))
            : RefreshIndicator(onRefresh: load, child: ListView(padding: const EdgeInsets.all(14), children: [if (widget.embedded) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(widget.title == 'كشف الحساب' ? 'المالية' : widget.title, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800))), ...widget.builder(context, data!, load)])),
      );
}

Widget _empty(String t) => Padding(padding: const EdgeInsets.all(30), child: Center(child: Text(t, textAlign: TextAlign.center)));

// ───── طلب محوَّل: رشّح عاملاً
class NominateScreen extends StatefulWidget {
  const NominateScreen({super.key, required this.token, required this.request, required this.team});
  final String token;
  final Map<String, dynamic> request;
  final List<Map<String, dynamic>> team;
  @override
  State<NominateScreen> createState() => _NominateState();
}

class _NominateState extends State<NominateScreen> {
  final name = TextEditingController(), phone = TextEditingController();
  int eta = 30;
  bool busy = false;

  Future<void> _send(String n, String p) async {
    setState(() => busy = true);
    final j = await call(context, () => Api.post('/api/partner/${widget.token}/referrals/${widget.request['ref']}', {'name': n, 'phone': p, 'eta': eta}));
    if (!mounted) return;
    setState(() => busy = false);
    if (j != null) {
      toast(context, 'وصل ترشيحك: ${j['name']}');
      Navigator.pop(context);
    }
  }

  @override
  Widget build(BuildContext context) {
    final r = widget.request;
    return Scaffold(
      appBar: AppBar(title: Text('طلب ${r['craft']}')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        InfoRow(icon: Icons.build_outlined, title: '${r['desc'] ?? ''}'.isEmpty ? 'عطل يحتاج معاينة' : '${r['desc']}', sub: '${r['km'] ?? '—'} كم · يتبقى ${r['minutesLeft']} دقيقة'),
        const Padding(padding: EdgeInsets.symmetric(vertical: 8), child: Text('يصل خلال', style: TextStyle(fontWeight: FontWeight.w800))),
        Wrap(spacing: 8, children: [for (final m in const [20, 30, 45, 60, 90]) ChoiceChip(label: Text('$m د'), selected: eta == m, onSelected: (_) => setState(() => eta = m))]),
        if (widget.team.isNotEmpty) const Padding(padding: EdgeInsets.only(top: 14, bottom: 4), child: Text('اختر من فريقك', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800))),
        for (final w in widget.team) InfoRow(key: Key('nom_${w['id']}'), icon: Icons.person_outline, title: '${w['name']}', sub: '${w['craft'] ?? ''}', trailing: const Icon(Icons.send), onTap: busy ? null : () => _send('${w['name']}', '${w['phone']}')),
        const Padding(padding: EdgeInsets.only(top: 18, bottom: 8), child: Text('أو عامل آخر', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800))),
        TextField(key: const Key('nom_name'), controller: name, decoration: InputDecoration(labelText: tr('اسمه'))),
        const SizedBox(height: 8),
        TextField(key: const Key('nom_phone'), controller: phone, keyboardType: TextInputType.phone, decoration: InputDecoration(labelText: tr('جواله'))),
        const SizedBox(height: 12),
        FilledButton(key: const Key('nom_send'), onPressed: busy ? null : () => _send(name.text.trim(), phone.text.trim()), child: const Text('رشّحه')),
      ]),
    );
  }
}

// ───── رسائل العملاء
class ShopMessages extends StatelessWidget {
  const ShopMessages({super.key, required this.token});
  final String token;

  Future<void> _reply(BuildContext context, Map<String, dynamic> t, Future<void> Function() reload) async {
    final text = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('رد على ${t['name']}'),
        content: TextField(key: const Key('reply_text'), controller: text, maxLines: 3, maxLength: 500),
        actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), TextButton(key: const Key('reply_send'), onPressed: () => Navigator.pop(ctx, true), child: const Text('إرسال'))],
      ),
    );
    if (ok != true || text.text.trim().isEmpty || !context.mounted) return;
    final j = await call(context, () => Api.post('/api/partner/$token/support/${t['userId']}', {'text': text.text.trim()}));
    if (j != null) await reload();
  }

  @override
  Widget build(BuildContext context) => _Load(
        title: 'رسائل العملاء',
        path: '/api/partner/$token/support',
        builder: (context, d, reload) {
          final th = maps(d['threads']);
          if (th.isEmpty) return [_empty('لا رسائل من العملاء بعد')];
          return [
            for (final t in th)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    Text('${t['name']}${(t['unread'] ?? 0) > 0 ? ' · ${t['unread']} جديدة' : ''}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                    for (final m in maps(t['messages']).reversed.take(6).toList().reversed)
                      Align(
                        alignment: m['from'] == 'admin' ? AlignmentDirectional.centerEnd : AlignmentDirectional.centerStart,
                        child: Padding(padding: const EdgeInsets.only(top: 6), child: Text('${m['text'] ?? ''}', style: TextStyle(color: m['from'] == 'admin' ? navy : null))),
                      ),
                    TextButton.icon(key: Key('reply_${t['userId']}'), onPressed: () => _reply(context, t, reload), icon: const Icon(Icons.reply), label: const Text('رد')),
                  ]),
                ),
              ),
          ];
        },
      );
}

// ───── كشف الحساب
class ShopStatement extends StatelessWidget {
  const ShopStatement({super.key, required this.token, this.embedded = false});
  final String token;
  final bool embedded;
  static const _st = {'accrued': 'مستحقة لك', 'held': 'مجمّدة لبلاغ', 'paid': 'مصروفة', 'void': 'ملغاة'};

  @override
  Widget build(BuildContext context) => _Load(
        embedded: embedded,
        title: 'كشف الحساب',
        path: '/api/partner/$token/statement',
        builder: (context, d, _) {
          final t = Map<String, dynamic>.from((d['totals'] ?? {}) as Map);
          final items = maps(d['items']);
          return [
            InfoRow(icon: Icons.payments_outlined, title: 'مستحقة ${t['accrued'] ?? 0} ريال', sub: 'مصروفة ${t['paid'] ?? 0} · مجمّدة ${t['held'] ?? 0} · ${t['orders'] ?? 0} طلباً'),
            if (items.isEmpty) _empty('لا طلبات مكتملة بعد'),
            for (final x in items)
              InfoRow(
                title: '${'${x['worker'] ?? ''}'.isEmpty ? '—' : x['worker']} · ${x['share']} ريال',
                sub: 'طلب بمبلغ ${x['collected']} ريال · ${DateTime.fromMillisecondsSinceEpoch((x['at'] as num).toInt()).toString().substring(0, 10)} · ${_st[x['status']] ?? ''}',
              ),
          ];
        },
      );
}

// ───── أسعار المحل: تُعمَّم على عماله
class ShopPrices extends StatefulWidget {
  const ShopPrices({super.key, required this.token});
  final String token;
  @override
  State<ShopPrices> createState() => _ShopPricesState();
}

class _ShopPricesState extends State<ShopPrices> {
  final Map<String, TextEditingController> fields = {};
  List<Map<String, dynamic>>? crafts;
  String? err;
  bool busy = false;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/partner/${widget.token}/menu');
      if (!mounted) return;
      setState(() {
        crafts = maps(j['crafts']);
        for (final c in crafts!) {
          for (final s in maps(c['services'])) {
            fields['${s['id']}'] = TextEditingController(text: s['price'] == null ? '' : '${s['price']}');
          }
        }
        _saved = _prices().toString();
      });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  String _saved = '';
  Map<String, num> _prices() => {for (final e in fields.entries) e.key: num.tryParse(e.value.text.trim()) ?? 0};
  // الحفظ تلقائي: عند انتهاء الكتابة أو الضغط خارج الخانة، ولا يُرسل إلا إن تغيّر شيء
  void _autoSave() { if (!busy && _prices().toString() != _saved) _save(); }

  Future<void> _save() async {
    setState(() => busy = true);
    // فارغ أو صفر = العودة للسعر المعتاد
    final prices = _prices();
    final j = await call(context, () => Api.post('/api/partner/${widget.token}/menu', {'prices': prices}));
    if (j != null) _saved = prices.toString();
    if (!mounted) return;
    setState(() => busy = false);
    if (j != null) toast(context, 'حُفظت وصارت لعمالك');
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('أسعار المحل')),
        body: crafts == null
            ? Center(child: err == null ? const CircularProgressIndicator() : Text(err!))
            : ListView(padding: const EdgeInsets.all(14), children: [
                const Text('أسعارك تُعمَّم على عمالك، وسعر العامل الخاص يغلبها. اترك الخانة فارغة للسعر المعتاد.', style: TextStyle(color: muted)),
                for (final c in crafts!) ...[
                  Padding(padding: const EdgeInsets.only(top: 14, bottom: 4), child: Text('${c['name'] ?? ''}', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800))),
                  for (final s in maps(c['services']))
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 4),
                      child: Row(children: [
                        Expanded(child: Text('${s['icon'] ?? ''} ${s['name']}\n${s['market'] != null ? 'السوق ${s['market']}' : 'المعتاد ${s['base']}'}')),
                        SizedBox(width: 90, child: TextField(key: Key('price_${s['id']}'), controller: fields['${s['id']}'], keyboardType: TextInputType.number, textAlign: TextAlign.center, onEditingComplete: () { FocusScope.of(context).unfocus(); _save(); }, onTapOutside: (_) => _autoSave())),
                      ]),
                    ),
                ],
                const SizedBox(height: 12),
                if (crafts!.isEmpty) _empty('أضف فنياً أولاً لتظهر خدمات حرفته') else const Text('تُحفظ الأسعار تلقائياً', style: TextStyle(color: muted), textAlign: TextAlign.center),
              ]),
      );
}

// ───── متابعة الفريق وبلاغات الضمان
class ShopLive extends StatelessWidget {
  const ShopLive({super.key, required this.token});
  final String token;
  static const _state = {'busy': 'في مهمة', 'free': 'متاح', 'offline': 'غير متصل'};
  static const _job = {'assigned': 'قُبل الطلب', 'enroute': 'في الطريق', 'arrived': 'وصل', 'inspecting': 'يعاين', 'quoted': 'ينتظر موافقة العميل', 'working': 'يعمل', 'awaiting_payment': 'ينتظر الدفع'};
  static const _claim = {'open': 'مفتوح: تواصل مع العميل وأصلحه مجاناً', 'upheld': 'مقبول', 'rejected': 'مرفوض'};

  @override
  Widget build(BuildContext context) => _Load(
        title: 'فريقي الآن',
        path: '/api/partner/$token/live',
        builder: (context, d, _) {
          final ws = maps(d['workers']);
          final claims = maps(d['claims']);
          final seen = ws.where((w) => w['lat'] != null && w['lng'] != null).toList();
          LatLng at(Map w) => LatLng((w['lat'] as num).toDouble(), (w['lng'] as num).toDouble());
          return [
            if (seen.isNotEmpty)
              SizedBox(
                height: 240,
                child: DMap(
                  controller: MapController(),
                  center: at(seen.first),
                  layers: [MarkerLayer(markers: [for (final w in seen) Marker(point: at(w), width: 36, height: 36, child: Icon(Icons.location_on, size: 36, color: w['state'] == 'busy' ? guideRed : navy))])],
                ),
              ),
            if (ws.isEmpty) _empty('لا فنيين بعد'),
            for (final w in ws)
              InfoRow(
                icon: Icons.person_outline,
                title: '${w['name']} · ${_state[w['state']] ?? ''}',
                sub: [
                  if (w['job'] != null) _job[(w['job'] as Map)['status']] ?? '',
                  if (w['job'] != null && (w['job'] as Map)['late'] == true) 'متأخر',
                  if (w['suspicion'] != null && (w['suspicion'] as Map)['level'] != 'ok') '${((w['suspicion'] as Map)['reasons'] as List? ?? []).join('، ')}',
                ].where((x) => x.isNotEmpty).join(' · '),
                trailing: IconButton(tooltip: tr('اتصال'), icon: const Icon(Icons.call), onPressed: () => safeOpen(context, 'tel:+${w['phone']}')),
              ),
            if (claims.isNotEmpty) const Padding(padding: EdgeInsets.only(top: 16), child: Text('بلاغات الضمان', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800))),
            for (final c in claims) InfoRow(icon: Icons.shield_outlined, title: '${c['text'] ?? ''}', sub: _claim[c['status']] ?? ''),
          ];
        },
      );
}

// ───── تعديل بيانات الفني
class EditWorkerScreen extends StatefulWidget {
  const EditWorkerScreen({super.key, required this.token, required this.worker});
  final String token;
  final Map<String, dynamic> worker;
  @override
  State<EditWorkerScreen> createState() => _EditWorkerState();
}

class _EditWorkerState extends State<EditWorkerScreen> {
  late final name = TextEditingController(text: '${widget.worker['name'] ?? ''}');
  late final phone = TextEditingController(text: '${widget.worker['phone'] ?? ''}'.replaceFirst(RegExp(r'^966'), '0'));
  late String? craft = widget.worker['craftId'] as String?;
  List<Map<String, dynamic>> crafts = [];

  bool get claimed => widget.worker['claimed'] == true;

  @override
  void initState() {
    super.initState();
    Api.get('/api/config').then((j) {
      if (mounted) setState(() => crafts = maps(j['crafts']));
    }).catchError((_) {});
  }

  Future<void> _save() async {
    final body = {'name': name.text.trim(), if (!claimed) 'phone': phone.text.trim(), if (craft != null) 'craft': craft};
    final j = await call(context, () => Api.post('/api/partner/${widget.token}/workers/${widget.worker['id']}/edit', body));
    if (j != null && mounted) {
      toast(context, 'حُفظ');
      Navigator.pop(context, true);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('بيانات الفني')),
        body: ListView(padding: const EdgeInsets.all(16), children: [
          TextField(key: const Key('edit_name'), controller: name, decoration: InputDecoration(labelText: tr('الاسم'))),
          const SizedBox(height: 10),
          TextField(key: const Key('edit_phone'), controller: phone, enabled: !claimed, keyboardType: TextInputType.phone, decoration: InputDecoration(labelText: tr('الجوال'), helperText: claimed ? 'لا يتغير بعد تفعيل حسابه' : null)),
          const SizedBox(height: 12),
          Wrap(spacing: 8, children: [for (final c in crafts) ChoiceChip(label: Text('${c['name']}'), selected: craft == c['id'], onSelected: (_) => setState(() => craft = '${c['id']}'))]),
          const SizedBox(height: 14),
          FilledButton(key: const Key('edit_save'), onPressed: _save, child: const Text('احفظ')),
        ]),
      );
}

// ───── ملصق الباركود: يُعرض كاملاً ليُلتقط ويُطبع
class ShopPoster extends StatelessWidget {
  const ShopPoster({super.key, required this.token});
  final String token;

  @override
  Widget build(BuildContext context) => _Load(
        title: 'ملصق محلك',
        path: '/api/partner/$token/qr',
        builder: (context, d, _) {
          final rows = ((d['rows'] ?? []) as List).map((e) => '$e').toList();
          return [
            Container(
              color: const Color(0xFF233D7B),
              padding: const EdgeInsets.all(20),
              child: Column(children: [
                Image.asset('assets/brand/logo.png', width: 70),
                const SizedBox(height: 8),
                const Text('فني موثّق قريب منك', style: TextStyle(color: Colors.white, fontSize: 26, fontWeight: FontWeight.w800)),
                Text('${d['name'] ?? ''}', textAlign: TextAlign.center, style: const TextStyle(color: sun, fontSize: 22, fontWeight: FontWeight.w800)),
                const Text('امسح الباركود وحمّل تطبيق معلم', style: TextStyle(color: Colors.white, fontSize: 17)),
                const SizedBox(height: 14),
                Container(color: Colors.white, padding: const EdgeInsets.all(14), child: CustomPaint(key: const Key('qr_paint'), size: const Size(230, 230), painter: _Qr(rows))),
                const SizedBox(height: 10),
              ]),
            ),
            const Padding(padding: EdgeInsets.symmetric(vertical: 10), child: Text('للطباعة: التقط صورة للشاشة ثم اطبعها.', textAlign: TextAlign.center)),
            OutlinedButton.icon(onPressed: () => safeOpen(context, 'https://wa.me/?text=${Uri.encodeComponent('اطلب الصيانة عبر معلم من رابط محلنا:\n${d['link'] ?? ''}')}'), icon: const Icon(Icons.share_outlined), label: const Text('شارك رابط محلك')),
          ];
        },
      );
}

class _Qr extends CustomPainter {
  _Qr(this.rows);
  final List<String> rows;
  @override
  void paint(Canvas canvas, Size size) {
    if (rows.isEmpty) return;
    final c = size.width / rows.length;
    final p = Paint()..color = const Color(0xFF1B2A5E)..isAntiAlias = false;
    for (var y = 0; y < rows.length; y++) {
      for (var x = 0; x < rows[y].length; x++) {
        if (rows[y][x] == '1') canvas.drawRect(Rect.fromLTWH(x * c, y * c, c + .4, c + .4), p);
      }
    }
  }

  @override
  bool shouldRepaint(covariant _Qr old) => old.rows != rows;
}

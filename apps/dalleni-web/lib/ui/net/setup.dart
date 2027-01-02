import 'dart:async';
// بعد ربط الدعوة (أو تسجيل محل جديد): سؤال واحد في كل خطوة، ثلاث خطوات كحد أقصى.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import '../../api.dart';
import '../../main.dart' show session, navy;
import '../dmap.dart' show mapTilesEnabled;
import '../location.dart';
import 'common.dart';

const shopCrafts = [('ac', 'مكيفات', Icons.ac_unit), ('plumbing', 'سباكة', Icons.plumbing), ('electric', 'كهرباء', Icons.electrical_services), ('paint', 'دهان', Icons.format_paint), ('carpentry', 'نجارة', Icons.carpenter)];

class CraftGrid extends StatelessWidget {
  const CraftGrid({super.key, required this.selected, required this.onTap});
  final Set<String> selected;
  final void Function(String id) onTap;
  @override
  Widget build(BuildContext context) => GridView.count(
        crossAxisCount: 3,
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        mainAxisSpacing: 10,
        crossAxisSpacing: 10,
        children: [
          for (final c in shopCrafts)
            Material(
              color: selected.contains(c.$1) ? taskFill : Colors.white,
              borderRadius: BorderRadius.circular(16),
              child: InkWell(
                key: Key('craft_${c.$1}'),
                borderRadius: BorderRadius.circular(16),
                onTap: () => onTap(c.$1),
                child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [Icon(c.$3, size: 32, color: navy), const SizedBox(height: 4), Text(c.$2, style: const TextStyle(fontWeight: FontWeight.w700))]),
              ),
            ),
        ],
      );
}

/// خريطة اختيار الموقع: يبدأ بموقعك إن سُمح، وتضغط لتعديله
class PickMap extends StatefulWidget {
  const PickMap({super.key, required this.value, required this.onPick});
  final LatLng? value;
  final void Function(LatLng) onPick;
  @override
  State<PickMap> createState() => _PickMapState();
}

class _PickMapState extends State<PickMap> {
  final ctl = MapController();
  bool ready = false;
  bool locating = false, slow = false;

  Future<void> locate() async {
    if (locating) return;
    setState(() { locating = true; slow = false; });
    final t = Timer(const Duration(seconds: 6), () { if (mounted && locating) setState(() => slow = true); });
    final p = await currentLocation();
    t.cancel();
    if (!mounted) return;
    setState(() { locating = false; slow = false; });
    if (p == null) return toast(context, 'لا نستطيع تحديد موقعك. اسمح بالموقع أو اضغط على الخريطة');
    widget.onPick(p);
    if (ready) ctl.move(p, 15);
  }

  @override
  Widget build(BuildContext context) => SizedBox(
        height: 320,
        child: ClipRRect(
          borderRadius: BorderRadius.circular(18),
          child: Stack(children: [
            FlutterMap(
              mapController: ctl,
              options: MapOptions(initialCenter: widget.value ?? const LatLng(21.5433, 39.1728), initialZoom: 11, onMapReady: () => ready = true, onTap: (_, p) => widget.onPick(p)),
              children: [
                if (mapTilesEnabled) TileLayer(urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', userAgentPackageName: 'net.wardyat.dalleni'),
                if (widget.value != null) MarkerLayer(markers: [Marker(point: widget.value!, width: 44, height: 44, child: const Icon(Icons.location_on, size: 44, color: guideRed))]),
              ],
            ),
            PositionedDirectional(
              bottom: 12,
              end: 12,
              child: FilledButton.icon(
                key: const Key('use_my_location'),
                style: FilledButton.styleFrom(minimumSize: const Size(110, 46), backgroundColor: Colors.white, foregroundColor: navy, elevation: 3),
                onPressed: locating ? null : locate,
                icon: locating ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.5)) : const Icon(Icons.my_location),
                label: Text(locating ? 'نحدد موقعك…' : 'موقعي'),
              ),
            ),
            if (slow)
              PositionedDirectional(
                top: 10,
                start: 10,
                end: 10,
                child: Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(color: const Color(0xFFFFF4DC), borderRadius: BorderRadius.circular(12)),
                  child: const Text('لم ننتهِ بعد، قد يتأخر أول مرة. لا تنتظر: المس الخريطة على موقع محلك مباشرة.', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
                ),
              ),
          ]),
        ),
      );
}

class Steps extends StatelessWidget {
  const Steps(this.step, this.total, {super.key});
  final int step;
  final int total;
  @override
  Widget build(BuildContext context) => Row(children: [
        for (var i = 1; i <= total; i++)
          Expanded(child: Container(height: 5, margin: const EdgeInsets.symmetric(horizontal: 3), decoration: BoxDecoration(color: i <= step ? navy : const Color(0xFFDDE1EC), borderRadius: BorderRadius.circular(9)))),
      ]);
}

class _Q extends StatelessWidget {
  const _Q(this.q, [this.sub = '']);
  final String q;
  final String sub;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 14, bottom: 12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(q, style: const TextStyle(fontSize: 23, fontWeight: FontWeight.w800)),
          if (sub.isNotEmpty) Text(sub, style: const TextStyle(fontSize: 15, color: muted)),
        ]),
      );
}

/// دعوة ربطت الحساب وتنقصها بيانات: خطوتان، تخصص ثم موقع. المؤسسة تُضاف لاحقاً من رئيسية الفني
class InviteSetupScreen extends StatefulWidget {
  const InviteSetupScreen({super.key, required this.setup});
  final Map<String, dynamic> setup;
  @override
  State<InviteSetupScreen> createState() => _InviteSetupState();
}

class _InviteSetupState extends State<InviteSetupScreen> {
  int step = 1;
  final crafts = <String>{};
  LatLng? at;
  bool busy = false;
  String? waiting;
  bool done = false;

  bool get supervisor => widget.setup['type'] == 'supervisor';
  bool get shop => widget.setup['type'] == 'shop' || supervisor;
  static const total = 2;

  @override
  void initState() {
    super.initState();
    // محل المشرف المرشَّح من الخريطة: نملأ ما نعرفه ويصحّحه
    for (final c in (widget.setup['crafts'] as List? ?? const [])) {
      crafts.add('$c');
    }
    final lat = widget.setup['lat'], lng = widget.setup['lng'];
    if (lat is num && lng is num) at = LatLng(lat.toDouble(), lng.toDouble());
    if (!shop && crafts.isNotEmpty) step = 2;   // حرفته معروفة من محل الدعوة: خطوة أقل (نقد التسجيل 2026-12-11)
  }

  Future<void> _submit() async {
    setState(() => busy = true);
    final j = await call(context, () => Api.post('/api/link/setup/${widget.setup['token']}', {
          'key': widget.setup['key'],
          'crafts': crafts.toList(),
          'craft': crafts.firstOrNull,
          'lat': at?.latitude,
          'lng': at?.longitude,
        }));
    if (!mounted) return;
    setState(() => busy = false);
    if (j == null) return;
    try {
      await session.refresh();
      if (!shop) session.openWorker();
    } catch (_) {}
    if (!mounted) return;
    if (!shop) {   // الفني: لا صفحة «اكتمل» إضافية؛ يدخل الرئيسية مباشرة ورسالة قصيرة (نقد التسجيل 2026-12-11)
      final m = ScaffoldMessenger.maybeOf(context);
      Navigator.of(context).popUntil((r) => r.isFirst);
      m?.showSnackBar(SnackBar(content: Text(j['waiting']?.toString() ?? 'اكتمل تسجيلك. فعّل «متصل» لتصلك الطلبات'), duration: const Duration(seconds: 6)));
      return;
    }
    setState(() {
      done = true;
      waiting = j['waiting']?.toString();
    });
  }

  @override
  Widget build(BuildContext context) {
    final children = <Widget>[];
    if (done) {
      children.addAll([
        const SizedBox(height: 60),
        const Icon(Icons.check_circle, size: 84, color: Color(0xFF12805C)),
        Center(child: _Q(shop ? 'محلك جاهز' : 'اكتمل تسجيلك', waiting ?? (shop ? 'أضف فنييك الآن' : 'فعّل «متصل» لتصلك الطلبات'))),
        GuideButton('ابدأ', key: const Key('setup_done'), onPressed: () => Navigator.of(context).popUntil((r) => r.isFirst)),
      ]);
    } else {
      children.add(Steps(step, total));
      final craftStep = step == 1;
      if (craftStep) {
        children.addAll([
          _Q(supervisor ? 'محلك: ماذا تصلّحون؟' : shop ? 'ماذا تصلّحون؟' : 'ما حرفتك؟', supervisor ? 'صرت مشرف حيّك. سجّل محلك لتكون لك صفحة واحدة' : shop ? 'اختر كل ما ينطبق' : 'دعاك ${widget.setup['by']}'),
          CraftGrid(
            selected: crafts,
            onTap: (id) => setState(() {
              if (shop) {
                crafts.contains(id) ? crafts.remove(id) : crafts.add(id);
              } else {
                crafts
                  ..clear()
                  ..add(id);
                step++;
              }
            }),
          ),
          if (shop) Padding(padding: const EdgeInsets.only(top: 16), child: GuideButton('التالي', key: const Key('setup_next'), onPressed: crafts.isEmpty ? null : () => setState(() => step++))),
          if (supervisor) Padding(padding: const EdgeInsets.only(top: 10), child: OutlinedButton(key: const Key('setup_no_shop'), onPressed: () => Navigator.of(context).popUntil((r) => r.isFirst), child: const Text('ليس عندي محل'))),
        ]);
      } else {
        children.addAll([
          _Q(shop ? 'أين المحل؟' : 'من أين تنطلق؟', 'اضغط «موقعي» أو المس الخريطة'),
          PickMap(value: at, onPick: (p) => setState(() => at = p)),
          const SizedBox(height: 12),
          GuideButton(shop ? 'ابدأ' : 'إنهاء', key: const Key('setup_send'), onPressed: busy || (shop && at == null) ? null : _submit),
        ]);
      }
    }
    return Scaffold(
      appBar: AppBar(
        title: Text(done ? 'معلم' : 'أهلاً ${_short('${widget.setup['name'] ?? ''}')}'),
        leading: !done && step > 1 ? IconButton(key: const Key('setup_back'), icon: const BackButtonIcon(), onPressed: () => setState(() => step--)) : null,
      ),
      body: ListView(padding: const EdgeInsets.all(16), children: children),
    );
  }
}

/// «عندي محل: أسجّله» — خطوتان (المحل ثم موقعه)، ثم ينتظر اعتماد المدير. المسؤول وجواله من الحساب إن عُرفا
class ShopSignupScreen extends StatefulWidget {
  const ShopSignupScreen({super.key});
  @override
  State<ShopSignupScreen> createState() => _ShopSignupState();
}

class _ShopSignupState extends State<ShopSignupScreen> {
  int step = 1;
  final name = TextEditingController();
  late final contact = TextEditingController(text: '${session.user?['name'] ?? ''}');
  late final phone = TextEditingController(text: session.user?['phone'] == null ? '' : localPhone('${session.user!['phone']}'));
  late bool editContact = contact.text.trim().isEmpty || phone.text.trim().length < 9;
  final crafts = <String>{};
  LatLng? at;
  bool busy = false, done = false;

  Future<void> _send() async {
    setState(() => busy = true);
    final j = await call(context, () => Api.post('/api/shop-signup', {'name': name.text.trim(), 'contact': contact.text.trim(), 'phone': phone.text.trim(), 'crafts': crafts.toList(), 'lat': at?.latitude, 'lng': at?.longitude, 'owner': true}));
    if (mounted) {
      setState(() {
        busy = false;
        done = j != null;
      });
    }
  }

  void _next() {
    if (name.text.trim().isEmpty || contact.text.trim().isEmpty || phone.text.trim().length < 9) return toast(context, 'أكمل اسم المحل والمسؤول وجواله');
    setState(() => step = 2);
  }

  void _next2() {
    if (crafts.isEmpty) return toast(context, 'اختر ما تصلّحون');
    setState(() => step = 3);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('سجّل محلك'), leading: !done && step > 1 ? IconButton(icon: const BackButtonIcon(), onPressed: () => setState(() => step--)) : null),
        body: ListView(padding: const EdgeInsets.all(16), children: [
          if (done) ...[
            const SizedBox(height: 60),
            const Icon(Icons.hourglass_top, size: 80, color: navy),
            const Center(child: _Q('وصل طلبك', 'يصلك إشعار حين نعتمده')),
            GuideButton('حسناً', onPressed: () => Navigator.pop(context)),
          ] else ...[
            Steps(step, 3),
            if (step == 1) ...[
              const _Q('محلك'),
              TextField(key: const Key('sg_name'), controller: name, decoration: InputDecoration(labelText: tr('اسم المحل'))),
              const SizedBox(height: 14),
              const Text('المسؤول', style: TextStyle(fontWeight: FontWeight.w800)),
              if (editContact) ...[
                TextField(key: const Key('sg_contact'), controller: contact, decoration: InputDecoration(labelText: tr('اسم المسؤول'))),
                TextField(key: const Key('sg_phone'), controller: phone, keyboardType: TextInputType.phone, decoration: InputDecoration(labelText: tr('جوال فيه واتساب'), hintText: '05xxxxxxxx')),
              ] else
                PersonCard(title: contact.text, sub: '\u2066${phone.text}\u2069', action: 'تغيير', actionKey: const Key('sg_change'), onAction: () => setState(() => editContact = true)),
              const SizedBox(height: 16),
              GuideButton('التالي', key: const Key('sg_next1'), onPressed: _next),
            ],
            if (step == 2) ...[
              const _Q('ماذا تصلّحون؟'),
              CraftGrid(selected: crafts, onTap: (id) => setState(() => crafts.contains(id) ? crafts.remove(id) : crafts.add(id))),
              const SizedBox(height: 16),
              GuideButton('التالي', key: const Key('sg_next2'), onPressed: _next2),
            ],
            if (step == 3) ...[
              const _Q('أين المحل؟', 'اضغط «موقعي» أو المس الخريطة'),
              PickMap(value: at, onPick: (p) => setState(() => at = p)),
              const SizedBox(height: 12),
              GuideButton('أرسل الطلب', key: const Key('sg_send'), onPressed: busy || at == null ? null : _send),
            ],
          ],
        ]),
      );
}

/// الاسم القصير للترحيب: أول كلمتين بلا ما بين الأقواس، فلا يُقطع الشريط
String _short(String n) => n.replaceAll(RegExp(r'\s*\(.*?\)'), '').trim().split(RegExp(r'\s+')).take(2).join(' ');

String localPhone(String p) => p.startsWith('966') && p.length >= 12 ? '0${p.substring(3)}' : '+$p';

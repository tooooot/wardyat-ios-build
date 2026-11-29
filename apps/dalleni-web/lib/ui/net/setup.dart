// بعد ربط الدعوة (أو تسجيل محل جديد): سؤال واحد في كل خطوة، ثلاث خطوات كحد أقصى.
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import '../../api.dart';
import '../../main.dart' show session, navy;
import '../../native.dart';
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

  Future<void> locate() async {
    final p = await currentLocation();
    if (!mounted) return;
    if (p == null) return toast(context, 'لا نستطيع تحديد موقعك. اسمح بالموقع أو اضغط على الخريطة');
    widget.onPick(p);
    if (ready) ctl.move(p, 15);
  }

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        SizedBox(
          height: 240,
          child: ClipRRect(
            borderRadius: BorderRadius.circular(18),
            child: FlutterMap(
              mapController: ctl,
              options: MapOptions(initialCenter: widget.value ?? const LatLng(21.5433, 39.1728), initialZoom: 11, onMapReady: () => ready = true, onTap: (_, p) => widget.onPick(p)),
              children: [
                if (mapTilesEnabled) TileLayer(urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', userAgentPackageName: 'net.wardyat.dalleni'),
                if (widget.value != null) MarkerLayer(markers: [Marker(point: widget.value!, width: 44, height: 44, child: const Icon(Icons.location_on, size: 44, color: guideRed))]),
              ],
            ),
          ),
        ),
        TextButton.icon(key: const Key('use_my_location'), onPressed: locate, icon: const Icon(Icons.my_location), label: const Text('استخدم موقعي')),
      ]);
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

/// دعوة ربطت الحساب وتنقصها بيانات: محل (تخصصات ← موقع) أو فني (حرفة ← مؤسسة اختيارية ← موقع)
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
  final estName = TextEditingController(), estPhone = TextEditingController();
  bool busy = false;
  String? waiting;
  bool done = false;

  bool get shop => widget.setup['type'] == 'shop';
  bool get hasEst => widget.setup['estName'] != null;
  int get total => shop ? 2 : (hasEst ? 2 : 3);

  Future<void> _contactEst() async {
    final c = await Native.pickContactFn();
    if (c == null || !mounted) return;
    setState(() {
      estName.text = c['name'] ?? '';
      estPhone.text = c['phone'] ?? '';
      step++;
    });
  }

  Future<void> _submit() async {
    setState(() => busy = true);
    final j = await call(context, () => Api.post('/api/link/setup/${widget.setup['token']}', {
          'key': widget.setup['key'],
          'crafts': crafts.toList(),
          'craft': crafts.firstOrNull,
          'estName': estName.text.trim(),
          'estPhone': estPhone.text.trim(),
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
      final estStep = !shop && !hasEst && step == 2;
      if (craftStep) {
        children.addAll([
          _Q(shop ? 'ماذا تصلّحون؟' : 'ما حرفتك؟', shop ? 'اختر كل ما ينطبق' : 'دعاك ${widget.setup['by']}'),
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
        ]);
      } else if (estStep) {
        children.addAll([
          const _Q('من صاحب إقامتك؟', 'لا توقف عملك: أضفها الآن أو لاحقاً'),
          GuideButton('اختره من جهات الاتصال', key: const Key('est_contact'), onPressed: _contactEst),
          const SizedBox(height: 12),
          TextField(key: const Key('est_name'), controller: estName, decoration: const InputDecoration(labelText: 'أو اسم المؤسسة')),
          TextField(key: const Key('est_phone'), controller: estPhone, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'جوال المؤسسة')),
          const SizedBox(height: 12),
          OutlinedButton(key: const Key('est_next'), onPressed: () => setState(() => step++), child: const Text('التالي')),
          TextButton(
              key: const Key('est_later'),
              onPressed: () => setState(() {
                    estName.clear();
                    estPhone.clear();
                    step++;
                  }),
              child: const Text('لاحقاً')),
        ]);
      } else {
        children.addAll([
          _Q(shop ? 'أين المحل؟' : 'من أين تنطلق؟', 'اضغط «استخدم موقعي» أو اضغط على الخريطة'),
          PickMap(value: at, onPick: (p) => setState(() => at = p)),
          const SizedBox(height: 12),
          GuideButton(shop ? 'ابدأ' : 'إنهاء', key: const Key('setup_send'), onPressed: busy || (shop && at == null) ? null : _submit),
        ]);
      }
    }
    return Scaffold(
      appBar: AppBar(
        title: Text(done ? 'معلم' : 'أهلاً ${widget.setup['name'] ?? ''}'),
        leading: !done && step > 1 ? IconButton(key: const Key('setup_back'), icon: const BackButtonIcon(), onPressed: () => setState(() => step--)) : null,
      ),
      body: ListView(padding: const EdgeInsets.all(16), children: children),
    );
  }
}

/// «عندي محل: أسجّله» — ثلاث خطوات، ثم ينتظر اعتماد المدير
class ShopSignupScreen extends StatefulWidget {
  const ShopSignupScreen({super.key});
  @override
  State<ShopSignupScreen> createState() => _ShopSignupState();
}

class _ShopSignupState extends State<ShopSignupScreen> {
  int step = 1;
  final name = TextEditingController(), contact = TextEditingController(), phone = TextEditingController();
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
              const _Q('ما اسم محلك؟'),
              TextField(key: const Key('sg_name'), controller: name, decoration: const InputDecoration(labelText: 'اسم المحل')),
              TextField(key: const Key('sg_contact'), controller: contact, decoration: const InputDecoration(labelText: 'اسم المسؤول')),
              TextField(key: const Key('sg_phone'), controller: phone, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'جوال فيه واتساب', hintText: '05xxxxxxxx')),
              const SizedBox(height: 16),
              GuideButton('التالي', key: const Key('sg_next1'), onPressed: () {
                if (name.text.trim().isEmpty || contact.text.trim().isEmpty || phone.text.trim().length < 9) return toast(context, 'أكمل الاسم والمسؤول والجوال');
                setState(() => step = 2);
              }),
            ],
            if (step == 2) ...[
              const _Q('ماذا تصلّحون؟'),
              CraftGrid(selected: crafts, onTap: (id) => setState(() => crafts.contains(id) ? crafts.remove(id) : crafts.add(id))),
              const SizedBox(height: 16),
              GuideButton('التالي', key: const Key('sg_next2'), onPressed: crafts.isEmpty ? null : () => setState(() => step = 3)),
            ],
            if (step == 3) ...[
              const _Q('أين المحل؟'),
              PickMap(value: at, onPick: (p) => setState(() => at = p)),
              const SizedBox(height: 12),
              GuideButton('أرسل', key: const Key('sg_send'), onPressed: busy || at == null ? null : _send),
            ],
          ],
        ]),
      );
}

import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:image_picker/image_picker.dart';
import 'package:latlong2/latlong.dart';
import '../api.dart';
import '../realtime.dart';
import '../main.dart';
import 'dmap.dart';
import 'district_plaque.dart';
import 'location.dart';
import 'widgets.dart';
import 'menus.dart';
import 'request_screen.dart';
import 'services.dart';
import 'prices_tab.dart';

const _icons = {
  'ac': Icons.ac_unit, 'plumbing': Icons.plumbing, 'electric': Icons.electrical_services,
  'paint': Icons.format_paint, 'carpentry': Icons.carpenter, 'other': Icons.handyman,
};

class CustomerHome extends StatefulWidget {
  const CustomerHome({super.key});

  @override
  State<CustomerHome> createState() => _CustomerHomeState();
}

class _CustomerHomeState extends State<CustomerHome> {
  final _map = MapController();
  LatLng _pos = jeddah;
  bool _located = false;
  String _craft = 'ac';
  List<Map<String, String>> _crafts = crafts;      // الحرف المعروضة: ما لها تغطية فعلية فقط (يحدّدها الخادم)
  Map<String, dynamic>? _cov, _active;
  Timer? _t, _t2;
  StreamSubscription<RtEvent>? _rt;

  @override
  void initState() {
    super.initState();
    _init();
    _loadCrafts();
    if (Uri.base.queryParameters['go'] == 'new') Future<void>.delayed(const Duration(seconds: 6), () { if (mounted && _active == null) _request(); });   // للمعاينة واللقطات فقط
    pendingOrder.addListener(_fromPrices);
    _t = Timer.periodic(const Duration(seconds: 15), (_) => _coverage());
    _t2 = Timer.periodic(const Duration(seconds: 20), (_) => _loadActive());
    _rt = Realtime.events.listen((e) {
      if (e.type == 'request') _loadActive();
      if (e.type == 'open' && e.data['id'] != null && mounted) Navigator.of(context).push(MaterialPageRoute(builder: (_) => RequestScreen(requestId: e.data['id'].toString())));   // نقر إشعار
    });
  }

  @override
  void dispose() {
    pendingOrder.removeListener(_fromPrices);
    _t?.cancel();
    _t2?.cancel();
    _rt?.cancel();
    super.dispose();
  }

  void _focus(LatLng p, double zoom) {
    // نزيح مركز الخريطة للأسفل قليلاً حتى لا تغطي لوحة الخدمات موقع العميل
    final h = MediaQuery.of(context).size.height;
    _map.move(shiftedCenter(p, zoom, h * 0.16), zoom);
  }

  Future<void> _init() async {
    final loc = await currentLocation();
    if (!mounted) return;
    if (loc != null) {
      lastKnownPos = loc;
      setState(() { _pos = loc; _located = true; });
      _focus(loc, 14);
    } else {
      _focus(_pos, 12);
    }
    _coverage();
    await _loadActive();   // لا نفتح الطلب النشط تلقائياً: تبقى بطاقته أعلى الخريطة والعميل يفتحه بنفسه
  }

  Future<void> _loadActive() async {
    try {
      final j = await Api.get('/api/requests/active');
      if (mounted) setState(() => _active = j['request'] == null ? null : Map<String, dynamic>.from(j['request']));
    } catch (_) {}
  }

  Future<void> _loadCrafts() async {
    try {
      final j = await Api.get('/api/crafts');
      final list = [for (final c in (j['crafts'] as List)) {'id': c['id'].toString(), 'name': c['name'].toString()}];
      if (list.isNotEmpty && mounted) setState(() { _crafts = list; if (!list.any((c) => c['id'] == _craft)) _craft = list.first['id']!; });
    } catch (_) {}                                               // تعذّر؟ نبقي كل الحرف بدل شاشة فارغة
  }

  Future<void> _openRequest(String id) async {
    await Navigator.push(context, MaterialPageRoute(builder: (_) => RequestScreen(requestId: id)));
    _loadActive();
    _coverage();
  }

  Future<void> _coverage() async {
    try {
      final j = await Api.get('/api/coverage?lat=${_pos.latitude}&lng=${_pos.longitude}&craft=$_craft');
      if (mounted) setState(() => _cov = j);
    } catch (_) {}
    try {
      final h = await Api.get('/api/hubs?lat=${_pos.latitude}&lng=${_pos.longitude}&r=25');
      if (mounted) setState(() => _hubs = ((h['hubs'] ?? []) as List).cast<Map<String, dynamic>>());
    } catch (_) {}
  }

  List<Map<String, dynamic>> _hubs = const [];

  // لمس مركز على الخريطة يختار حرفته فقط: لا يفتح نموذج الطلب. الطلب لا يبدأ إلا بزر «اطلب»
  void _hubTap(Map<String, dynamic> h) {
    setState(() => _craft = h['craft']);
    _coverage();
    ScaffoldMessenger.of(context).hideCurrentSnackBar();
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(duration: const Duration(seconds: 2), content: Text('اخترت ${craftName(h['craft'])}. اضغط «اطلب فني ${craftName(h['craft'])}» إن أردت الطلب')));
  }

  // طلب بدأ من تبويب الأسعار: الحرفة والخدمة مختارتان مسبقاً
  void _fromPrices() {
    final p = pendingOrder.value; if (p == null) return;
    pendingOrder.value = null;
    if (_active != null) { _openRequest(_active!['id']); return; }
    setState(() => _craft = p.craft);
    _coverage();
    _request(preselect: p.service);
  }

  Future<void> _request({String? preselect}) async {
    final r = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => _RequestForm(craft: _craft, pos: _pos, located: _located, preselect: preselect),
    );
    if (r != null && mounted) _openRequest(r['id']);
  }

  // لمستان: صوّر المشكلة ثم اختر المهنة، فيُرسَل الطلب بموقعك الحالي ويصل الفنيين القريبين
  Future<void> _snap() async {
    String photo;
    try {
      final x = await ImagePicker().pickImage(source: ImageSource.camera, maxWidth: 1024, imageQuality: 70);
      if (x == null) return;
      photo = 'data:image/jpeg;base64,${base64Encode(await x.readAsBytes())}';
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('تعذّر فتح الكاميرا. اسمح للتطبيق باستخدامها من إعدادات الجوال')));
      return;
    }
    if (!mounted) return;
    final r = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => _SnapSheet(photo: photo, crafts: _crafts, pos: _pos),
    );
    if (r != null && mounted) _openRequest(r['id']);
  }

  static const _stateLabel = {
    'searching': 'نبحث لك عن حرفي', 'waiting': 'طلبك مسجّل ونتابعه', 'open': 'بانتظار عروض الفنيين',
    'assigned': 'تم قبول الفني', 'enroute': 'الفني في الطريق', 'arrived': 'وصل الفني', 'inspecting': 'الفني يعاين العطل', 'quoted': 'فاتورة بانتظار موافقتك', 'working': 'الفني يعمل الآن', 'awaiting_payment': 'ادفع كاشاً للفني', 'done': 'انتهت الخدمة — قيّمها',
  };

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final techs = ((_cov?['technicians'] ?? []) as List).cast<Map<String, dynamic>>();
    final covered = _cov?['covered'] == true;
    // لا نُظهر للعميل أي «خارج النطاق»: يطلب في أي مكان ونتولى الباقي داخلياً
    const serviceable = true;
    final today = (_cov?['activity']?['requestsToday'] ?? 0) as int;
    return Scaffold(
      body: Stack(children: [
        DMap(
          controller: _map,
          center: _pos,
          zoom: _located ? 14 : 11,
          onTap: (p) { setState(() => _pos = p); _coverage(); },
          layers: [
            HubLayer(hubs: _hubs.cast<Map<String, dynamic>>(), onTap: _hubTap),
            MarkerLayer(markers: [
              for (final t in techs) pin(LatLng(t['lat'], t['lng']), _icons[t['craft']] ?? Icons.build, stateColor(t['state'], cs), image: craftImage(t['craft']), size: 44, onTap: () => showWorkerSheet(context, t)),
              dot(_pos, cs.primary),
            ]),
          ],
        ),
        if (serviceable && !covered && _cov != null) Positioned(left: 0, right: 0, top: MediaQuery.of(context).size.height * 0.34 - 120, height: 240, child: RadarPulse(color: cs.primary)),
        // طبقة علوية واحدة منظّمة: بطاقة الموقع ← المبدّل والمفتاح ← بطاقة الطلب النشط
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 0),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Material(
                elevation: 4, borderRadius: BorderRadius.circular(16), color: Colors.white,
                child: Padding(
                  padding: const EdgeInsetsDirectional.only(start: 4, end: 0),
                  child: Row(children: [
                    const ProfileButton(),
                    const SizedBox(width: 4),
                    Expanded(child: Text(_located ? 'موقعك الحالي' : 'اضغط على الخريطة لتحديد موقعك', style: const TextStyle(fontWeight: FontWeight.w600))),
                    IconButton(
                      tooltip: 'موقعي',
                      onPressed: () async { final l = await currentLocation(); if (l != null) { lastKnownPos = l; setState(() { _pos = l; _located = true; }); _focus(l, 15); _coverage(); } },
                      icon: const Icon(Icons.my_location),
                    ),
                    AppMenuButton(supportExtra: () => {'lat': _pos.latitude, 'lng': _pos.longitude, 'craft': _craft}),
                  ]),
                ),
              ),
              const SizedBox(height: 8),
              if (_cov?['district'] != null) Align(alignment: Alignment.center, child: DistrictPlaque(name: '${_cov!['district']['name']}')),
              if (techs.isNotEmpty) const Align(alignment: AlignmentDirectional.centerStart, child: MapLegend()),
              if (_active != null) ...[
                const SizedBox(height: 8),
                Material(
                  elevation: 4, borderRadius: BorderRadius.circular(16), color: cs.primary,
                  child: InkWell(
                    borderRadius: BorderRadius.circular(16),
                    onTap: () => _openRequest(_active!['id']),
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Row(children: [
                        const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white)),
                        const SizedBox(width: 12),
                        Expanded(child: Text('${craftName(_active!['craft'])} — ${_active!['status'] == 'open' && ((_active!['offers'] ?? []) as List).isNotEmpty ? 'وصلك عرض، افتح لتقبله' : (_stateLabel[_active!['status']] ?? '')}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700))),
                        Text('افتح', style: TextStyle(color: cs.secondary, fontWeight: FontWeight.w800)),
                        Icon(Icons.chevron_left, color: cs.secondary),
                      ]),
                    ),
                  ),
                ),
              ],
            ]),
          ),
        ),
        AutoSheet(maxFraction: .62, padding: const EdgeInsets.fromLTRB(16, 8, 16, 6), children: [
              Text(_active != null ? 'طلبك الحالي' : 'وش اللي خربان؟', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              const SizedBox(height: 8),
              if (_active == null) SizedBox(
                height: 70,
                child: Row(children: [
                  for (var i = 0; i < _crafts.length; i++) ...[
                    if (i > 0) const SizedBox(width: 6),
                    Expanded(child: Builder(builder: (_) {
                      final c = _crafts[i]; final on = c['id'] == _craft;
                      return GestureDetector(
                        onTap: () { setState(() => _craft = c['id']!); _coverage(); },
                        child: Container(
                          decoration: BoxDecoration(color: on ? cs.primaryContainer : Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: on ? cs.primary : Colors.black12, width: on ? 2 : 1)),
                          child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                            if (craftImage(c['id']) != null) Image.asset(craftImage(c['id'])!, width: 32, height: 32) else Icon(_icons[c['id']], size: 28, color: cs.primary),
                            const SizedBox(height: 3),
                            FittedBox(fit: BoxFit.scaleDown, child: Text(c['name']!, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: cs.primary))),
                          ]),
                        ),
                      );
                    })),
                  ],
                ]),
              ),
              const SizedBox(height: 12),
              ...[
                if (_active == null) Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(color: cs.primaryContainer, borderRadius: BorderRadius.circular(14)),
                  child: Row(children: [
                    Icon(covered ? Icons.check_circle : Icons.bolt, color: cs.primary),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        _cov == null
                            ? 'نتحقق من المتاح قربك…'
                            : covered
                                ? '${_cov!['free']} متاح الآن${(_cov!['busy'] ?? 0) > 0 ? ' · ${_cov!['busy']} مشغول' : ''} قربك. اضغط على أي فني لترى بياناته'
                                : 'اطلب الآن: نبحث لك عن أفضل ${craftName(_craft)} قرب موقعك ونوافيك بأول ترشيح${today > 0 ? '\nقُدّم $today ${today == 1 ? 'طلب' : 'طلبات'} في جدة اليوم' : ''}',
                        style: const TextStyle(height: 1.5),
                      ),
                    ),
                  ]),
                ),
                const SizedBox(height: 14),
                if (_active == null) ...[
                  FilledButton.icon(
                    key: const Key('snap'),
                    style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(56), backgroundColor: cs.secondary, foregroundColor: cs.primary),
                    onPressed: _snap,
                    icon: const Icon(Icons.photo_camera, size: 26),
                    label: const Text('صوّر المشكلة', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w900)),
                  ),
                  const SizedBox(height: 8),
                ],
                _active != null
                    ? FilledButton(key: const Key('order'), onPressed: () => _openRequest(_active!['id']), child: const Text('عرض طلبي الحالي'))
                    : OutlinedButton(key: const Key('order'), onPressed: _request, child: Text('اطلب فني ${craftName(_craft)}')),
              ],
        ]),
      ]),
    );
  }
}

class _RequestForm extends StatefulWidget {
  final String craft;
  final LatLng pos;
  final bool located;
  final String? preselect;
  const _RequestForm({required this.craft, required this.pos, required this.located, this.preselect});

  @override
  State<_RequestForm> createState() => _RequestFormState();
}

class _RequestFormState extends State<_RequestForm> {
  final _phone = TextEditingController();
  final _shop = TextEditingController();
  final List<String> _photos = [];
  final Set<String> _sel = {};
  num _total = 0;

  @override
  void initState() {
    super.initState();
    if (widget.preselect != null) _sel.add(widget.preselect!);
  }
  bool _busy = false;
  String? _err;

  Future<void> _pick() async {
    try {
      final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1024, imageQuality: 70);
      if (x != null) {
        final b = await x.readAsBytes();
        setState(() => _photos.add('data:image/jpeg;base64,${base64Encode(b)}'));
      }
    } catch (_) {
      setState(() => _err = 'تعذّر اختيار الصورة');
    }
  }

  Future<void> _send() async {
    if (_sel.isEmpty) return;
    setState(() { _busy = true; _err = null; });
    try {
      final items = await Catalog.of(widget.craft);
      final desc = items.where((s) => _sel.contains(s['id'])).map((s) => s['name']).join(' · ');
      final j = await Api.post('/api/requests', {'craft': widget.craft, 'lat': widget.pos.latitude, 'lng': widget.pos.longitude, 'desc': desc, 'services': _sel.toList(), 'photos': _photos, if (session.user?['hasPhone'] != true) 'phone': _phone.text, if (_shop.text.trim().isNotEmpty) 'shopCode': _shop.text.trim()});
      await session.refresh();
      if (mounted) Navigator.pop(context, j);
    } on ApiError catch (e) {
      setState(() { _err = e.message; _busy = false; });
    }
  }

  @override
  Widget build(BuildContext context) => Padding(
        padding: EdgeInsets.fromLTRB(14, 10, 14, 6 + MediaQuery.of(context).viewInsets.bottom),
        child: SingleChildScrollView(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
            Row(children: [
              Expanded(child: Text('طلب ${craftName(widget.craft)}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800))),
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(visualDensity: VisualDensity.compact, padding: const EdgeInsets.symmetric(horizontal: 10)),
                onPressed: _photos.length >= 3 ? null : _pick,
                icon: const Icon(Icons.add_a_photo_outlined, size: 18),
                label: Text('صورة (${_photos.length}/3)', style: const TextStyle(fontSize: 13)),
              ),
            ]),
            Text(widget.located ? 'سنستخدم موقعك الحالي. اختر ما تحتاجه:' : 'سنستخدم النقطة التي حددتها على الخريطة. اختر ما تحتاجه:', style: const TextStyle(color: Colors.black54, fontSize: 13)),
            const SizedBox(height: 6),
            ServicePicker(
              craft: widget.craft,
              selected: _sel,
              onToggle: (id) => setState(() => _sel.contains(id) ? _sel.remove(id) : _sel.add(id)),
              onTotal: (t) { if (t != _total) setState(() => _total = t); },
            ),
            const Padding(padding: EdgeInsets.only(top: 6), child: Text('الأسعار تقديرية، ويتفق عليها مع الفني قبل البدء.', style: TextStyle(fontSize: 11, color: Colors.black54))),
            if (session.user?['hasPhone'] != true) ...[
              const SizedBox(height: 8),
              TextField(controller: _phone, keyboardType: TextInputType.phone, textDirection: TextDirection.ltr, decoration: InputDecoration(isDense: true, labelText: 'جوالك ليتواصل معك الفني', prefixIcon: const Icon(Icons.phone, size: 20), hintText: '05xxxxxxxx', border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)))),
            ],
            const SizedBox(height: 8),
            TextField(key: const Key('shop_code'), controller: _shop, textCapitalization: TextCapitalization.characters, textDirection: TextDirection.ltr, maxLength: 8, decoration: const InputDecoration(isDense: true, counterText: '', labelText: 'رمز المحل (اختياري) — إن وصلك من ملصق محل', prefixIcon: Icon(Icons.storefront_outlined))),
            if (_err != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(_err!, style: TextStyle(color: Theme.of(context).colorScheme.error, fontSize: 13))),
            const SizedBox(height: 8),
            FilledButton(
              key: const Key('send'),
              style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(46)),
              onPressed: _busy || _sel.isEmpty ? null : _send,
              child: _busy
                  ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                  : Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                      Text(_sel.isEmpty ? 'اختر خدمة واحدة على الأقل' : 'إرسال الطلب'),
                      if (_total > 0) Text('  ·  ${money(_total)} ريال', style: const TextStyle(fontWeight: FontWeight.w900)),
                    ]),
            ),
          ]),
        ),
      );
}

class _SnapSheet extends StatefulWidget {
  final String photo;
  final List<Map<String, String>> crafts;
  final LatLng pos;
  const _SnapSheet({required this.photo, required this.crafts, required this.pos});

  @override
  State<_SnapSheet> createState() => _SnapSheetState();
}

class _SnapSheetState extends State<_SnapSheet> {
  final _phone = TextEditingController();
  String? _busy, _err;

  Future<void> _send(String craft) async {
    if (_busy != null) return;
    final needPhone = session.user?['hasPhone'] != true;
    if (needPhone && _phone.text.trim().isEmpty) { setState(() => _err = 'أضف رقم جوالك ليتواصل معك الفني'); return; }
    setState(() { _busy = craft; _err = null; });
    try {
      final j = await Api.post('/api/requests', {'craft': craft, 'lat': widget.pos.latitude, 'lng': widget.pos.longitude, 'desc': '', 'services': <String>[], 'photos': [widget.photo], if (needPhone) 'phone': _phone.text});
      await session.refresh();
      if (mounted) Navigator.pop(context, j);
    } on ApiError catch (e) {
      if (mounted) setState(() { _err = e.message; _busy = null; });
    }
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Padding(
      padding: EdgeInsets.fromLTRB(14, 12, 14, 12 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
          Row(children: [
            ClipRRect(borderRadius: BorderRadius.circular(12), child: Image.memory(base64Decode(widget.photo.split(',').last), width: 84, height: 84, fit: BoxFit.cover)),
            const SizedBox(width: 12),
            const Expanded(child: Text('اختر المهنة فيُرسَل طلبك فوراً للفنيين القريبين', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, height: 1.5))),
          ]),
          const SizedBox(height: 12),
          if (session.user?['hasPhone'] != true) ...[
            TextField(controller: _phone, keyboardType: TextInputType.phone, textDirection: TextDirection.ltr, decoration: InputDecoration(isDense: true, labelText: 'جوالك ليتواصل معك الفني', prefixIcon: const Icon(Icons.phone, size: 20), hintText: '05xxxxxxxx', border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)))),
            const SizedBox(height: 10),
          ],
          GridView.count(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            crossAxisCount: 3,
            mainAxisSpacing: 8,
            crossAxisSpacing: 8,
            childAspectRatio: 1.1,
            children: [
              for (final c in widget.crafts)
                GestureDetector(
                  key: Key('snap_${c['id']}'),
                  onTap: () => _send(c['id']!),
                  child: Opacity(
                    opacity: _busy != null && _busy != c['id'] ? .4 : 1,
                    child: Container(
                      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: cs.primary.withValues(alpha: .35), width: 1.5)),
                      child: _busy == c['id']
                          ? const Center(child: SizedBox(width: 26, height: 26, child: CircularProgressIndicator(strokeWidth: 3)))
                          : Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                              if (craftImage(c['id']) != null) Image.asset(craftImage(c['id'])!, width: 44, height: 44) else Icon(_icons[c['id']] ?? Icons.handyman, size: 38, color: cs.primary),
                              const SizedBox(height: 6),
                              FittedBox(fit: BoxFit.scaleDown, child: Text(c['name']!, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: cs.primary))),
                            ]),
                    ),
                  ),
                ),
            ],
          ),
          if (_err != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_err!, style: TextStyle(color: cs.error, fontSize: 13))),
        ]),
      ),
    );
  }
}

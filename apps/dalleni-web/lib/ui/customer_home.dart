import 'customer_shell.dart' show customerTab;
import '../shell/ds.dart' show ShDashed;
import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;
import 'dart:typed_data';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'login.dart' show needLogin;
import 'package:flutter_map/flutter_map.dart';
import 'package:image_picker/image_picker.dart';
import 'package:latlong2/latlong.dart';
import '../api.dart';
import 'net/invite_claim.dart';
import '../realtime.dart';
import '../main.dart';
import 'dmap.dart';
import 'district_plaque.dart';
import 'location.dart';
import 'link_bind.dart';
import 'widgets.dart';
import 'menus.dart';
import 'request_screen.dart';
import 'task_flow.dart';
import 'services.dart';
import 'prices_tab.dart';
import 'browse_workers.dart';

const _icons = {
  'ac': Icons.ac_unit, 'plumbing': Icons.plumbing, 'electric': Icons.electrical_services,
  'paint': Icons.format_paint, 'carpentry': Icons.carpenter, 'other': Icons.handyman,
};

class CustomerHome extends StatefulWidget {
  const CustomerHome({super.key, this.shell = false});
  final bool shell;   // الغلاف الجديد: ورقة الطلب بتصميم البروتوتايب

  @override
  State<CustomerHome> createState() => _CustomerHomeState();
}

class _CustomerHomeState extends State<CustomerHome> with WidgetsBindingObserver {
  final _map = MapController();
  LatLng _pos = jeddah;
  bool _located = false;
  double _zoom = 11;   // لتجميع أيقونات الفنيين المتقاربة
  bool _picked = false;   // اختار العميل موقعه بلمس الخريطة (لا نعرض اسم حي مخمَّن قبل ذلك)
  String _craft = 'ac';
  List<Map<String, String>> _crafts = crafts;      // الحرف المعروضة: ما لها تغطية فعلية فقط (يحدّدها الخادم)
  Map<String, dynamic>? _cov, _active;
  Timer? _t, _t2;
  final _txt = TextEditingController();
  String? _pick;   // المهنة التي اختارها العميل لطلبه (لا مهنة افتراضية)
  StreamSubscription<RtEvent>? _rt;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _init();
    _loadCrafts();
    Api.prefetch(const ['/api/support']);   // محادثة الدعم تُحمَّل مسبقاً هنا فتفتح فوراً من chat.dart بلا دوّامة تحميل
    if (Uri.base.queryParameters['go'] == 'new') Future<void>.delayed(const Duration(seconds: 6), () { if (mounted && _active == null) _request(); });   // للمعاينة واللقطات فقط
    pendingOrder.addListener(_fromPrices);
    _t = Timer.periodic(const Duration(seconds: 15), (_) => _coverage());
    _t2 = Timer.periodic(const Duration(seconds: 20), (_) => _loadActive());
    _rt = Realtime.events.listen((e) {
      if (e.type == 'request') _loadActive();
      if (e.type == 'open' && e.data['id'] != null && mounted) Navigator.of(context).push(MaterialPageRoute(builder: (_) => RequestScreen(requestId: e.data['id'].toString())));   // نقر إشعار
    });
  }

  // رجع العميل من الإعدادات بعد تفعيل الموقع: نحدد موقعه تلقائياً دون أن يضغط شيئاً
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) async {
    if (state != AppLifecycleState.resumed || _located || _picked) return;
    final l = await currentLocation();
    if (l != null && mounted) { lastKnownPos = l; setState(() { _pos = l; _located = true; }); _focus(l, 15); _coverage(); }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    pendingOrder.removeListener(_fromPrices);
    _t?.cancel();
    _t2?.cancel();
    _rt?.cancel();
    _txt.dispose();
    super.dispose();
  }

  void _focus(LatLng p, double zoom) {
    // نزيح مركز الخريطة للأسفل قليلاً حتى لا تغطي لوحة الخدمات موقع العميل
    final h = MediaQuery.of(context).size.height;
    // قد يستأنف التطبيق (موقع من الإعدادات) قبل أن تجهّز خريطة flutter_map تحكّمها الداخلي، فيرمي خطأ late-field: تجاهله ولا نُسقط الشاشة
    try { _map.move(shiftedCenter(p, zoom, h * 0.16), zoom); } catch (_) {}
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
      // لم نعرف موقعه: لا نتركه يظن أن جدة موقعه، نشرح السبب ونطلب منه التفعيل أو التحديد على الخريطة
      // من جاء من رابط دعوة لا تقاطعه نافذة الموقع فوق صفحة الدخول
      WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted && customerTab.value == 0 && !LinkBinder.invited && (ModalRoute.of(context)?.isCurrent ?? true)) showLocationHelp(context); });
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

  // لمس مركز على الخريطة: يفتح طلب تلك الحرفة بتفاصيله (الطلب السريع بالتصوير من الزر الدائري)
  void _hubTap(Map<String, dynamic> h) {
    setState(() => _craft = h['craft']);
    _coverage();
    _request();
  }

  // طلب بدأ من تبويب الأسعار: الحرفة والخدمة مختارتان مسبقاً
  void _fromPrices() {
    final p = pendingOrder.value; if (p == null) return;
    pendingOrder.value = null;
    if (_active != null) { _openRequest(_active!['id']); return; }
    setState(() => _craft = p.craft);
    _coverage();
    _request(preselect: p.service.isEmpty ? null : p.service);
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

  // لمستان: صوّر المشكلة (ضغطة صورة، مطوّلة فيديو) ثم اختر المهنة، فيُرسَل الطلب بموقعك الحالي ويصل الفنيين القريبين
  Future<void> _snap({bool video = false}) async {
    Uint8List bytes;
    String? mime;
    try {
      final x = video
          ? await ImagePicker().pickVideo(source: ImageSource.camera, maxDuration: const Duration(seconds: 15))
          : await ImagePicker().pickImage(source: ImageSource.camera, maxWidth: 1024, imageQuality: 70);
      if (x == null) return;
      bytes = await x.readAsBytes();
      mime = x.mimeType;
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('تعذّر فتح الكاميرا. اسمح للتطبيق باستخدامها من إعدادات الجوال')));
      return;
    }
    if (video && bytes.length > 40000000) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('الفيديو كبير، صوّر مقطعاً أقصر (حتى 15 ثانية)')));
      return;
    }
    if (!mounted) return;
    final r = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => _SnapSheet(bytes: bytes, video: video, mime: mime, crafts: _crafts, pos: _pos, initialCraft: _pick),
    );
    if (r == null || !mounted) return;
    if (r['retake'] == true) return _snap(video: r['video'] == true);
    _openRequest(r['id']);
  }

  // نص مكتوب بلا مهنة: يُختار المهنة ثم يُرسَل
  Future<void> _typed([String? text, String? craft]) async {
    var t = (text ?? _txt.text).trim();
    // المهنة مختارة والخانة فارغة: الوصف اختياري، فالسهم يكفي (اسم المهنة وصفٌ مبدئي يعدّله في الورقة)
    if (t.isEmpty && _pick != null) { final c = _crafts.where((c) => c['id'] == _pick).toList(); t = c.isEmpty ? '' : '${c.first['name']}'; }
    if (t.isEmpty) return;
    final r = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => _SnapSheet(bytes: null, video: false, mime: null, crafts: _crafts, pos: _pos, initialText: t, initialCraft: craft ?? _pick),
    );
    if (r != null && mounted) { _txt.clear(); _openRequest(r['id']); }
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
    return Scaffold(
      body: Stack(children: [
        DMap(
          controller: _map,
          center: _pos,
          zoom: _located ? 14 : 11,
          onTap: (p) { setState(() { _pos = p; _picked = true; }); _coverage(); },
          onZoom: (z) { if ((z - _zoom).abs() >= .4) setState(() => _zoom = z); },
          layers: [
            HubLayer(hubs: _hubs.cast<Map<String, dynamic>>(), onTap: _hubTap),
            MarkerLayer(markers: [
              for (final c in clusterTechs(techs, _zoom))
                pin(c.n == 1 ? LatLng(c.rep['lat'], c.rep['lng']) : c.at, _icons[c.rep['craft']] ?? Icons.build, stateColor(c.rep['state'], cs), image: craftImage(c.rep['craft']), size: 44, badge: c.n,
                    onTap: () { if (c.n == 1) { showWorkerSheet(context, c.rep); } else { _map.move(c.at, math.min(18.0, _zoom + 2.5)); } }),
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
              const InviteClaimCard(),
              // سكرتير العميل: ما ينتظر ضغطته هو (سعر، «هل دفعت؟»، تقييم) — نقد 2026-12-11
              if (session.user != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: TaskFlow(key: const Key('customer_secretary'), compact: true, path: '/api/me/tasks', onGo: (go) { if (go.startsWith('request:')) _openRequest(go.substring(8)); })),
              Material(
                elevation: 4, borderRadius: BorderRadius.circular(16), color: Colors.white,
                child: Padding(
                  padding: const EdgeInsetsDirectional.only(start: 4, end: 0),
                  child: Row(children: [
                    const ProfileButton(),
                    const SizedBox(width: 4),
                    Expanded(child: Text(_located ? 'موقعك الحالي' : _picked ? 'الموقع الذي حددته' : 'اضغط على الخريطة لتحديد موقعك', style: const TextStyle(fontWeight: FontWeight.w600))),
                    IconButton(
                      tooltip: tr('موقعي'),
                      onPressed: () async { final l = await currentLocation(); if (l != null) { lastKnownPos = l; setState(() { _pos = l; _located = true; }); _focus(l, 15); _coverage(); } else if (mounted) { await showLocationHelp(context); } },
                      icon: const Icon(Icons.my_location),
                    ),
                    AppMenuButton(supportExtra: () => {'lat': _pos.latitude, 'lng': _pos.longitude, 'craft': _craft}),
                  ]),
                ),
              ),
              const SizedBox(height: 8),
              if ((_located || _picked) && _cov?['district'] != null) Align(alignment: Alignment.center, child: DistrictPlaque(name: '${_cov!['district']['name']}')),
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
          if (_active != null) ...[
            const Text('طلبك الحالي', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
            const SizedBox(height: 14),
            FilledButton(key: const Key('order'), onPressed: () => _openRequest(_active!['id']), child: const Text('عرض طلبي الحالي')),
          ] else if (widget.shell) ...[
            const Text('وش اللي خربان؟', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800)),
            const SizedBox(height: 10),
            InkWell(
              key: const Key('home_photo_box'),
              onTap: () => _snap(),
              onLongPress: () => _snap(video: true),
              borderRadius: BorderRadius.circular(16),
              child: ShDashed(child: const Padding(padding: EdgeInsets.symmetric(vertical: 22), child: Center(child: Text('📷 اضغط للصورة · أطِل الضغط لفيديو قصير', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700))))),
            ),
            const SizedBox(height: 12),
            Wrap(alignment: WrapAlignment.center, spacing: 8, runSpacing: 8, children: [
              for (final c in _crafts)
                ChoiceChip(
                  key: Key('pick_${c['id']}'),
                  label: Text('${c['name']}', style: TextStyle(fontWeight: FontWeight.w700, color: _pick == c['id'] ? Colors.white : const Color(0xFF1A2033))),
                  selected: _pick == c['id'],
                  showCheckmark: false,
                  backgroundColor: const Color(0xFFECEEF4),
                  selectedColor: const Color(0xFF233D7B),
                  side: BorderSide.none,
                  shape: const StadiumBorder(),
                  onSelected: (_) { final on = c['id'] == _pick; setState(() { _pick = on ? null : c['id']; if (!on) _craft = c['id']!; }); if (!on) _coverage(); },
                ),
            ]),
            const SizedBox(height: 10),
            const Text('🏅 سعر الكشف يحدده الفني قبل مجيئه، وقد يكون مجانياً', textAlign: TextAlign.center, style: TextStyle(fontSize: 13, color: Color(0xFF667085))),
            const SizedBox(height: 8),
            FilledButton(key: const Key('request_now'), style: FilledButton.styleFrom(disabledBackgroundColor: const Color(0xFFB6EFCB), disabledForegroundColor: Colors.white), onPressed: _pick == null ? null : _typed, child: const Text('اطلب الآن')),
            Center(child: TextButton(key: const Key('browse_workers'), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => BrowseWorkersScreen(pos: _pos, crafts: _crafts))), child: const Text('تصفّح الفنيين'))),
          ] else ...[
            const Text('وش اللي خربان؟', textAlign: TextAlign.center, style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800)),
            const SizedBox(height: 8),
            CraftTileRow(
              keyPrefix: 'pick_',
              crafts: _crafts,
              selected: _pick,
              onPick: (id) { final on = id == _pick; setState(() { _pick = on ? null : id; if (!on) _craft = id; }); if (!on) _coverage(); },
            ),
            // مهنة مختارة: زر واضح واحد يفتح الطلب (الوصف اختياري يُكتب في الورقة أو في الخانة أدناه)
            if (_pick != null) Padding(
              padding: const EdgeInsets.only(top: 10),
              child: FilledButton(key: const Key('request_now'), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)), onPressed: _typed,
                child: Text('اطلب ${_crafts.where((c) => c['id'] == _pick).map((c) => c['name']).firstOrNull ?? ''} الآن')),
            ),
            const SizedBox(height: 12),
            Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
              Expanded(
                child: TextField(
                  key: const Key('home_text'),
                  controller: _txt,
                  maxLength: 200,
                  textInputAction: TextInputAction.send,
                  onSubmitted: (_) => _typed(),
                  decoration: InputDecoration(
                    isDense: true, counterText: '', hintText: tr('اكتب المشكلة…'),
                    suffixIcon: IconButton(key: const Key('home_text_send'), tooltip: tr('أرسل'), icon: const Icon(Icons.send), onPressed: _typed),
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(24)),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              _Shutter(onTap: () => _snap(), onLongPress: () => _snap(video: true)),
            ]),
            Center(child: TextButton(key: const Key('browse_workers'), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => BrowseWorkersScreen(pos: _pos, crafts: _crafts))), child: const Text('تصفّح الفنيين'))),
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
    if (!await needLogin(context)) return;
    if (!mounted) return;
    setState(() { _busy = true; _err = null; });
    try {
      final items = await Catalog.of(widget.craft);
      final desc = items.where((s) => _sel.contains(s['id'])).map((s) => s['name']).join(' · ');
      final j = await Api.post('/api/requests', {'craft': widget.craft, 'lat': widget.pos.latitude, 'lng': widget.pos.longitude, 'desc': desc, 'services': _sel.toList(), 'photos': _photos, if (session.user?['hasPhone'] != true) 'phone': _phone.text});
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
                style: OutlinedButton.styleFrom(minimumSize: const Size(48, 48), padding: const EdgeInsets.symmetric(horizontal: 12)),
                onPressed: _photos.length >= 3 ? null : _pick,
                icon: const Icon(Icons.add_a_photo_outlined, size: 18),
                label: Text(_photos.isEmpty ? 'صورة' : 'صورة ${_photos.length}', style: const TextStyle(fontSize: 13)),
              ),
            ]),
            const SizedBox(height: 6),
            ServicePicker(
              craft: widget.craft,
              selected: _sel,
              onToggle: (id) => setState(() => _sel.contains(id) ? _sel.remove(id) : _sel.add(id)),
              onTotal: (t) { if (t != _total) setState(() => _total = t); },
            ),
            if (session.user?['hasPhone'] != true) ...[
              const SizedBox(height: 8),
              TextField(controller: _phone, keyboardType: TextInputType.phone, textDirection: TextDirection.ltr, decoration: InputDecoration(isDense: true, labelText: tr('جوالك ليتواصل معك الفني'), prefixIcon: const Icon(Icons.phone, size: 20), hintText: '05xxxxxxxx', border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)))),
            ],
            const SizedBox(height: 8),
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
                      if (_total > 0) Text('  ·  تقديري ${money(_total)} ريال', style: const TextStyle(fontWeight: FontWeight.w900)),
                    ]),
            ),
          ]),
        ),
      );
}

/// زر التصوير الدائري (على طريقة السناب): ضغطة للصورة، مطوّلة للفيديو
/// زر التصوير: لمسة قصيرة = صورة، ضغط مطوّل = فيديو. القرار يُتخذ عند رفع الإصبع لا من مؤقت أثناء الضغط:
/// iOS وأندرويد WebView لا يفتحان الكاميرا (حقل ملف) إلا من داخل حدث لمس مباشر، والمؤقت يفقد ذلك الإذن فيفشل فتح الفيديو.
/// أثناء الضغط يتحول الزر للأحمر بعد نصف ثانية ليعرف المستخدم أنه سيسجّل فيديو.
class _Shutter extends StatefulWidget {
  final VoidCallback onTap, onLongPress;
  const _Shutter({required this.onTap, required this.onLongPress});

  @override
  State<_Shutter> createState() => _ShutterState();
}

class _ShutterState extends State<_Shutter> {
  Timer? _hold;
  bool _down = false;
  bool _armed = false;   // طال الضغط: سيُسجَّل فيديو عند الرفع

  void _start(PointerDownEvent e) {
    _down = true; _armed = false;
    _hold?.cancel();
    _hold = Timer(const Duration(milliseconds: 450), () {
      if (_down && mounted) setState(() => _armed = true);
    });
  }

  void _end({required bool cancelled}) {
    if (!_down) return;
    _down = false;
    _hold?.cancel();
    final video = _armed;
    if (_armed && mounted) setState(() => _armed = false);
    if (cancelled) return;
    if (video) { widget.onLongPress(); } else { widget.onTap(); }
  }

  @override
  void dispose() { _hold?.cancel(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Semantics(
      button: true,
      label: 'صوّر المشكلة',
      child: Listener(
        key: const Key('snap'),
        behavior: HitTestBehavior.opaque,
        onPointerDown: _start,
        onPointerUp: (_) => _end(cancelled: false),
        onPointerCancel: (_) => _end(cancelled: true),
        child: AnimatedScale(
          scale: _armed ? 1.12 : 1,
          duration: const Duration(milliseconds: 120),
          child: Container(
            width: 84,
            height: 84,
            padding: const EdgeInsets.all(6),
            decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white, border: Border.all(color: _armed ? Colors.red : cs.primary, width: 4), boxShadow: const [BoxShadow(color: Colors.black26, blurRadius: 10, offset: Offset(0, 3))]),
            child: Container(decoration: BoxDecoration(shape: BoxShape.circle, color: _armed ? Colors.red : cs.secondary), child: Center(child: Icon(_armed ? Icons.videocam : Icons.photo_camera, size: 34, color: _armed ? Colors.white : cs.primary))),
          ),
        ),
      ),
    );
  }
}

class _SnapSheet extends StatefulWidget {
  final Uint8List? bytes;
  final bool video;
  final String? mime;
  final List<Map<String, String>> crafts;
  final LatLng pos;
  final String? initialText, initialCraft;
  const _SnapSheet({required this.bytes, required this.video, required this.mime, required this.crafts, required this.pos, this.initialText, this.initialCraft});

  @override
  State<_SnapSheet> createState() => _SnapSheetState();
}

class _SnapSheetState extends State<_SnapSheet> {
  final _phone = TextEditingController();
  late final _desc = TextEditingController(text: widget.initialText ?? '');
  String? _busy, _err, _stage;
  bool _change = false;
  bool _ready = false;
  String? _sel;   // المهنة المحدَّدة في الشبكة؛ لا يُرسل شيء بلمسة عليها
  Timer? _arm;

  @override
  void initState() {
    super.initState();
    // لمسة شاردة تصل مع عودة الكاميرا لا تُرسل الطلب: زر الإرسال باهت حتى يجهز بعد لحظة
    _arm = Timer(const Duration(milliseconds: 900), () { if (mounted) setState(() => _ready = true); });
  }

  @override
  void dispose() {
    _arm?.cancel();
    _phone.dispose();
    _desc.dispose();
    super.dispose();
  }

  Future<void> _send(String craft) async {
    if (_busy != null) return;
    if (!_ready) return;
    if (!await needLogin(context)) return;   // الزائر يتصفح بحرية، ويسجّل دخوله عند الإرسال فقط
    if (!mounted) return;
    final needPhone = session.user?['hasPhone'] != true;
    if (needPhone && _phone.text.trim().isEmpty) { setState(() => _err = 'أضف رقم جوالك ليتواصل معك الفني'); return; }
    setState(() { _busy = craft; _err = null; _stage = widget.video ? 'جارٍ رفع الفيديو…' : 'جارٍ إرسال الطلب…'; });
    try {
      String? token;
      if (widget.video) token = (await Api.postBytes('/api/upload/video', widget.bytes!, widget.mime ?? 'video/mp4'))['token'].toString();
      if (mounted) setState(() => _stage = 'جارٍ إرسال الطلب…');
      final j = await Api.post('/api/requests', {
        'craft': craft, 'lat': widget.pos.latitude, 'lng': widget.pos.longitude, 'desc': _desc.text.trim(), 'services': <String>[],
        if (!widget.video && widget.bytes != null) 'photos': ['data:image/jpeg;base64,${base64Encode(widget.bytes!)}'],
        if (token != null) 'videoToken': token,
        if (needPhone) 'phone': _phone.text,
      });
      await session.refresh();
      if (mounted) Navigator.pop(context, j);
    } on ApiError catch (e) {
      if (mounted) setState(() { _err = e.message; _busy = null; _stage = null; });
    }
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Padding(
      padding: EdgeInsets.fromLTRB(14, 12, 14, 12 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
          if (widget.video || widget.bytes != null) ...[
            ClipRRect(
              borderRadius: BorderRadius.circular(16),
              child: SizedBox(
                height: 150,
                child: Stack(fit: StackFit.expand, children: [
                  widget.video
                      ? ColoredBox(color: cs.primary, child: const Icon(Icons.play_circle_fill, color: Colors.white, size: 56))
                      : Image.memory(widget.bytes!, fit: BoxFit.cover),
                  PositionedDirectional(
                    bottom: 8,
                    end: 8,
                    child: FilledButton.icon(
                      key: const Key('snap_retake'),
                      style: FilledButton.styleFrom(minimumSize: const Size(80, 40), backgroundColor: Colors.white, foregroundColor: cs.primary),
                      onPressed: _busy != null ? null : () => Navigator.pop(context, {'retake': true, 'video': widget.video}),
                      icon: const Icon(Icons.replay, size: 18),
                      label: const Text('أعد التصوير'),
                    ),
                  ),
                ]),
              ),
            ),
            const SizedBox(height: 10),
          ],
          Text(widget.initialCraft != null && !_change ? 'سيصل طلبك لفنيي ${craftName(widget.initialCraft!)} القريبين منك' : 'ما المهنة؟', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
          const SizedBox(height: 12),
          TextField(key: const Key('snap_desc'), controller: _desc, maxLength: 200, decoration: InputDecoration(isDense: true, counterText: '', hintText: tr('أضف وصفاً قصيراً (اختياري)'), prefixIcon: const Icon(Icons.edit_outlined, size: 20), border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)))),
          const SizedBox(height: 10),
          if (session.user?['hasPhone'] != true) ...[
            TextField(controller: _phone, keyboardType: TextInputType.phone, textDirection: TextDirection.ltr, decoration: InputDecoration(isDense: true, labelText: tr('جوالك ليتواصل معك الفني'), prefixIcon: const Icon(Icons.phone, size: 20), hintText: '05xxxxxxxx', border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)))),
            const SizedBox(height: 10),
          ],
          if (widget.initialCraft != null && !_change) ...[
            FilledButton(
              key: const Key('snap_ok'),
              style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54)),
              onPressed: _busy != null || !_ready ? null : () => _send(widget.initialCraft!),
              child: _busy != null ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 3, color: Colors.white)) : const Text('إرسال', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w900)),
            ),
            TextButton(key: const Key('snap_change'), onPressed: _busy != null ? null : () => setState(() => _change = true), child: const Text('غيّر المهنة')),
          ] else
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
                  onTap: _busy != null ? null : () => setState(() => _sel = c['id']),
                  child: Opacity(
                    opacity: _busy != null && _busy != c['id'] ? .4 : 1,
                    child: Container(
                      decoration: BoxDecoration(color: _sel == c['id'] ? cs.primaryContainer : Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: cs.primary.withValues(alpha: widget.initialCraft == c['id'] ? 1 : .35), width: widget.initialCraft == c['id'] ? 2.5 : 1.5)),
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
          if (!(widget.initialCraft != null && !_change)) ...[
            const SizedBox(height: 12),
            FilledButton(
              key: const Key('snap_send'),
              style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54)),
              onPressed: _busy != null || _sel == null || !_ready ? null : () => _send(_sel!),
              child: _busy != null ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 3, color: Colors.white)) : Text(_sel == null ? 'اختر المهنة ثم أرسل' : 'أرسل لفنيي ${craftName(_sel!)}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900)),
            ),
          ],
          if (_stage != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_stage!, textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFF454E66)))),
          if (_err != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_err!, style: TextStyle(color: cs.error, fontSize: 13))),
        ]),
      ),
    );
  }
}

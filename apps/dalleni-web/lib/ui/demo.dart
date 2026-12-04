import 'dart:async';
import 'dart:math';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import '../api.dart';
import 'dmap.dart';
import 'widgets.dart';

/// وضع العرض التجريبي (?demo=1): بيانات نموذجية بالكامل، لا يلمس الخادم ولا يستقبل طلبات.
/// يُستخدم للقطات المتجر والعرض على المستثمرين والفنيين والمحلات. تظهر عبارة «عرض تجريبي» دائماً.
const _icons = {'ac': Icons.ac_unit, 'plumbing': Icons.plumbing, 'electric': Icons.electrical_services, 'paint': Icons.format_paint, 'carpentry': Icons.carpenter, 'other': Icons.handyman};

Map<String, dynamic> _w(String id, String name, String craft, String state, double dLat, double dLng, double rating, int rc, int jobs, [String? shop]) => {
      'id': id, 'name': name, 'craft': craft, 'state': state, 'lat': jeddah.latitude + dLat, 'lng': jeddah.longitude + dLng,
      'rating': rating, 'ratingCount': rc, 'jobs': jobs, 'verified': true, 'photo': null, 'shopName': shop,
    };

final _workers = <Map<String, dynamic>>[
  _w('1', 'أبو خالد', 'ac', 'busy', .006, .004, 4.9, 87, 142, 'مؤسسة النور للتكييف'),
  _w('2', 'سالم الفني', 'ac', 'free', -.004, .010, 4.7, 54, 96, 'محل الأمل للتبريد'),
  _w('3', 'ياسر', 'ac', 'busy', .012, -.008, 4.8, 61, 110),
  _w('4', 'عادل', 'ac', 'free', -.012, -.003, 4.6, 33, 58, 'مؤسسة النور للتكييف'),
  _w('5', 'ماجد', 'ac', 'busy', .003, -.015, 4.9, 120, 201, 'مركز الصفا'),
  _w('6', 'فهد', 'ac', 'offline', -.020, .012, 4.5, 21, 40),
  _w('7', 'سعود', 'ac', 'busy', .018, .014, 4.7, 48, 83, 'محل الأمل للتبريد'),
  _w('8', 'بدر', 'ac', 'free', .009, .020, 4.8, 39, 71),
  _w('9', 'طلال', 'ac', 'busy', -.008, -.018, 4.6, 27, 52, 'مركز الصفا'),
  _w('10', 'نايف', 'ac', 'busy', .022, -.004, 4.9, 95, 160),
  _w('11', 'حسن', 'ac', 'offline', -.016, .022, 4.4, 15, 30),
  _w('12', 'زياد', 'ac', 'free', .001, .007, 4.7, 44, 77),
  _w('13', 'رامي', 'ac', 'busy', -.003, -.007, 4.8, 58, 99),
  _w('14', 'أيمن', 'ac', 'busy', .015, .002, 4.6, 36, 64),
  _w('15', 'وليد', 'plumbing', 'free', .004, -.011, 4.8, 66, 120, 'مؤسسة الجود للسباكة'),
  _w('16', 'هشام', 'plumbing', 'busy', -.010, .006, 4.7, 41, 79),
  _w('17', 'عمر', 'electric', 'free', .007, .016, 4.9, 72, 133, 'كهرباء الخليج'),
  _w('18', 'أسامة', 'electric', 'busy', -.014, -.010, 4.6, 29, 55),
  _w('19', 'تركي', 'paint', 'free', .011, -.019, 4.5, 18, 36),
  _w('20', 'منصور', 'carpentry', 'busy', -.019, .003, 4.7, 31, 60),
];

class DemoBanner extends StatelessWidget {
  const DemoBanner({super.key});
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
        decoration: BoxDecoration(color: const Color(0xFFC62828), borderRadius: BorderRadius.circular(99)),
        child: const Text('عرض تجريبي · بيانات نموذجية', style: TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w800)),
      );
}

class DemoHome extends StatefulWidget {
  const DemoHome({super.key});
  @override
  State<DemoHome> createState() => _DemoHomeState();
}

class _DemoHomeState extends State<DemoHome> {
  final _map = MapController();
  String _craft = 'ac';

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final list = _workers.where((w) => w['craft'] == _craft).toList();
    final free = list.where((w) => w['state'] == 'free').length, busy = list.where((w) => w['state'] == 'busy').length;
    return Scaffold(
      body: Stack(children: [
        DMap(controller: _map, center: jeddah, zoom: 13, layers: [
          MarkerLayer(markers: [
            for (final t in list) pin(LatLng(t['lat'], t['lng']), _icons[t['craft']]!, stateColor(t['state'], cs), image: craftImage(t['craft']), size: 44, onTap: () => showWorkerSheet(context, {...t, 'distanceKm': (Random(int.parse(t['id'])).nextDouble() * 4 + .5).toStringAsFixed(1)})),
            dot(jeddah, Theme.of(context).colorScheme.primary),
          ]),
        ]),
        Positioned(
          top: MediaQuery.of(context).padding.top + 10, right: 12, left: 12,
          child: Column(children: [
            Material(
              elevation: 4, borderRadius: BorderRadius.circular(16),
              child: Padding(
                padding: const EdgeInsetsDirectional.only(start: 14, end: 4),
                child: Row(children: [
                  Icon(Icons.location_on, color: cs.primary),
                  const SizedBox(width: 8),
                  const Expanded(child: Text('موقعك الحالي', style: TextStyle(fontWeight: FontWeight.w600))),
                  TextButton(onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const DemoWorker())), child: const Text('عرض الفني')),
                ]),
              ),
            ),
            const SizedBox(height: 8),
            const DemoBanner(),
          ]),
        ),
        DraggableScrollableSheet(
          initialChildSize: 0.34, minChildSize: 0.2, maxChildSize: 0.5,
          builder: (context, scroll) => Material(
            elevation: 14, borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
            child: ListView(controller: scroll, padding: const EdgeInsets.fromLTRB(16, 10, 16, 24), children: [
              Center(child: Container(width: 40, height: 4, decoration: BoxDecoration(color: Colors.black26, borderRadius: BorderRadius.circular(2)))),
              const SizedBox(height: 14),
              const Text('وش اللي خربان؟', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
              const SizedBox(height: 12),
              SizedBox(
                height: 84,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal, itemCount: crafts.length, separatorBuilder: (_, _) => const SizedBox(width: 10),
                  itemBuilder: (_, i) {
                    final c = crafts[i]; final on = c['id'] == _craft;
                    return GestureDetector(
                      onTap: () => setState(() => _craft = c['id']!),
                      child: Container(
                        width: 78,
                        decoration: BoxDecoration(color: on ? cs.primary : cs.surfaceContainerHighest, borderRadius: BorderRadius.circular(16)),
                        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                          Icon(_icons[c['id']], color: on ? cs.secondary : cs.primary), const SizedBox(height: 6),
                          Text(c['name']!, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: on ? Colors.white : cs.primary)),
                        ]),
                      ),
                    );
                  },
                ),
              ),
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: cs.primary.withValues(alpha: .1), borderRadius: BorderRadius.circular(14)),
                child: Row(children: [
                  Icon(Icons.check_circle, color: cs.primary), const SizedBox(width: 10),
                  Expanded(child: Text('$free متاح الآن · $busy مشغول قربك. اضغط على أي فني لترى بياناته', style: const TextStyle(height: 1.5))),
                ]),
              ),
              const SizedBox(height: 14),
              FilledButton(onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => DemoRequest(craft: _craft))), child: Text('اطلب فني ${craftName(_craft)}')),
            ]),
          ),
        ),
      ]),
    );
  }
}

class DemoRequest extends StatefulWidget {
  final String craft;
  const DemoRequest({super.key, required this.craft});
  @override
  State<DemoRequest> createState() => _DemoRequestState();
}

class _DemoRequestState extends State<DemoRequest> {
  final _map = MapController();
  Timer? _t;
  int _stage = 0; // 0 يبحث، 1 عروض، 2 قبول، 3 في الطريق، 4 وصل، 5 كشف، 6 انتهى
  Map<String, dynamic>? _chosen;
  double _prog = 0;
  late final List<Map<String, dynamic>> _offers;
  static const _labels = ['تم القبول', 'في الطريق', 'وصل', 'الكشف', 'انتهى'];

  @override
  void initState() {
    super.initState();
    final c = _workers.where((w) => w['craft'] == widget.craft && w['state'] != 'offline').take(3).toList();
    _offers = [
      {'w': c.isNotEmpty ? c[0] : _workers[1], 'price': 90, 'eta': 15, 'best': true},
      {'w': c.length > 1 ? c[1] : _workers[3], 'price': 120, 'eta': 12},
      {'w': c.length > 2 ? c[2] : _workers[7], 'price': 150, 'eta': 25},
    ];
    _t = Timer(const Duration(seconds: 2), () => setState(() => _stage = 1));
  }

  @override
  void dispose() {
    _t?.cancel();
    super.dispose();
  }

  void _accept(Map<String, dynamic> o) {
    setState(() { _chosen = o; _stage = 2; _prog = 0; });
    _t?.cancel();
    _t = Timer.periodic(const Duration(milliseconds: 600), (t) {
      if (!mounted) return t.cancel();
      setState(() {
        if (_stage >= 3 && _stage < 4) _prog = min(1, _prog + .08);
        if (t.tick == 3 && _stage == 2) _stage = 3;
        if (_stage == 3 && _prog >= 1) _stage = 4;
        if (_stage == 4 && t.tick % 5 == 0) _stage = 5;
        if (_stage == 5 && t.tick % 9 == 0) { _stage = 6; t.cancel(); }
      });
    });
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final me = jeddah;
    LatLng? wp;
    if (_chosen != null) {
      final w = _chosen!['w'] as Map<String, dynamic>;
      final s = LatLng(w['lat'], w['lng']);
      wp = LatLng(s.latitude + (me.latitude - s.latitude) * _prog, s.longitude + (me.longitude - s.longitude) * _prog);
    }
    return Scaffold(
      appBar: AppBar(title: Text('طلب ${craftName(widget.craft)}'), centerTitle: true, bottom: const PreferredSize(preferredSize: Size.fromHeight(30), child: Padding(padding: EdgeInsets.only(bottom: 6), child: DemoBanner()))),
      body: Column(children: [
        SizedBox(height: 230, child: DMap(controller: _map, center: me, zoom: 14, layers: [MarkerLayer(markers: [dot(me, cs.primary), if (wp != null) pin(wp, _icons[widget.craft]!, cs.primary, image: craftImage(widget.craft), size: 44)])])),
        Expanded(child: ListView(padding: const EdgeInsets.all(16), children: [
          if (_stage == 0) Card(color: cs.primary.withValues(alpha: .08), child: const Padding(padding: EdgeInsets.all(16), child: Row(children: [SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5)), SizedBox(width: 12), Expanded(child: Text('نرسل طلبك للفنيين القريبين…', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)))]))),
          if (_stage == 1) ...[
            const Text('وصلتك 3 عروض', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
            const SizedBox(height: 8),
            for (final o in _offers)
              Card(
                shape: o['best'] == true ? RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: BorderSide(color: cs.primary, width: 2)) : null,
                child: ListTile(
                  leading: Avatar(name: (o['w'] as Map)['name'], size: 46),
                  title: Row(children: [Flexible(child: Text((o['w'] as Map)['name'], style: const TextStyle(fontWeight: FontWeight.w800))), if (o['best'] == true) Container(margin: const EdgeInsetsDirectional.only(start: 8), padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), decoration: BoxDecoration(color: cs.secondary, borderRadius: BorderRadius.circular(99)), child: Text('الأفضل', style: TextStyle(color: cs.onSecondary, fontSize: 11, fontWeight: FontWeight.w800)))]),
                  subtitle: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('${o['price']} ريال · يصل خلال ${o['eta']} دقيقة'), Reputation(o['w'] as Map<String, dynamic>)]),
                  trailing: FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(80, 40)), onPressed: () => _accept(o), child: const Text('اختيار')),
                ),
              ),
          ],
          if (_stage >= 2) ...[
            Row(children: [
              for (var i = 0; i < _labels.length; i++)
                Expanded(child: Column(children: [
                  Icon(i + 2 <= _stage ? Icons.check_circle : Icons.radio_button_unchecked, color: i + 2 <= _stage ? cs.primary : Colors.black26, size: 22),
                  const SizedBox(height: 4),
                  Text(_labels[i], style: TextStyle(fontSize: 11, fontWeight: i + 2 == _stage ? FontWeight.w800 : FontWeight.w400)),
                ])),
            ]),
            const SizedBox(height: 16),
            Card(child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Avatar(name: (_chosen!['w'] as Map)['name'], size: 60), const SizedBox(width: 12),
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text((_chosen!['w'] as Map)['name'], style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
                  Reputation(_chosen!['w'] as Map<String, dynamic>),
                  if ((_chosen!['w'] as Map)['shopName'] != null) Text('مرشَّح من ${(_chosen!['w'] as Map)['shopName']}'),
                ])),
              ]),
              const SizedBox(height: 8),
              if (_stage <= 3) Text('يصل خلال نحو ${max(1, ((1 - _prog) * (_chosen!['eta'] as int)).round())} دقيقة', style: TextStyle(color: cs.primary, fontWeight: FontWeight.w700)),
              Text('السعر المتفق عليه: ${_chosen!['price']} ريال'),
              if (_stage == 6) const Padding(padding: EdgeInsets.only(top: 8), child: Text('انتهت الخدمة ✓ — ثم تقييم الفني والمحل', style: TextStyle(fontWeight: FontWeight.w800))),
            ]))),
          ],
        ])),
      ]),
    );
  }
}

class DemoWorker extends StatefulWidget {
  const DemoWorker({super.key});
  @override
  State<DemoWorker> createState() => _DemoWorkerState();
}

class _DemoWorkerState extends State<DemoWorker> {
  Timer? _c;
  final _start = DateTime.now();
  static const _reqs = [
    ['مكيفات', 'المكيف يشغّل ولا يبرّد', 0.6, 1700], ['مكيفات', 'تنظيف مكيفين سبلت', 1.4, 1500], ['مكيفات', 'صوت عالٍ من الوحدة الخارجية', 2.3, 1300], ['مكيفات', 'تركيب مكيف شباك', 3.1, 1100],
  ];

  @override
  void initState() {
    super.initState();
    _c = Timer.periodic(const Duration(seconds: 1), (_) { if (mounted) setState(() {}); });
  }

  @override
  void dispose() {
    _c?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final el = DateTime.now().difference(_start).inSeconds;
    return Scaffold(
      appBar: AppBar(title: const Text('عرض الفني'), centerTitle: true, bottom: const PreferredSize(preferredSize: Size.fromHeight(30), child: Padding(padding: EdgeInsets.only(bottom: 6), child: DemoBanner()))),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(color: cs.primary.withValues(alpha: .1), borderRadius: BorderRadius.circular(16)),
          child: Row(children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('اليوم', style: TextStyle(fontSize: 12)), Text('340 ريال', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w800, color: cs.primary))])),
            const Column(crossAxisAlignment: CrossAxisAlignment.end, children: [Text('3 أعمال', style: TextStyle(fontWeight: FontWeight.w700)), Text('4.8 ★', style: TextStyle(fontSize: 12))]),
          ]),
        ),
        const SizedBox(height: 14),
        Row(children: [
          const Text('طلبات قريبة', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)), const SizedBox(width: 8),
          Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), decoration: BoxDecoration(color: const Color(0xFFD84315), borderRadius: BorderRadius.circular(99)), child: const Text('4', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800))),
        ]),
        for (var i = 0; i < _reqs.length; i++) _card(i, el, cs),
      ]),
    );
  }

  Widget _card(int i, int el, ColorScheme cs) {
    final r = _reqs[i]; final total = 1800.0; final left = (r[3] as int) - el; final frac = (left / total).clamp(0.0, 1.0);
    return Card(
      shape: i == 0 ? RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: BorderSide(color: cs.primary, width: 2)) : null,
      child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Text(r[0] as String, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
          if (i == 0) Container(margin: const EdgeInsetsDirectional.only(start: 8), padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), decoration: BoxDecoration(color: cs.secondary, borderRadius: BorderRadius.circular(99)), child: Text('الأقرب', style: TextStyle(color: cs.onSecondary, fontSize: 11, fontWeight: FontWeight.w800))),
          const Spacer(), Icon(Icons.near_me, size: 16, color: cs.primary), Text(' ${r[2]} كم', style: const TextStyle(fontWeight: FontWeight.w700)),
        ]),
        Padding(padding: const EdgeInsets.only(top: 4), child: Text(r[1] as String)),
        const SizedBox(height: 8),
        ClipRRect(borderRadius: BorderRadius.circular(4), child: LinearProgressIndicator(value: frac, minHeight: 5, color: frac < .2 ? Colors.red : cs.primary)),
        const SizedBox(height: 8),
        Row(children: [
          Text('ينتهي خلال ${left ~/ 60}:${(left % 60).toString().padLeft(2, '0')}', style: const TextStyle(fontSize: 12)), const Spacer(),
          FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(96, 42)), onPressed: () {}, child: const Text('قدّم عرضك')),
        ]),
      ])),
    );
  }
}

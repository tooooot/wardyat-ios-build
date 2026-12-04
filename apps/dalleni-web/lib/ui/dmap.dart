import 'dart:math' as math;
import 'dart:math';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:flutter/material.dart' as mat show Text;
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:vector_map_tiles/vector_map_tiles.dart';

const jeddah = LatLng(21.5433, 39.1728);
/// يُوقف تحميل البلاطات (للاختبارات فقط)
bool mapTilesEnabled = true;
const _styleUrl = 'https://tiles.openfreemap.org/styles/liberty';
Future<Style>? _style;

/// خريطة موحّدة: OpenFreeMap (مجانية) مع رجوع إلى OSM عند تعذّر تحميل الأسلوب.
// خريطة هادئة بألوان الهوية: نخفّض التشبّع ونميل للأزرق الفاتح لتبرز الدبابيس والأزرار
const _mapFilter = ColorFilter.matrix(<double>[
  0.27, 0.62, 0.11, 0, 6,
  0.23, 0.63, 0.12, 0, 9,
  0.22, 0.60, 0.17, 0, 20,
  0, 0, 0, 1, 0,
]);

/// يزيح المركز للأسفل بعدد بكسلات (لتفادي تغطية لوحة سفلية لموقع المستخدم)
LatLng shiftedCenter(LatLng p, double zoom, double px) {
  final degPerPx = 360 / (256 * pow(2, zoom));
  return LatLng(p.latitude - px * degPerPx * cos(p.latitude * pi / 180), p.longitude);
}

class DMap extends StatelessWidget {
  final MapController controller;
  final LatLng center;
  final double zoom;
  final List<Widget> layers;
  final void Function(LatLng)? onTap;
  /// يُستدعى عند تغيّر التقريب (لتجميع الأيقونات المتقاربة)
  final void Function(double zoom)? onZoom;
  const DMap({super.key, required this.controller, this.center = jeddah, this.zoom = 12, this.layers = const [], this.onTap, this.onZoom});

  @override
  Widget build(BuildContext context) {
    // الويب: بلاطات نقطية جاهزة (أثبت). الجوال: متجهة من OpenFreeMap مع مهلة ورجوع إلى النقطية.
    if (!mapTilesEnabled) {
      return FlutterMap(mapController: controller, options: MapOptions(initialCenter: center, initialZoom: zoom, onTap: onTap == null ? null : (_, p) => onTap!(p), onPositionChanged: onZoom == null ? null : (c, _) => onZoom!(c.zoom)), children: [...layers]);
    }
    _style ??= StyleReader(uri: _styleUrl).read().timeout(const Duration(seconds: 10));
    return FutureBuilder<Style>(
      future: kIsWeb ? Future<Style>.error('web') : _style,
      builder: (context, snap) {
        Widget base;
        if (snap.hasData) {
          base = VectorTileLayer(tileProviders: snap.data!.providers, theme: snap.data!.theme, sprites: snap.data!.sprites);
        } else if (snap.hasError) {
          if (!kIsWeb) _style = null;
          base = TileLayer(
            urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
            userAgentPackageName: 'net.wardyat.fanni',
            tileBuilder: (context, tile, _) => ColorFiltered(colorFilter: _mapFilter, child: tile),
          );
        } else {
          base = const SizedBox.shrink();
        }
        return FlutterMap(
          mapController: controller,
          options: MapOptions(
            initialCenter: center,
            initialZoom: zoom,
            maxZoom: 18,
            onTap: onTap == null ? null : (_, p) => onTap!(p),
            onPositionChanged: onZoom == null ? null : (c, _) => onZoom!(c.zoom),
          ),
          children: [
            base,
            ...layers,
            const SimpleAttributionWidget(source: mat.Text('© OpenStreetMap')),
          ],
        );
      },
    );
  }
}

Marker pin(LatLng p, IconData icon, Color color, {double size = 38, String? label, VoidCallback? onTap, String? image, int? badge}) => Marker(
      point: p,
      width: 90,
      height: size + 22,
      alignment: Alignment.topCenter,
      child: GestureDetector(onTap: onTap, child: Column(children: [
        Stack(clipBehavior: Clip.none, children: [
          Container(
            width: size,
            height: size,
            decoration: BoxDecoration(color: image != null ? Colors.white : color, shape: BoxShape.circle, border: Border.all(color: image != null ? color : Colors.white, width: image != null ? 4 : 3), boxShadow: const [BoxShadow(blurRadius: 6, color: Colors.black38)]),
            child: image != null ? ClipOval(child: Padding(padding: const EdgeInsets.all(2), child: Image.asset(image))) : Icon(icon, color: Colors.white, size: size * .55),
          ),
          if (badge != null && badge > 1) PositionedDirectional(top: -4, end: -6, child: Container(
            key: const Key('cluster_badge'),
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
            decoration: BoxDecoration(color: const Color(0xFF1F2F6B), borderRadius: BorderRadius.circular(10), border: Border.all(color: Colors.white, width: 2)),
            child: Text('$badge', style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w800)),
          )),
        ]),
        if (label != null) Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, shadows: [Shadow(blurRadius: 3, color: Colors.white)])),
      ])),
    );

Marker dot(LatLng p, Color c) => Marker(
      point: p,
      width: 26,
      height: 26,
      child: Container(decoration: BoxDecoration(color: c, shape: BoxShape.circle, border: Border.all(color: Colors.white, width: 4), boxShadow: const [BoxShadow(blurRadius: 8, color: Colors.black38)])),
    );

/// نبض رادار فوق الخريطة أثناء البحث (حركة بصرية فقط؛ الأرقام حقيقية في البطاقة)
class RadarPulse extends StatefulWidget {
  final Color color;
  const RadarPulse({super.key, required this.color});
  @override
  State<RadarPulse> createState() => _RadarPulseState();
}

class _RadarPulseState extends State<RadarPulse> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(seconds: 3))..repeat();

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => IgnorePointer(
        child: AnimatedBuilder(
          animation: _c,
          builder: (_, _) => CustomPaint(painter: _RadarPainter(_c.value, widget.color), size: Size.infinite),
        ),
      );
}

class _RadarPainter extends CustomPainter {
  final double t;
  final Color color;
  _RadarPainter(this.t, this.color);

  @override
  void paint(Canvas canvas, Size size) {
    final c = Offset(size.width / 2, size.height / 2);
    for (var i = 0; i < 3; i++) {
      final p = (t + i / 3) % 1.0;
      final paint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3
        ..color = color.withValues(alpha: (1 - p) * .55);
      canvas.drawCircle(c, 20 + p * (size.shortestSide * .42), paint);
    }
  }

  @override
  bool shouldRepaint(_RadarPainter o) => o.t != t;
}

/// أيقونة مركز الحرفة على الخريطة: رمز الحرفة كبير وفوقه خوذة صغيرة، بلا نص ولا إطار.
const _hubArt = {'ac', 'plumbing', 'electric', 'paint', 'carpentry', 'other'};
Marker hubMarker(LatLng p, String emoji, bool live, VoidCallback onTap, {String? image, String? craft, double zoom = 15}) {
  // التبعيد: تصغر الأيقونة تدريجياً ثم تصير نبضة صغيرة بلون الحرفة، فلا تزاحم ولا تراكم
  final art = _hubArt.contains(craft) ? craft! : 'other';
  if (zoom < 12) {
    return Marker(point: p, width: 22, height: 22, child: GestureDetector(onTap: onTap, child: _PulseDot(key: ValueKey('hubdot_$craft'), color: live ? _hubColor[art]! : _hubColor[art]!.withValues(alpha: .35))));
  }
  final size = zoom >= 14 ? 50.0 : 24 + 26 * (zoom - 12) / 2;
  return Marker(
    point: p,
    width: size,
    height: size,
    // المركز الحيّ (محل مسجّل أو فني موثّق) كامل الوضوح؛ المحتمل (محل معروف في الحي فقط) باهت حتى لا يُظنّ فنياً متاحاً
    child: GestureDetector(onTap: onTap, child: Opacity(opacity: live ? 1 : .4, child: Image.asset('assets/hub/$art.png', key: ValueKey('hub_$craft'), fit: BoxFit.contain))),
  );
}

const _hubColor = {
  'ac': Color(0xFF4FC3F7), 'plumbing': Color(0xFF00897B), 'electric': Color(0xFFFF9800),
  'paint': Color(0xFF2979FF), 'carpentry': Color(0xFF8D5A2B), 'other': Color(0xFF7E57C2),
};

class _PulseDot extends StatefulWidget {
  final Color color;
  const _PulseDot({super.key, required this.color});
  @override
  State<_PulseDot> createState() => _PulseDotState();
}

class _PulseDotState extends State<_PulseDot> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 1800))..repeat();
  @override
  void dispose() { _c.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: _c,
        builder: (_, __) => CustomPaint(painter: _DotPainter(widget.color, _c.value)),
      );
}

class _DotPainter extends CustomPainter {
  final Color color;
  final double t;
  _DotPainter(this.color, this.t);
  @override
  void paint(Canvas canvas, Size size) {
    final c = size.center(Offset.zero);
    canvas.drawCircle(c, 5 + 6 * t, Paint()..color = color.withValues(alpha: (1 - t) * .45));
    canvas.drawCircle(c, 5, Paint()..color = Colors.white);
    canvas.drawCircle(c, 3.6, Paint()..color = color);
  }
  @override
  bool shouldRepaint(_DotPainter o) => o.t != t;
}

/// طبقة مراكز الحرف: تقرأ تقريب الخريطة فتُصغّر الأيقونات أو تحوّلها لنبضات عند التبعيد.
class HubLayer extends StatelessWidget {
  final List<Map<String, dynamic>> hubs;
  final void Function(Map<String, dynamic>)? onTap;
  final List<Marker> extra;
  const HubLayer({super.key, required this.hubs, this.onTap, this.extra = const []});
  @override
  Widget build(BuildContext context) {
    final z = MapCamera.of(context).zoom;
    return MarkerLayer(markers: [
      for (final h in _thin(hubs, z)) hubMarker(LatLng(h['lat'], h['lng']), '', h['live'] == true, () => onTap?.call(h), craft: h['craft'], zoom: z),
      ...extra,
    ]);
  }
}

/// يُبقي مركزاً واحداً (يُفضَّل العامل الآن) في كل خلية متقاربة بحسب التقريب، فلا تتراكم الأيقونات فوق بعضها.
List<Map<String, dynamic>> _thin(List<Map<String, dynamic>> hubs, double zoom) {
  final cell = 360 / (256 * math.pow(2, zoom)) * 64;
  final best = <String, Map<String, dynamic>>{};
  for (final h in hubs) {
    final k = '${((h['lat'] as num) / cell).floor()}:${((h['lng'] as num) / cell).floor()}';
    final cur = best[k];
    if (cur == null || (cur['live'] != true && h['live'] == true)) best[k] = h;
  }
  return best.values.toList();
}

class HubLegend extends StatelessWidget {
  const HubLegend({super.key});

  @override
  Widget build(BuildContext context) => Material(
        elevation: 2,
        borderRadius: BorderRadius.circular(99),
        color: Colors.white,
        child: const Padding(padding: EdgeInsets.symmetric(horizontal: 10, vertical: 6), child: Text('مراكز الحرف: الواضحة تعمل الآن، والباهتة نتواصل معها عند طلبك', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700))),
      );
}


/// يجمع الفنيين المتقاربين على الخريطة في أيقونة واحدة بعدّاد (خلية ≈ 64 بكسل بحسب التقريب).
/// يعيد لكل مجموعة: الممثّل (يُفضَّل المتاح) والعدد ومركزها.
List<({Map<String, dynamic> rep, int n, LatLng at})> clusterTechs(List<Map<String, dynamic>> techs, double zoom) {
  final cell = 360 / (256 * math.pow(2, zoom)) * 64;
  final groups = <String, List<Map<String, dynamic>>>{};
  for (final t in techs) {
    final k = '${((t['lat'] as num) / cell).floor()}:${((t['lng'] as num) / cell).floor()}';
    (groups[k] ??= []).add(t);
  }
  return [
    for (final g in groups.values)
      (
        rep: g.firstWhere((t) => t['state'] == 'free', orElse: () => g.first),
        n: g.length,
        at: LatLng(g.map((t) => (t['lat'] as num).toDouble()).reduce((a, b) => a + b) / g.length, g.map((t) => (t['lng'] as num).toDouble()).reduce((a, b) => a + b) / g.length),
      ),
  ];
}

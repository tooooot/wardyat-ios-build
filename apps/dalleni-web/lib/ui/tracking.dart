import 'dart:math';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import '../api.dart';
import 'dmap.dart';

/// مسافة تقريبية بالأمتار بين نقطتين (كافية لقرار «هل تحرّك الفني؟»)
double _meters(LatLng a, LatLng b) {
  const k = 111320.0;
  final dx = (a.longitude - b.longitude) * k * cos(a.latitude * pi / 180), dy = (a.latitude - b.latitude) * k;
  return sqrt(dx * dx + dy * dy);
}

/// معلومات الطريق الحقيقية (مسافة ودقائق) إن توفّرت من الخادم
class RouteInfo {
  final double? km;
  final int? min;
  const RouteInfo(this.km, this.min);
}

/// خط طريق القيادة من الفني إلى العميل فوق الخريطة. يجلب المسار من الخادم ويحدّثه حين يتحرك الفني
/// أكثر من 40 متراً، ويرسم خطاً مستقيماً متقطعاً إلى أن يصل المسار أو إن تعذّر. يضبط الكاميرا
/// على النقطتين مرة عند البدء ومرة عند تغيّر الوجهة، ثم لا ينازع المستخدم إن حرّك الخريطة.
class RouteLayer extends StatefulWidget {
  final LatLng from, to;
  final MapController controller;
  final EdgeInsets fitPadding;
  final ValueChanged<RouteInfo>? onInfo;
  /// مسار جاهز (للعرض التجريبي فقط): لا يجلب من الخادم
  final List<LatLng>? preset;
  const RouteLayer({super.key, this.preset, required this.from, required this.to, required this.controller, this.fitPadding = const EdgeInsets.fromLTRB(80, 170, 80, 48), this.onInfo});
  @override
  State<RouteLayer> createState() => _RouteLayerState();
}

class _RouteLayerState extends State<RouteLayer> {
  List<LatLng>? _pts;
  LatLng? _fetchedFrom;
  bool _busy = false, _fitted = false;

  @override
  void initState() {
    super.initState();
    if (widget.preset != null) _pts = widget.preset;
    _fitNow();
    if (widget.preset == null) _fetch();
  }

  @override
  void didUpdateWidget(RouteLayer o) {
    super.didUpdateWidget(o);
    if (_meters(o.to, widget.to) > 30) { _fitted = false; _pts = null; _fetchedFrom = null; }
    if (widget.preset == null && (_fetchedFrom == null || _meters(_fetchedFrom!, widget.from) > 40)) _fetch();
    if (!_fitted) _fitNow();
  }

  void _fitNow() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      try {
        widget.controller.fitCamera(CameraFit.coordinates(coordinates: [widget.from, widget.to, ...?_pts], padding: widget.fitPadding, maxZoom: 17));
        _fitted = true;
      } catch (_) {}
    });
  }

  Future<void> _fetch() async {
    if (_busy) return;
    _busy = true;
    final a = widget.from, b = widget.to;
    _fetchedFrom = a;
    try {
      final j = await Api.get('/api/route?a=${a.latitude.toStringAsFixed(5)},${a.longitude.toStringAsFixed(5)}&b=${b.latitude.toStringAsFixed(5)},${b.longitude.toStringAsFixed(5)}');
      if (!mounted) return;
      final raw = j['points'];
      final pts = raw is List ? [for (final p in raw) LatLng((p[0] as num).toDouble(), (p[1] as num).toDouble())] : null;
      final first = _pts == null;
      setState(() { _pts = pts != null && pts.length > 1 ? pts : null; });
      if (first && _pts != null) _fitNow();
      widget.onInfo?.call(RouteInfo((j['km'] as num?)?.toDouble(), (j['min'] as num?)?.toInt()));
    } catch (_) {
      // فشل المسار لا يكسر الشاشة: يبقى الخط المستقيم المتقطع
    } finally {
      _busy = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final real = _pts != null;
    return PolylineLayer(key: const Key('route_layer'), polylines: [
      Polyline(
        points: _pts ?? [widget.from, widget.to],
        strokeWidth: real ? 6 : 4,
        color: cs.primary,
        borderStrokeWidth: real ? 2 : 0,
        borderColor: Colors.white,
        pattern: real ? const StrokePattern.solid() : StrokePattern.dashed(segments: const [10, 9]),
      ),
    ]);
  }
}

/// شريحة الوقت والمسافة فوق الخريطة
class EtaChip extends StatelessWidget {
  final int? min;
  final double? km;
  final String label;
  const EtaChip({super.key, this.min, this.km, this.label = 'يصل خلال'});
  @override
  Widget build(BuildContext context) {
    if (min == null && km == null) return const SizedBox.shrink();
    final cs = Theme.of(context).colorScheme;
    return Material(
      key: const Key('eta_chip'),
      elevation: 4,
      borderRadius: BorderRadius.circular(99),
      color: Colors.white,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(Icons.timer_outlined, size: 18, color: cs.primary),
          const SizedBox(width: 6),
          Text(min != null ? '$label $min دقيقة' : label, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
          if (km != null) Text('  ·  ${km!.toStringAsFixed(1)} كم', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
        ]),
      ),
    );
  }
}

/// خريطة التتبع الكاملة للعميل: بيته، والفني، والطريق بينهما
class TrackingMap extends StatefulWidget {
  final LatLng me, him;
  final String? image;
  final Color himColor;
  final int? fallbackMin;
  final double? fallbackKm;
  final List<LatLng>? preset;
  final bool showEta;
  final ValueChanged<RouteInfo>? onRoute;
  /// نسبة ارتفاع الورقة السفلية: تُضبط الكاميرا بحيث يظهر الفني والعميل والطريق فوقها كاملين
  final double bottomFraction;
  const TrackingMap({super.key, this.preset, this.showEta = true, this.bottomFraction = .4, this.onRoute, required this.me, required this.him, this.image, this.himColor = const Color(0xFFFBAA3A), this.fallbackMin, this.fallbackKm});
  @override
  State<TrackingMap> createState() => _TrackingMapState();
}

class _TrackingMapState extends State<TrackingMap> {
  final _map = MapController();
  RouteInfo? _info;

  @override
  Widget build(BuildContext context) {
    final h = MediaQuery.of(context).size.height;
    return Stack(children: [
      DMap(controller: _map, center: widget.me, zoom: 14, layers: [
        RouteLayer(preset: widget.preset, from: widget.him, to: widget.me, controller: _map, fitPadding: EdgeInsets.fromLTRB(56, 96, 56, h * widget.bottomFraction + 36), onInfo: (i) { if (mounted) setState(() => _info = i); widget.onRoute?.call(i); }),
        MarkerLayer(markers: [
          dot(widget.me, const Color(0xFF1565C0)),
          pin(widget.him, Icons.engineering, widget.himColor, image: widget.image, size: 44),
        ]),
      ]),
      if (widget.showEta) Positioned(top: 12, left: 0, right: 0, child: SafeArea(child: Center(child: EtaChip(min: _info?.min ?? widget.fallbackMin, km: _info?.km ?? widget.fallbackKm)))),
    ]);
  }
}

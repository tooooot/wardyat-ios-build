import 'package:flutter/material.dart';

/// نظام تصميم الغلاف الجديد، منقول من البروتوتايب v6 (متغيرات CSS والأصناف .top .c .tag .nav).
class Ds {
  static const brand = Color(0xFF233D7B);
  static const gold = Color(0xFFFFD23F);
  static const ink = Color(0xFF1A2033);
  static const dark = Color(0xFF1A2033);
  static const mut = Color(0xFF667085);
  static const line = Color(0xFFE4E7EE);
  static const ok = Color(0xFF12805C);
  static const bad = Color(0xFFC0362C);
  static const bg = Color(0xFFF4F1EA);
  static const amber = Color(0xFFE8A600);
  static const wa = Color(0xFF25D366);
  static List<BoxShadow> get shadow => const [BoxShadow(color: Color(0x33000000), blurRadius: 5, offset: Offset(0, 1))];
}

/// الشريط الأزرق العلوي (.top): العنوان في الوسط، وأزرار على الجانبين.
class ShHeader extends StatelessWidget {
  final String title;
  final List<Widget> start; // اليمين في العربية
  final List<Widget> end; // اليسار
  const ShHeader({super.key, required this.title, this.start = const [], this.end = const []});
  @override
  Widget build(BuildContext context) => Container(
        key: const Key('shell_bar'),
        height: 56,
        color: Ds.brand,
        padding: const EdgeInsets.symmetric(horizontal: 8),
        child: Row(children: [
          SizedBox(width: 96, child: Row(mainAxisAlignment: MainAxisAlignment.start, children: start)),
          Expanded(child: Text(title, textAlign: TextAlign.center, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w800))),
          SizedBox(width: 96, child: Row(mainAxisAlignment: MainAxisAlignment.end, children: end)),
        ]),
      );
}

/// البطاقة البيضاء (.c) بحافة جانبية ملونة اختيارية (تنبيه/حالة).
class ShCard extends StatelessWidget {
  final Widget child;
  final Color? side;
  final VoidCallback? onTap;
  final EdgeInsets margin;
  const ShCard({super.key, required this.child, this.side, this.onTap, this.margin = const EdgeInsets.symmetric(horizontal: 12, vertical: 6)});
  @override
  Widget build(BuildContext context) => Padding(
        padding: margin,
        child: Material(
          color: Colors.white,
          elevation: 1.5,
          shadowColor: const Color(0x44000000),
          borderRadius: BorderRadius.circular(16),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: Container(
              decoration: side == null ? null : BoxDecoration(border: BorderDirectional(start: BorderSide(color: side!, width: 5))),
              padding: const EdgeInsets.all(12),
              child: child,
            ),
          ),
        ),
      );
}

/// الوسم الصغير (.tag / أكمل / ✓)
class ShTag extends StatelessWidget {
  final String text;
  final Color bg;
  final Color fg;
  const ShTag(this.text, {super.key, this.bg = const Color(0xFFFFF0C2), this.fg = const Color(0xFF8A5A00)});
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(10)),
        child: Text(text, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: fg)),
      );
}

/// عنوان قسم داخل الصفحة (مثل «الطلبات»)
class ShSection extends StatelessWidget {
  final String text;
  const ShSection(this.text, {super.key});
  @override
  Widget build(BuildContext context) => Padding(padding: const EdgeInsets.fromLTRB(16, 12, 16, 4), child: Text(text, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: Ds.ink)));
}

/// إطار متقطع (.dashed في البروتوتايب) لخيارات الحساب
class ShDashed extends StatelessWidget {
  final Widget child;
  final Color color;
  final Color? fill;
  const ShDashed({super.key, required this.child, this.color = Ds.brand, this.fill});
  @override
  Widget build(BuildContext context) => CustomPaint(
        painter: _DashPainter(color, fill),
        child: ClipRRect(borderRadius: BorderRadius.circular(16), child: child),
      );
}

class _DashPainter extends CustomPainter {
  final Color color;
  final Color? fill;
  _DashPainter(this.color, this.fill);
  @override
  void paint(Canvas canvas, Size size) {
    final r = RRect.fromRectAndRadius(Offset.zero & size, const Radius.circular(16));
    if (fill != null) canvas.drawRRect(r, Paint()..color = fill!);
    final path = Path()..addRRect(r.deflate(1));
    final p = Paint()..color = color..style = PaintingStyle.stroke..strokeWidth = 2;
    for (final m in path.computeMetrics()) {
      for (double d = 0; d < m.length; d += 12) {
        canvas.drawPath(m.extractPath(d, (d + 7).clamp(0, m.length)), p);
      }
    }
  }
  @override
  bool shouldRepaint(covariant _DashPainter o) => o.color != color || o.fill != fill;
}

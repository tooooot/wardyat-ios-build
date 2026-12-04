import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';

/// اسم حي العميل فقط، شارة كحلية بحدّ ذهبي رفيع تتوسط أعلى الخريطة تحت شريط الموقع. بلا صور ولا أرقام.
class DistrictPlaque extends StatelessWidget {
  final String name;
  const DistrictPlaque({super.key, required this.name});

  @override
  Widget build(BuildContext context) {
    const gold = Color(0xFFFFD13C);
    return Container(
      key: const Key('district_plaque'),
      padding: const EdgeInsets.fromLTRB(16, 7, 12, 7),
      decoration: BoxDecoration(
        gradient: const LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0xFF2B4A85), Color(0xFF1B2F5E)]),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: gold.withValues(alpha: .75), width: 1.2),
        boxShadow: const [BoxShadow(color: Color(0x40000000), blurRadius: 8, offset: Offset(0, 3))],
      ),
      child: Directionality(
        textDirection: TextDirection.rtl,
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          const Icon(Icons.location_on, size: 17, color: gold),
          const SizedBox(width: 6),
          Text('حي $name', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 15, height: 1.2)),
        ]),
      ),
    );
  }
}

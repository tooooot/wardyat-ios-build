import 'package:flutter/material.dart';
import '../main.dart' show session;
import 'ext.dart';

/// بيئة التجربة للمالك: ضغطة واحدة تنقلك لحساب تجريبي معزول بدور محدد، وشريط بنفسجي في الأعلى يعيدك لحسابك.
/// الحسابات التجريبية بعيدة عن الفنيين والعملاء الحقيقيين، ولا تُرسل أي رسالة لأحد.
class TryRoomScreen extends StatefulWidget {
  const TryRoomScreen({super.key});
  @override
  State<TryRoomScreen> createState() => _TryRoomState();
}

class _TryRoomState extends State<TryRoomScreen> {
  String? _busy;

  static const _roles = <List<String>>[
    ['customer', 'عميل', 'اطلب خدمة وتابع الفني', 'person_outline'],
    ['worker', 'فني', 'استقبل طلباً وأنجزه واستلم', 'build_outlined'],
    ['supervisor', 'مشرف حي', 'لوحة المشرف: الفريق والدعوات', 'storefront_outlined'],
    ['ops', 'مدير تشغيل', 'الطلبات والفنيون والتنبيهات', 'tune'],
    ['area', 'مشرف مناطق', 'يرى أحياءه فقط', 'map_outlined'],
    ['support', 'خدمة عملاء', 'الرسائل والبلاغات', 'support_agent'],
    ['finance', 'موظف المالية', 'المستحقات والحوالات', 'account_balance_wallet_outlined'],
    ['marketer', 'مسوّق ميداني', 'تجنيد المحلات والفنيين', 'campaign_outlined'],
    ['disputes', 'مشرف النزاعات', 'النزاعات والتعويض', 'gavel'],
    ['quality', 'مراقب الجودة', 'التقييمات والسيارات', 'verified_outlined'],
  ];

  static const _icons = <String, IconData>{
    'person_outline': Icons.person_outline, 'build_outlined': Icons.build_outlined, 'storefront_outlined': Icons.storefront_outlined,
    'tune': Icons.tune, 'map_outlined': Icons.map_outlined, 'support_agent': Icons.support_agent,
    'account_balance_wallet_outlined': Icons.account_balance_wallet_outlined, 'campaign_outlined': Icons.campaign_outlined,
    'gavel': Icons.gavel, 'verified_outlined': Icons.verified_outlined,
  };

  Future<void> _go(String as) async {
    setState(() => _busy = as);
    try {
      final j = await session.tryAs(as);
      if (!mounted) return;
      if (j['panel'] != null) {
        openExternal(j['panel'].toString());
      } else {
        Navigator.of(context).popUntil((r) => r.isFirst);
      }
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('بيئة التجربة')),
        body: ListView(key: const Key('try_room'), padding: const EdgeInsets.all(14), children: [
          const Padding(
            padding: EdgeInsets.fromLTRB(4, 0, 4, 12),
            child: Text('اضغط الدور فتدخل به فوراً بلا خروج ولا Google. ترجع لحسابك من الشريط البنفسجي في الأعلى. الحسابات هنا للتجربة فقط ولا تراسل أحداً.', style: TextStyle(height: 1.6)),
          ),
          for (final r in _roles)
            Card(
              margin: const EdgeInsets.symmetric(vertical: 4),
              child: ListTile(
                key: Key('try_${r[0]}'),
                minVerticalPadding: 14,
                leading: Icon(_icons[r[3]], color: const Color(0xFF6A1B9A), size: 30),
                title: Text('جرّب كـ ${r[1]}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                subtitle: Text(r[2]),
                trailing: _busy == r[0] ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5)) : const Icon(Icons.chevron_left),
                onTap: _busy == null ? () => _go(r[0]) : null,
              ),
            ),
        ]),
      );
}

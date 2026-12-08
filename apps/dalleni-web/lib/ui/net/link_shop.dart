// ربط فني بمحل: محل له حساب يصله اقتراح ويقبله، ومحل بلا حساب لا أحد يقبل فيربطه المالك مباشرة بعد تأكيد.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../widgets.dart' show confirmSheet;
import 'common.dart';

Future<bool> linkWorkerToShop(BuildContext context, String workerId, String name) async {
  final j = await call(context, () => Api.get('/api/admin/workers/$workerId/shops'));
  if (j == null || !context.mounted) return false;
  final shops = maps(j['items']);
  final pick = await showModalBottomSheet<Map<String, dynamic>>(
    context: context,
    isScrollControlled: true,
    builder: (ctx) => SafeArea(
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.of(ctx).size.height * 0.7),
        child: ListView(shrinkWrap: true, padding: const EdgeInsets.all(14), children: [
          const Text('اختر محلاً (الأقرب أولاً)', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
          Text(name, style: const TextStyle(color: muted)),
          if (shops.isEmpty) const Padding(padding: EdgeInsets.all(20), child: Text('لا محلات مسجّلة بعد')),
          for (final s in shops)
            ListTile(
              key: Key('link_to_${s['partnerId']}'),
              title: Text('${s['name']}', style: const TextStyle(fontWeight: FontWeight.w800)),
              subtitle: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text([if (s['km'] != null) '${s['km']} كم', if (s['serves'] == true) 'يخدم حرفته', '${s['area'] ?? ''}'].where((x) => x.isNotEmpty).join(' · ')),
                if (s['account'] != null) Text(s['account'] == true ? 'له حساب: يقبله بنفسه' : 'بلا حساب: تربطه أنت', style: TextStyle(fontWeight: FontWeight.w800, color: s['account'] == true ? const Color(0xFF12805C) : const Color(0xFFA14F00))),
              ]),
              onTap: () => Navigator.pop(ctx, s),
            ),
        ]),
      ),
    ),
  );
  if (pick == null || !context.mounted) return false;
  final direct = pick['account'] == false;
  if (direct && !await confirmSheet(context, 'المحل «${pick['name']}» بلا حساب فلا يستطيع القبول. تربطه به مباشرة؟ المحل لا يصله شيء.', yes: 'اربطه مباشرة')) return false;
  if (!context.mounted) return false;
  final r = await call(context, () => Api.post('/api/admin/workers/$workerId/sponsor', {'partnerId': '${pick['partnerId']}', if (!direct) 'suggest': true}));
  if (r == null || !context.mounted) return false;
  toast(context, direct ? 'رُبط بالمحل ✓' : 'أُرسل الاقتراح، وينتظر قبول المحل');
  return true;
}

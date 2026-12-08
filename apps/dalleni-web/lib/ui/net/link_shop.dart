// ربط فني بمحل: محل له حساب يصله اقتراح ويقبله، ومحل بلا حساب لا أحد يقبل فيربطه المالك مباشرة بعد تأكيد.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../widgets.dart' show confirmSheet;
import 'common.dart';

Future<bool> linkWorkerToShop(BuildContext context, String workerId, String name) async {
  final j = await call(context, () => Api.get('/api/admin/workers/$workerId/shops'));
  if (j == null || !context.mounted) return false;
  // المسجّل في التطبيق أولاً (الأقرب فالأبعد)، ومن لم يسجّل باهت لا يُضغط
  final all = maps(j['items']);
  final shops = [...all.where((s) => s['account'] != false), ...all.where((s) => s['account'] == false)];
  final pending = j['pending'] as Map?;
  final pick = await showModalBottomSheet<Map<String, dynamic>>(
    context: context,
    isScrollControlled: true,
    builder: (ctx) => SafeArea(
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.of(ctx).size.height * 0.7),
        child: ListView(shrinkWrap: true, padding: const EdgeInsets.all(14), children: [
          const Text('اختر محلاً (الأقرب أولاً)', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
          Text(name, style: const TextStyle(color: muted)),
          const Text('يصل الطلب إلى المحل ويقبله بنفسه.', style: TextStyle(color: muted)),
          if (shops.isEmpty) const Padding(padding: EdgeInsets.all(20), child: Text('لا محلات مسجّلة بعد')),
          for (var n = 0; n < shops.length; n++)
            ListTile(
              key: Key('link_to_${shops[n]['partnerId']}'),
              enabled: shops[n]['account'] != false,
              title: Row(children: [
                Flexible(child: Text('${shops[n]['name']}', style: const TextStyle(fontWeight: FontWeight.w800))),
                if (n == 0 && shops[n]['km'] != null && shops[n]['account'] != false) const Padding(padding: EdgeInsetsDirectional.only(start: 8), child: Text('الأقرب', style: TextStyle(color: Color(0xFF12805C), fontWeight: FontWeight.w800, fontSize: 13))),
              ]),
              subtitle: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text([if (shops[n]['km'] != null) '${shops[n]['km']} كم', if (shops[n]['serves'] == true) 'يخدم حرفته', '${shops[n]['area'] ?? ''}'].where((x) => x.isNotEmpty).join(' · ')),
                if (shops[n]['account'] == false) const Text('لم يسجّل في التطبيق بعد', style: TextStyle(fontWeight: FontWeight.w800)),
                if (pending != null && pending['partnerId'] == shops[n]['partnerId']) const Text('الطلب عنده الآن، ينتظر قبوله', style: TextStyle(fontWeight: FontWeight.w800, color: Color(0xFFA14F00))),
              ]),
              onTap: () => Navigator.pop(ctx, shops[n]),
            ),
        ]),
      ),
    ),
  );
  if (pick == null || !context.mounted) return false;
  if (pending != null && pending['partnerId'] != pick['partnerId'] && !await confirmSheet(context, 'طلبه ينتظر الآن عند «${pending['name']}». تلغيه وترسله إلى «${pick['name']}»؟', yes: 'ألغِه وأرسل', no: 'أبقِه')) return false;
  if (!context.mounted) return false;
  final r = await call(context, () => Api.post('/api/admin/workers/$workerId/sponsor', {'partnerId': '${pick['partnerId']}', 'suggest': true}));
  if (r == null || !context.mounted) return false;
  await sentToShop(context, '${pick['name']}', r['notify'] != false);
  return true;
}

/// بعد الإرسال: ماذا حصل، ومن عليه الإجراء الآن
Future<void> sentToShop(BuildContext context, String shop, bool notified) => showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('أُرسل الطلب ✓'),
        content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('الإجراء الآن على صاحب المحل:', style: TextStyle(fontWeight: FontWeight.w800)),
          Text(shop, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: Color(0xFF233D7B))),
          const SizedBox(height: 8),
          const Text('يفتح معلم ويضغط «قبول». لا يعمل الفني قبلها.'),
          const SizedBox(height: 8),
          Text(notified ? 'أُرسل إليه إشعار.' : 'إشعارات جواله غير مفعّلة: أخبره بنفسك.', style: const TextStyle(fontWeight: FontWeight.w800)),
        ]),
        actions: [TextButton(key: const Key('sent_ok'), onPressed: () => Navigator.pop(ctx), child: const Text('فهمت'))],
      ),
    );

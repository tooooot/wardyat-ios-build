// «جاءتني دعوة من معلم»: من دخل التطبيق قبل أن يربط رابط دعوته يكتب رقمه الذي دُعي به، فيصل طلبه للمالك ويربطه بضغطة.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../../main.dart' show session;
import 'common.dart';
import '../link_bind.dart' show LinkBinder;

bool _hiddenThisRun = false;

Future<void> showInviteClaim(BuildContext context) async {
  final c = TextEditingController();
  final sent = await showModalBottomSheet<bool>(
    context: context, isScrollControlled: true,
    builder: (ctx) => Padding(
      padding: EdgeInsets.fromLTRB(16, 16, 16, 16 + MediaQuery.of(ctx).viewInsets.bottom),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const Text('جاءتني دعوة من معلم', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
        const SizedBox(height: 6),
        const Text('اكتب رقم جوالك الذي وصلتك عليه الدعوة، فيصل طلبك لمن دعاك ويربط حسابك بدورك.', style: TextStyle(color: muted)),
        const SizedBox(height: 12),
        TextField(key: const Key('claim_phone'), controller: c, keyboardType: TextInputType.phone, textDirection: TextDirection.ltr, decoration: InputDecoration(border: const OutlineInputBorder(), hintText: tr('05xxxxxxxx'))),
        const SizedBox(height: 12),
        FilledButton(key: const Key('claim_send'), onPressed: () => Navigator.pop(ctx, true), child: const Text('أرسل طلب الربط')),
      ]),
    ),
  );
  if (sent != true || !context.mounted) return;
  final j = await call(context, () => Api.post('/api/me/invite-claim', {'phone': c.text.trim()}));
  if (j != null && context.mounted) toast(context, '${j['message']}');
}

/// بطاقة تظهر لمن ليس من الفريق ولا فنياً ولا صاحب محل، وتُغلق بضغطة
class InviteClaimCard extends StatefulWidget {
  const InviteClaimCard({super.key});
  @override
  State<InviteClaimCard> createState() => _InviteClaimCardState();
}

class _InviteClaimCardState extends State<InviteClaimCard> {
  bool off = true;
  @override
  void initState() {
    super.initState();
    off = _hiddenThisRun;   // الإغلاق لهذه الجلسة فقط: يعود إن أعاد فتح التطبيق، فلا يضيع الطريق نهائياً
  }

  @override
  Widget build(BuildContext context) {
    // رابط دعوة قيد الربط أو يُفحص الآن: لا نسأل «هل أرسل لك أحد دعوة؟» فهو يُربط وحده
    if (off || LinkBinder.has || !session.loggedIn || session.isStaff || session.net != null || session.worker != null) return const SizedBox.shrink();
    return Card(
      key: const Key('invite_claim_card'), margin: const EdgeInsets.only(top: 8),
      child: ListTile(
        leading: const Icon(Icons.mark_email_unread_outlined),
        title: const Text('هل أرسل لك أحد دعوة من معلم؟', style: TextStyle(fontWeight: FontWeight.w800)),
        subtitle: const Text('اربط دعوتك برقم جوالك'),
        onTap: () => showInviteClaim(context),
        trailing: IconButton(icon: const Icon(Icons.close), onPressed: () { _hiddenThisRun = true; setState(() => off = true); }),
      ),
    );
  }
}

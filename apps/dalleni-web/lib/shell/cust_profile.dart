import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import '../main.dart' show session;
import '../ui/account.dart' show AccountScreen;
import '../ui/net/invite_claim.dart' show showInviteClaim;
import '../ui/notices.dart' show NoticesScreen;
import '../ui/upload.dart' show pickAndUpload;
import 'ds.dart';

/// «ملفي» للعميل بشكل البروتوتايب: بطاقة تقدم داكنة، وبطاقات للخطوات (✓ أو «أكمل») بأيقونات، ثم خيارات الحساب.
class ShellCustProfile extends StatefulWidget {
  /// الدور المعروض في بطاقة التقدم («عميل» افتراضياً) ونص خطوة الاسم؛ نفس الشاشة تخدم بقية الأدوار
  final String roleLabel;
  final String nameHint;
  const ShellCustProfile({super.key, this.roleLabel = 'عميل', this.nameHint = 'يراه الفني عند قبول الطلب'});
  @override
  State<ShellCustProfile> createState() => _ShellCustProfileState();
}

class _ShellCustProfileState extends State<ShellCustProfile> {
  @override
  Widget build(BuildContext context) {
    final u = session.user ?? const <String, dynamic>{};
    final named = '${u['name'] ?? ''}'.trim().isNotEmpty;
    final phoned = u['hasPhone'] == true;
    final photoed = u['photo'] != null;
    final done = [named, phoned, photoed].where((x) => x).length;
    Widget step(String icon, String title, String sub, bool ok, {VoidCallback? onTap, Key? key}) => ShCard(
          key: key,
          side: ok ? null : Ds.amber,
          onTap: ok ? null : onTap,
          child: Row(children: [
            Text(icon, style: const TextStyle(fontSize: 26)),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                Text(sub, style: const TextStyle(fontSize: 13, color: Ds.mut)),
              ]),
            ),
            ok ? const ShTag('✓', bg: Color(0xFFE3F4EC), fg: Ds.ok) : const ShTag('أكمل'),
          ]),
        );
    return ListView(key: const Key('cust_profile'), padding: const EdgeInsets.only(top: 12, bottom: 24), children: [
      Container(
        key: const Key('profile_progress'),
        margin: const EdgeInsets.symmetric(horizontal: 12),
        padding: const EdgeInsets.symmetric(vertical: 18),
        decoration: BoxDecoration(color: Ds.dark, borderRadius: BorderRadius.circular(18)),
        child: Column(children: [
          Text('${widget.roleLabel} · ملفي', style: TextStyle(color: Color(0xFFB9C0D4), fontSize: 13)),
          const SizedBox(height: 4),
          Text('$done من 3', style: const TextStyle(color: Colors.white, fontSize: 34, fontWeight: FontWeight.w900)),
        ]),
      ),
      const SizedBox(height: 6),
      step('👤', 'اسمك', named ? '${u['name']}' : widget.nameHint, named, key: const Key('step_name')),
      step('📱', 'جوالك', phoned ? 'مؤكد' : 'نرسل عليه تحديثات طلبك', phoned, key: const Key('step_phone')),
      step('🖼️', 'صورتك', photoed ? 'ظاهرة للفني' : 'تساعد الفني على التعرف عليك', photoed,
          key: const Key('step_photo'), onTap: () async { await pickAndUpload(context, '/api/me/photo', after: session.refresh); if (mounted) setState(() {}); }),
      ShCard(
        key: const Key('open_notices'),
        onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const NoticesScreen())),
        child: Row(children: [
          const Text('🔔', style: TextStyle(fontSize: 26)),
          const SizedBox(width: 12),
          const Expanded(child: Text('الإشعارات', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800))),
          const Icon(Icons.chevron_left, color: Ds.mut),
        ]),
      ),
      Padding(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 0),
        child: ShDashed(
          fill: const Color(0xFFF1F4FF),
          child: Column(children: [
            _row('ما انربط حسابي بالدعوة؟', const Key('claim_invite'), () => showInviteClaim(context)),
            const Divider(height: 1),
            _row('تسجيل الخروج', const Key('logout'), () async { await session.logout(); }),
            const Divider(height: 1),
            _row('حذف حسابي', const Key('delete_account'), () => AccountScreen.deleteFlow(context), color: Ds.bad),
          ]),
        ),
      ),
    ]);
  }

  Widget _row(String t, Key k, VoidCallback f, {Color color = Ds.ink}) => InkWell(
        key: k,
        onTap: f,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
          child: Row(children: [
            Expanded(child: Text(t, style: TextStyle(fontSize: 14, color: color))),
            const Icon(Icons.chevron_left, color: Ds.mut, size: 20),
          ]),
        ),
      );
}

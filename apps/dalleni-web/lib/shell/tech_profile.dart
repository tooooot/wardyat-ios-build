import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import '../main.dart' show session;
import '../ui/account.dart' show AccountScreen;
import '../ui/net/invite_claim.dart' show showInviteClaim;
import '../ui/notices.dart' show NoticesScreen;
import '../ui/upload.dart' show pickAndUpload;
import '../ui/worker_home.dart' show workerEditRoute;
import '../ui/worker_menu.dart' show MyMenuTab;
import 'ds.dart';
import 'guide.dart' show guideFlagsFrom;

/// «ملفي» للفني بشكل البروتوتايب: بطاقة «دليلك» بخطوات حقيقية، ملخصي، الاعتماد، وصفوف الإعدادات.
class ShellTechProfile extends StatefulWidget {
  const ShellTechProfile({super.key});
  @override
  State<ShellTechProfile> createState() => _ShellTechProfileState();
}

class _ShellTechProfileState extends State<ShellTechProfile> {
  Set<String> _flags = {};
  Map<String, dynamic> _today = const {};

  @override
  void initState() {
    super.initState();
    Api.get('/api/worker/team/invites').then((j) { if (mounted) setState(() => _flags = guideFlagsFrom(j['items'])); }).catchError((_) => <String, dynamic>{});
    Api.get('/api/worker/requests').then((j) { if (mounted) setState(() => _today = Map<String, dynamic>.from(j['today'] ?? const {})); }).catchError((_) => <String, dynamic>{});
  }

  @override
  Widget build(BuildContext context) {
    final w = session.worker ?? const <String, dynamic>{};
    final idOk = w['idStatus'] == 'approved';
    final pricesSet = w['prices'] is Map && (w['prices'] as Map).isNotEmpty;
    final steps = <(String, bool)>[
      ('اعتمد هويتك', idOk),
      ('حدّد أسعارك', pricesSet),
      ('أرسل أول دعوة لزميل', _flags.contains('invited')),
      ('أرسل الفيديو', _flags.contains('video')),
      ('صار زميلك في شجرتك', _flags.contains('joined')),
    ];
    final done = steps.where((x) => x.$2).length;
    final next = steps.where((x) => !x.$2).map((x) => x.$1).firstOrNull;
    final rating = (w['ratingCount'] ?? 0) > 0 && w['rating'] is num ? (w['rating'] as num).toStringAsFixed(1) : '—';
    Widget tile(String v, String l) => Expanded(
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 16),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), boxShadow: Ds.shadow),
            child: Column(children: [
              Text(v, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
              const SizedBox(height: 2),
              Text(l, style: const TextStyle(fontSize: 12, color: Ds.mut)),
            ]),
          ),
        );
    Widget row(String icon, String title, String sub, VoidCallback onTap, {Key? key, Color? color}) => InkWell(
          key: key,
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            child: Row(children: [
              Text(icon, style: const TextStyle(fontSize: 22)),
              const SizedBox(width: 12),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title, style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: color ?? Ds.ink)),
                if (sub.isNotEmpty) Text(sub, style: const TextStyle(fontSize: 12, color: Ds.mut)),
              ])),
              const Icon(Icons.chevron_left, color: Ds.mut, size: 20),
            ]),
          ),
        );
    return ListView(key: const Key('tech_profile'), padding: const EdgeInsets.only(top: 10, bottom: 24), children: [
      Container(
        key: const Key('guide_card'),
        margin: const EdgeInsets.symmetric(horizontal: 12),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: Ds.wa, width: 2)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('دليلك: خطواتك لتنقي شجرتك ($done من ${steps.length})', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
          const SizedBox(height: 6),
          for (final (t, ok) in steps)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 3),
              child: Row(children: [
                Icon(ok ? Icons.check : Icons.circle_outlined, size: 16, color: ok ? Ds.ok : Ds.mut),
                const SizedBox(width: 8),
                Text(t, style: TextStyle(fontSize: 14, color: ok ? Ds.ok : Ds.ink)),
              ]),
            ),
          if (next != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text('التالي: $next', style: const TextStyle(fontSize: 13, color: Ds.mut))),
        ]),
      ),
      const ShSection('ملخصي'),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12),
        child: Row(children: [
          tile('${_today['jobs'] ?? 0}', 'اليوم'),
          const SizedBox(width: 8),
          tile('${_today['earned'] ?? 0}', 'ريال'),
          const SizedBox(width: 8),
          tile(rating, 'تقييمك'),
        ]),
      ),
      ShCard(
        key: const Key('verify_card'),
        margin: const EdgeInsets.fromLTRB(12, 10, 12, 4),
        child: Column(children: [
          if (w['sponsorName'] != null) Text('🏅 أوسمتك من محلك · ${w['sponsorName']}', style: const TextStyle(fontSize: 12, color: Ds.mut)),
          const SizedBox(height: 4),
          Text(idOk ? '✅ معتمد · هويتك موثّقة' : '🪪 هويتك لم تُوثَّق بعد', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900)),
          Text(idOk ? 'تظهر للعميل ويقدّمك في قائمته.' : 'وثّق هويتك لتظهر معتمداً للعملاء.', style: const TextStyle(fontSize: 12, color: Ds.mut)),
        ]),
      ),
      ShCard(
        key: const Key('open_prices'),
        side: Ds.wa,
        onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const MyMenuTab())),
        child: Row(children: [
          const Text('🏷️', style: TextStyle(fontSize: 22)),
          const SizedBox(width: 10),
          const Expanded(child: Text('أسعاري', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800))),
          Text(pricesSet ? 'محدّدة' : 'حدّدها', style: const TextStyle(fontSize: 12, color: Ds.mut)),
          const Icon(Icons.chevron_left, color: Ds.mut, size: 20),
        ]),
      ),
      ShCard(
        margin: const EdgeInsets.fromLTRB(12, 6, 12, 0),
        child: Column(children: [
          row('✏️', 'تعديل ملفي', 'اسمك وحرفتك ومنطقة عملك', () => Navigator.of(context).push(workerEditRoute()), key: const Key('edit_worker')),
          const Divider(height: 1),
          row('🪪', 'هويتي', idOk ? 'موثّقة' : 'ارفع صورة الهوية', () async { if (!idOk) { await pickAndUpload(context, '/api/worker/identity', width: 1400, after: session.refresh); if (mounted) setState(() {}); } }, key: const Key('id_card')),
          const Divider(height: 1),
          row('🖼️', 'صورتي', w['photo'] != null ? 'ظاهرة للعملاء' : 'أضف صورتك', () async { await pickAndUpload(context, '/api/worker/photo', after: session.refresh); if (mounted) setState(() {}); }, key: const Key('step_photo')),
          const Divider(height: 1),
          row('🔔', 'الإشعارات', '', () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const NoticesScreen())), key: const Key('open_notices')),
        ]),
      ),
      Padding(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 0),
        child: ShDashed(
          fill: const Color(0xFFF1F4FF),
          child: Column(children: [
            row('🔗', 'ما انربط حسابي بالدعوة؟', '', () => showInviteClaim(context), key: const Key('claim_invite')),
            const Divider(height: 1),
            row('↩️', 'تسجيل الخروج', '', () async { await session.logout(); }, key: const Key('logout')),
            const Divider(height: 1),
            row('🗑️', 'حذف حسابي', '', () => AccountScreen.deleteFlow(context), key: const Key('delete_account'), color: Ds.bad),
          ]),
        ),
      ),
    ]);
  }
}

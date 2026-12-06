import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../main.dart';
import 'widgets.dart';
import 'net/setup.dart';
import 'net/invite_claim.dart';
import '../api.dart';

/// حسابي: الاسم والجوال، وتغيير الدور (عميل / فني / الإدارة) والخروج. الدور يُغيَّر من هنا فقط، لا من الخريطة.
class AccountScreen extends StatelessWidget {
  final VoidCallback? onEditWorker;
  final bool embedded;
  final Widget? extra;
  const AccountScreen({super.key, this.onEditWorker, this.embedded = false, this.extra});

  Future<void> _delete(BuildContext context) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('حذف حسابك نهائياً؟'),
        content: const Text('تُمسح بياناتك ومحادثاتك وملفك ولا يمكن التراجع. تبقى سجلات الطلبات المالية مجهولة الهوية.'),
        actions: dlgActions(ctx, noKey: const Key('delete_cancel'), no: 'أبقِه', yesKey: const Key('delete_confirm'), yes: 'احذف', yesTone: ActionTone.danger),
      ),
    );
    if (ok != true) return;
    try {
      await Api.post('/api/me/delete', {'confirm': true});
      if (context.mounted) Navigator.of(context).popUntil((x) => x.isFirst);
      await session.logout();
    } on ApiError catch (e) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message), duration: const Duration(seconds: 6)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final u = session.user ?? const {};
    final w = session.worker;
    final role = session.staffMode && session.isStaff ? 'staff' : (session.workerMode ? 'worker' : 'customer');
    void pick(String r) {
      if (r == 'staff') {
        session.setStaff();
      } else {
        session.setMode(r == 'worker');
      }
      Navigator.of(context).popUntil((x) => x.isFirst);
    }

    return Scaffold(
      appBar: AppBar(title: const Text('حسابي'), automaticallyImplyLeading: !embedded),
      bottomNavigationBar: embedded ? null : roleNavBar(context, customerIndex: 0, workerIndex: 3, customerNeutral: true),   // العميل: لا تبويب لحسابي فلا يُضاء تبويب خاطئ
      body: ListView(padding: const EdgeInsets.all(20), children: [
        Row(children: [
          Avatar(photo: w?['photo'], name: (w?['name'] ?? u['name'] ?? '').toString(), size: 64, craft: w?['craft']),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text((w?['name'] ?? u['name'] ?? '').toString(), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
              if (u['phone'] != null) Text(localPhone(u['phone'].toString()), textDirection: TextDirection.ltr, style: TextStyle(color: cs.onSurfaceVariant)),
            ]),
          ),
        ]),
        if (w != null && onEditWorker != null) ...[
          const SizedBox(height: 14),
          OutlinedButton.icon(key: const Key('edit_worker'), onPressed: onEditWorker, icon: const Icon(Icons.edit_outlined), label: const Text('تعديل ملفي كفني')),
        ],
        const SizedBox(height: 24),
        if (session.net?['shop'] != null || session.net?['est'] != null)
          Card(child: ListTile(
            key: const Key('open_partner'),
            leading: const Icon(Icons.storefront),
            title: Text('${session.net?['shop']?['name'] ?? session.net?['est']?['name']}'),
            subtitle: const Text('صفحة محلك'),
            onTap: () { Navigator.of(context).popUntil((r) => r.isFirst); session.openPartner(); },
          ))
        else
          Card(child: ListTile(
            key: const Key('register_shop'),
            leading: const Icon(Icons.add_business),
            title: const Text('عندي محل: أسجّله'),
            onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const ShopSignupScreen())),
          )),
        if (!session.isStaff) Card(child: ListTile(key: const Key('claim_invite'), leading: const Icon(Icons.mark_email_unread_outlined), title: const Text('جاءتني دعوة من معلم'), subtitle: const Text('اربط دعوتك برقم جوالك'), onTap: () => showInviteClaim(context))),
        const Text('التبديل إلى', style: TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 8),
        SegmentedButton<String>(
          key: const Key('role_switch'),
          segments: [
            const ButtonSegment(value: 'customer', label: Text('عميل'), icon: Icon(Icons.home_outlined)),
            const ButtonSegment(value: 'worker', label: Text('فني'), icon: Icon(Icons.build_outlined)),
            if (session.isStaff) const ButtonSegment(value: 'staff', label: Text('الإدارة'), icon: Icon(Icons.admin_panel_settings_outlined)),
          ],
          selected: {role},
          onSelectionChanged: (s) => s.first == role ? null : pick(s.first),
        ),
        if (extra != null) ...[const SizedBox(height: 20), extra!],
        const Divider(height: 40),
        OutlinedButton.icon(
          key: const Key('logout'),
          style: OutlinedButton.styleFrom(foregroundColor: cs.onSurface, side: BorderSide(color: cs.outlineVariant)),
          onPressed: () async {
            Navigator.of(context).popUntil((x) => x.isFirst);
            await session.logout();
          },
          icon: const Icon(Icons.logout),
          label: const Text('تسجيل الخروج'),
        ),
        const SizedBox(height: 8),
        TextButton(key: const Key('delete_account'), style: TextButton.styleFrom(foregroundColor: Colors.black54, minimumSize: const Size(120, 48)), onPressed: () => _delete(context), child: const Text('حذف حسابي')),
      ]),
    );
  }
}


/// 966500009911 ← 0500009911 (الشكل المحلي المعتاد)
String localPhone(String p) => p.startsWith('966') && p.length >= 12 ? '0${p.substring(3)}' : '+$p';

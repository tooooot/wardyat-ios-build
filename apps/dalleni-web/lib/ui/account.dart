import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'link_bind.dart';
import '../main.dart';
import 'upload.dart';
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
          const _MyPhoto(),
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
        // من جاء بدعوة دوره معروف: لا يُسأل ولا يُخيَّر (قرار المالك 2026-12-09)
        if (!session.isStaff && (u['invited'] == true || LinkBinder.invited)) ...[
          if (extra != null) ...[const SizedBox(height: 20), extra!],
        ] else ...[
        const SizedBox(height: 24),
        const Text('أنا في معلم…', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
        const SizedBox(height: 8),
        // ثلاثة أدوار متساوية في صف واحد: عميل، فني، صاحب محل (والإدارة رابعاً لمن له صلاحيتها)
        Row(key: const Key('role_switch'), children: [
          for (final t in [
            ('customer', 'عميل', Icons.home_outlined),
            ('worker', 'فني', Icons.build_outlined),
            ('shop', session.net?['shop'] != null || session.net?['est'] != null ? 'محلي' : 'صاحب محل', Icons.storefront_outlined),
            if (session.isStaff) ('staff', 'الإدارة', Icons.admin_panel_settings_outlined),
          ])
            Expanded(child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 3),
              child: InkWell(
                key: Key('role_tile_${t.$1}'),
                borderRadius: BorderRadius.circular(14),
                onTap: () {
                  if (t.$1 == 'shop') {
                    if (session.net?['shop'] != null || session.net?['est'] != null) {
                      Navigator.of(context).popUntil((r) => r.isFirst);
                      session.openPartner();
                    } else {
                      Navigator.of(context).push(MaterialPageRoute(builder: (_) => const ShopSignupScreen()));
                    }
                  } else if (t.$1 != role) {
                    pick(t.$1);
                  }
                },
                child: Container(
                  height: 78,
                  decoration: BoxDecoration(
                    color: t.$1 == role ? cs.primaryContainer : cs.surfaceContainerHighest,
                    border: Border.all(color: t.$1 == role ? cs.primary : cs.outlineVariant, width: t.$1 == role ? 2 : 1),
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                    Icon(t.$3, size: 26, color: t.$1 == role ? cs.primary : cs.onSurfaceVariant),
                    const SizedBox(height: 4),
                    Text(t.$2, style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13, color: t.$1 == role ? cs.primary : cs.onSurface)),
                  ]),
                ),
              ),
            )),
        ]),
        if (extra != null) ...[const SizedBox(height: 20), extra!],
        ],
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
        if (!session.isStaff) TextButton(key: const Key('claim_invite'), onPressed: () => showInviteClaim(context), child: const Text('ما انربط حسابي بالدعوة؟')),
        TextButton(key: const Key('delete_account'), style: TextButton.styleFrom(foregroundColor: Color(0xFF454E66), minimumSize: const Size(120, 48)), onPressed: () => _delete(context), child: const Text('حذف حسابي')),
      ]),
    );
  }
}


/// 966500009911 ← 0500009911 (الشكل المحلي المعتاد)
String localPhone(String p) => p.startsWith('966') && p.length >= 12 ? '0${p.substring(3)}' : '+$p';

/// دائرتك: اضغطها لتضع صورتك (اختياري، لأي دور)
class _MyPhoto extends StatefulWidget {
  const _MyPhoto();
  @override
  State<_MyPhoto> createState() => _MyPhotoState();
}

class _MyPhotoState extends State<_MyPhoto> {
  @override
  Widget build(BuildContext context) {
    final w = session.worker;
    final u = session.user ?? const {};
    final photo = (w?['photo'] ?? u['photo']) as String?;
    return InkWell(
      key: const Key('my_photo'),
      borderRadius: BorderRadius.circular(40),
      onTap: () async {
        await pickAndUpload(context, w != null ? '/api/worker/photo' : '/api/me/photo', after: session.refresh);
        if (mounted) setState(() {});
      },
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        Avatar(photo: photo, name: (w?['name'] ?? u['name'] ?? '').toString(), size: 64, craft: photo != null ? null : w?['craft']),
        const SizedBox(height: 2),
        Text(photo == null ? 'أضف صورتك' : 'غيّرها', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
      ]),
    );
  }
}

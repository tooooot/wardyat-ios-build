import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../main.dart';
import 'upload.dart';
import 'widgets.dart';
import 'net/setup.dart';
import 'net/invite_claim.dart';
import '../api.dart';
import 'worker_home.dart' show workerEarningsRoute;

/// حسابي: الاسم والجوال، وتغيير الدور (عميل / فني / الإدارة) والخروج. الدور يُغيَّر من هنا فقط، لا من الخريطة.
class AccountScreen extends StatelessWidget {
  final VoidCallback? onEditWorker;
  final bool embedded;
  final Widget? extra;
  const AccountScreen({super.key, this.onEditWorker, this.embedded = false, this.extra});

  static Future<void> deleteFlow(BuildContext context) async {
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
        const SizedBox(height: 14),
        const _MyFile(),
        if (w != null && onEditWorker != null) ...[
          const SizedBox(height: 14),
          OutlinedButton.icon(key: const Key('edit_worker'), onPressed: onEditWorker, icon: const Icon(Icons.edit_outlined), label: const Text('تعديل ملفي كفني')),
        ],
        // لا تبديل أدوار من هنا لأحد (قرار المالك 2026-12-09): الدور يحدده الحساب والدعوة، والبرنامج يفتح له شاشته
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
        if (!session.isStaff) TextButton(key: const Key('claim_invite'), onPressed: () => showInviteClaim(context), child: const Text('ما انربط حسابي بالدعوة؟')),
        TextButton(key: const Key('delete_account'), style: TextButton.styleFrom(foregroundColor: Color(0xFF454E66), minimumSize: const Size(120, 48)), onPressed: () => deleteFlow(context), child: const Text('حذف حسابي')),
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


/// «حسابي»: من أنا وأين أتبع، حالتي وسببها وزر حلّها، وسجلي كما يراه النظام، وطريقة دخولي (نقد 2026-12-10)
class _MyFile extends StatefulWidget {
  const _MyFile();
  @override
  State<_MyFile> createState() => _MyFileState();
}

class _MyFileState extends State<_MyFile> {
  Map<String, dynamic>? f;
  @override
  void initState() {
    super.initState();
    Api.get('/api/me/file').then((j) { if (mounted) setState(() => f = j); }).catchError((_) {});
  }

  @override
  Widget build(BuildContext context) {
    final d = f;
    if (d == null) return const SizedBox.shrink();
    final st = d['status'] as Map?;
    final tone = '${st?['tone']}';
    final color = tone == 'bad' ? const Color(0xFFC62828) : tone == 'warn' ? const Color(0xFFE67700) : const Color(0xFF12805C);
    final rec = d['record'] as Map?;
    return Column(key: const Key('my_file'), crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      for (final l in (d['lines'] as List? ?? const [])) Text('$l', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
      if (st != null) Card(
        key: const Key('my_status'),
        color: color.withValues(alpha: 0.08),
        margin: const EdgeInsets.only(top: 10),
        child: Padding(padding: const EdgeInsets.fromLTRB(12, 10, 12, 10), child: Row(children: [
          Icon(tone == 'ok' ? Icons.check_circle : Icons.error_outline, color: color),
          const SizedBox(width: 10),
          Expanded(child: Text('${st['text']}', style: TextStyle(fontWeight: FontWeight.w800, color: color))),
          if (st['go'] != null) ...[const SizedBox(width: 8), FilledButton(key: const Key('my_status_go'), style: FilledButton.styleFrom(minimumSize: const Size(0, 44), padding: const EdgeInsets.symmetric(horizontal: 14)), onPressed: () => st['go'] == 'collect' ? Navigator.of(context).push(workerEarningsRoute()) : Navigator.of(context).popUntil((r) => r.isFirst), child: Text('${st['label']}'))],
        ])),
      ),
      if (rec != null) Padding(
        padding: const EdgeInsets.only(top: 8),
        child: Wrap(key: const Key('my_record'), spacing: 8, runSpacing: 6, children: [
          Chip(label: Text('أعمالي: ${rec['jobs']}')),
          Chip(label: Text('تقييمي: ${rec['rating'] ?? '—'}')),
          Chip(label: Text('سُحب مني طلب: ${rec['late']}')),
          if ((rec['red'] ?? 0) > 0) Chip(label: Text('عملاء غير راضين: ${rec['red']}')),
        ]),
      ),
      if ((d['signIn'] as List? ?? const []).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text('تدخل بـ ${(d['signIn'] as List).join(' و')}', style: const TextStyle(color: Color(0xFF454E66)))),
    ]);
  }
}

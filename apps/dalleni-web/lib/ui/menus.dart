import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'login.dart' show needLogin;
import 'language_screen.dart';
import 'chat.dart';
import 'package:flutter/services.dart';
import 'dart:convert';
import '../api.dart';
import '../screen_log.dart';
import '../main.dart';
import 'account.dart';
import 'ext.dart';
import 'widgets.dart';


/// دائرة البروفايل: تفتح كل ما يخص «أنا» (الحساب، الدور، الخروج). مكانها ثابت في أعلى كل شاشة رئيسية.
class ProfileButton extends StatelessWidget {
  final Widget? extra;
  final VoidCallback? onEditWorker;
  const ProfileButton({super.key, this.extra, this.onEditWorker});

  @override
  Widget build(BuildContext context) {
    final w = session.worker;
    final name = (w?['name'] ?? session.user?['name'] ?? '').toString();
    return IconButton(
      key: const Key('open_account'),
      tooltip: session.loggedIn ? 'حسابي' : 'دخول',
      padding: EdgeInsets.zero,
      onPressed: () async {
        if (!await needLogin(context)) return;
        if (context.mounted) Navigator.of(context).push(MaterialPageRoute(builder: (_) => AccountScreen(extra: extra, onEditWorker: onEditWorker)));
      },
      icon: !session.loggedIn
          ? Container(key: const Key('guest_avatar'), width: 34, height: 34, decoration: BoxDecoration(color: Theme.of(context).colorScheme.primary.withValues(alpha: .1), shape: BoxShape.circle), child: Icon(Icons.person_outline, size: 22, color: Theme.of(context).colorScheme.primary))
          : Avatar(photo: w?['photo'], name: name, size: 34, craft: w?['craft']),
    );
  }
}

/// النقاط الثلاث: كل ما يخص التطبيق نفسه (الجولة، المساعدة، الشروط، المشاركة، النسخة).
class AppMenuButton extends StatelessWidget {
  final Color? color;
  /// سياق التوجيه لمحادثة الدعم (الحرفة والموقع)، فيصل الكلام لمشرف المنطقة إن وُجد
  final Map<String, dynamic> Function()? supportExtra;
  const AppMenuButton({super.key, this.color, this.supportExtra});

  @override
  Widget build(BuildContext context) {
    return PopupMenuButton<String>(
      key: const Key('app_menu'),
      tooltip: tr('قائمة التطبيق'),
      icon: Icon(Icons.more_vert, color: color),
      onSelected: (v) async {
        switch (v) {
          case 'help':
            Navigator.of(context).push(MaterialPageRoute(builder: (_) => ChatScreen(requestId: '', worker: false, peer: 'راسلنا', support: true, extra: supportExtra?.call() ?? const {})));
          case 'wish':
            showWishDialog(context);
          case 'privacy':
            openExternal('${Api.base}/privacy');
          case 'terms':
            openExternal('${Api.base}/terms');
          case 'share':
            await Clipboard.setData(ClipboardData(text: Api.base));
            if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('نُسخ رابط معلم، أرسله لمن تحب')));
          case 'eye':
            final on = !ScreenLog.consent.value;
            try { await Api.post('/api/me/eye', {'on': on}); ScreenLog.consent.value = on; session.user?['eyeOk'] = on; } catch (_) {}
            if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(on ? 'فُعّلت لقطات الأعطال، شكراً لك' : 'أُوقفت لقطات الأعطال')));
          case 'lang':
            Navigator.of(context).push(MaterialPageRoute(builder: (_) => const LanguageScreen()));
          case 'about':
            showAboutDialog(context: context, applicationName: 'معلم', applicationVersion: '1.5.1', applicationLegalese: 'دليل ثقة لصيانة المنزل في جدة');
        }
      },
      itemBuilder: (_) => [
        const PopupMenuItem(key: Key('menu_help'), value: 'help', child: ListTile(leading: Icon(Icons.support_agent_outlined), title: Text('راسلنا'), dense: true)),
        const PopupMenuItem(key: Key('menu_wish'), value: 'wish', child: ListTile(leading: Icon(Icons.lightbulb_outline), title: Text('اقتراح'), dense: true)),
        const PopupMenuItem(key: Key('menu_share'), value: 'share', child: ListTile(leading: Icon(Icons.ios_share), title: Text('شارك التطبيق'), dense: true)),
        const PopupMenuDivider(),
        const PopupMenuItem(key: Key('open_privacy'), value: 'privacy', child: ListTile(leading: Icon(Icons.privacy_tip_outlined), title: Text('سياسة الخصوصية'), dense: true)),
        const PopupMenuItem(key: Key('open_terms'), value: 'terms', child: ListTile(leading: Icon(Icons.gavel_outlined), title: Text('شروط الاستخدام'), dense: true)),
        const PopupMenuItem(key: Key('menu_lang'), value: 'lang', child: ListTile(leading: Icon(Icons.language), title: Text('اللغة · Language'), dense: true)),
        const PopupMenuItem(key: Key('menu_about'), value: 'about', child: ListTile(leading: Icon(Icons.info_outline), title: Text('عن معلم'), dense: true)),
        if (session.user != null) PopupMenuItem(key: const Key('menu_eye'), value: 'eye', child: ListTile(leading: const Icon(Icons.bug_report_outlined), title: Text(ScreenLog.consent.value ? 'لقطات الأعطال: مفعّلة' : 'لقطات الأعطال: موقوفة'), dense: true)),
      ],
    );
  }
}

/// صف علوي عائم (للشاشات ذات الخريطة): البروفايل يميناً والنقاط الثلاث يساراً مع عنوان الشاشة.
class TopBarRow extends StatelessWidget {
  final Widget middle;
  final Widget? extra;
  final VoidCallback? onEditWorker;
  const TopBarRow({super.key, required this.middle, this.extra, this.onEditWorker});

  @override
  Widget build(BuildContext context) => Row(children: [
        ProfileButton(extra: extra, onEditWorker: onEditWorker),
        Expanded(child: middle),
        const AppMenuButton(),
      ]);
}

/// اقتراح: يصل ما يكتبه المستخدم إلى دستور معلم في دساتير (بدل الزر العائم الذي كان يغطي المحتوى). الدور يُرسل مع النص.
const _wishKey = 'ik_df23e4ece83715adb718d0d2';
String _wishRole() => session.staffMode && session.isStaff ? (session.user?['staff']?['roleName'] ?? 'إدارة').toString() : (session.workerMode ? 'فني' : 'عميل');

Future<void> showWishDialog(BuildContext context) async {
  final c = TextEditingController();
  String? msg;
  var busy = false;
  await showDialog<void>(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, set) => AlertDialog(
        key: const Key('wish_dialog'),
        title: const Text('ما الذي تتمنى أن نضيفه أو نصلحه؟'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(key: const Key('wish_text'), controller: c, maxLength: 500, maxLines: 4, decoration: InputDecoration(hintText: tr('اكتب اقتراحك هنا'))),
          if (msg != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(msg!, key: const Key('wish_msg'))),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('إغلاق')),
          FilledButton(
            key: const Key('wish_send'),
            onPressed: busy ? null : () async {
              final t = c.text.trim();
              if (t.isEmpty) return;
              set(() { busy = true; msg = null; });
              try {
                final r = await Api.client.post(Uri.parse('https://dasatir.wardyat.net/api/wish'), headers: {'content-type': 'application/json'}, body: jsonEncode({'key': _wishKey, 'role': _wishRole(), 'text': t}));
                final ok = r.statusCode == 200 && (jsonDecode(r.body) as Map)['ok'] == true;
                if (ok) { c.clear(); }
                set(() { busy = false; msg = ok ? 'وصلتنا، شكراً لك 🌿' : 'تعذّر الإرسال'; });
                if (ok) { await Future<void>.delayed(const Duration(milliseconds: 1200)); if (ctx.mounted) Navigator.pop(ctx); }
              } catch (_) {
                set(() { busy = false; msg = 'تعذّر الإرسال'; });
              }
            },
            child: const Text('إرسال'),
          ),
        ],
      ),
    ),
  );
}

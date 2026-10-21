import 'package:flutter/material.dart';
import 'chat.dart';
import 'package:flutter/services.dart';
import '../api.dart';
import '../main.dart';
import 'account.dart';
import 'ext.dart';
import 'intro.dart';
import 'widgets.dart';

String _roleKey() => session.staffMode && session.isStaff ? 'staff' : (session.workerMode ? 'worker' : 'customer');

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
      tooltip: 'حسابي',
      padding: EdgeInsets.zero,
      onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => AccountScreen(extra: extra, onEditWorker: onEditWorker))),
      icon: Avatar(photo: w?['photo'], name: name, size: 34, craft: w?['craft']),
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
      tooltip: 'قائمة التطبيق',
      icon: Icon(Icons.more_vert, color: color),
      onSelected: (v) async {
        switch (v) {
          case 'tour':
            showTour(context, _roleKey());
          case 'help':
            Navigator.of(context).push(MaterialPageRoute(builder: (_) => ChatScreen(requestId: '', worker: false, peer: 'راسلنا', support: true, extra: supportExtra?.call() ?? const {})));
          case 'privacy':
            openExternal('${Api.base}/privacy');
          case 'terms':
            openExternal('${Api.base}/terms');
          case 'share':
            await Clipboard.setData(ClipboardData(text: Api.base));
            if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('نُسخ رابط معلم، أرسله لمن تحب')));
          case 'about':
            showAboutDialog(context: context, applicationName: 'معلم', applicationVersion: '1.1.0', applicationLegalese: 'دليل ثقة لصيانة المنزل في جدة');
        }
      },
      itemBuilder: (_) => const [
        PopupMenuItem(key: Key('menu_tour'), value: 'tour', child: ListTile(leading: Icon(Icons.slideshow_outlined), title: Text('كيف يعمل معلم'), dense: true)),
        PopupMenuItem(key: Key('menu_help'), value: 'help', child: ListTile(leading: Icon(Icons.support_agent_outlined), title: Text('راسلنا'), dense: true)),
        PopupMenuItem(key: Key('menu_share'), value: 'share', child: ListTile(leading: Icon(Icons.ios_share), title: Text('شارك التطبيق'), dense: true)),
        PopupMenuDivider(),
        PopupMenuItem(key: Key('open_privacy'), value: 'privacy', child: ListTile(leading: Icon(Icons.privacy_tip_outlined), title: Text('سياسة الخصوصية'), dense: true)),
        PopupMenuItem(key: Key('open_terms'), value: 'terms', child: ListTile(leading: Icon(Icons.gavel_outlined), title: Text('شروط الاستخدام'), dense: true)),
        PopupMenuItem(key: Key('menu_about'), value: 'about', child: ListTile(leading: Icon(Icons.info_outline), title: Text('عن معلم'), dense: true)),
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

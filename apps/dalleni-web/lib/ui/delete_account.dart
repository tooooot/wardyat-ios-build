// حذف الحساب نهائياً (يطلبه App Store و Google Play): حوار تأكيد ثم حذف من الخادم وخروج
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../main.dart' show session;
import '../api.dart';

class DeleteAccount {
  static Future<void> run(BuildContext context) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('حذف حسابك نهائياً؟'),
        content: const Text('تُمسح بياناتك ومحادثاتك وملفك ولا يمكن التراجع. تبقى سجلات الطلبات المالية مجهولة الهوية.'),
        actions: [
          TextButton(key: const Key('delete_cancel'), onPressed: () => Navigator.of(ctx).pop(false), child: const Text('أبقِه')),
          FilledButton(key: const Key('delete_confirm'), style: FilledButton.styleFrom(backgroundColor: const Color(0xFFC5392B)), onPressed: () => Navigator.of(ctx).pop(true), child: const Text('احذف')),
        ],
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
}

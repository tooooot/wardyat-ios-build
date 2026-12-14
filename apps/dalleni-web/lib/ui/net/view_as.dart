// معاينة حساب حقيقي للمالك: قراءة فقط ومسجَّلة. تُستعمل من بطاقة الشخص ومن صفحة التحكم به.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../../main.dart' show session;

Future<void> viewAsDialog(BuildContext context, String userId, String name) async {
  final ok = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text('معاينة $name'),
      content: const Text('ترى تطبيقه كما يراه، للقراءة فقط: لا يمكنك تنفيذ أي إجراء باسمه. تُسجَّل المعاينة في سجل التدقيق وتنتهي بعد 30 دقيقة.'),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
        FilledButton(key: const Key('viewas_yes'), onPressed: () => Navigator.pop(ctx, true), child: const Text('عاين')),
      ],
    ),
  );
  if (ok != true || !context.mounted) return;
  try {
    await session.viewAs(userId);
    if (context.mounted) Navigator.of(context).popUntil((r) => r.isFirst);
  } on ApiError catch (e) {
    if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
  }
}

Widget viewAsButton(BuildContext context, String? userId, String name) => userId == null || !session.isOwner
    ? const SizedBox.shrink()
    : Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: OutlinedButton.icon(key: const Key('ctl_viewas'), onPressed: () => viewAsDialog(context, userId, name), icon: const Icon(Icons.visibility_outlined, size: 18), label: const Text('عاين كما يراها')),
      );

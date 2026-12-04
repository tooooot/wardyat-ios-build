// عناصر شاشات الشبكة (المحل والمشرف والمؤسسة): مهمة واحدة بارزة بنقطة حمراء، وما سواها سطور خفيفة.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../../main.dart' show navy, sun;

const taskFill = Color(0xFFFFF4CC);
const muted = Color(0xFF454E66);
const guideRed = Color(0xFFE5332A);

class GuideDot extends StatelessWidget {
  const GuideDot({super.key});
  @override
  Widget build(BuildContext context) => const SizedBox(width: 13, height: 13, child: DecoratedBox(decoration: BoxDecoration(color: guideRed, shape: BoxShape.circle)));
}

/// المطلوب الآن: بطاقة كبيرة ملونة. واحدة فقط في الشاشة.
class TaskCard extends StatelessWidget {
  const TaskCard({super.key, required this.icon, required this.title, this.sub = '', required this.onTap});
  final IconData icon;
  final String title;
  final String sub;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Material(
          color: taskFill,
          borderRadius: BorderRadius.circular(18),
          child: InkWell(
            borderRadius: BorderRadius.circular(18),
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(children: [
                Icon(icon, size: 30, color: navy),
                const SizedBox(width: 12),
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                  if (sub.isNotEmpty) Text(sub, style: const TextStyle(fontSize: 15, color: muted)),
                ])),
                const GuideDot(),
              ]),
            ),
          ),
        ),
      );
}

class InfoRow extends StatelessWidget {
  const InfoRow({super.key, this.icon, this.leading, required this.title, this.sub = '', this.trailing, this.onTap});
  final IconData? icon;
  final Widget? leading;
  final String title;
  final String sub;
  final Widget? trailing;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => DecoratedBox(
        decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: Color(0xFFDFE3EC)))),
        child: ListTile(
          contentPadding: const EdgeInsets.symmetric(horizontal: 2),
          minVerticalPadding: 10,
          leading: leading ?? (icon == null ? null : Icon(icon, color: navy)),
          title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
          subtitle: sub.isEmpty ? null : Text(sub, style: const TextStyle(fontSize: 15, color: muted)),
          trailing: trailing,
          onTap: onTap,
        ),
      );
}

class Progress extends StatelessWidget {
  const Progress({super.key, required this.title, required this.done, required this.total, this.hint = ''});
  final String title;
  final int done;
  final int total;
  final String hint;
  @override
  Widget build(BuildContext context) => Card(
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(child: Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
              Text('$done من $total', style: const TextStyle(color: Color(0xFF12805C), fontWeight: FontWeight.w800)),
            ]),
            const SizedBox(height: 8),
            LinearProgressIndicator(value: total == 0 ? 0 : done / total, minHeight: 9, color: const Color(0xFF12805C), backgroundColor: const Color(0xFFE4E7EE), borderRadius: BorderRadius.circular(9)),
            if (hint.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(hint, style: const TextStyle(color: muted, fontSize: 15))),
          ]),
        ),
      );
}

/// زر الخطوة الرئيسي: نقطة حمراء بجانبه
class GuideButton extends StatelessWidget {
  const GuideButton(this.label, {super.key, required this.onPressed, this.color});
  final String label;
  final VoidCallback? onPressed;
  final Color? color;
  @override
  Widget build(BuildContext context) => FilledButton(
        style: FilledButton.styleFrom(backgroundColor: color ?? sun, foregroundColor: color == null ? navy : Colors.white),
        onPressed: onPressed,
        child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          if (onPressed != null) const Padding(padding: EdgeInsetsDirectional.only(end: 10), child: GuideDot()),
          Flexible(child: Text(label, textAlign: TextAlign.center)),
        ]),
      );
}

void toast(BuildContext context, String m) {
  if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(m)));
}

/// ينفّذ نداء ويعرض رسالة الخادم عند التعثر. يعيد null إن تعثر.
Future<Map<String, dynamic>?> call(BuildContext context, Future<Map<String, dynamic>> Function() f) async {
  try {
    return await f();
  } on ApiError catch (e) {
    if (context.mounted) toast(context, e.message);
    return null;
  }
}

List<Map<String, dynamic>> maps(Object? v) => ((v ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();

/// رقم الجوال باتجاهه الصحيح داخل نص عربي
String ltr(Object? v) => v == null || '$v'.isEmpty ? '' : '⁦+$v⁩';

/// بطاقة معلومة جاهزة بزر «تغيير» بدل سطر تحته خط
class PersonCard extends StatelessWidget {
  const PersonCard({super.key, this.icon, required this.title, this.sub = '', this.action, this.actionKey, this.onAction});
  final IconData? icon;
  final String title;
  final String sub;
  final String? action;
  final Key? actionKey;
  final VoidCallback? onAction;
  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.symmetric(vertical: 4),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: const Color(0xFFF4F6FA), borderRadius: BorderRadius.circular(16)),
        child: Row(children: [
          CircleAvatar(backgroundColor: navy, foregroundColor: Colors.white, child: icon != null ? Icon(icon, size: 20) : Text(title.isEmpty ? '؟' : title.substring(0, 1))),
          const SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
            if (sub.isNotEmpty) Text(sub, style: const TextStyle(color: muted)),
          ])),
          if (action != null) OutlinedButton(key: actionKey, style: OutlinedButton.styleFrom(minimumSize: const Size(72, 40), padding: const EdgeInsets.symmetric(horizontal: 12)), onPressed: onAction, child: Text(action!)),
        ]),
      );
}

/// عدد المحلات بصيغته العربية
String shopsAr(num n) => n == 0 ? 'لا محلات' : n == 1 ? 'محل واحد' : n == 2 ? 'محلان' : n >= 3 && n <= 10 ? '$n محلات' : '$n محلاً';

/// «ينتظرك …» بصيغتها العربية
String actionsAr(num n) => n == 1 ? 'إجراء واحد' : n == 2 ? 'إجراءان' : n >= 3 && n <= 10 ? '$n إجراءات' : '$n إجراءً';

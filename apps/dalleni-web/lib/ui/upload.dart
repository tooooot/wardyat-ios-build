// كل رفع صورة يُرى: «جارٍ رفع الصورة…» ثم «تم»، وإن فشل زر «أعد المحاولة».
import 'dart:convert';
import 'package:flutter/material.dart' hide Text;
import 'package:image_picker/image_picker.dart';
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'widgets.dart' show showBusyDialog;

Future<bool> uploadImage(BuildContext context, Future<void> Function() send) async {
  final close = showBusyDialog(context, 'جارٍ رفع الصورة…');
  final m = ScaffoldMessenger.of(context);
  String? err;
  try {
    await send();
  } on ApiError catch (e) {
    err = e.message;
  } catch (_) {
    err = 'تعذّر رفع الصورة. تأكد من الإنترنت.';
  }
  close();
  m.clearSnackBars();
  if (err == null) {
    m.showSnackBar(const SnackBar(content: Text('رُفعت الصورة ✓')));
    return true;
  }
  m.showSnackBar(SnackBar(content: Text(err), persist: false, action: SnackBarAction(label: tr('أعد المحاولة'), onPressed: () { if (context.mounted) uploadImage(context, send); })));
  return false;
}

/// اختيار صورة ثم رفعها
Future<bool> pickAndUpload(BuildContext context, String path, {int width = 480, Future<void> Function()? after}) async {
  XFile? x;
  try {
    x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: width.toDouble(), imageQuality: 72);
  } catch (_) {
    if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('تعذّر اختيار الصورة')));
  }
  if (x == null || !context.mounted) return false;
  final bytes = await x.readAsBytes();
  if (!context.mounted) return false;
  return uploadImage(context, () async {
    await Api.post(path, {'image': 'data:image/jpeg;base64,${base64Encode(bytes)}'});
    if (after != null) await after();
  });
}

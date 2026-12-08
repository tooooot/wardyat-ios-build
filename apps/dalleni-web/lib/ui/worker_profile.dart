import 'dart:convert';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:image_picker/image_picker.dart';
import 'upload.dart';
import '../api.dart';
import '../main.dart';
import 'widgets.dart';
import 'menus.dart';
import 'worker_home.dart' show workerProfileButton;

/// نواقص ملف الفني (أربعة بنود؛ السيارة اختيارية فلا تُحسب)
List<String> profileTodo(Map<String, dynamic> w, List<String> gallery) => [
      if (w['photo'] == null) 'أضف صورتك: اضغط دائرتك في «حسابي»',
      if (w['idStatus'] != 'approved') 'وثّق هويتك (من «حسابي»)',
      if (w['needsSponsor'] == true) 'أكمل بيانات المحل (من «بياناتي»)',
      if (gallery.isEmpty) 'أضف صورة واحدة على الأقل لمعرض أعمالك',
    ];

/// «ملفي» للفني: سيارتي (تعتمدها الإدارة قبل شارة الكشف المجاني) • نطاق عملي • معرض أعمالي • تعديل بياناتي.
class WorkerProfileTab extends StatefulWidget {
  final VoidCallback onEdit;
  const WorkerProfileTab({super.key, required this.onEdit});

  @override
  State<WorkerProfileTab> createState() => _WorkerProfileTabState();
}

class _WorkerProfileTabState extends State<WorkerProfileTab> {
  bool _busy = false;

  Map<String, dynamic> get _w => session.worker ?? {};

  void _snack(String t) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));

  Future<void> _call(String path, Map<String, dynamic> body) async {
    setState(() => _busy = true);
    if (body['image'] != null) {
      await uploadImage(context, () async { await Api.post(path, body); await session.refresh(); });
    } else {
      try {
        await Api.post(path, body);
        await session.refresh();
      } on ApiError catch (e) {
        if (mounted) _snack(e.message);
      }
    }
    if (mounted) setState(() => _busy = false);
  }

  Future<String?> _pickImage(int w) async {
    try {
      final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: w.toDouble(), imageQuality: 75);
      if (x == null) return null;
      return 'data:image/jpeg;base64,${base64Encode(await x.readAsBytes())}';
    } catch (_) {
      _snack('تعذّر اختيار الصورة');
      return null;
    }
  }

  Future<void> _vehicle() async {
    final v = _w['vehicle'] as Map?;
    final t = TextEditingController(text: v?['type']?.toString() ?? '');
    final c = TextEditingController(text: v?['color']?.toString() ?? '');
    final p = TextEditingController(text: v?['plate']?.toString() ?? '');
    String? img;
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, set) => Padding(
          padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.of(ctx).viewInsets.bottom),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const Center(child: Text('سيارتي', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800))),
            TextField(key: const Key('car_type'), controller: t, decoration: InputDecoration(labelText: tr('النوع (مثل: هيلوكس)'))),
            TextField(key: const Key('car_color'), controller: c, decoration: InputDecoration(labelText: tr('اللون'))),
            TextField(key: const Key('car_plate'), controller: p, decoration: InputDecoration(labelText: tr('آخر أرقام اللوحة'))),
            const SizedBox(height: 10),
            Center(child: ActionIcon(key: const Key('car_photo'), icon: img != null ? Icons.check : Icons.add_a_photo_outlined, label: img != null ? 'أُضيفت الصورة' : (v?['hasImage'] == true ? 'غيّر الصورة' : 'صورة السيارة'), tone: img != null ? ActionTone.ok : ActionTone.go, onTap: () async { final i = await _pickImage(1000); if (i != null) set(() => img = i); })),
            const SizedBox(height: 12),
            FilledButton(key: const Key('car_send'), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)), onPressed: () => Navigator.pop(ctx, true), child: const Text('أرسل للاعتماد')),
          ]),
        ),
      ),
    );
    if (ok != true) return;
    await _call('/api/worker/vehicle', {'type': t.text.trim(), 'color': c.text.trim(), 'plate': p.text.trim(), if (img != null) 'image': img});
  }

  Future<void> _addGallery() async {
    final i = await _pickImage(1200);
    if (i != null) await _call('/api/worker/gallery', {'image': i});
  }

  /// اكتمال الملف: أربعة بنود تؤثر على ظهور الفني وثقة العملاء (السيارة اختيارية فلا تُحسب)
  Widget _completeness(Map<String, dynamic> w, List<String> gallery) {
    final todo = profileTodo(w, gallery);
    final done = 4 - todo.length;
    final cs = Theme.of(context).colorScheme;
    return Card(
      key: const Key('profile_progress'),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(todo.isEmpty ? 'ملفك مكتمل ✓' : 'اكتمال ملفك: $done من 4', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
          ]),
          const SizedBox(height: 8),
          ClipRRect(borderRadius: BorderRadius.circular(6), child: LinearProgressIndicator(value: done / 4, minHeight: 8, color: todo.isEmpty ? const Color(0xFF1E8E3E) : cs.primary)),
          for (final t in todo) Padding(padding: const EdgeInsets.only(top: 6), child: Text('• $t', style: const TextStyle(fontSize: 13, color: Colors.black87))),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final w = _w;
    final v = w['vehicle'] as Map?;
    final gallery = ((w['gallery'] ?? []) as List).cast<String>();
    final radius = ((w['radiusKm'] ?? 12) as num).toDouble();
    final st = v?['status'];
    final (String stText, Color stColor) = v == null ? ('اختيارية · لم تضف سيارة', Color(0xFF454E66)) : st == 'verified' ? ('معتمدة · شارة الكشف المجاني فعّالة', const Color(0xFF1E8E3E)) : st == 'rejected' ? ('مرفوضة: ${v['note'] ?? ''}', const Color(0xFFC5392B)) : ('بانتظار اعتماد الإدارة', const Color(0xFFB26A00));
    return Scaffold(
      appBar: AppBar(title: const Text('ملفي'), leading: workerProfileButton(context), actions: const [AppMenuButton()]),
      body: ListView(padding: const EdgeInsets.all(14), children: [
        _completeness(w, gallery),
        const SizedBox(height: 10),
        Card(child: ListTile(key: const Key('my_reviews'), leading: const Icon(Icons.star_rate_rounded, color: Color(0xFFF9A825)), title: const Text('تقييماتي وردودي'), subtitle: Text(((w['ratingCount'] ?? 0) as num) > 0 ? '${(w['rating'] as num).toStringAsFixed(1)} من ${w['ratingCount']} تقييم · كيف يراك العميل' : 'هكذا يرى العميل ملفك'), trailing: const Icon(Icons.chevron_left), onTap: () => openWorkerProfile(context, w, own: true))),
        const SizedBox(height: 10),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                const Text('🚗', style: TextStyle(fontSize: 28)),
                const SizedBox(width: 10),
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(v == null ? 'سيارتي (اختياري)' : '${v['type']}${(v['color'] ?? '').toString().isEmpty ? '' : ' · ${v['color']}'}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                  Text(stText, key: const Key('car_status'), style: TextStyle(fontSize: 13, color: stColor, fontWeight: FontWeight.w700)),
                ])),
              ]),
              const Padding(padding: EdgeInsets.only(top: 6), child: Text('بعد الاعتماد تُمنح شارة «كشف مجاني بسيارتي» وتظهر لك في العروض.', style: TextStyle(fontSize: 13, color: Color(0xFF454E66)))),
              const SizedBox(height: 8),
              OutlinedButton.icon(key: const Key('car_edit'), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(44)), onPressed: _busy ? null : _vehicle, icon: Icon(v == null ? Icons.add : Icons.edit_outlined, size: 18), label: Text(v == null ? 'أضف سيارتك' : 'عدّل سيارتك')),
            ]),
          ),
        ),
        const SizedBox(height: 10),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('نطاق عملي', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
              Slider(key: const Key('radius'), min: 5, max: 25, divisions: 20, value: radius.clamp(5, 25), label: '${radius.round()} كم', onChanged: (x) => setState(() => w['radiusKm'] = x.round()), onChangeEnd: (x) => _call('/api/worker/settings', {'radiusKm': x.round()})),
              Text('تصلك الطلبات ضمن ${radius.round()} كم من موقعك.', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
            ]),
          ),
        ),
        const SizedBox(height: 10),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Text('معرض أعمالي (${gallery.length}/6)', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
              ]),
              const SizedBox(height: 8),
              OutlinedButton.icon(key: const Key('gallery_add'), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(44)), onPressed: _busy || gallery.length >= 6 ? null : _addGallery, icon: const Icon(Icons.add_a_photo_outlined, size: 18), label: const Text('أضف صورة')),
              const SizedBox(height: 8),
              if (gallery.isEmpty) const Text('أضف صور أعمالك السابقة لتظهر في صفحتك العامة.', style: TextStyle(fontSize: 13, color: Color(0xFF454E66)))
              else Wrap(spacing: 8, runSpacing: 8, children: [
                for (final g in gallery)
                  Stack(clipBehavior: Clip.none, children: [
                    ClipRRect(borderRadius: BorderRadius.circular(10), child: Image.network(g, width: 96, height: 96, fit: BoxFit.cover, errorBuilder: (_, __, ___) => Container(width: 96, height: 96, color: Colors.black12))),
                    Positioned(top: -6, left: -6, child: GestureDetector(onTap: _busy ? null : () => _call('/api/worker/gallery', {'remove': g}), child: const CircleAvatar(radius: 12, backgroundColor: Color(0xFFC5392B), child: Icon(Icons.close, size: 14, color: Colors.white)))),
                  ]),
              ]),
            ]),
          ),
        ),
        const SizedBox(height: 14),
        Center(child: ActionIcon(key: const Key('edit_profile_btn'), icon: Icons.badge_outlined, label: 'بياناتي (الاسم والحرفة والكفيل)', big: true, onTap: widget.onEdit)),
      ]),
    );
  }
}

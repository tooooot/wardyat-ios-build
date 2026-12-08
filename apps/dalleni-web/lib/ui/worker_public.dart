import 'dart:convert';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:image_picker/image_picker.dart';
import 'upload.dart';
import '../api.dart';
import 'widgets.dart';

/// ملف الفني الكامل: شارات الثقة، معرض الأعمال، توزيع التقييمات، وكل تعليق مع رد الفني.
/// للعميل (من العرض أو الخريطة أو الطلب) وللفني نفسه (own) ليردّ على التقييمات.
class WorkerProfileScreen extends StatefulWidget {
  final String workerId;
  final Map<String, dynamic>? seed;
  final bool own;
  const WorkerProfileScreen({super.key, required this.workerId, this.seed, this.own = false});

  @override
  State<WorkerProfileScreen> createState() => _WorkerProfileScreenState();
}

class _WorkerProfileScreenState extends State<WorkerProfileScreen> {
  Map<String, dynamic>? _p;
  String? _err;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final j = await Api.get('/api/workers/${widget.workerId}/profile');
      if (mounted) setState(() => _p = j);
    } on ApiError catch (e) {
      if (mounted) setState(() => _err = e.message);
    }
  }

  Future<void> _reply(Map<String, dynamic> r) async {
    final c = TextEditingController(text: (r['reply']?['text'] ?? '').toString());
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('ردّك على التقييم'),
        content: TextField(key: const Key('reply_text'), controller: c, maxLines: 3, maxLength: 300, decoration: InputDecoration(hintText: tr('اشكر العميل أو وضّح بهدوء'))),
        actions: dlgActions(ctx, yesKey: const Key('reply_send'), yes: 'أرسل', yesIcon: Icons.send),
      ),
    );
    if (ok != true || c.text.trim().isEmpty) return;
    try {
      await Api.post('/api/worker/reviews/${r['id']}/reply', {'text': c.text.trim()});
      await _load();
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  Future<void> _addPhoto() async {
    try {
      final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1200, imageQuality: 75);
      if (x == null) return;
      final bytes = await x.readAsBytes();
      if (!mounted) return;
      await uploadImage(context, () async { await Api.post('/api/worker/gallery', {'image': 'data:image/jpeg;base64,${base64Encode(bytes)}'}); await _load(); });
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('تعذّر اختيار الصورة')));
    }
  }

  String _date(num ms) {
    final d = DateTime.fromMillisecondsSinceEpoch(ms.toInt());
    return '${d.year}/${d.month}/${d.day}';
  }

  Widget _stars(num v, {double size = 16}) => Row(mainAxisSize: MainAxisSize.min, children: [for (var i = 1; i <= 5; i++) Icon(i <= v.round() ? Icons.star : Icons.star_border, size: size, color: const Color(0xFFF9A825))]);

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final p = _p ?? widget.seed;
    return Scaffold(
      bottomNavigationBar: roleNavBar(context, customerIndex: 1, workerIndex: 3),
      appBar: AppBar(title: Text(widget.own ? 'تقييماتي' : 'ملف الفني'), centerTitle: true),
      body: p == null
          ? Center(child: _err != null ? Text(_err!) : const CircularProgressIndicator())
          : ListView(key: const Key('worker_profile'), padding: const EdgeInsets.all(16), children: _content(p, cs)),
    );
  }

  List<Widget> _content(Map<String, dynamic> p, ColorScheme cs) {
    final reviews = ((p['reviews'] ?? []) as List).cast<Map<String, dynamic>>();
    final gallery = ((p['gallery'] ?? []) as List).cast<String>();
    final dist = ((p['dist'] ?? [0, 0, 0, 0, 0]) as List).cast<num>();
    final maxD = dist.fold<num>(1, (a, b) => b > a ? b : a);
    final rc = (p['ratingCount'] ?? 0) as int;
    final since = p['since'] as num?;
    return [
      Row(children: [
        Avatar(photo: p['photo'], name: (p['name'] ?? '').toString(), size: 76, craft: p['craft']),
        const SizedBox(width: 14),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text((p['name'] ?? '').toString(), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
          Text((p['craftName'] ?? craftName(p['craft'] ?? '')).toString(), style: TextStyle(color: cs.onSurfaceVariant)),
          if (p['shopName'] != null) Text('مرشَّح من ${p['shopName']}', style: const TextStyle(fontSize: 13)),
        ])),
      ]),
      const SizedBox(height: 12),
      Wrap(spacing: 8, runSpacing: 6, children: [
        if (p['verified'] == true) Chip(avatar: Icon(Icons.verified, size: 18, color: cs.primary), label: const Text('هوية موثّقة')),
        if (p['freeInspection'] == true) const Chip(avatar: Icon(Icons.directions_car_outlined, size: 18), label: Text('كشف مجاني بسيارته')),
        if (since != null) Chip(label: Text('منذ ${_date(since)}')),
      ]),
      const SizedBox(height: 12),
      Row(children: [
        _stat(rc > 0 ? (p['rating'] as num).toStringAsFixed(1) : '—', rc > 0 ? '$rc تقييم' : 'بلا تقييم بعد'),
        _stat('${p['jobs'] ?? 0}', 'عمل منجز'),
      ]),
      if (rc > 0) ...[
        const SizedBox(height: 14),
        for (var i = 0; i < 5; i++) Padding(padding: const EdgeInsets.symmetric(vertical: 2), child: Row(children: [
          SizedBox(width: 30, child: Text('${5 - i} ★', style: const TextStyle(fontSize: 13))),
          Expanded(child: ClipRRect(borderRadius: BorderRadius.circular(4), child: LinearProgressIndicator(value: dist[i] / maxD, minHeight: 8, backgroundColor: Colors.black12, color: const Color(0xFFF9A825)))),
          SizedBox(width: 28, child: Text('${dist[i]}', textAlign: TextAlign.end, style: const TextStyle(fontSize: 13))),
        ])),
      ],
      const SizedBox(height: 18),
      const Text('معرض الأعمال', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
      const SizedBox(height: 8),
      if (gallery.isEmpty) ...[
        Text(widget.own ? 'العملاء يثقون بمن يرون أعماله. أضف صورة واحدة على الأقل.' : 'لم يضف صور أعمال بعد', style: TextStyle(color: cs.onSurfaceVariant)),
        if (widget.own) Padding(padding: const EdgeInsets.only(top: 8), child: FilledButton.icon(key: const Key('gallery_add'), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)), onPressed: _addPhoto, icon: const Icon(Icons.add_a_photo_outlined), label: const Text('أضف أول صورة', style: TextStyle(fontWeight: FontWeight.w800)))),
      ] else SizedBox(height: 120, child: ListView(scrollDirection: Axis.horizontal, children: [
        for (final g in gallery) Padding(padding: const EdgeInsetsDirectional.only(end: 8), child: GestureDetector(
          onTap: () => showDialog<void>(context: context, builder: (_) => Dialog(child: InteractiveViewer(child: Image.network('${Api.base}$g')))),
          child: ClipRRect(borderRadius: BorderRadius.circular(12), child: Image.network('${Api.base}$g', width: 120, height: 120, fit: BoxFit.cover)),
        )),
        if (widget.own && gallery.length < 6) Padding(padding: const EdgeInsetsDirectional.only(end: 8), child: OutlinedButton(key: const Key('gallery_add'), style: OutlinedButton.styleFrom(fixedSize: const Size(120, 120)), onPressed: _addPhoto, child: const Column(mainAxisSize: MainAxisSize.min, children: [Icon(Icons.add_a_photo_outlined), SizedBox(height: 4), Text('أضف')]))),
      ])),
      const SizedBox(height: 18),
      Text('آراء العملاء (${reviews.length})', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
      const SizedBox(height: 6),
      if (reviews.isEmpty) Text('لا آراء بعد', style: TextStyle(color: cs.onSurfaceVariant)),
      for (final r in reviews) Card(
        key: Key('review_${r['id']}'),
        margin: const EdgeInsets.symmetric(vertical: 5),
        child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [Text((r['customer'] ?? 'عميل').toString(), style: const TextStyle(fontWeight: FontWeight.w800)), const SizedBox(width: 8), _stars(r['rating'] as num), const Spacer(), Text(_date(r['at'] as num), style: const TextStyle(fontSize: 13, color: Color(0xFF454E66)))]),
          if (((r['services'] ?? []) as List).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 2), child: Text('${r['craft']} · ${(r['services'] as List).join('، ')}', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66)))),
          if ((r['comment'] ?? '').toString().isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(r['comment'].toString(), style: const TextStyle(height: 1.5))),
          if (r['reply'] != null) Container(
            margin: const EdgeInsets.only(top: 8), padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(color: cs.primaryContainer.withValues(alpha: .5), borderRadius: BorderRadius.circular(10)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Text('ردّ الفني', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800)), Text(r['reply']['text'].toString(), style: const TextStyle(height: 1.5))]),
          ),
          if (widget.own) Align(alignment: AlignmentDirectional.centerEnd, child: OutlinedButton(key: Key('reply_btn_${r['id']}'), onPressed: () => _reply(r), child: Text(r['reply'] == null ? 'رد على العميل' : 'تعديل ردّي'))),
        ])),
      ),
    ];
  }

  Widget _stat(String big, String small) => Expanded(child: Card(child: Padding(padding: const EdgeInsets.symmetric(vertical: 12), child: Column(children: [Text(big, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w900)), Text(small, style: const TextStyle(fontSize: 13, color: Color(0xFF454E66)))]))));
}

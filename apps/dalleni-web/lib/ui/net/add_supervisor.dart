// تعيين مشرف منطقة: الاسم والجوال، ثم حيّه من قائمة (إلزامي)، ثم دعوة بالواتساب يرسلها المدير بيده.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../../main.dart' show navy;
import '../../native.dart';
import '../ext.dart';
import '../send_invite.dart';
import 'common.dart';
import '../staff_home.dart' show staffNavBar;

class AddSupervisorScreen extends StatefulWidget {
  const AddSupervisorScreen({super.key, this.district});
  /// الحي معروف حين تُفتح من صفحته
  final Map<String, dynamic>? district;
  @override
  State<AddSupervisorScreen> createState() => _AddSupervisorState();
}

class _AddSupervisorState extends State<AddSupervisorScreen> {
  final name = TextEditingController(), phone = TextEditingController();
  late Map<String, dynamic>? district = widget.district;
  bool busy = false;
  /// الحي مقترح تلقائياً (الأكبر بلا مشرف)، فلا يحتاج المدير إلى فتح القائمة
  bool suggested = false;

  @override
  void initState() {
    super.initState();
    if (district == null) _suggest();
  }

  Future<void> _suggest() async {
    try {
      final j = await Api.get('/api/admin/areas');
      final b = j['best'];
      if (b is Map && mounted && district == null) setState(() { district = Map<String, dynamic>.from(b); suggested = true; });
    } catch (_) {}
  }

  bool get ready => name.text.trim().isNotEmpty && phone.text.trim().length >= 9 && district != null && !busy;

  Future<void> _contact() async {
    final c = await Native.pickContactFn();
    if (!mounted) return;
    if (c == null) return toast(context, 'لم تُضف جهة اتصال${Native.pickNote.isEmpty ? '' : ' (${Native.pickNote})'}. اكتب الاسم والرقم');
    setState(() {
      name.text = c['name'] ?? '';
      phone.text = c['phone'] ?? '';
    });
  }

  Future<void> _pick() async {
    final d = await showModalBottomSheet<Map<String, dynamic>>(context: context, isScrollControlled: true, useSafeArea: true, shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(18))), clipBehavior: Clip.antiAlias, builder: (_) => const DistrictPicker());   // ورقة فوق الشاشة لا شاشة جديدة
    if (d != null && mounted) setState(() { district = d; suggested = false; });
  }

  Future<void> _send() async {
    setState(() => busy = true);
    final j = await call(context, () => Api.post('/api/admin/invites', {'type': 'supervisor', 'district': district!['id'], 'items': [{'name': name.text.trim(), 'phone': phone.text.trim()}]}));
    if (!mounted) return;
    setState(() => busy = false);
    if (j == null) return;
    final added = maps(j['added']);
    if (added.isEmpty) return toast(context, '${maps(j['failed']).firstOrNull?['error'] ?? 'تعذّرت الإضافة'}');
    final inv = added.first;
    await sendInvite(context, '${inv['wa']}');
    if (!mounted) return;
    final did = await confirmDidSend(context, name.text.trim());
    if (!mounted) return;
    if (did) await call(context, () => Api.post('/api/admin/invites/${inv['id']}/sent', {}));
    if (mounted) {
      toast(context, did ? 'أُرسلت الدعوة إلى ${name.text.trim()}. تابعه من بطاقته في «الأشخاص».' : 'أُضيف ${name.text.trim()} ولم يُسجَّل إرسال. أرسلها من بطاقته حين تريد.');
      Navigator.of(context).pop(true);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('تعيين مشرف')),
        bottomNavigationBar: staffNavBar(context),
        body: ListView(padding: const EdgeInsets.all(16), children: [
          const Text('من المشرف؟', style: TextStyle(fontSize: 23, fontWeight: FontWeight.w800)),
          const SizedBox(height: 10),
          OutlinedButton.icon(key: const Key('sup_contact'), onPressed: _contact, icon: const Icon(Icons.contacts_outlined), label: const Text('من جهات الاتصال')),
          const SizedBox(height: 10),
          TextField(key: const Key('sup_name'), controller: name, onChanged: (_) => setState(() {}), decoration: InputDecoration(labelText: tr('اسمه'))),
          const SizedBox(height: 10),
          TextField(key: const Key('sup_phone'), controller: phone, onChanged: (_) => setState(() {}), keyboardType: TextInputType.phone, decoration: InputDecoration(labelText: tr('جواله'), hintText: '05xxxxxxxx')),
          const SizedBox(height: 12),
          PersonCard(
            key: const Key('sup_district_card'),
            icon: Icons.location_on,
            title: 'الحي',
            sub: district == null ? 'لم يُختر' : '${suggested ? 'مقترح: ' : ''}${district!['name']} · ${shopsAr(district!['reachable'] as num)} بجوال',
            action: district == null ? 'اختر' : 'تغيير',
            actionKey: const Key('sup_pick'),
            onAction: _pick,
          ),
          const SizedBox(height: 14),
          FilledButton.icon(
            key: const Key('sup_send'),
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54), backgroundColor: const Color(0xFF12805C), foregroundColor: Colors.white),
            onPressed: ready ? _send : null,
            icon: const Icon(Icons.send),
            label: const Text('أرسل الدعوة بالواتساب'),
          ),
        ]),
      );
}

/// قائمة الأحياء ببحث: التي بلا مشرف أولاً، والأكثر محلات في الأعلى (ترتيب الخادم)
class DistrictPicker extends StatefulWidget {
  const DistrictPicker({super.key});
  @override
  State<DistrictPicker> createState() => _DistrictPickerState();
}

class _DistrictPickerState extends State<DistrictPicker> {
  List<Map<String, dynamic>>? items;
  String? err;
  String q = '';
  bool all = false;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/areas');
      if (mounted) setState(() { items = maps(j['items']); err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final list = (items ?? []).where((r) => (all || r['supervisor'] == null) && '${r['name']}'.contains(q.trim())).toList();
    return Scaffold(
      appBar: AppBar(title: const Text('اختر الحي')),
      body: items == null
          ? Center(child: err == null ? const CircularProgressIndicator() : Column(mainAxisSize: MainAxisSize.min, children: [Text(err!), TextButton(onPressed: load, child: const Text('أعد المحاولة'))]))
          : ListView(padding: const EdgeInsets.all(14), children: [
              TextField(key: const Key('district_search'), onChanged: (v) => setState(() => q = v), decoration: InputDecoration(prefixIcon: Icon(Icons.search), labelText: tr('ابحث عن حي'))),
              const SizedBox(height: 8),
              Wrap(spacing: 8, children: [
                ChoiceChip(label: const Text('بلا مشرف'), selected: !all, onSelected: (_) => setState(() => all = false)),
                ChoiceChip(key: const Key('district_all'), label: const Text('الكل'), selected: all, onSelected: (_) => setState(() => all = true)),
              ]),
              if (list.isEmpty) const Padding(padding: EdgeInsets.all(30), child: Center(child: Text('لا أحياء بهذا البحث'))),
              for (final r in list)
                InfoRow(
                  key: Key('district_${r['id']}'),
                  icon: r['supervisor'] != null ? Icons.check_circle : Icons.location_on_outlined,
                  title: '${r['name']}',
                  sub: r['supervisor'] != null
                      ? 'المشرف: ${r['supervisor']}'
                      : [if ((r['invited'] as num? ?? 0) > 0) 'دعوة تنتظر القبول', '${shopsAr(r['reachable'] as num)} بجوال'].join(' · '),
                  trailing: const Icon(Icons.chevron_left, color: navy),
                  onTap: () => Navigator.pop(context, r),
                ),
            ]),
    );
  }
}

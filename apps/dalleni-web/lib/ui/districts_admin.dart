import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'ext.dart';
import 'package:url_launcher/url_launcher.dart';
import 'hub.dart';

/// خطة الأحياء: في كل حي محل مسؤول واحد لكل حرفة. الموظف يسند المحلات المعتمدة (الشركاء) إلى خانات الأحياء.
class DistrictsAdminScreen extends StatefulWidget {
  const DistrictsAdminScreen({super.key});

  @override
  State<DistrictsAdminScreen> createState() => _DistrictsAdminScreenState();
}

class _DistrictsAdminScreenState extends State<DistrictsAdminScreen> {
  Map<String, dynamic>? ov;
  List<Map<String, dynamic>> shops = [];
  String? err;
  bool busy = false;

  @override
  void initState() {
    super.initState();
    final ca = Api.peek('/api/admin/districts'), cb = Api.peek('/api/admin/shops');
    if (ca != null && cb != null) { ov = ca; shops = (cb['items'] as List).cast<Map<String, dynamic>>(); }
    load();
  }

  Future<void> load() async {
    try {
      final a = await Api.get('/api/admin/districts');
      final b = await Api.get('/api/admin/shops');
      if (!mounted) return;
      setState(() { ov = a; shops = (b['items'] as List).cast<Map<String, dynamic>>(); err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _assign(String district, String craft, String? shopId) async {
    setState(() => busy = true);
    try {
      final j = await Api.post('/api/admin/districts/$district/assign', {'craft': craft, 'shopId': shopId});
      if (mounted) setState(() => ov = j);
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _discover() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('اكتشاف المحلات الناقصة'),
        content: const Text('يبحث في خرائط Google عن محلات الحرف الناقصة في الأحياء (حتى 40 بحثاً، ضمن السقف الشهري المحدد). لا يراسل أحداً.'),
        actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(key: const Key('discover_go'), style: FilledButton.styleFrom(minimumSize: const Size(90, 44)), onPressed: () => Navigator.pop(ctx, true), child: const Text('ابدأ'))],
      ),
    );
    if (ok != true) return;
    setState(() => busy = true);
    try {
      final j = await Api.post('/api/admin/districts/discover', {'max': 40});
      await load();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('أُجري ${j['calls']} بحثاً، أُضيف ${j['added']} محلاً (${j['withPhone']} بجوال). الاستهلاك ${j['usage']} من ${j['cap']} هذا الشهر.')));
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _wa(String url) async {
    try {
      await openExternal(url);
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('تعذّر فتح واتساب. تأكد أنه مثبّت على جوالك.')));
    }
  }

  Future<void> _appoint(Map<String, dynamic> d, Map<String, dynamic> craft, String shopId) async {
    setState(() => busy = true);
    try {
      final j = await Api.post('/api/admin/districts/${d['id']}/appoint', {'shopId': shopId});
      if (mounted) setState(() => ov = j['overview'] as Map<String, dynamic>);
      if (j['app'] != null) await _wa(j['app'].toString());       // يُرسل له كتاب التعيين ولوحته مباشرة
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _pick(Map<String, dynamic> d, Map<String, dynamic> craft, Map<String, dynamic>? cur) async {
    List<Map<String, dynamic>> cands = [];
    try {
      final j = await Api.get('/api/admin/districts/${d['id']}/candidates?craft=${craft['id']}');
      cands = (j['items'] as List).cast<Map<String, dynamic>>();
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
      return;
    }
    if (!mounted) return;
    final choice = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => SafeArea(
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.of(ctx).size.height * .8),
          child: ListView(shrinkWrap: true, padding: const EdgeInsets.all(12), children: [
            Text('${d['name']} · ${craft['name']}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
            const Text('الأقرب إلى مركز الحي. أرسل دعوة باسم المحل، ثم عيّنه حين يوافق.', style: TextStyle(fontSize: 12, color: Colors.black54)),
            const SizedBox(height: 4),
            if (cands.isEmpty) const Padding(padding: EdgeInsets.all(12), child: Text('لا محلات لهذه الحرفة قرب الحي. شغّل «اكتشاف المحلات الناقصة».', style: TextStyle(color: Colors.black54))),
            for (final c in cands)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(10),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${c['name']}', style: const TextStyle(fontWeight: FontWeight.w800)),
                    Text('${c['km']} كم${c['partner'] == true ? ' · معتمد' : ''}', style: const TextStyle(fontSize: 12, color: Colors.black54)),
                    if (c['mapUrl'] != null) TextButton.icon(key: Key('cand_map_${c['id']}'), style: TextButton.styleFrom(padding: EdgeInsets.zero, minimumSize: const Size(0, 32)), onPressed: () => launchUrl(Uri.parse(c['mapUrl'].toString()), mode: LaunchMode.externalApplication), icon: const Icon(Icons.place_outlined, size: 18), label: const Text('تحقق من الموقع على الخريطة')),
                    const SizedBox(height: 6),
                    Wrap(spacing: 8, children: [
                      OutlinedButton(key: Key('cand_invite_${c['id']}'), onPressed: () => _wa(((c['invite'] as Map)['app']).toString()), child: const Text('أرسل الدعوة')),
                      FilledButton(key: Key('cand_appoint_${c['id']}'), style: FilledButton.styleFrom(minimumSize: const Size(90, 40)), onPressed: () => Navigator.pop(ctx, c['id'].toString()), child: const Text('عيّنه مسؤولاً')),
                    ]),
                  ]),
                ),
              ),
            if (cur != null) ListTile(key: const Key('pick_clear'), leading: const Icon(Icons.link_off, color: Colors.redAccent), title: const Text('إزالة المسؤول الحالي'), onTap: () => Navigator.pop(ctx, '')),
          ]),
        ),
      ),
    );
    if (choice == null) return;
    if (choice.isEmpty) {
      await _assign(d['id'].toString(), craft['id'].toString(), null);
    } else {
      await _appoint(d, craft, choice);
    }
  }

  @override
  Widget build(BuildContext context) {
    final o = ov;
    return Scaffold(
      appBar: hubBar(context, AppBar(title: const Text('الأحياء والمحلات المسؤولة'), actions: [IconButton(key: const Key('discover'), tooltip: tr('اكتشاف المحلات الناقصة'), onPressed: busy ? null : _discover, icon: const Icon(Icons.travel_explore)), IconButton(onPressed: load, icon: const Icon(Icons.refresh))])),
      body: o == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(padding: const EdgeInsets.all(12), children: [
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('${o['filledSlots']} من ${o['totalSlots']} خانة لها محل مسؤول', key: const Key('districts_summary'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
                      const SizedBox(height: 6),
                      LinearProgressIndicator(value: (o['totalSlots'] as num) == 0 ? 0 : (o['filledSlots'] as num) / (o['totalSlots'] as num), minHeight: 8),
                      const SizedBox(height: 6),
                      const Text('في كل حي محل مسؤول لكل حرفة، يُراسَل أولاً بطلبات حيّه. مراكز الأحياء تقريبية وتُعدَّل.', style: TextStyle(fontSize: 12, color: Colors.black54)),
                    ]),
                  ),
                ),
                for (final d in (o['districts'] as List).cast<Map<String, dynamic>>())
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Row(children: [
                          Text(d['name'].toString(), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                          const Spacer(),
                          Text('${d['filled']}/${d['total']}', style: TextStyle(fontWeight: FontWeight.w800, color: d['filled'] == d['total'] ? const Color(0xFF1E8E3E) : Colors.black54)),
                        ]),
                        const SizedBox(height: 6),
                        Wrap(spacing: 6, runSpacing: 4, children: [
                          for (final c in (o['crafts'] as List).cast<Map<String, dynamic>>())
                            ActionChip(
                              key: Key('slot_${d['id']}_${c['id']}'),
                              avatar: Icon((d['slots'] as Map)[c['id']] != null ? Icons.check_circle : Icons.add_circle_outline, size: 18, color: (d['slots'] as Map)[c['id']] != null ? const Color(0xFF1E8E3E) : Colors.black45),
                              label: Text((d['slots'] as Map)[c['id']] != null ? '${c['name']}: ${(d['slots'] as Map)[c['id']]['shop']}' : c['name'].toString(), style: const TextStyle(fontSize: 12)),
                              onPressed: busy ? null : () => _pick(d, c, ((d['slots'] as Map)[c['id']] as Map?)?.cast<String, dynamic>()),
                            ),
                        ]),
                      ]),
                    ),
                  ),
              ]),
            ),
    );
  }
}

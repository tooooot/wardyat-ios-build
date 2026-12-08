import 'send_invite.dart';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'ext.dart';
import 'package:url_launcher/url_launcher.dart';
import 'hub.dart';
import 'net/add_supervisor.dart';

/// غرفة التوسع: الطلبات التي لا مشرف لها مجمّعة بحي × حرفة، وتحت كل مجموعة أفضل المحلات مرتبة بدرجة الملاءمة.
/// الإدارة ترسل الدعوة بنفسها على واتساب (الرسالة جاهزة)، ثم تعيّن المحل فيصله الطلب.
class ExpansionAdminScreen extends StatefulWidget {
  const ExpansionAdminScreen({super.key});

  @override
  State<ExpansionAdminScreen> createState() => _ExpansionAdminScreenState();
}

class _ExpansionAdminScreenState extends State<ExpansionAdminScreen> {
  Map<String, dynamic>? data;
  String? err;
  bool busy = false;

  @override
  void initState() {
    super.initState();
    data = Api.peek('/api/admin/expansion');
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/expansion');
      if (mounted) setState(() { data = j; err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  void _snack(String t) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));

  Future<void> _wa(Map<String, dynamic> c) async {
    final inv = c['invite'] as Map<String, dynamic>;
    try {
      await openExternal(inv['app'].toString());
    } catch (_) {
      await safeOpen(context, inv['wa'].toString());
    }
    if (!mounted || !await confirmDidSend(context, '${c['name'] ?? ''}')) return;   // لا «تم التواصل» بلا تأكيد
    try {
      await Api.post('/api/admin/expansion/contact', {'shopId': c['shopId']});
      await load();
    } on ApiError catch (e) {
      if (mounted) _snack(e.message);
    }
  }

  Future<void> _widen(Map<String, dynamic> g) async {
    setState(() => busy = true);
    try {
      final r = await Api.post('/api/admin/expansion/widen', {'key': g['key']});
      final f = (r['found'] as Map?) ?? {};
      _snack(f['added'] != null ? 'جُلب ${f['added']} محلاً جديداً. المرشحون الآن ${r['candidates']}' : 'وُسّع البحث. المرشحون الآن ${r['candidates']}');
      await load();
    } on ApiError catch (e) {
      if (mounted) _snack(e.message);
    }
    if (mounted) setState(() => busy = false);
  }

  Future<void> _restore(Map<String, dynamic> x) async {
    setState(() => busy = true);
    try {
      await Api.post('/api/admin/expansion/restore', {'shopId': x['shopId']});
      _snack('أُعيد «${x['name']}» إلى الترشيح');
      await load();
    } on ApiError catch (e) {
      if (mounted) _snack(e.message);
    }
    if (mounted) setState(() => busy = false);
  }

  Widget _excl(Map<String, dynamic> x) => Container(
        key: Key('excl_${x['shopId']}'),
        margin: const EdgeInsets.only(bottom: 6),
        padding: const EdgeInsets.all(8),
        decoration: BoxDecoration(color: const Color(0xFFF6F6F6), borderRadius: BorderRadius.circular(10)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(x['name'].toString(), style: const TextStyle(fontWeight: FontWeight.w700)),
          Text('${x['km']} كم · ${x['why']}', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66), height: 1.4)),
          Row(children: [
            if (x['mapUrl'] != null) TextButton.icon(onPressed: () => safeOpen(context, x['mapUrl'].toString()), icon: const Icon(Icons.place_outlined, size: 16), label: const Text('الموقع')),
            if (x['hasMobile'] == true) TextButton.icon(key: Key('restore_${x['shopId']}'), onPressed: busy ? null : () => _restore(x), icon: const Icon(Icons.undo, size: 16), label: const Text('أعده للترشيح')),
          ]),
        ]),
      );

  Future<void> _appoint(Map<String, dynamic> g, Map<String, dynamic> c) async {
    String? area = g['area']?.toString();
    if (area == null) {
      final ctl = TextEditingController();
      final name = await showDialog<String>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('اسم المنطقة'),
          content: TextField(key: const Key('area_name'), controller: ctl, autofocus: true, decoration: InputDecoration(hintText: tr('مثال: العزيزية، مكة'))),
          actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('إلغاء')), FilledButton(key: const Key('area_ok'), onPressed: () => Navigator.pop(ctx, ctl.text.trim()), child: const Text('متابعة'))],
        ),
      );
      if (name == null || name.isEmpty) return;
      area = name;
    }
    setState(() => busy = true);
    try {
      final j = await Api.post('/api/admin/expansion/appoint', {'key': g['key'], 'shopId': c['shopId'], 'areaName': area});
      if (mounted) _snack('عُيّن ${c['name']} مشرفاً، ووصله ${j['released']} طلب');
      if (j['app'] != null) {
        if (mounted) await sendAndAsk(context, j['app'].toString(), name: '${c['name']}');
      }
      await load();
    } on ApiError catch (e) {
      if (mounted) _snack(e.message);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _refresh(Map<String, dynamic> c) async {
    setState(() => busy = true);
    try {
      await Api.post('/api/admin/shops/${c['shopId']}/refresh', {});
      await load();
    } on ApiError catch (e) {
      if (mounted) _snack(e.message);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Color _tone(num s) => s >= 70 ? const Color(0xFF2E9B57) : s >= 50 ? const Color(0xFFFBAA3A) : const Color(0xFFB0B6C8);

  String _ago(num? at) {
    if (at == null) return '';
    final h = ((DateTime.now().millisecondsSinceEpoch - at.toInt()) / 3600000).floor();
    return h < 1 ? 'راسلناه قبل قليل' : h < 24 ? 'راسلناه قبل $h ساعة' : 'راسلناه قبل ${h ~/ 24} يوم';
  }

  Widget _cand(Map<String, dynamic> g, Map<String, dynamic> c, int rank) {
    final contacted = c['contactedAt'] != null;
    final reasons = (c['reasons'] as List).join(' · ');
    return Container(
      key: Key('cand_${c['shopId']}'),
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(color: rank == 0 ? const Color(0xFFFFF6D6) : const Color(0xFFF1F3F9), borderRadius: BorderRadius.circular(12)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Container(width: 44, height: 44, alignment: Alignment.center, decoration: BoxDecoration(color: _tone(c['score'] as num), shape: BoxShape.circle), child: Text('${c['score']}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 16))),
          const SizedBox(width: 10),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(c['name'].toString(), style: const TextStyle(fontWeight: FontWeight.w800)),
            Text(c['stub'] == true ? 'مرشح من قبل' : '${c['km']} كم${(c['rating'] as num) > 0 ? ' · ★ ${(c['rating'] as num).toStringAsFixed(1)} (${c['ratingCount']})' : ''}', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
          ])),
          if (rank == 0) const Chip(label: Text('الأنسب'), visualDensity: VisualDensity.compact),
        ]),
        if (c['mapUrl'] != null) Align(alignment: AlignmentDirectional.centerStart, child: TextButton.icon(key: Key('map_${c['shopId']}'), style: TextButton.styleFrom(padding: EdgeInsets.zero, minimumSize: const Size(0, 32)), onPressed: () => launchUrl(Uri.parse(c['mapUrl'].toString()), mode: LaunchMode.externalApplication), icon: const Icon(Icons.place_outlined, size: 18), label: const Text('تحقق من الموقع على الخريطة'))),
        if (reasons.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 4), child: Text(reasons, style: const TextStyle(fontSize: 13, height: 1.5))),
        if (contacted) Padding(padding: const EdgeInsets.only(top: 4), child: Text(_ago(c['contactedAt'] as num?), key: Key('contacted_${c['shopId']}'), style: const TextStyle(fontSize: 13, color: Color(0xFFB23C00), fontWeight: FontWeight.w700))),
        const SizedBox(height: 8),
        if (c['stub'] == true)
          SizedBox(width: double.infinity, child: FilledButton.icon(key: Key('refresh_${c['shopId']}'), onPressed: busy ? null : () => _refresh(c), icon: const Icon(Icons.cloud_download_outlined, size: 18), label: const Text('اجلب بياناته لمراسلته')))
        else
        Row(children: [
          Expanded(child: OutlinedButton.icon(key: Key('wa_${c['shopId']}'), onPressed: busy ? null : () => _wa(c), icon: const Icon(Icons.chat_outlined, size: 18), label: Text(contacted ? 'أعد الإرسال' : 'أرسل الدعوة'))),
          const SizedBox(width: 8),
          Expanded(child: FilledButton(key: Key('appoint_${c['shopId']}'), onPressed: busy ? null : () => _appoint(g, c), child: const Text('عيّنه مشرفاً'))),
        ]),
      ]),
    );
  }

  @override
  Widget build(BuildContext context) {
    final x = data;
    final items = x == null ? <Map<String, dynamic>>[] : (x['items'] as List).cast<Map<String, dynamic>>();
    return DefaultTabController(
      length: 2,
      child: Scaffold(
      appBar: hubBar(context, AppBar(title: const Text('غرفة التوسع'), actions: [IconButton(onPressed: load, icon: const Icon(Icons.refresh))], bottom: const TabBar(tabs: [Tab(key: Key('tab_requests'), text: 'الطلبات والمرشحون'), Tab(key: Key('exp_individuals'), text: 'فنيون للتجنيد')]))),
      body: TabBarView(children: [_requestsBody(x, items), const IndividualsBody()]),
    ));
  }

  Widget _requestsBody(Map<String, dynamic>? x, List<Map<String, dynamic>> items) {
    return Builder(builder: (context) => x == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(padding: const EdgeInsets.all(14), children: [
                Text('${x['total']} طلب ينتظر مشرفاً. تنتهي مهلة كل طلب بعد ${x['hours']} ساعة ونعتذر للعميل.', key: const Key('exp_total'), style: const TextStyle(color: Color(0xFF454E66), height: 1.5)),
                Padding(padding: const EdgeInsets.only(top: 8), child: OutlinedButton.icon(key: const Key('exp_known'), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const AddSupervisorScreen())), icon: const Icon(Icons.contacts_outlined), label: const Text('شخص أعرفه (من جهاتي)'))),
                if (items.isEmpty) const Padding(padding: EdgeInsets.all(40), child: Center(child: Text('لا طلبات توسع الآن', key: Key('exp_empty'), style: TextStyle(color: Color(0xFF454E66))))),
                for (final g in items)
                  Card(
                    key: Key('group_${g['key']}'),
                    margin: const EdgeInsets.only(top: 12),
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Row(children: [
                          Expanded(child: Text('${g['craftName']} — ${g['area'] ?? 'منطقة جديدة'}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16))),
                          Chip(label: Text('${g['count']} ${g['count'] == 1 ? 'طلب' : 'طلبات'}'), visualDensity: VisualDensity.compact, backgroundColor: const Color(0xFFFFD13C)),
                        ]),
                        if ((g['candidates'] as List).isEmpty) const Padding(padding: EdgeInsets.only(top: 8), child: Text('لا محلات مناسبة بجوال قرب هذا الموقع بعد. نكتشف المحلات عند وصول طلب جديد من المنطقة.', style: TextStyle(color: Color(0xFF454E66), height: 1.5))),
                        for (var i = 0; i < (g['candidates'] as List).length; i++) _cand(g, (g['candidates'] as List)[i] as Map<String, dynamic>, i),
                        if (((g['excluded'] as List?) ?? const []).isNotEmpty)
                          Theme(
                            data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
                            child: ExpansionTile(
                              key: Key('excluded_${g['key']}'),
                              tilePadding: EdgeInsets.zero,
                              title: Text('المستبعدون (${(g['excluded'] as List).length}) — راجعهم', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
                              children: [for (final x in (g['excluded'] as List).cast<Map<String, dynamic>>()) _excl(x)],
                            ),
                          ),
                        Align(
                          alignment: AlignmentDirectional.centerStart,
                          child: TextButton.icon(
                            key: Key('widen_${g['key']}'),
                            onPressed: busy ? null : () => _widen(g),
                            icon: const Icon(Icons.travel_explore, size: 18),
                            label: Text(g['wide'] == true ? 'جلب المزيد حول الطلب' : 'وسّع البحث'),
                          ),
                        ),
                      ]),
                    ),
                  ),
              ]),
            ));
  }
}

/// فنيون أفراد للتجنيد: أنشطة صنّفها الذكاء الاصطناعي أفراداً (لا يصلحون مشرفي مناطق لكنهم فنيون محتملون)
class IndividualsBody extends StatefulWidget {
  const IndividualsBody({super.key});

  @override
  State<IndividualsBody> createState() => _IndividualsBodyState();
}

class _IndividualsBodyState extends State<IndividualsBody> {
  List<Map<String, dynamic>>? items;
  String? err;
  String craft = '';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final j = await Api.get('/api/admin/expansion/individuals');
      if (mounted) setState(() => items = (j['items'] as List).cast<Map<String, dynamic>>());
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final all = items;
    final crafts = <String, String>{for (final i in all ?? const <Map<String, dynamic>>[]) i['craft'].toString(): i['craftName'].toString()};
    final list = (all ?? const <Map<String, dynamic>>[]).where((i) => craft.isEmpty || i['craft'] == craft).toList();
    return Builder(builder: (context) => all == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : ListView(padding: const EdgeInsets.all(14), children: [
              const Text('صنّفهم الذكاء الاصطناعي أفراداً لا مؤسسات. الأنسب للتجنيد فنياً أولاً.', style: TextStyle(fontSize: 13, color: Color(0xFF454E66))),
              const SizedBox(height: 8),
              Wrap(spacing: 6, children: [
                ChoiceChip(label: const Text('الكل'), selected: craft.isEmpty, onSelected: (_) => setState(() => craft = '')),
                for (final e in crafts.entries) ChoiceChip(key: Key('ind_f_${e.key}'), label: Text(e.value), selected: craft == e.key, onSelected: (_) => setState(() => craft = e.key)),
              ]),
              for (final i in list)
                Card(
                  key: Key('ind_${i['shopId']}'),
                  margin: const EdgeInsets.only(top: 8),
                  child: Padding(
                    padding: const EdgeInsets.all(10),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(i['name'].toString(), style: const TextStyle(fontWeight: FontWeight.w800)),
                      Text('${i['craftName']} · ${i['city'] ?? ''} · ${i['why'] ?? ''}', style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
                      Row(children: [
                        if (i['mapUrl'] != null) TextButton.icon(onPressed: () => safeOpen(context, i['mapUrl'].toString()), icon: const Icon(Icons.place_outlined, size: 16), label: const Text('الموقع')),
                        TextButton.icon(
                          key: Key('ind_wa_${i['shopId']}'),
                          onPressed: () => sendAndAsk(context, 'https://wa.me/${i['phone']}?text=${Uri.encodeComponent('السلام عليكم، نحن منصة «معلم» لصيانة المنازل في جدة. نرحب بانضمامك فنياً لاستقبال طلبات ${i['craftName']} قربك. هل يناسبك؟')}', name: '${i['name'] ?? ''}'),
                          icon: const Icon(Icons.chat_outlined, size: 16),
                          label: const Text('راسله واتساب'),
                        ),
                      ]),
                    ]),
                  ),
                ),
            ]));
  }
}

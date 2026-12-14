// «المشرفون والمحلات» للمدير ولمشرف المنطقة: أضف وأرسل الدعوة، ومؤسسات تنتظر رابطها، وأخطاء الربط.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../../main.dart' show session;
import '../ext.dart';
import 'add_people.dart';
import 'areas.dart';
import 'add_supervisor.dart';
import '../send_invite.dart';
import 'common.dart';
import 'tree_all.dart';
import '../staff_home.dart' show staffNavBar;

class NetworkAdminScreen extends StatefulWidget {
  const NetworkAdminScreen({super.key});
  @override
  State<NetworkAdminScreen> createState() => _NetworkAdminState();
}

class _NetworkAdminState extends State<NetworkAdminScreen> {
  Map<String, dynamic>? data;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    final j = await call(context, () => Api.get('/api/admin/invites'));
    if (j != null && mounted) setState(() => data = j);
  }

  Future<void> _add(String type, String title) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => AddPeopleScreen(title: title, only: type, extra: {'type': type}, listPath: '/api/admin/invites', addPath: '/api/admin/invites', sentPath: (id) => '/api/admin/invites/$id/sent')));
    if (mounted) await load();
  }

  /// المالك وحده: يحدّد دور الدعوة ثم يضيف الاسم والجوال ويرسل الرابط
  Future<void> _pickRole() async {
    const roles = {'supervisor': ('مشرف منطقة', Icons.badge), 'shop': ('محل', Icons.storefront), 'worker': ('فني', Icons.build_outlined), 'est': ('مؤسسة', Icons.apartment)};
    final t = await showModalBottomSheet<String>(
      context: context,
      builder: (ctx) => SafeArea(
        child: ListView(shrinkWrap: true, padding: const EdgeInsets.all(14), children: [
          const Text('رابط لأي دور', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
          const SizedBox(height: 4),
          const Text('اختر الدور ثم أضف الاسم والجوال، ويُنشأ رابط جديد جاهز للإرسال.', style: TextStyle(color: muted)),
          for (final r in roles.entries) ListTile(key: Key('pick_${r.key}'), leading: Icon(r.value.$2), title: Text(r.value.$1, style: const TextStyle(fontWeight: FontWeight.w800)), onTap: () => Navigator.pop(ctx, r.key)),
        ]),
      ),
    );
    if (t == null || !mounted) return;
    if (t == 'supervisor') { await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const AddSupervisorScreen())); if (mounted) await load(); return; }
    await _add(t, 'أضف ${roles[t]!.$1}');
  }

  Future<void> _remind(Map<String, dynamic> i) async {
    await sendInvite(context, '${i['wa']}');
    if (!mounted || !await confirmDidSend(context, '${i['name'] ?? ''}')) return;
    final sres = await call(context, () => Api.post('/api/admin/invites/${i['id']}/sent', {}));
    if (mounted) await offerNextStage(context, sres, '${i['name'] ?? ''}', '/api/admin/invites/${i['id']}/sent');
    if (mounted) await load();
  }

  Future<void> _renew(Map<String, dynamic> x) async {
    final j = await call(context, () => Api.post('/api/admin/invites/${x['inviteId']}/renew', {}));
    if (j == null || !mounted) return;
    await _remind(Map<String, dynamic>.from(j['invite'] as Map));
  }

  @override
  Widget build(BuildContext context) {
    final d = data;
    final can = maps(d?['canAdd']).map((c) => c['type']).toSet();
    final items = maps(d?['items']);
    int count(String t) => items.where((i) => i['type'] == t).length;
    int linked(String t) => items.where((i) => i['type'] == t && i['status'] == 'linked').length;
    return Scaffold(
      appBar: AppBar(title: const Text('المشرفون والمحلات'), actions: [if (session.isStaff) IconButton(key: const Key('open_tree_all'), tooltip: 'الشجرة الكاملة', icon: const Icon(Icons.account_tree), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const TreeAllScreen())))]),
      bottomNavigationBar: staffNavBar(context),
      body: d == null
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(key: const Key('network_admin'), padding: const EdgeInsets.all(14), children: [
                if (can.contains('supervisor')) ...[
                  Progress(title: 'مشرفون ارتبطوا', done: linked('supervisor'), total: count('supervisor') == 0 ? 1 : count('supervisor'), hint: 'خذ أكبر محل في الحي واجعله مشرفاً'),
                  TaskCard(key: const Key('add_supervisor'), icon: Icons.badge, title: 'أضف مشرف منطقة', sub: 'الاسم والجوال وحيّه، ثم دعوة بالواتساب', onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const AddSupervisorScreen())).then((_) => load())),
                  InfoRow(icon: Icons.add_business_outlined, title: 'أضف محلاً', sub: '${linked('shop')} مرتبط من ${count('shop')}', onTap: () => _add('shop', 'أضف محلات')),
                  if (can.contains('worker') && can.contains('est')) InfoRow(key: const Key('add_any_role'), icon: Icons.link, title: 'أنشئ رابطاً لدور تحدده', sub: 'مشرف أو محل أو فني أو مؤسسة: رابط جديد من الصفر', onTap: _pickRole),
                ] else
                  TaskCard(key: const Key('add_shop'), icon: Icons.add_business, title: 'أضف محلات', sub: '${linked('shop')} مرتبط من ${count('shop')}', onTap: () => _add('shop', 'أضف محلات')),
                InfoRow(key: const Key('net_areas'), icon: Icons.map_outlined, title: 'المناطق', sub: 'مرشحون من الخريطة، الأكبر أولاً', onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const AreasScreen())).then((_) => load())),
                if (items.any((i) => i['status'] != 'linked' && i['type'] != 'supervisor')) const Padding(padding: EdgeInsets.only(top: 16), child: Text('متابعة المدعوين', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17))),
                for (final i in items.where((i) => i['status'] != 'linked' && i['type'] != 'supervisor').take(30))
                  InfoRow(
                    icon: i['type'] == 'supervisor' ? Icons.badge_outlined : Icons.storefront_outlined,
                    title: '${i['name']}',
                    sub: const {'new': 'لم يُرسل', 'sent': 'أُرسلت · لم يفتح', 'opened': 'فتح الرابط · لم يدخل', 'setup': 'دخل · لم يكمل'}[i['status']] ?? '',
                    trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                      IconButton(key: Key('follow_call_${i['id']}'), tooltip: tr('واتساب'), onPressed: () => safeOpen(context, waUrl('${i['phone']}')), icon: const Icon(Icons.chat)),
                      IconButton(key: Key('follow_wa_${i['id']}'), tooltip: tr('واتساب'), onPressed: () => _remind(i), icon: const Icon(Icons.chat, color: Color(0xFF128C4A))),
                    ]),
                  ),
                if (maps(d['ests']).isNotEmpty) const Padding(padding: EdgeInsets.only(top: 16), child: Text('مؤسسات تنتظر رابطها', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17))),
                for (final e in maps(d['ests']))
                  InfoRow(
                    icon: Icons.apartment,
                    title: '${e['name']}',
                    sub: '${ltr(e['phone'])} · ${e['workers']} عامل',
                    trailing: TextButton(
                      onPressed: () async {
                        await safeOpen(context, '${e['wa']}');
                        if (context.mounted) await call(context, () => Api.post('/api/admin/invites/${e['inviteId']}/sent', {}));
                      },
                      child: const Text('واتساب'),
                    ),
                  ),
                if (maps(d['errors']).isNotEmpty) const Padding(padding: EdgeInsets.only(top: 16), child: Text('أخطاء الربط', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17))),
                for (final x in maps(d['errors']))
                  InfoRow(
                    icon: Icons.link_off,
                    title: '${x['kindName']} · ${x['name'] ?? ''}',
                    sub: '${x['message']}',
                    trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                      if (x['inviteId'] != null && x['canRenew'] == true) TextButton(key: Key('renew_${x['id']}'), onPressed: () => _renew(x), child: const Text('رابط جديد')),
                      TextButton(
                        onPressed: () async {
                          await call(context, () => Api.post('/api/admin/linklog/${x['id']}/resolve', {}));
                          if (mounted) await load();
                        },
                        child: const Text('تم حله'),
                      ),
                    ]),
                  ),
              ]),
            ),
    );
  }
}

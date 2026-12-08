import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'widgets.dart';
import 'hub.dart';

/// الأدوار الإدارية وما يراه صاحب كل دور (مطابقة لصلاحيات الخادم)
const kStaffRoles = [
  ('area', 'مشرف منطقة', 'أحياؤه المختارة فقط: طلباتها وفنيوها وعملاؤها ورسائلها، وتجنيد الفنيين والمحلات'),
  ('marketer', 'مسوّق', 'يرى كل المرشحين والمستهدفين آلياً ويتابع مراحلهم والمنشورات، بلا طلبات ولا مال'),
  ('finance', 'المالية', 'تحويلات الفنيين والعمولات والتسويات ومستحقات الشركاء، بلا بيانات تشغيل'),
];

String staffRoleName(String? r) => r == 'owner' ? 'المالك' : kStaffRoles.where((x) => x.$1 == r).map((x) => x.$2).firstOrNull ?? '—';

/// اختيار الدور (وأحياء مشرف المناطق) داخل ورقة سفلية: يُستعمل للإضافة وللتغيير
class _RolePicker extends StatelessWidget {
  const _RolePicker({required this.role, required this.districts, required this.all, required this.onRole, required this.onDistrict, this.allowArea = true});
  /// الإضافة لا تعيّن مشرف منطقة (يُدعى من «المشرفون والمحلات»)؛ تغيير أحياء مشرف قائم يبقى
  final bool allowArea;
  final String role;
  final Set<String> districts;
  final List<Map<String, dynamic>> all;
  final ValueChanged<String> onRole;
  final ValueChanged<String> onDistrict;

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        for (final r in kStaffRoles.where((x) => allowArea || x.$1 != 'area'))
          Card(
            key: Key('role_${r.$1}'),
            color: role == r.$1 ? const Color(0xFFE3E8F3) : null,
            child: ListTile(
              leading: Icon(role == r.$1 ? Icons.radio_button_checked : Icons.radio_button_off, color: const Color(0xFF233D7B)),
              title: Text(r.$2, style: const TextStyle(fontWeight: FontWeight.w800)),
              subtitle: Text(r.$3, style: const TextStyle(fontSize: 13)),
              onTap: () => onRole(r.$1),
            ),
          ),
        if (role == 'area') ...[
          const Padding(padding: EdgeInsets.fromLTRB(4, 8, 4, 4), child: Text('أحياء المشرف (اختر حياً أو أكثر)', style: TextStyle(fontWeight: FontWeight.w800))),
          Wrap(spacing: 8, runSpacing: 6, children: [
            for (final d in all) FilterChip(key: Key('dist_${d['id']}'), label: Text('${d['name']}'), selected: districts.contains(d['id']), onSelected: (_) => onDistrict('${d['id']}')),
          ]),
        ],
      ]);
}

/// الفريق: المالك يرقّي مستخدماً أو يضيف بريداً، يحدد دوره (وأحياءه إن كان مشرف مناطق)، يغيّره أو يحذفه.
/// الدخول من التطبيق بنفس بريد Google.
class TeamAdminScreen extends StatefulWidget {
  const TeamAdminScreen({super.key});

  @override
  State<TeamAdminScreen> createState() => _TeamAdminScreenState();
}

class _TeamAdminScreenState extends State<TeamAdminScreen> {
  List<Map<String, dynamic>>? items;
  List<String> owners = const [];
  List<Map<String, dynamic>> districts = const [];
  String? err;
  bool busy = false;

  @override
  void initState() {
    super.initState();
    final s = Api.peek('/api/admin/staff');
    final o = Api.peek('/api/admin/owner-emails');
    if (s != null && o != null) _apply(s, o);
    load();
  }

  void _apply(Map<String, dynamic> s, Map<String, dynamic> o) => setState(() {
        items = (s['items'] as List).cast<Map<String, dynamic>>();
        owners = (o['items'] as List).cast<String>();
        err = null;
      });

  Future<void> load() async {
    try {
      final r = await Future.wait([Api.get('/api/admin/staff'), Api.get('/api/admin/owner-emails'), Api.get('/api/admin/districts')]);
      districts = ((r[2]['districts'] ?? []) as List).cast<Map<String, dynamic>>();
      if (mounted) _apply(r[0], r[1]);
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  void _msg(String t) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t)));

  Future<void> _run(Future<void> Function() f) async {
    setState(() => busy = true);
    try {
      await f();
      await load();
    } on ApiError catch (e) {
      if (mounted) _msg(e.message);
    }
    if (mounted) setState(() => busy = false);
  }

  /// ورقة الدور: تُعيد (دور، أحياء) أو null. ترفض حفظ مشرف مناطق بلا أحياء.
  Future<(String, List<String>)?> _roleSheet({required String title, required String initialRole, required Set<String> initialDistricts, String save = 'احفظ', List<Widget> top = const [], Key? sheetKey, bool allowArea = true}) {
    var role = initialRole;
    final ds = {...initialDistricts};
    return showModalBottomSheet<(String, List<String>)>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, set) => Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
          child: AutoSheet(sheetKey: sheetKey ?? const Key('role_sheet'), maxFraction: .92, children: [
            Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: Text(title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900))),
            ...top,
            _RolePicker(allowArea: allowArea, role: role, districts: ds, all: districts, onRole: (r) => set(() => role = r), onDistrict: (d) => set(() => ds.contains(d) ? ds.remove(d) : ds.add(d))),
            const SizedBox(height: 10),
            Row(children: [
              Expanded(child: OutlinedButton(key: const Key('role_cancel'), onPressed: () => Navigator.pop(ctx), child: const Text('إلغاء'))),
              const SizedBox(width: 10),
              Expanded(child: FilledButton(key: const Key('role_save'), onPressed: (role == 'area' && ds.isEmpty) ? null : () => Navigator.pop(ctx, (role, ds.toList())), child: Text(save))),
            ]),
          ]),
        ),
      ),
    );
  }

  Future<void> _add() async {
    final name = TextEditingController(), email = TextEditingController();
    List<Map<String, dynamic>> promo = const [];
    try {
      promo = ((await Api.get('/api/admin/users-promotable'))['items'] as List).cast<Map<String, dynamic>>();
    } catch (_) {}
    if (!mounted) return;
    final r = await _roleSheet(
      title: 'إضافة موظف',
      initialRole: 'marketer',
      allowArea: false,
      initialDistricts: const {},
      save: 'أضف',
      sheetKey: const Key('add_sheet'),
      top: [
        if (promo.isNotEmpty) ...[
          const Padding(padding: EdgeInsets.fromLTRB(4, 4, 4, 4), child: Text('رقِّ مستخدماً من التطبيق', style: TextStyle(fontWeight: FontWeight.w800))),
          Wrap(spacing: 8, runSpacing: 6, children: [
            for (final u in promo) ActionChip(key: Key('promo_${u['id']}'), avatar: const Icon(Icons.person_add_alt_1, size: 18), label: Text('${(u['name'] as String).isEmpty ? u['email'] : u['name']}'), onPressed: () { name.text = (u['name'] as String).isEmpty ? '${u['email']}'.split('@').first : u['name']; email.text = u['email']; }),
          ]),
          const SizedBox(height: 8),
        ],
        TextField(key: const Key('team_name'), controller: name, decoration: InputDecoration(labelText: tr('الاسم'))),
        const SizedBox(height: 8),
        TextField(key: const Key('team_email'), controller: email, keyboardType: TextInputType.emailAddress, textDirection: TextDirection.ltr, decoration: InputDecoration(labelText: tr('بريد Google'), helperText: 'يدخل به الموظف إلى التطبيق')),
        const SizedBox(height: 8),
      ],
    );
    if (r == null) return;
    await _run(() async {
      await Api.post('/api/admin/staff', {'name': name.text.trim(), 'email': email.text.trim(), 'role': r.$1, if (r.$1 == 'area') 'districts': r.$2});
      if (mounted) _msg('أُضيف. يدخل من التطبيق بحساب Google بهذا البريد');
    });
  }

  Future<void> _change(Map<String, dynamic> x) async {
    final cur = ((x['districts'] ?? []) as List).cast<String>();
    final r = await _roleSheet(title: 'دور ${x['name']}', initialRole: '${x['role']}', initialDistricts: cur.toSet(), allowArea: x['role'] == 'area');
    if (r == null) return;
    final sameRole = r.$1 == x['role'];
    await _run(() async {
      if (sameRole && r.$1 == 'area') {
        await Api.post('/api/admin/staff/${x['id']}/districts', {'districts': r.$2});
      } else if (!sameRole) {
        await Api.post('/api/admin/staff/${x['id']}/role', {'role': r.$1, if (r.$1 == 'area') 'districts': r.$2});
      } else {
        return;
      }
      if (mounted) _msg('تم: ${staffRoleName(r.$1)}');
    });
  }

  /// نقل محلات مشرف (ودعواته المعلّقة) إلى مشرف آخر. العمولات المكتسبة تبقى لمن اكتسبها.
  Future<void> _transfer(Map<String, dynamic> x) async {
    final others = (items ?? []).where((y) => y['role'] == 'area' && y['id'] != x['id']).toList();
    if (others.isEmpty) return _msg('لا مشرف مناطق آخر لتنقل إليه. أضف مشرفاً أولاً');
    final to = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      builder: (ctx) => SafeArea(
        child: ListView(shrinkWrap: true, padding: const EdgeInsets.all(16), children: [
          Text('انقل محلات ${x['name']} (${x['shops']}) إلى:', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800)),
          const SizedBox(height: 8),
          for (final y in others)
            ListTile(key: Key('transfer_to_${y['id']}'), leading: const Icon(Icons.person_outline), title: Text('${y['name']}'), subtitle: Text('${((y['districtNames'] ?? []) as List).join('، ')} · ${y['shops'] ?? 0} محلاً'), onTap: () => Navigator.pop(ctx, y)),
        ]),
      ),
    );
    if (to == null || !mounted) return;
    if (!await confirmSheet(context, 'نقل ${x['shops']} محلاً ودعواته المعلّقة من ${x['name']} إلى ${to['name']}؟ عمولاته المكتسبة تبقى له.', yes: 'انقلها')) return;
    await _run(() async {
      final j = await Api.post('/api/admin/staff/${x['id']}/transfer', {'toId': to['id']});
      if (mounted) _msg('نُقل ${j['shops']} محلاً');
    });
  }

  Future<void> _remove(Map<String, dynamic> x) async {
    final due = (x['due'] as num?) ?? 0;
    final shops = (x['shops'] as num?) ?? 0;
    if (x['role'] == 'area' && (due > 0 || shops > 0)) {
      final warn = [
        if (shops > 0) 'له $shops محلاً: تبقى بلا مشرف حتى تنقلها («انقل محلاته») أو تعيد ربطه بالبريد نفسه',
        if (due > 0) 'له $due ريال مستحقة: تبقى ظاهرة في «حصص المشرفين» لتسدّدها',
      ].join('. ');
      if (!await confirmSheet(context, 'سحب صلاحية ${x['name']}؟ $warn.', yes: 'اسحب الصلاحية')) return;
      await _run(() async => Api.post('/api/admin/staff/${x['id']}/delete', {}));
      return;
    }
    if (!await confirmSheet(context, 'سحب صلاحية ${x['name']}؟ يُقطع وصوله فوراً ويبقى حسابه عميلاً، وتعود دعوته قابلة للاستعمال لتجربة جديدة. لحذف حسابه نهائياً: «المسجلون» ثم «احذف الحساب».', yes: 'اسحب الصلاحية')) return;
    await _run(() async => Api.post('/api/admin/staff/${x['id']}/delete', {}));
  }

  @override
  Widget build(BuildContext context) {
    final l = items;
    return Scaffold(
      appBar: hubBar(context, AppBar(title: const Text('الفريق والأدوار'), actions: [IconButton(onPressed: load, icon: const Icon(Icons.refresh))])),
      floatingActionButton: l == null ? null : FloatingActionButton.extended(key: const Key('team_add'), onPressed: busy ? null : _add, icon: const Icon(Icons.person_add_alt_1), label: const Text('إضافة موظف')),
      body: l == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : ListView(padding: const EdgeInsets.fromLTRB(12, 12, 12, 90), children: [
              for (final e in owners)
                Card(
                  key: Key('owner_$e'),
                  child: ListTile(
                    leading: const Icon(Icons.verified_user, color: Color(0xFF233D7B)),
                    title: Text(e, textDirection: TextDirection.ltr, textAlign: TextAlign.end, style: const TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: const Text('المدير العام · كل الصلاحيات، لا يُعدَّل من هنا'),
                  ),
                ),
              if (l.isEmpty) const Padding(padding: EdgeInsets.all(24), child: Center(child: Text('لا موظفين بعد. أضف أول موظف بالزر أدناه', style: TextStyle(color: Color(0xFF454E66))))),
              for (final x in l)
                Card(
                  key: Key('staff_${x['id']}'),
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('${x['name']}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                      Text(x['email'] == null ? 'يدخل بمفتاح من المتصفح فقط، لا من التطبيق' : '${x['email']}', textDirection: TextDirection.ltr, style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
                      const SizedBox(height: 4),
                      Text(staffRoleName(x['role']?.toString()), style: const TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF233D7B))),
                      if (x['role'] == 'area') Text('الأحياء: ${((x['districtNames'] ?? []) as List).join('، ')}', key: Key('areas_${x['id']}'), style: const TextStyle(fontSize: 13)),
                      if (x['role'] == 'area') Text('محلاته: ${x['shops'] ?? 0} · مستحقاته: ${x['due'] ?? 0} ريال', key: Key('sup_info_${x['id']}'), style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
                      const SizedBox(height: 8),
                      Row(children: [
                        Expanded(child: FilledButton.icon(key: Key('role_btn_${x['id']}'), onPressed: busy ? null : () => _change(x), icon: const Icon(Icons.swap_horiz), label: const Text('الدور'))),
                        const SizedBox(width: 10),
                        if (x['role'] == 'area' && ((x['shops'] as num?) ?? 0) > 0) ...[
                          Expanded(child: OutlinedButton.icon(key: Key('transfer_btn_${x['id']}'), onPressed: busy ? null : () => _transfer(x), icon: const Icon(Icons.drive_file_move_outline), label: const Text('انقل محلاته'))),
                          const SizedBox(width: 10),
                        ],
                        Expanded(child: OutlinedButton.icon(key: Key('del_btn_${x['id']}'), style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFFC5392B), side: const BorderSide(color: Color(0xFFC5392B), width: 1.5)), onPressed: busy ? null : () => _remove(x), icon: const Icon(Icons.delete_outline), label: const Text('اسحب الصلاحية'))),
                      ]),
                    ]),
                  ),
                ),
            ]),
    );
  }
}

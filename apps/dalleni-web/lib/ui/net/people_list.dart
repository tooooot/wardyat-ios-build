// «الأشخاص» حسب الدور: كل اسم بحالته وزر واحد للخطوة التالية. الإرسال بيدك في واتساب.
import 'package:flutter/material.dart';
import '../../api.dart';
import '../send_invite.dart';
import '../shops_admin.dart';
import 'add_people.dart';
import 'add_supervisor.dart';
import 'common.dart';
import 'follow.dart';
import 'network_admin.dart';
import 'supervisor_screen.dart';

const _stateAr = {'new': 'لم تُرسل الدعوة', 'sent': 'أُرسلت · لم يفتح', 'opened': 'فتح الرابط · لم يدخل', 'setup': 'دخل · لم يكمل', 'linked': 'مرتبط · لم تُرسل المهام', 'tasked': 'مرتبط · وصلته المهام'};

class RolePeople extends StatefulWidget {
  const RolePeople({super.key, required this.role, this.owner = true});
  final String role; // supervisor | shop | worker | est
  final bool owner;
  @override
  State<RolePeople> createState() => _RolePeopleState();
}

class _RolePeopleState extends State<RolePeople> {
  Map<String, dynamic>? data;
  String get path => '/api/admin/people/${widget.role}';

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    final j = await call(context, () => Api.get(path));
    if (j != null && mounted) setState(() => data = j);
  }

  Future<void> _open(Widget w) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => w));
    if (mounted) await load();
  }

  Future<void> _next(Map<String, dynamic> i) async {
    await sendInvite(context, '${i['wa']}');
    if (!mounted) return;
    final tasks = i['state'] == 'linked' || i['state'] == 'tasked';
    if (tasks) {
      await call(context, () => Api.post('$path/${i['id']}/tasked', {}));
    } else if (i['inviteId'] != null) {
      await call(context, () => Api.post('/api/admin/invites/${i['inviteId']}/sent', {}));
    }
    if (mounted) await load();
  }

  Widget _button(Map<String, dynamic> i) {
    final key = Key('next_${i['id']}');
    if (i['wa'] == null) return const Text('لا جوال', style: TextStyle(color: muted));
    const size = Size(104, 42);
    return switch (i['state']) {
      'tasked' => OutlinedButton(key: key, style: OutlinedButton.styleFrom(minimumSize: size), onPressed: () => _next(i), child: const Text('تم ✓')),
      'linked' => FilledButton(key: key, style: FilledButton.styleFrom(minimumSize: size), onPressed: () => _next(i), child: const Text('أرسل المهام')),
      final s => FilledButton(key: key, style: FilledButton.styleFrom(minimumSize: size, backgroundColor: const Color(0xFF25D366), foregroundColor: Colors.white), onPressed: () => _next(i), child: Text(s == 'new' ? 'أرسل الدعوة' : 'ذكّره')),
    };
  }

  List<Widget> _tools() {
    Widget b(String key, String label, IconData icon, Widget w) => OutlinedButton.icon(key: Key(key), style: OutlinedButton.styleFrom(minimumSize: const Size(0, 42)), onPressed: () => _open(w), icon: Icon(icon, size: 18), label: Text(label));
    return switch (widget.role) {
      'supervisor' => [
          b('add_supervisor', 'أضف مشرفاً', Icons.person_add_alt_1, const AddSupervisorScreen()),
          b('people_follow', 'المتوقفون', Icons.hourglass_bottom, const FollowScreen()),
          b('people_net', 'المناطق وأخطاء الربط', Icons.map_outlined, const NetworkAdminScreen()),
        ],
      'shop' => [
          b('add_shop', 'أضف محلاً', Icons.add_business, AddPeopleScreen(title: 'أضف محلات', only: 'shop', extra: const {'type': 'shop'}, listPath: '/api/admin/invites', addPath: '/api/admin/invites', sentPath: (id) => '/api/admin/invites/$id/sent')),
          if (widget.owner) b('people_map_shops', 'محلات الخريطة', Icons.storefront_outlined, const ShopsAdminScreen()),
          if (!widget.owner) b('people_net', 'المناطق', Icons.map_outlined, const NetworkAdminScreen()),
        ],
      _ => [],
    };
  }

  @override
  Widget build(BuildContext context) {
    final d = data;
    if (d == null) return const Center(child: CircularProgressIndicator());
    final items = maps(d['items']);
    final tools = _tools();
    return RefreshIndicator(
      onRefresh: load,
      child: ListView(key: Key('role_${widget.role}'), padding: const EdgeInsets.all(14), children: [
        if (tools.isNotEmpty) Wrap(spacing: 8, runSpacing: 6, children: tools),
        if (items.isEmpty) const Padding(padding: EdgeInsets.all(40), child: Center(child: Text('لا أحد بعد'))),
        for (final i in items)
          InfoRow(
            key: i['staffId'] != null ? Key('person_${i['staffId']}') : null,
            title: '${i['name']}',
            sub: _stateAr[i['state']] ?? '',
            trailing: _button(i),
            // المشرف المرتبط: تفتح شاشته الواحدة (نقل محلاته، سحب صلاحيته، حذفه)
            onTap: widget.owner && widget.role == 'supervisor' && i['staffId'] != null ? () => _open(SupervisorScreen(staffId: '${i['staffId']}', name: '${i['name']}')) : null,
          ),
      ]),
    );
  }
}

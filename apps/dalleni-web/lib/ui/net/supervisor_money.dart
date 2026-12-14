// حصة المشرف: يراها هو (ما كسب وما استلم)، ويراها المدير لكل مشرف ويسجّل تحويلها.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../../main.dart' show session;
import 'common.dart';

/// سطر دخل المشرف في «اليوم» لمن لا صفحة محل له (صاحب المحل يراه في «حيّي»)
class SupervisorIncome extends StatefulWidget {
  const SupervisorIncome({super.key});
  @override
  State<SupervisorIncome> createState() => _SupervisorIncomeState();
}

class _SupervisorIncomeState extends State<SupervisorIncome> {
  @override
  void initState() {
    super.initState();
    // دخله يتراكم مع كل طلب: يُجلب جديداً عند كل فتح لا من أول تسجيل دخول
    if (session.user?['staff']?['role'] == 'area') session.loadNet().then((_) { if (mounted) setState(() {}); });
  }

  @override
  Widget build(BuildContext context) {
    final s = session.net?['supervisor'];
    if (s == null || session.user?['staff']?['role'] != 'area') return const SizedBox.shrink();
    final i = Map<String, dynamic>.from((s['income'] ?? {}) as Map);
    return InfoRow(
      key: const Key('sup_income'),
      icon: Icons.payments_outlined,
      title: 'دخلك: ${i['total'] ?? 0} ريال',
      sub: 'استلمت ${i['paid'] ?? 0} ريال · ${i['perOrder'] ?? 2} ريال عن كل طلب · يُصرف بعد نهاية الشهر',
    );
  }
}

/// للمدير والمالية: المستحق لكل مشرف، و«حوّلتُ له» بعد التحويل من البنك
class SupervisorShares extends StatefulWidget {
  const SupervisorShares({super.key});
  @override
  State<SupervisorShares> createState() => _SupervisorSharesState();
}

class _SupervisorSharesState extends State<SupervisorShares> {
  List<Map<String, dynamic>> items = [];

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/supervisors/money');
      if (mounted) setState(() => items = maps(j['items']));
    } catch (_) {}
  }

  Future<void> _paid(Map<String, dynamic> s) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('حوّلتَ ${s['due']} ريال إلى ${s['name']}؟'),
        content: const Text('التطبيق لا يحوّل مالاً. حوّل من بنكك أولاً ثم سجّل هنا، فيظهر له أنه استلم.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
          FilledButton(key: const Key('sup_paid_yes'), style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => Navigator.pop(ctx, true), child: const Text('نعم حوّلت')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    final j = await call(context, () => Api.post('/api/admin/supervisors/${s['id']}/settle', {}));
    if (j != null) await load();
  }

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) return const SizedBox.shrink();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const Padding(padding: EdgeInsets.fromLTRB(4, 12, 4, 4), child: Text('حصص المشرفين', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
      for (final s in items)
        InfoRow(
          key: Key('sup_money_${s['id']}'),
          icon: Icons.badge_outlined,
          title: '${s['name']}${s['former'] == true ? ' (سُحبت صلاحيته)' : ''} · له ${s['due']} ريال',
          sub: 'حُوّل له ${s['paid']} · ${s['orders']} طلباً',
          trailing: (s['due'] as num) > 0 ? FilledButton(key: Key('sup_pay_${s['id']}'), style: FilledButton.styleFrom(minimumSize: const Size(96, 44)), onPressed: () => _paid(s), child: const Text('حوّلتُ له')) : null,
        ),
    ]);
  }
}

/// للمدير: حصص الفنيين الذين جلبوا فنيين (3 ريال من حصة المحل لكل طلب)، و«حوّلتُ له» بعد التحويل
class RecruiterShares extends StatefulWidget {
  const RecruiterShares({super.key});
  @override
  State<RecruiterShares> createState() => _RecruiterSharesState();
}

class _RecruiterSharesState extends State<RecruiterShares> {
  List<Map<String, dynamic>> items = [];

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/recruiters/money');
      if (mounted) setState(() => items = maps(j['items']));
    } catch (_) {}
  }

  Future<void> _paid(Map<String, dynamic> s) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('حوّلتَ ${s['due']} ريال إلى ${s['name']}؟'),
        content: const Text('التطبيق لا يحوّل مالاً. حوّل من بنكك أولاً ثم سجّل هنا، فيصله إشعار.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
          FilledButton(key: const Key('rec_paid_yes'), style: FilledButton.styleFrom(minimumSize: const Size(88, 44)), onPressed: () => Navigator.pop(ctx, true), child: const Text('نعم حوّلت')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    final j = await call(context, () => Api.post('/api/admin/recruiters/${s['id']}/settle', {}));
    if (j != null) await load();
  }

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) return const SizedBox.shrink();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const Padding(padding: EdgeInsets.fromLTRB(4, 12, 4, 4), child: Text('حصص من جلبوا فنيين', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
      for (final s in items)
        InfoRow(
          key: Key('rec_money_${s['id']}'),
          icon: Icons.group_add_outlined,
          title: '${s['name']} · له ${s['due']} ريال',
          sub: 'حُوّل له ${s['paid']} · ${s['orders']} طلباً',
          trailing: (s['due'] as num) > 0 ? FilledButton(key: Key('rec_pay_${s['id']}'), style: FilledButton.styleFrom(minimumSize: const Size(96, 44)), onPressed: () => _paid(s), child: const Text('حوّلت')) : null,
        ),
    ]);
  }
}

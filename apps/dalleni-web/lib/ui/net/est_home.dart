// المؤسسة (صاحبة الإقامة): عمالي · البلاغات · حسابي
import 'package:flutter/material.dart';
import '../../api.dart';
import '../../main.dart' show session, navy;
import 'add_people.dart';
import 'common.dart';
import '../notices.dart';

class EstHome extends StatefulWidget {
  const EstHome({super.key});
  @override
  State<EstHome> createState() => _EstHomeState();
}

class _EstHomeState extends State<EstHome> {
  int tab = 0;
  Map<String, dynamic>? st;
  String? err;

  String get token => '${session.net?['est']?['token']}';

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final a = await Api.get('/api/est/$token/state');
      if (mounted) setState(() => st = a);
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _act(Map<String, dynamic> w, String a) async {
    final j = await call(context, () => Api.post('/api/est/$token/workers/${w['id']}/$a', {}));
    if (j != null) await load();
  }

  Future<void> _add() async {
    final shops = maps(st?['shops']);
    if (shops.isEmpty) return toast(context, 'لا محلات متاحة بعد');
    final id = await showDialog<String>(context: context, builder: (ctx) => SimpleDialog(title: const Text('تحت أي محل؟'), children: [for (final s in shops) SimpleDialogOption(onPressed: () => Navigator.pop(ctx, '${s['id']}'), child: Text('${s['name']}'))]));
    if (id == null || !mounted) return;
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => AddPeopleScreen(title: 'أضف عمالاً', extra: {'shopId': id}, listPath: '/api/est/$token/state', addPath: '/api/est/$token/invites', sentPath: (i) => '/api/est/$token/invites/$i/sent')));
    await load();
  }

  @override
  Widget build(BuildContext context) {
    final ws = maps(st?['workers']);
    final tk = maps(st?['tickets']);
    final List<Widget> body;
    if (st == null) {
      body = [Padding(padding: const EdgeInsets.all(40), child: Center(child: err == null ? const CircularProgressIndicator() : Text(err!)))];
    } else if (tab == 0) {
      body = [
        TaskCard(key: const Key('est_add'), icon: Icons.person_add_alt_1, title: 'أضف عمالاً', sub: 'تختار المحل ثم ترسل الدعوة', onTap: _add),
        if (ws.isEmpty) const Padding(padding: EdgeInsets.all(30), child: Center(child: Text('لا عمال بعد'))),
        for (final w in ws)
          InfoRow(
            icon: Icons.person_outline,
            title: '${w['name']} · ${w['craft']}',
            sub: '${w['shop'] ?? 'بلا محل'} · ${w['status']}',
            trailing: TextButton(onPressed: () => _act(w, w['paused'] == true ? 'resume' : 'pause'), child: Text(w['paused'] == true ? 'تشغيل' : 'إيقاف')),
            onTap: () async {
              final ok = await showDialog<bool>(context: context, builder: (ctx) => AlertDialog(title: Text('${w['name']}'), content: const Text('ليس من عمالك؟'), actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('رجوع')), TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('ليس من عمالي'))]));
              if (ok == true) await _act(w, 'reject');
            },
          ),
      ];
    } else if (tab == 1) {
      body = [
        if (tk.isEmpty) const Padding(padding: EdgeInsets.all(30), child: Center(child: Text('لا بلاغات'))),
        for (final t in tk) InfoRow(icon: Icons.flag_outlined, title: '${t['category']} · ${t['worker']}', sub: '${t['status']}'),
      ];
    } else {
      body = [
        InfoRow(icon: Icons.apartment, title: '${st?['name'] ?? ''}'),
        InfoRow(icon: Icons.person_outline, title: 'وضع العميل', onTap: () => session.setMode(false)),
        InfoRow(icon: Icons.logout, title: 'تسجيل الخروج', onTap: () => session.logout()),
      ];
    }
    return Scaffold(
      appBar: AppBar(title: Text('${session.net?['est']?['name'] ?? 'مؤسستي'}'), leading: const Icon(Icons.apartment, color: Colors.white), backgroundColor: navy, actions: const [NoticesButton()]),
      body: RefreshIndicator(onRefresh: load, child: ListView(key: const Key('est_home'), padding: const EdgeInsets.all(14), children: body)),
      bottomNavigationBar: NavigationBar(
        selectedIndex: tab,
        onDestinationSelected: (i) => setState(() => tab = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.groups_outlined), label: 'عمالي'),
          NavigationDestination(icon: Icon(Icons.flag_outlined), label: 'البلاغات'),
          NavigationDestination(icon: Icon(Icons.person_outline), label: 'حسابي'),
        ],
      ),
    );
  }
}

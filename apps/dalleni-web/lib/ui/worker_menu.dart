import 'package:flutter/material.dart';
import '../api.dart';
import '../main.dart';
import 'services.dart';
import 'widgets.dart';
import 'menus.dart';
import 'worker_home.dart' show workerProfileButton;

const _pickEmoji = ['🛠️', '🔧', '🔩', '⚙️', '🔌', '💡', '🚿', '🚽', '💧', '🧰', '🪚', '🪛', '🧱', '🪟', '🚪', '🔐', '🧹', '🧼', '🛢️', '🔥', '❄️', '🌀', '🪣', '📦'];

/// «قائمتي»: أسعار خدمات المنصة وتشغيلها، وخدماتي الخاصة (أضيفها وأسعّرها وأرتّبها فتظهر فوراً في فاتورتي).
class MyMenuTab extends StatefulWidget {
  const MyMenuTab({super.key});

  @override
  State<MyMenuTab> createState() => _MyMenuTabState();
}

class _MyMenuTabState extends State<MyMenuTab> {
  bool _busy = false;

  List<Map<String, dynamic>> get _mine => ((session.worker?['myServices'] ?? []) as List).cast<Map<String, dynamic>>();

  Future<void> _call(String path, Map<String, dynamic> body) async {
    setState(() => _busy = true);
    try {
      await Api.post(path, body);
      await session.refresh();
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
    if (mounted) setState(() => _busy = false);
  }

  Future<void> _edit([Map<String, dynamic>? x]) async {
    final n = TextEditingController(text: x?['name']?.toString() ?? '');
    final pr = TextEditingController(text: x?['price']?.toString() ?? '');
    String icon = x?['icon']?.toString() ?? '🛠️';
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, set) => Padding(
          padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.of(ctx).viewInsets.bottom),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Center(child: Text(x == null ? 'خدمة جديدة' : 'تعديل الخدمة', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800))),
            const SizedBox(height: 10),
            Wrap(spacing: 6, runSpacing: 6, alignment: WrapAlignment.center, children: [
              for (final e in _pickEmoji)
                GestureDetector(
                  onTap: () => set(() => icon = e),
                  child: Container(
                    width: 44, height: 44, alignment: Alignment.center,
                    decoration: BoxDecoration(shape: BoxShape.circle, color: icon == e ? const Color(0xFFFFD13C) : Colors.black12.withValues(alpha: .06)),
                    child: Text(e, style: const TextStyle(fontSize: 22)),
                  ),
                ),
            ]),
            TextField(key: const Key('own_name'), controller: n, maxLength: 24, decoration: const InputDecoration(labelText: 'اسم الخدمة')),
            TextField(key: const Key('own_price'), controller: pr, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'سعرها (ريال)')),
            const SizedBox(height: 10),
            Row(mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: [
              ActionIcon(key: const Key('own_save'), icon: Icons.check, label: 'حفظ', tone: ActionTone.ok, big: true, onTap: () => Navigator.pop(ctx, true)),
              ActionIcon(icon: Icons.close, label: 'إلغاء', tone: ActionTone.quiet, big: true, onTap: () => Navigator.pop(ctx, false)),
            ]),
          ]),
        ),
      ),
    );
    if (ok != true) return;
    await _call('/api/worker/myservice', {if (x != null) 'id': x['id'], 'name': n.text.trim(), 'price': num.tryParse(pr.text.trim()), 'icon': icon});
  }

  @override
  Widget build(BuildContext context) {
    final w = session.worker ?? {};
    final car = w['vehicle'] as Map?;
    final mine = _mine;
    return Scaffold(
      appBar: AppBar(title: const Text('خدماتي وأسعاري'), leading: workerProfileButton(context), actions: const [AppMenuButton()]),
      body: ListView(padding: const EdgeInsets.all(12), children: [
        if (w['hasCar'] == true && w['hasCarOk'] != true)
          Card(color: const Color(0xFFFFE6C7), child: ListTile(leading: const Text('🚗', style: TextStyle(fontSize: 26)), title: Text(car?['status'] == 'rejected' ? 'رُفضت سيارتك: ${car?['note'] ?? ''}' : 'سيارتك بانتظار اعتماد الإدارة'), subtitle: const Text('تُفعَّل شارة الكشف المجاني بعد الاعتماد. التفاصيل في «ملفي».', style: TextStyle(fontSize: 12)))),
        Row(children: [
          const Text('خدماتي الخاصة', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
          const Spacer(),
          ActionIcon(key: const Key('add_own'), icon: Icons.add, label: 'أضف', onTap: _busy ? null : () => _edit()),
        ]),
        const Text('تظهر فوراً في فاتورتك بوسم «خاصة». اسحب لإعادة الترتيب.', style: TextStyle(fontSize: 12, color: Colors.black54)),
        if (mine.isEmpty) const Padding(padding: EdgeInsets.symmetric(vertical: 6), child: Text('لا خدمات خاصة بعد. أضف ما تقدّمه ولا تجده في القائمة.', style: TextStyle(color: Colors.black54, fontSize: 12))),
        ReorderableListView(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          onReorder: (a, b) {
            final l = [...mine];
            final it = l.removeAt(a);
            l.insert(b > a ? b - 1 : b, it);
            _call('/api/worker/settings', {'order': [for (final x in l) x['id']]});
          },
          children: [
            for (final x in mine)
              ListTile(
                key: Key('own_${x['id']}'),
                contentPadding: EdgeInsets.zero,
                leading: Text(x['icon'].toString(), style: const TextStyle(fontSize: 28)),
                title: Text(x['name'].toString(), style: const TextStyle(fontWeight: FontWeight.w700)),
                subtitle: Text('${money(x['price'] as num)} ريال'),
                trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                  IconButton(tooltip: 'تعديل', onPressed: _busy ? null : () => _edit(x), icon: const Icon(Icons.edit_outlined)),
                  IconButton(key: Key('own_del_${x['id']}'), tooltip: 'حذف', onPressed: _busy ? null : () async { if (await confirmSheet(context, 'تحذف «${x['name']}»؟', yes: 'احذف', no: 'أبقِها')) _call('/api/worker/myservice', {'remove': x['id']}); }, icon: const Icon(Icons.delete_outline, color: Color(0xFFC5392B))),
                ]),
              ),
          ],
        ),
        const SizedBox(height: 8),
        const Text('خدمات المنصة', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
        const Text('اضبط السعر بـ ± واضغط على الخدمة لإيقافها أو تفعيلها.', style: TextStyle(fontSize: 12, color: Colors.black54)),
        const SizedBox(height: 8),
        CashierPanel(craft: (w['craft'] ?? 'other').toString(), worker: w, showCar: false, save: (b) async { try { await Api.post('/api/worker/prices', b); await session.refresh(); } on ApiError catch (_) {} }),
      ]),
    );
  }
}

import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'hub.dart';

/// القائمة التشاركية: خدمات اقترحها الفنيون والمحلات، تعتمدها الإدارة فتدخل قائمة الحرفة للجميع.
class ServicesAdminScreen extends StatefulWidget {
  const ServicesAdminScreen({super.key});

  @override
  State<ServicesAdminScreen> createState() => _ServicesAdminScreenState();
}

class _ServicesAdminScreenState extends State<ServicesAdminScreen> {
  List<Map<String, dynamic>>? items;
  String? err;

  @override
  void initState() {
    super.initState();
    final c = Api.peek('/api/admin/services?status=pending');
    if (c != null) _apply(c);
    load();
  }

  void _apply(Map<String, dynamic> j) => setState(() { items = ((j['items'] ?? []) as List).cast<Map<String, dynamic>>(); err = null; });

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/services?status=pending');
      if (mounted) _apply(j);
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _act(Map<String, dynamic> it, String act) async {
    try {
      await Api.post('/api/admin/services/${it['id']}/$act', {});
      await load();
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: hubBar(context, AppBar(title: const Text('الخدمات المقترحة'))),
        body: err != null
            ? Center(child: Text(err!))
            : items == null
                ? const Center(child: CircularProgressIndicator())
                : items!.isEmpty
                    ? const Center(child: Text('لا خدمات مقترحة الآن'))
                    : ListView(padding: const EdgeInsets.all(12), children: [
                        for (final it in items!)
                          Card(
                            key: Key('svc_${it['id']}'),
                            child: ListTile(
                              leading: Text(it['icon'] ?? '🛠️', style: const TextStyle(fontSize: 28)),
                              title: Text('${it['name']} — ${it['price']} ريال'),
                              subtitle: Text('${it['craftName'] ?? it['craft']} · اقترحه ${(it['by'] ?? {})['name'] ?? ''}'),
                              trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                                IconButton(key: Key('svc_ok_${it['id']}'), icon: const Icon(Icons.check_circle, color: Colors.green), onPressed: () => _act(it, 'approve')),
                                IconButton(key: Key('svc_no_${it['id']}'), icon: const Icon(Icons.cancel, color: Colors.redAccent), onPressed: () => _act(it, 'reject')),
                              ]),
                            ),
                          ),
                      ]),
      );
}

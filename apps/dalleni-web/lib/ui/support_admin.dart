import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'hub.dart';
import 'ext.dart';
import 'ops_request.dart';
import '../main.dart' show session;

/// رسائل العملاء: كل ما وصل المشرفين أو الإدارة، والإدارة ترد على أي منها.
class SupportAdminScreen extends StatefulWidget {
  const SupportAdminScreen({super.key});

  @override
  State<SupportAdminScreen> createState() => _SupportAdminScreenState();
}

class _SupportAdminScreenState extends State<SupportAdminScreen> {
  List<Map<String, dynamic>>? threads;
  String? err;
  final _ctl = <String, TextEditingController>{};

  @override
  void initState() {
    super.initState();
    final c = Api.peek('/api/admin/support');
    if (c != null) _apply(c);
    load();
  }

  void _apply(Map<String, dynamic> j) => setState(() { threads = ((j['threads'] ?? []) as List).cast<Map<String, dynamic>>(); err = null; });

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/support');
      if (mounted) _apply(j);
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _reply(Map<String, dynamic> t) async {
    final c = _ctl[t['userId']]; final text = c?.text.trim() ?? '';
    if (text.isEmpty) return;
    try {
      await Api.post('/api/admin/support/${t['userId']}', {'text': text});
      c!.clear();
      await load();
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: hubBar(context, AppBar(title: const Text('رسائل العملاء'), actions: [IconButton(onPressed: load, icon: const Icon(Icons.refresh))])),
        body: err != null
            ? Center(child: Text(err!))
            : threads == null
                ? const Center(child: CircularProgressIndicator())
                : threads!.isEmpty
                    ? const Center(child: Text('لا رسائل'))
                    : ListView(padding: const EdgeInsets.all(12), children: [
                        for (final t in threads!)
                          Card(
                            key: Key('sup_${t['userId']}'),
                            child: Padding(
                              padding: const EdgeInsets.all(12),
                              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                Text('${t['name']} ← ${t['to']}${(t['unread'] ?? 0) > 0 ? ' · ${t['unread']} جديدة' : ''}', style: const TextStyle(fontWeight: FontWeight.w800)),
                                for (final m in ((t['messages'] ?? []) as List).cast<Map<String, dynamic>>().reversed.take(5).toList().reversed)
                                  Padding(padding: const EdgeInsets.only(top: 4), child: Text('${m['from'] == 'user' ? '' : '↩ '}${m['text']}', style: TextStyle(color: m['from'] == 'user' ? null : Colors.blue))),
                                Wrap(spacing: 8, children: [
                                  if (t['requestId'] != null && const ['owner', 'ops'].contains(session.user?['staff']?['role'])) FilledButton(key: Key('sup_req_${t['userId']}'), style: FilledButton.styleFrom(minimumSize: const Size(0, 40), backgroundColor: const Color(0xFFFFD13C), foregroundColor: const Color(0xFF1A2033)), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => OpsRequestScreen(requestId: '${t['requestId']}'))), child: const Text('طلبها', style: TextStyle(fontWeight: FontWeight.w900))),
                                  if (t['phone'] != null) OutlinedButton(key: Key('sup_call_${t['userId']}'), style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)), onPressed: () => openExternal(waUrl('${t['phone']}')), child: const Text('واتساب')),
                                ]),
                                Row(children: [
                                  Expanded(child: TextField(key: Key('sup_text_${t['userId']}'), controller: _ctl.putIfAbsent('${t['userId']}', () => TextEditingController()), decoration: InputDecoration(hintText: tr('اكتب الرد')))),
                                  IconButton(key: Key('sup_send_${t['userId']}'), icon: const Icon(Icons.send), onPressed: () => _reply(t)),
                                ]),
                              ]),
                            ),
                          ),
                      ]),
      );
}

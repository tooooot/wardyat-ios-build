import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'case_screen.dart';

/// شكاوى مفتوحة على الفني: زر واحد يفتح المحادثة من أولها
class WorkerComplaints extends StatefulWidget {
  const WorkerComplaints({super.key});
  @override
  State<WorkerComplaints> createState() => _WorkerComplaintsState();
}

class _WorkerComplaintsState extends State<WorkerComplaints> {
  List<Map<String, dynamic>> items = const [];

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/me/notices');
      final l = ((j['items'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).where((x) => x['kind'] == 'work_ticket').toList();
      if (mounted) setState(() => items = l);
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) => Column(children: [
        for (final t in items)
          Card(
            color: const Color(0xFFFDE0DC),
            margin: const EdgeInsets.only(top: 8),
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text('شكوى على عملك · ${t['customerName'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w900, color: Color(0xFFB3261E))),
                const SizedBox(height: 8),
                FilledButton.icon(key: Key('wc_${t['requestId']}'), onPressed: () => openCase(context, '${t['requestId']}').then((_) => load()), icon: const Icon(Icons.forum_outlined), label: const Text('محادثة الشكوى')),
              ]),
            ),
          ),
      ]);
}

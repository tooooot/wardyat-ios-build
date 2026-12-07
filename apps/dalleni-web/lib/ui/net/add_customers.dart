// «أضف عملاءك»: رسالة باسم المحل فيها رابطه، يرسلها صاحبه بيده من واتساب. لا يُحفظ رقم العميل عندنا.
import '../send_invite.dart';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../native.dart';
import '../ext.dart';
import 'add_people.dart' show parsePeople;
import 'common.dart';

/// 05xxxxxxxx ← 9665xxxxxxxx
String waNumber(String phone) {
  var p = phone.replaceAll(RegExp(r'\D'), '');
  if (p.startsWith('00')) p = p.substring(2);
  if (p.startsWith('05')) p = '966${p.substring(1)}';
  if (p.startsWith('5') && p.length == 9) p = '966$p';
  return p;
}

class AddCustomersScreen extends StatefulWidget {
  const AddCustomersScreen({super.key, required this.shopName, required this.link});
  final String shopName;
  final String link;
  @override
  State<AddCustomersScreen> createState() => _AddCustomersState();
}

class _AddCustomersState extends State<AddCustomersScreen> {
  final List<Map<String, String>> people = [];
  final Set<String> sent = {};

  String get message => 'السلام عليكم، معكم ${widget.shopName}. اطلب الصيانة من محلنا عبر تطبيق معلم:\n${widget.link}';

  Future<void> _contact() async {
    final c = await Native.pickContactFn();
    if (!mounted) return;
    if (c == null) return toast(context, 'تعذّر فتح جهات الاتصال${Native.pickNote.isEmpty ? '' : ' (${Native.pickNote})'}. ألصق قائمة');
    setState(() => people.add({'name': (c['name'] ?? '').isEmpty ? c['phone']! : c['name']!, 'phone': c['phone']!}));
  }

  Future<void> _paste() async {
    final text = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('ألصق قائمة'),
        content: TextField(key: const Key('cu_paste'), controller: text, maxLines: 6, decoration: InputDecoration(hintText: tr('سطر لكل عميل: الاسم 0555555555'))),
        actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), TextButton(key: const Key('cu_paste_ok'), onPressed: () => Navigator.pop(ctx, true), child: const Text('تم'))],
      ),
    );
    if (ok == true && mounted) setState(() => people.addAll(parsePeople(text.text)));
  }

  @override
  Widget build(BuildContext context) {
    final next = people.where((p) => !sent.contains(p['phone'])).firstOrNull;
    return Scaffold(
      appBar: AppBar(title: const Text('أضف عملاءك')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        const Text('تصلهم دعوة باسم محلك. من يطلب من رابطك يُحسب لمحلك.', style: TextStyle(color: muted)),
        const SizedBox(height: 10),
        if (people.isEmpty) GuideButton('من جهات الاتصال', key: const Key('cu_contacts'), onPressed: _contact) else OutlinedButton.icon(key: const Key('cu_contacts'), onPressed: _contact, icon: const Icon(Icons.contacts_outlined), label: const Text('من جهات الاتصال')),
        TextButton(key: const Key('cu_paste_btn'), onPressed: _paste, child: const Text('ألصق قائمة')),
        for (final p in people)
          InfoRow(
            icon: sent.contains(p['phone']) ? Icons.check_circle : Icons.person_outline,
            title: p['name']!,
            sub: '⁦${p['phone']}⁩',
            trailing: Row(mainAxisSize: MainAxisSize.min, children: [
              if (identical(p, next)) const Padding(padding: EdgeInsetsDirectional.only(end: 6), child: GuideDot()),
              FilledButton(
                key: Key('cu_wa_${p['phone']}'),
                style: FilledButton.styleFrom(backgroundColor: const Color(0xFF25D366), foregroundColor: Colors.white, minimumSize: const Size(84, 48)),
                onPressed: () async {
                  await safeOpen(context, 'https://wa.me/${waNumber(p['phone']!)}?text=${Uri.encodeComponent(message)}', error: 'تعذّر فتح واتساب على جوالك');
                  if (context.mounted && await confirmDidSend(context, p['name'] ?? '') && mounted) setState(() => sent.add(p['phone']!));
                },
                child: const Text('واتساب'),
              ),
            ]),
          ),
      ]),
    );
  }
}

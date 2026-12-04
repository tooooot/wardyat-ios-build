// حساب استلام العمولة: يكتبه المالك في «المالية»، ويراه الفني عند «سدّدت» وينسخه.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:flutter/services.dart';
import '../../api.dart';
import 'common.dart';

String ibanSpaced(String s) => s.replaceAllMapped(RegExp(r'.{4}'), (m) => '${m[0]} ').trim();

/// ما يراه الفني: الاسم والبنك والآيبان وزر نسخ
class PayToCard extends StatelessWidget {
  const PayToCard({super.key, required this.payTo});
  final Map? payTo;
  @override
  Widget build(BuildContext context) {
    final p = payTo;
    if (p == null) return const Text('حوّل أو ادفع للإدارة، ثم أرفق الإيصال', style: TextStyle(color: muted));
    return PersonCard(
      icon: Icons.account_balance,
      title: '${p['name']}${'${p['bank'] ?? ''}'.isEmpty ? '' : ' · ${p['bank']}'}',
      sub: '\u2066${ibanSpaced('${p['iban']}')}\u2069',
      action: 'انسخ',
      actionKey: const Key('copy_iban'),
      onAction: () async {
        await Clipboard.setData(ClipboardData(text: '${p['iban']}'));
        if (context.mounted) toast(context, 'نُسخ الآيبان');
      },
    );
  }
}

/// ما يراه المالك في «المالية»
class PayToAdmin extends StatefulWidget {
  const PayToAdmin({super.key, required this.payTo, required this.onSaved});
  final Map? payTo;
  final Future<void> Function() onSaved;
  @override
  State<PayToAdmin> createState() => _PayToAdminState();
}

class _PayToAdminState extends State<PayToAdmin> {
  Future<void> _edit() async {
    final name = TextEditingController(text: '${widget.payTo?['name'] ?? ''}');
    final bank = TextEditingController(text: '${widget.payTo?['bank'] ?? ''}');
    final iban = TextEditingController(text: '${widget.payTo?['iban'] ?? ''}');
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.of(ctx).viewInsets.bottom),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Text('حساب استلام العمولة', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
          TextField(key: const Key('payto_name'), controller: name, decoration: const InputDecoration(labelText: 'اسم صاحب الحساب')),
          TextField(key: const Key('payto_bank'), controller: bank, decoration: const InputDecoration(labelText: 'البنك')),
          TextField(key: const Key('payto_iban'), controller: iban, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'الآيبان', hintText: 'SA…')),
          const SizedBox(height: 12),
          FilledButton(key: const Key('payto_save'), onPressed: () => Navigator.pop(ctx, true), child: const Text('حفظ')),
        ]),
      ),
    );
    if (ok != true || !mounted) return;
    final j = await call(context, () => Api.post('/api/admin/finance/payto', {'name': name.text.trim(), 'bank': bank.text.trim(), 'iban': iban.text.trim()}));
    if (j != null) await widget.onSaved();
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.payTo;
    return PersonCard(
      icon: Icons.account_balance,
      title: p == null ? 'لا آيبان للفنيين بعد' : '${p['name']}${'${p['bank'] ?? ''}'.isEmpty ? '' : ' · ${p['bank']}'}',
      sub: p == null ? 'الفني لا يعرف أين يحوّل' : '\u2066${ibanSpaced('${p['iban']}')}\u2069',
      action: p == null ? 'أضف' : 'تغيير',
      actionKey: const Key('payto_edit'),
      onAction: _edit,
    );
  }
}

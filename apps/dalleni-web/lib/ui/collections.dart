// التحصيل: المحل ثم المشرف يلاحقان إيصال الفني (لا ماله)، والمدير يرى الكل ويتحقق من وصول المبلغ.
// الرسالة يرسلها صاحبها بيده بلغة الفني.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import '../main.dart' show navy;
import 'ext.dart';
import 'finance_admin.dart';
import 'net/common.dart';
import 'worker_home.dart' show pickReceipt;
import 'hub.dart';

const _stage = {'worker': 'عند الفني', 'shop': 'عند المحل', 'supervisor': 'عند المشرف', 'manager': 'عند الإدارة'};

class CollectionsScreen extends StatefulWidget {
  const CollectionsScreen({super.key});
  @override
  State<CollectionsScreen> createState() => _CollectionsState();
}

class _CollectionsState extends State<CollectionsScreen> {
  Map<String, dynamic>? data;
  String? err;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/me/collections');
      if (mounted) setState(() { data = j; err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _post(String path, Map<String, dynamic> body, [String? done]) async {
    final j = await call(context, () => Api.post(path, body));
    if (j == null || !mounted) return;
    if (done != null) toast(context, j['duplicate'] == true ? 'رُفع، لكن هذه الصورة رُفعت من قبل' : done);
    await load();
  }

  Future<void> _contact(Map<String, dynamic> i, String how) async {
    await safeOpen(context, how == 'call' ? 'tel:+${i['phone']}' : '${i['wa']}');
    if (mounted) await _post('/api/me/collections/${i['workerId']}/contact', {'how': how});
  }

  Future<void> _receipt(Map<String, dynamic> i) async {
    final img = await pickReceipt();
    if (img == null || !mounted) return;
    final amount = TextEditingController(text: '${i['amount']}');
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('إيصال ${i['name']}'),
        content: TextField(key: const Key('col_amount'), controller: amount, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'المبلغ في الإيصال (ريال)')),
        actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), TextButton(key: const Key('col_send'), onPressed: () => Navigator.pop(ctx, true), child: const Text('أرسله للإدارة'))],
      ),
    );
    if (ok != true || !mounted) return;
    await _post('/api/me/collections/${i['workerId']}/receipt', {'amount': num.tryParse(amount.text.trim()) ?? 0, 'image': img}, 'وصل الإيصال للإدارة');
  }

  Widget _card(Map<String, dynamic> i, Map<String, dynamic> langs) {
    final yours = i['yours'] == true;
    final last = i['lastContact'] == null ? null : Map<String, dynamic>.from(i['lastContact'] as Map);
    final left = i['daysLeft'];
    return Card(
      key: Key('col_${i['workerId']}'),
      margin: const EdgeInsets.symmetric(vertical: 5),
      color: yours ? taskFill : null,
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text('${i['name']} · ${i['amount']} ريال', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800))),
            Text(_stage[i['stage']] ?? '', style: TextStyle(color: yours ? guideRed : muted, fontWeight: FontWeight.w800)),
          ]),
          Text([if (i['shop'] != null) '${i['shop']}', '${i['orders']} طلبات', 'منذ ${i['days']} يوم', if (left != null && yours) 'باقي $left يوم قبل أن تنتقل', if (i['blocked'] == true) 'متوقف عن الطلبات'].join(' · '), style: const TextStyle(color: muted)),
          if (i['covered'] == true) const Text('رُفع إيصاله وينتظر تأكيد الإدارة', style: TextStyle(color: Color(0xFF12805C), fontWeight: FontWeight.w800)),
          if (i['rejected'] == true) const Text('آخر إيصال لم يصل مبلغه', style: TextStyle(color: guideRed, fontWeight: FontWeight.w800)),
          if (last != null) Text('آخر متابعة: ${last['by']} (${last['how'] == 'call' ? 'اتصال' : 'واتساب'})', style: const TextStyle(fontSize: 13, color: muted)),
          if (i['covered'] != true) ...[
            Row(children: [
              const Text('لغته: '),
              DropdownButton<String>(
                key: Key('col_lang_${i['workerId']}'),
                value: '${i['lang']}',
                items: [for (final l in langs.entries) DropdownMenuItem(value: l.key, child: Text('${l.value}'))],
                onChanged: (v) => _post('/api/me/collections/${i['workerId']}/lang', {'lang': v}),
              ),
            ]),
            Wrap(spacing: 8, runSpacing: 6, children: [
              if (i['wa'] != null) FilledButton(key: Key('col_wa_${i['workerId']}'), style: FilledButton.styleFrom(backgroundColor: const Color(0xFF25D366), foregroundColor: Colors.white, minimumSize: const Size(96, 46)), onPressed: () => _contact(i, 'whatsapp'), child: const Text('أرسل له بلغته')),
              if (i['phone'] != null) OutlinedButton(onPressed: () => _contact(i, 'call'), child: const Text('اتصال')),
              OutlinedButton.icon(key: Key('col_up_${i['workerId']}'), onPressed: () => _receipt(i), icon: const Icon(Icons.receipt_long_outlined, color: navy), label: const Text('ارفع الإيصال')),
            ]),
          ],
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final d = data;
    final items = d == null ? <Map<String, dynamic>>[] : maps(d['items']);
    final langs = d == null ? <String, dynamic>{} : Map<String, dynamic>.from(d['langs'] as Map);
    return Scaffold(
      appBar: hubBar(context, AppBar(title: const Text('التحصيل'))),
      body: d == null
          ? Center(child: err == null ? const CircularProgressIndicator() : Text(err!))
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(key: const Key('collections'), padding: const EdgeInsets.all(14), children: [
                const Text('المال يحوّله الفني لحساب الإدارة. دورك أن تلاحقه وترفع صورة الإيصال، ولا تستلم منه نقداً.', style: TextStyle(color: muted)),
                if (d['canToggle'] == true) ...[
                  SwitchListTile(
                    key: const Key('col_enforce'),
                    contentPadding: EdgeInsets.zero,
                    title: const Text('تفعيل العقوبات', style: TextStyle(fontWeight: FontWeight.w800)),
                    subtitle: const Text('إيقاف الفني بعد 8 أيام، وحجز حصة المحل ثم المشرف. فعّلها بعد وصول هذه النسخة للمحلات.'),
                    value: d['enforce'] == true,
                    onChanged: (v) => _post('/api/me/collections-enforce', {'on': v}),
                  ),
                  InfoRow(icon: Icons.account_balance_wallet_outlined, title: 'الإيصالات المنتظرة تأكيدك', sub: 'في صفحة المالية', onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const FinanceAdminScreen())).then((_) => load())),
                ],
                if (items.isEmpty) const Padding(padding: EdgeInsets.all(40), child: Center(child: Text('لا عمولات مستحقة ✓', key: Key('col_empty')))),
                for (final i in items) _card(i, langs),
              ]),
            ),
    );
  }
}

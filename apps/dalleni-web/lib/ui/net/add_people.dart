// الإضافة للجميع (المدير، المشرف، المحل، المؤسسة): من جهات الاتصال أو كتابة أو لصق ← ثم «أرسل بالواتساب» لكل اسم.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../../native.dart';
import '../ext.dart';
import '../send_invite.dart';
import 'common.dart';
import 'person_card.dart';

/// إعداد عرض البطاقات: من أين تُجلب بطاقات الأشخاص، ودورهم، ومسارات إجراءاتهم
class PersonCards {
  const PersonCards({required this.path, required this.role, this.api, this.owner = false});
  final String path;
  final String role;
  /// null = المدير ومشرفه: البطاقة كاملة بمسارات الإدارة
  final PersonApi? api;
  final bool owner;
}

class AddPeopleScreen extends StatefulWidget {
  const AddPeopleScreen({super.key, required this.title, required this.listPath, required this.addPath, required this.sentPath, this.extra = const {}, this.only, this.cards});
  final String title;
  final String listPath;
  final String addPath;
  final String Function(String id) sentPath;
  final Map<String, dynamic> extra;
  final String? only; // نوع الدعوة المعروض (للإدارة)
  /// إن وُجد: تُعرض الدعوات بطاقات متابعة (المرحلة، التذكير، الاتصال، الرابط، فيديو المهام، الحذف) بدل قائمة وواتساب فقط
  final PersonCards? cards;
  @override
  State<AddPeopleScreen> createState() => _AddPeopleState();
}

/// «الاسم 0555555555» أو العكس، بالأرقام العربية أيضاً
List<Map<String, String>> parsePeople(String text) {
  const ar = '٠١٢٣٤٥٦٧٨٩';
  const fa = '۰۱۲۳۴۵۶۷۸۹';
  final t = text.split('').map((c) {
    var i = ar.indexOf(c);
    if (i < 0) i = fa.indexOf(c);
    return i >= 0 ? '$i' : c;
  }).join();
  final out = <Map<String, String>>[];
  for (final line in t.split('\n')) {
    final m = RegExp(r'\+?\d[\d \-()]{7,}').firstMatch(line);
    if (m == null) continue;
    final phone = m.group(0)!.replaceAll(RegExp(r'[^\d+]'), '');
    final name = line.replaceFirst(m.group(0)!, ' ').replaceAll(RegExp(r'[,،:;|\t]+'), ' ').trim();
    out.add({'name': name.isEmpty ? phone : name, 'phone': phone});
  }
  return out;
}

class _AddPeopleState extends State<AddPeopleScreen> {
  List<Map<String, dynamic>> sentList = [];
  List<Map<String, dynamic>> cardItems = [];
  List<String> reasons = [];
  final List<Map<String, String>> pending = [];
  bool busy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final c = widget.cards;
    if (c != null) {
      final k = await call(context, () => Api.get(c.path));
      if (k == null || !mounted) return;
      setState(() {
        cardItems = maps(k['items']).where((x) => x['state'] != 'linked' && x['state'] != 'tasked').toList();
        reasons = ((k['reasons'] as List?) ?? const []).cast<String>();
      });
      return;
    }
    final j = await call(context, () => Api.get(widget.listPath));
    if (j == null || !mounted) return;
    setState(() => sentList = maps(j['items'] ?? j['invites']).where((i) => widget.only == null || i['type'] == widget.only).toList());
  }

  Future<void> _contact() async {
    final c = await Native.pickContactFn();
    if (!mounted) return;
    if (c == null) return toast(context, 'لم تُضف جهة اتصال${Native.pickNote.isEmpty ? '' : ' (${Native.pickNote})'}. اكتب الاسم والرقم');
    await _one({'name': (c['name'] ?? '').isEmpty ? c['phone']! : c['name']!, 'phone': c['phone']!});
  }

  /// الفني: بلا قائمة انتظار ولا زر ثانٍ، يُضاف وتُفتح رسالته مباشرة (والإرسال بيدك في واتساب)
  bool get _quick => widget.cards?.role == 'worker';

  Future<void> _one(Map<String, String> p) async {
    setState(() => pending.add(p));
    if (!_quick) return;
    final j = await _add();
    final added = maps(j?['added']);
    if (mounted && added.length == 1 && added.first['wa'] != null) await _send(added.first);
  }

  Future<void> _type() async {
    final name = TextEditingController(), phone = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('الاسم والجوال'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(key: const Key('np_name'), controller: name, autofocus: true, textInputAction: TextInputAction.next, decoration: InputDecoration(labelText: tr('الاسم'))),
          TextField(key: const Key('np_phone'), controller: phone, onSubmitted: (_) => Navigator.pop(ctx, true), keyboardType: TextInputType.phone, decoration: InputDecoration(labelText: tr('الجوال'), hintText: '05xxxxxxxx')),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
          TextButton(key: const Key('np_ok'), onPressed: () => Navigator.pop(ctx, true), child: Text(_quick ? 'أضف وأرسل' : 'تم')),
        ],
      ),
    );
    if (ok == true && mounted && phone.text.trim().isEmpty) return toast(context, 'اكتب رقم الجوال');
    if (ok == true && mounted) await _one({'name': name.text.trim(), 'phone': phone.text.trim()});
  }

  Future<void> _paste() async {
    final text = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('ألصق قائمة'),
        content: TextField(key: const Key('np_paste'), controller: text, maxLines: 6, decoration: InputDecoration(hintText: tr('سطر لكل شخص: الاسم 0555555555'))),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
          TextButton(key: const Key('np_paste_ok'), onPressed: () => Navigator.pop(ctx, true), child: const Text('تم')),
        ],
      ),
    );
    if (ok == true && mounted) setState(() => pending.addAll(parsePeople(text.text)));
  }

  Future<Map<String, dynamic>?> _add() async {
    setState(() => busy = true);
    final j = await call(context, () => Api.post(widget.addPath, {...widget.extra, 'items': pending}));
    if (!mounted) return null;
    setState(() => busy = false);
    if (j == null) return null;
    final failed = maps(j['failed']);
    setState(pending.clear);
    if (failed.isNotEmpty) toast(context, 'تعذّر: ${failed.map((f) => '${f['name']} (${f['error']})').join('، ')}');
    await _load();
    return j;
  }

  Future<void> _send(Map<String, dynamic> i) async {
    await sendInvite(context, i['wa'].toString());
    if (!mounted || !await confirmDidSend(context, '${i['name']}')) return;
    final sres = await call(context, () => Api.post(widget.sentPath(i['id'].toString()), {}));
    if (mounted) await offerNextStage(context, sres, '${i['name']}', widget.sentPath(i['id'].toString()));
    if (mounted) await _load();
  }

  static const _status = {'new': 'لم يُرسل', 'sent': 'أُرسلت الدعوة', 'opened': 'فتح الرابط', 'setup': 'سجّل ولم يكمل', 'linked': 'مرتبط ✓'};

  @override
  Widget build(BuildContext context) {
    final next = widget.cards != null ? cardItems.where((i) => i['state'] == 'new').firstOrNull : sentList.where((i) => i['status'] == 'new').firstOrNull;
    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        if (pending.isEmpty && next == null)
          GuideButton('من جهات الاتصال', key: const Key('np_contacts'), onPressed: _contact)
        else
          OutlinedButton.icon(key: const Key('np_contacts'), onPressed: _contact, icon: const Icon(Icons.contacts_outlined), label: const Text('من جهات الاتصال')),
        Wrap(alignment: WrapAlignment.center, children: [
          TextButton(key: const Key('np_type'), onPressed: _type, child: const Text('أكتب الاسم والرقم')),
          TextButton(key: const Key('np_paste_btn'), onPressed: _paste, child: const Text('ألصق قائمة')),
        ]),
        for (final p in pending)
          InfoRow(icon: Icons.person_outline, title: p['name']!.isEmpty ? p['phone']! : p['name']!, sub: '⁦${p['phone']}⁩',
              trailing: IconButton(icon: const Icon(Icons.close), onPressed: () => setState(() => pending.remove(p)))),
        if (pending.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: GuideButton('أضف ${pending.length}', key: const Key('np_add'), onPressed: busy ? null : _add)),
        if (widget.cards != null && cardItems.isNotEmpty) ...[
          const Padding(padding: EdgeInsets.only(top: 18, bottom: 8), child: Text('متابعة من أضفتَهم', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17))),
          for (final i in cardItems)
            PersonActionCard(key: ValueKey('${i['id']}:${i['state']}:${i['stage']}'), role: widget.cards!.role, i: i, reasons: reasons, owner: widget.cards!.owner, api: widget.cards!.api, onChanged: _load),
        ],
        if (widget.cards == null && sentList.isNotEmpty) const Padding(padding: EdgeInsets.only(top: 18, bottom: 4), child: Text('لكل واحد رسالة باسمه', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17))),
        if (widget.cards == null)
        for (final i in sentList)
          InfoRow(
            icon: i['status'] == 'linked' ? Icons.check_circle : Icons.person,
            title: '${i['name']}',
            sub: '${ltr(i['phone'])} · ${_status[i['status']] ?? i['status']}${i['error'] != null ? '\n${i['error']}' : ''}',
            trailing: i['status'] == 'linked'
                ? null
                : Row(mainAxisSize: MainAxisSize.min, children: [
                    if (identical(i, next)) const Padding(padding: EdgeInsetsDirectional.only(end: 6), child: GuideDot()),
                    FilledButton(
                      key: Key('wa_${i['id']}'),
                      style: FilledButton.styleFrom(backgroundColor: const Color(0xFF25D366), foregroundColor: Colors.white, minimumSize: const Size(84, 48)),
                      onPressed: () => _send(i),
                      child: const Text('واتساب'),
                    ),
                  ]),
          ),
      ]),
    );
  }
}

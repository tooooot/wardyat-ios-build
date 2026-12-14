// «تحكّم»: ما في عهدته، ثم قرارك، ثم البدلاء الجاهزون، ثم سجله. كل إجراء بسبب
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../widgets.dart' show confirmSheet;
import 'common.dart';
import 'view_as.dart';
import 'link_shop.dart';
import '../case_screen.dart' show openCase;

const _red = Color(0xFFC62828), _amber = Color(0xFFE67700), _green = Color(0xFF12805C);
const kControlStatus = {'frozen': 'مجمّد حتى يبرر', 'active': 'يعمل', 'pending': 'لم يُعتمد بعد', 'suspended': 'موقوف مؤقتاً', 'unapproved': 'أُلغي اعتماده', 'banned': 'محظور'};
const _actions = {
  'hold': ('جمّده حتى يبرر تأخره', Icons.ac_unit, _amber),
  'release': ('أعده من التجميد', Icons.play_circle_outline, _green),
  'ask_suspend': ('اطلب إيقافه من المدير', Icons.report_outlined, _amber),
  'suspend': ('أوقفه مؤقتاً', Icons.pause_circle_outline, _amber),
  'resume': ('أعده للعمل', Icons.play_circle_outline, _green),
  'approve': ('أعد اعتماده', Icons.verified_outlined, _green),
  'unapprove': ('ألغِ اعتماده', Icons.person_off_outlined, _amber),
  'ban': ('احظره (لا يعود برقمه)', Icons.block, _red),
  'unban': ('ارفع الحظر', Icons.lock_open, _green),
  'delete': ('احذفه', Icons.delete_outline, _red),
};
const _reasons = {
  'ask_suspend': ['شكاوى العملاء', 'تأخر متكرر', 'لا يرد', 'سلوك غير لائق'],
  'hold': ['تأخر ولم يحضر', 'لم يرد على الملاحقة', 'سحب طلبات متكرر'],
  'suspend': ['شكاوى العملاء', 'تأخر متكرر', 'لا يرد', 'عليه مستحقات'],
  'unapprove': ['بيانات غير صحيحة', 'لم يعد يعمل معنا', 'لا يلتزم'],
  'ban': ['احتيال', 'أخذ المال خارج التطبيق', 'إساءة للعميل', 'مخالفات متكررة'],
  'delete': ['طلب الحذف', 'سجل مكرر', 'سجل تجريبي', 'لم يعد يعمل معنا'],
};

class ControlScreen extends StatefulWidget {
  const ControlScreen({super.key, required this.role, required this.id, required this.name, this.embedded = false, this.onChanged, this.onDelete});
  final String role, id, name;
  /// داخل بطاقة الشخص: بلا صفحة مستقلة
  final bool embedded;
  final VoidCallback? onChanged;
  /// المشرف المضاف للفريق: الحذف يمر بقسم «الصلاحيات والحذف» في بطاقته لا من هنا
  final VoidCallback? onDelete;
  @override
  State<ControlScreen> createState() => _ControlScreenState();
}

class _ControlScreenState extends State<ControlScreen> {
  Map<String, dynamic>? v;
  bool busy = false;
  String get path => '/api/admin/control/${widget.role}/${widget.id}';

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    final j = await call(context, () => Api.get(path));
    if (j != null && mounted) setState(() => v = j);
  }

  Future<void> _post(Map<String, dynamic> body) async {
    setState(() => busy = true);
    final j = await call(context, () => Api.post(path, body));
    if (!mounted) return;
    setState(() => busy = false);
    if (j == null) return;
    if (j['gone'] == true) {
      widget.embedded ? widget.onChanged?.call() : Navigator.pop(context);
      return;
    }
    toast(context, 'تم، وسُجّل في سجله');
    await load();
    widget.onChanged?.call();
  }

  Future<String?> _why(String action) {
    final other = TextEditingController();
    return showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: EdgeInsets.fromLTRB(14, 14, 14, 14 + MediaQuery.of(ctx).viewInsets.bottom),
          child: ListView(key: const Key('ctl_why'), shrinkWrap: true, children: [
            Text('${_actions[action]!.$1}: ما السبب؟', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800)),
            if (action == 'delete') const Text('الحذف لا رجعة فيه. يبقى له أثر مشفّر يعرّفنا به إن عاد.', style: TextStyle(color: _red)),
            for (var k = 0; k < _reasons[action]!.length; k++) ListTile(key: Key('why_$k'), title: Text(_reasons[action]![k]), onTap: () => Navigator.pop(ctx, _reasons[action]![k])),
            TextField(key: const Key('why_text'), controller: other, decoration: InputDecoration(hintText: tr('سبب آخر')), textInputAction: TextInputAction.done, onSubmitted: (t) { if (t.trim().isNotEmpty) Navigator.pop(ctx, t.trim()); }),
          ]),
        ),
      ),
    );
  }

  Future<void> _act(String action) async {
    if (action == 'delete' && widget.onDelete != null) { widget.onDelete!(); return; }
    if (!_reasons.containsKey(action)) {
      if (!await confirmSheet(context, '${_actions[action]!.$1}: ${widget.name}؟', yes: 'نعم')) return;
      return _post({'action': action});
    }
    final why = await _why(action);
    if (why != null && mounted) await _post({'action': action, 'reason': why});
  }

  Future<void> _force() async {
    final why = await _why('delete');
    if (why == null || !mounted) return;
    final near = v?['nearest'];
    String? pick = 'keep';
    if (near is Map) {
      // خيار نقل فنييه لأقرب محل بدل تركهم بلا محل
      pick = await showDialog<String>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text('حذف ${widget.name} نهائياً'),
          content: Text('له فنيون في فريقه. أقرب محل: «${near['name']}»${near['km'] != null ? ' · ${near['km']} كم' : ''}.'),
          actions: [
            FilledButton(key: const Key('force_move'), onPressed: () => Navigator.pop(ctx, 'move'), child: Text('احذفه وانقل فنييه إلى ${near['name']}')),
            OutlinedButton(key: const Key('force_keep'), onPressed: () => Navigator.pop(ctx, 'keep'), child: const Text('احذفه ويبقى فنيوه بلا محل')),
            TextButton(key: const Key('force_cancel'), onPressed: () => Navigator.pop(ctx), child: const Text('تراجع')),
          ],
        ),
      );
      if (pick == null || !mounted) return;
    } else if (!await confirmSheet(context, 'حذف ${widget.name} نهائياً؟ يبقى فنيوه بلا محل', yes: 'احذف')) {
      return;
    }
    await _post({'action': 'delete', 'reason': why, 'force': true, if (pick == 'move') 'moveTeam': true});
  }

  Future<void> _give(Map<String, dynamic> group, Map<String, dynamic> to) async {
    if (!await confirmSheet(context, '${group['title']}: ${to['name']}؟', yes: 'انقل')) return;
    final kind = '${group['kind']}';
    await _post(kind == 'job' ? {'action': 'reassign', 'jobId': group['jobId'], 'to': to['id']} : {'action': 'transfer', 'kind': kind, 'to': to['id']});
  }

  Future<void> _settle(Map dues) async {
    if (!await confirmSheet(context, 'استلمتَ ${dues['amount']} ريال من ${widget.name}؟ سجّل بعد وصول المال فعلاً.', yes: 'نعم استلمت')) return;
    final j = await call(context, () => Api.post('/api/admin/commissions/${dues['workerId']}/settle', {}));
    if (j != null && mounted) await load();
  }

  /// كل المحلات الأقرب فالأبعد: الاختيار لك حين لا يوجد قريب
  Future<void> _link(String workerId) async {
    if (await linkWorkerToShop(context, workerId, widget.name) && mounted) await load();
  }

  Widget _title(String t) => Padding(padding: const EdgeInsets.only(top: 18, bottom: 6), child: Text(t, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900)));

  @override
  Widget build(BuildContext context) {
    final d = v;
    if (d == null) {
      const wait = Center(child: Padding(padding: EdgeInsets.all(12), child: CircularProgressIndicator()));
      return widget.embedded ? wait : Scaffold(appBar: AppBar(title: Text('تحكّم: ${widget.name}')), body: wait);
    }
    final rows = <Widget>[
              Text('حالته: ${kControlStatus['${d['status']}'] ?? d['status']}', key: const Key('ctl_status'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              viewAsButton(context, d['userId']?.toString(), widget.name),
              if (d['banned'] is Map) Text('سبب الحظر: ${d['banned']['reason']}', style: const TextStyle(color: _red)),
              if (d['ask'] is Map) Card(child: ListTile(title: Text('المشرف ${d['ask']['by']} يطلب إيقافه'), subtitle: Text('${d['ask']['reason']}'), trailing: TextButton(key: const Key('ctl_dismiss'), onPressed: () => _post({'action': 'dismiss_ask'}), child: const Text('ارفض')))),
              if (d['acting'] != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text('${d['acting']}', key: const Key('ctl_acting'), style: const TextStyle(color: _amber, fontWeight: FontWeight.w800))),
              if (d['record'] is Map) ...[
                _title('أداؤه'),
                Wrap(key: const Key('ctl_record'), spacing: 8, runSpacing: 6, children: [
                  for (final (k, v) in [
                    ('أعماله', '${d['record']['jobs']}'),
                    ('تقييمه', d['record']['rating'] == null ? '—' : '${d['record']['rating']} ★ (${d['record']['ratingCount']})'),
                    ('مرات سُحب منه طلب', '${d['record']['late']}'),
                    ('بلاغات عليه', '${d['record']['tickets']} (ثبت ${d['record']['upheld']})'),
                    ('عملاء غير راضين', '${d['record']['red']}'),
                  ]) Chip(label: Text('$k: $v')),
                ]),
                if (d['record']['hold'] is Map) Text('مجمّد${d['record']['hold']['by'] != null ? ' بقرار ${d['record']['hold']['by']}' : ''}${d['record']['hold']['justified'] != null ? ' · مبرره: «${d['record']['hold']['justified']}»' : ' · لم يبرر بعد'}', style: const TextStyle(color: _amber, fontWeight: FontWeight.w700)),
                for (final j in maps(d['record']['justified'])) Text('• مبرر سابق: «${j['text']}»', style: const TextStyle(color: muted)),
              ],
              if (maps(d['invoices']).isNotEmpty) ...[
                _title('فواتيره'),
                for (final f in maps(d['invoices'])) Text('• ${f['label']}: ${switch ('${f['status']}') { 'paid' => 'مسدَّدة', 'overdue' => 'متأخرة ${f['due']} ريال', _ => 'عليه ${f['due']} ريال' }}${(f['disputed'] ?? 0) > 0 ? ' · قيد الاعتراض ${f['disputed']}' : ''}'),
              ],
              if (maps(d['requests']).isNotEmpty) ...[
                _title('طلباته'),
                for (final r in maps(d['requests'])) Card(child: ListTile(
                  key: Key('ctl_req_${r['id']}'),
                  dense: true,
                  leading: Icon(r['open'] == true ? Icons.pending_actions : r['sat'] == 'red' ? Icons.sentiment_dissatisfied : Icons.check_circle_outline, color: r['open'] == true ? _amber : r['sat'] == 'red' ? _red : _green),
                  title: Text('${r['craft']} · ${r['status']}${r['late'] == true ? ' · سُحب منه' : ''}', style: const TextStyle(fontWeight: FontWeight.w800)),
                  subtitle: Text('${r['who'] ?? ''}${(r['price'] ?? 0) > 0 ? ' · ${r['price']} ريال' : ''} · ${DateTime.fromMillisecondsSinceEpoch((r['at'] as num).toInt()).toString().substring(0, 10)}'),
                  trailing: const Icon(Icons.chevron_left),
                  onTap: () => openCase(context, '${r['id']}'),
                )),
              ],
              _title('في عهدته'),
              if (maps(d['holds']).isEmpty) const Text('لا شيء في عهدته', style: TextStyle(color: muted)),
              for (final h in maps(d['holds'])) Text('• ${h['n']} ${h['label']}', style: const TextStyle(fontSize: 16)),
              if (d['dues'] is Map) Padding(padding: const EdgeInsets.only(top: 8), child: OutlinedButton.icon(key: const Key('ctl_settle'), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)), onPressed: busy ? null : () => _settle(d['dues'] as Map), icon: const Icon(Icons.payments_outlined), label: Text('استلمتُ منه ${d['dues']['amount']} ريال'))),
              for (final g in maps(d['replacements'])) ...[
                _title('${g['title']}'),
                if (g['note'] != null) Text('${g['note']}', style: const TextStyle(color: _amber))
                else if (maps(g['items']).isEmpty) const Text('لا بديل مناسباً الآن', style: TextStyle(color: _amber)),
                for (final to in maps(g['items'])) Card(child: ListTile(key: Key('give_${g['kind']}_${to['id']}'), title: Text('${to['name']}', style: const TextStyle(fontWeight: FontWeight.w800)), subtitle: Text('${to['why']}'), trailing: const Icon(Icons.swap_horiz), onTap: busy ? null : () => _give(g, to))),
              ],
              _title('قرارك'),
              if (d['linkWorker'] != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: FilledButton.icon(key: const Key('ctl_link'), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)), onPressed: busy ? null : () => _link('${d['linkWorker']}'), icon: const Icon(Icons.storefront_outlined), label: const Text('اربطه بمحل'))),
              for (final a in (d['actions'] as List? ?? const []).cast<String>())
                if (_actions[a] != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: OutlinedButton.icon(
                      key: Key('ctl_$a'),
                      style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(50), foregroundColor: _actions[a]!.$3, side: BorderSide(color: _actions[a]!.$3)),
                      onPressed: busy || (a == 'delete' && d['canDelete'] != true && widget.onDelete == null) ? null : () => _act(a),
                      icon: Icon(_actions[a]!.$2),
                      label: Text(a == 'approve' && d['status'] == 'pending' ? 'وثّقه' : _actions[a]!.$1),
                    ),
                  ),
              if (d['canDelete'] != true && widget.onDelete == null && (d['actions'] as List? ?? const []).contains('delete')) const Text('الحذف يُفتح بعد تسليم عهدته.', style: TextStyle(color: muted)),
              if (d['canForce'] == true) Padding(padding: const EdgeInsets.only(top: 8), child: FilledButton.icon(key: const Key('ctl_force'), style: FilledButton.styleFrom(backgroundColor: _red, minimumSize: const Size.fromHeight(50)), onPressed: busy ? null : _force, icon: const Icon(Icons.delete_forever), label: const Text('احذفه وفك ربط فنييه'))),
              _title('سجله'),
              if (maps(d['history']).isEmpty) const Text('لا قرارات سابقة', style: TextStyle(color: muted)),
              for (final e in maps(d['history'])) Padding(padding: const EdgeInsets.only(bottom: 4), child: Text('${DateTime.fromMillisecondsSinceEpoch((e['t'] as num).toInt()).toString().substring(0, 16)} · ${e['text']}')),
    ];
    if (widget.embedded) return Column(key: const Key('control_list'), crossAxisAlignment: CrossAxisAlignment.start, children: [const Divider(height: 24), ...rows]);
    return Scaffold(
      appBar: AppBar(title: Text('تحكّم: ${widget.name}')),
      body: ListView(key: const Key('control_list'), padding: const EdgeInsets.all(14), children: rows),
    );
  }
}

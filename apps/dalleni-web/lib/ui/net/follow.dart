// «أُرسلت ولم ترتبط»: لماذا لم يسجّل، ومتى نعود إليه. الرسالة يرسلها صاحبها بيده.
import 'package:flutter/material.dart';
import '../widgets.dart';
import '../../api.dart';
import '../ext.dart';
import 'common.dart';
import '../send_invite.dart';

const _stages = [('sent', 'لم يفتح'), ('opened', 'فتح ولم يدخل'), ('setup', 'لم يكمل')];

/// لون اسم المدعو بحسب مرحلته: يعرف المدير أين وقف كل واحد بنظرة
const _stageColor = {'sent': Color(0xFFE67700), 'opened': Color(0xFFB8860B), 'setup': Color(0xFF1565C0)};

/// رحلة المدعو حتى أول مبلغ يقبضه فنيّه: أُرسلت ← فتح ← سجّل ← المهام ← أول فني ← قبض
Widget _journeyBar(String stage) {
  const labels = ['أُرسلت', 'فتح', 'سجّل', 'المهام', 'أول فني', 'قبض'];
  final at = const {'sent': 1, 'opened': 2, 'setup': 3}[stage] ?? 1;
  return Row(key: const Key('fw_bar'), children: [
    for (var k = 0; k < labels.length; k++)
      Expanded(
        child: Column(children: [
          Container(height: 7, margin: const EdgeInsets.symmetric(horizontal: 2), decoration: BoxDecoration(borderRadius: BorderRadius.circular(4), color: k < at ? const Color(0xFF2E9E5B) : k == at ? const Color(0xFFFB8C00) : const Color(0xFFDFE3EE))),
          const SizedBox(height: 3),
          Text(labels[k], style: TextStyle(fontSize: 10.5, fontWeight: k == at ? FontWeight.w900 : FontWeight.w400)),
        ]),
      ),
  ]);
}

class FollowScreen extends StatefulWidget {
  /// دعوة تُعرض أولاً بإطار وتنبيه (بعد إرسالها للتو)
  final String? focusId;
  /// بطاقة شخص واحد فقط (حين تُفتح من صفه في «الأشخاص»): بلا شرائح المراحل ولا بقية القائمة
  final bool only;
  const FollowScreen({super.key, this.focusId, this.only = false});
  @override
  State<FollowScreen> createState() => _FollowState();
}

class _FollowState extends State<FollowScreen> {
  Map<String, dynamic>? data;
  String? err, stage;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/invites/follow');
      if (mounted) setState(() { data = j; err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _post(String id, Map<String, dynamic> body) async {
    final j = await call(context, () => Api.post('/api/admin/invites/$id/follow', body));
    if (j != null && mounted) setState(() => data = j);
  }

  Future<void> _contact(Map<String, dynamic> i, String how) async {
    if (how == 'call') {
      await safeOpen(context, 'tel:+${i['phone']}');
    } else {
      await sendInvite(context, '${i['wa']}');   // محادثته مباشرة، والمقطع يُرسل ملفاً بزر الشريط لا رابطاً
    }
    if (mounted) await _post('${i['id']}', {'how': how});
  }

  Future<void> _linkUser(Map<String, dynamic> i) async {
    final cands = maps(i['candidates']);
    final picked = await showModalBottomSheet<Map<String, dynamic>>(
      context: context,
      builder: (ctx) => SafeArea(
        child: ListView(shrinkWrap: true, padding: const EdgeInsets.all(16), children: [
          Text('من سجّل في التطبيق وهو ${i['name']}؟', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800)),
          const SizedBox(height: 4),
          const Text('حسابات سجّلت بعد إرسال الدعوة ولم ترتبط بأحد. الأرجح أولاً.', style: TextStyle(color: muted)),
          const SizedBox(height: 8),
          for (final c in cands)
            ListTile(
              key: Key('fw_cand_${c['id']}'),
              leading: Icon(c['match'] == 'weak' ? Icons.person_search : Icons.person_outline),
              title: Text('${c['name']}'),
              subtitle: Text('${c['email']}${c['match'] == 'weak' ? ' · على الأرجح' : ''}'),
              onTap: () => Navigator.pop(ctx, c),
            ),
        ]),
      ),
    );
    if (picked == null || !mounted) return;
    final j = await call(context, () => Api.post('/api/admin/invites/${i['id']}/link-user', {'userId': picked['id']}));
    if (j != null && mounted) {
      setState(() => data = j);
      toast(context, 'رُبط ${picked['name']} بدعوة ${i['name']}');
    }
  }

  Future<void> _delete(Map<String, dynamic> i) async {
    if (!await confirmSheet(context, 'حذف دعوة ${i['name']}؟ يتوقف رابطها عن العمل.', yes: 'احذف')) return;
    final j = await call(context, () => Api.post('/api/admin/invites/${i['id']}/delete', {}));
    if (j == null || !mounted) return;
    if (widget.only) { Navigator.of(context).pop(); return; }
    await load();
  }

  Future<void> _reason(Map<String, dynamic> i) async {
    String? reason = i['reason'] as String?;
    var days = 1;
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, set) => SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
              Text('ماذا حصل مع ${i['name']}؟', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
              const SizedBox(height: 10),
              const Text('متى أتابعه؟', style: TextStyle(fontWeight: FontWeight.w800)),
              Wrap(spacing: 8, children: [for (final d in const [(1, 'غداً'), (3, 'بعد 3 أيام'), (7, 'الأسبوع القادم')]) ChoiceChip(label: Text(d.$2), selected: days == d.$1, onSelected: (_) => set(() => days = d.$1))]),
              const SizedBox(height: 14),
              const Text('اختر السبب لتحفظ', style: TextStyle(fontWeight: FontWeight.w800)),
              const SizedBox(height: 6),
              // اختيار السبب يحفظ مباشرة بالموعد المختار (غداً افتراضياً)
              Wrap(spacing: 8, runSpacing: 8, children: [for (final r in (data!['reasons'] as List)) ChoiceChip(key: Key('why_$r'), label: Text('$r'), selected: reason == r, onSelected: (_) { reason = '$r'; Navigator.pop(ctx, true); })]),
              if ((i['log'] as List).isNotEmpty) ...[
                const SizedBox(height: 12),
                const Text('السجل', style: TextStyle(fontWeight: FontWeight.w800)),
                for (final l in maps(i['log'])) Text('• ${_date(l['at'] as num)} · ${l['text']}'),
              ],
            ]),
          ),
        ),
      ),
    );
    if (ok == true && mounted) await _post('${i['id']}', {'reason': reason, 'nextDays': days});
  }

  static String _date(num ms) {
    final d = DateTime.fromMillisecondsSinceEpoch(ms.toInt());
    return '${d.day}/${d.month}';
  }

  String _next(num? ms) {
    if (ms == null) return 'تابعه اليوم';
    final days = ((ms - DateTime.now().millisecondsSinceEpoch) / 86400000).ceil();
    return days <= 0 ? 'تابعه اليوم' : days == 1 ? 'موعده غداً' : 'موعده بعد $days أيام';
  }

  Widget _card(Map<String, dynamic> i) {
    final due = i['next'] == null || (i['next'] as num) <= DateTime.now().millisecondsSinceEpoch;
    final since = ((DateTime.now().millisecondsSinceEpoch - (i['since'] as num)) / 86400000).floor();
    return Card(
      key: Key('fw_${i['id']}'),
      shape: due ? RoundedRectangleBorder(borderRadius: BorderRadius.circular(12), side: const BorderSide(color: guideRed, width: 1.5)) : null,
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text('${i['name']}', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: _stageColor['${i['stage']}'] ?? Colors.black87))),
            Text(_next(i['next'] as num?), style: TextStyle(fontWeight: FontWeight.w800, color: due ? guideRed : muted)),
          ]),
          Text('${i['typeName']} · ${_stages.firstWhere((s) => s.$1 == i['stage']).$2} · منذ $since يوم', style: const TextStyle(color: muted)),
          Text('السبب: ${i['reason'] ?? 'لم يُسجَّل'}'),
          const SizedBox(height: 6),
          _journeyBar('${i['stage']}'),
          const SizedBox(height: 6),
          Wrap(spacing: 8, runSpacing: 6, children: [
            FilledButton(style: FilledButton.styleFrom(backgroundColor: const Color(0xFF25D366), foregroundColor: Colors.white, minimumSize: const Size(96, 46)), onPressed: () => _contact(i, 'whatsapp'), child: const Text('ذكّره بالواتساب')),
            OutlinedButton(onPressed: () => _contact(i, 'call'), child: const Text('اتصال')),
            if (maps(i['candidates']).isNotEmpty) FilledButton(key: Key('fw_link_${i['id']}'), onPressed: () => _linkUser(i), child: const Text('سجّل؟ اربطه')),
            OutlinedButton(key: Key('fw_why_${i['id']}'), onPressed: () => _reason(i), child: const Text('ماذا حصل؟')),
            if (i['type'] == 'supervisor') OutlinedButton(key: Key('fw_del_${i['id']}'), style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFFC62828), side: const BorderSide(color: Color(0xFFC62828))), onPressed: () => _delete(i), child: const Text('احذف الدعوة')),
          ]),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final items = data == null ? <Map<String, dynamic>>[] : maps(data!['items']);
    final shown = items.where((i) => widget.only ? '${i['id']}' == widget.focusId : (stage == null || i['stage'] == stage)).toList();
    final fid = widget.focusId;
    if (fid != null) shown.sort((a, b) => ('${b['id']}' == fid ? 1 : 0) - ('${a['id']}' == fid ? 1 : 0));
    final focused = fid == null ? null : items.where((i) => '${i['id']}' == fid).firstOrNull;
    return Scaffold(
      appBar: AppBar(title: const Text('أُرسلت ولم ترتبط')),
      body: data == null
          ? Center(child: err == null ? const CircularProgressIndicator() : Text(err!))
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(padding: const EdgeInsets.all(14), children: [
                if (!widget.only) Wrap(spacing: 8, children: [
                  for (final s in _stages)
                    ChoiceChip(key: Key('fw_${s.$1}'), showCheckmark: false, label: Text('${s.$2} ${items.where((i) => i['stage'] == s.$1).length}'), selected: stage == s.$1, onSelected: (v) => setState(() => stage = v ? s.$1 : null)),
                ]),
                if (focused != null)
                  Container(
                    key: const Key('fw_focus'),
                    margin: const EdgeInsets.only(top: 10),
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(color: const Color(0xFFE8F5E9), borderRadius: BorderRadius.circular(12)),
                    child: Text('أُرسلت الدعوة إلى ${focused['name']}. تابع رحلته هنا: حين يفتح الرابط ثم يسجّل ثم يبدأ بدعوة الفنيين يتحرك الشريط وحده. لا شيء مطلوب منك الآن إلا أن يتأخر.', style: const TextStyle(height: 1.5)),
                  ),
                if (shown.isEmpty) const Padding(padding: EdgeInsets.all(40), child: Center(child: Text('لا دعوات معلّقة ✓'))),
                for (final i in shown) _card(i),
              ]),
            ),
    );
  }
}

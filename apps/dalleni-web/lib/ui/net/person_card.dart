// بطاقة الشخص: صفحة واحدة لكل شيء. الاسم والمرحلة والأرقام، وكل الأزرار عليها (إرسال، اتصال، ربط، متابعة، تحويل، سحب الصلاحية، حذف).
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../../main.dart' show navy, session;
import '../ext.dart';
import '../send_invite.dart';
import '../widgets.dart';
import 'common.dart';
import 'link_shop.dart';
import 'control_screen.dart';
import 'tree_screen.dart';
import 'eye_timeline.dart';

const _stateAr = {'signup': 'سجّل بنفسه · ينتظر اعتمادك', 'new': 'لم تُرسل الدعوة', 'sent': 'أُرسلت · لم يفتح', 'opened': 'فتح الرابط · لم يدخل', 'setup': 'دخل · لم يكمل', 'linked': 'مرتبط · لم تُرسل المهام', 'panel': 'لوحته جاهزة · لم يدخلها صاحبها ولم يُرسل له شيء', 'tasked': 'مرتبط · وصلته المهام'};
const _stageColor = {'sent': Color(0xFFE67700), 'opened': Color(0xFFB8860B), 'setup': Color(0xFF1565C0)};
const _red = Color(0xFFC62828);

/// رحلة كل شخص بنفس الستّ خطوات لكل الأدوار: أُضيف ← أُرسلت ← فتح ← سجّل ← اعتُمد ← يعمل.
/// من سجّل بنفسه يعبر الخطوتين الثانية والثالثة ويقف عند «اعتُمد» حتى تعتمده.
class JourneyBar extends StatelessWidget {
  const JourneyBar(this.stage, {super.key, this.state = ''});
  final String stage, state;
  static int at(String stage, String state) {
    const byState = {'signup': 4, 'new': 1, 'sent': 2, 'opened': 3, 'setup': 3, 'linked': 5, 'tasked': 6, 'panel': 1};
    if (stage.isNotEmpty && !{'linked', 'tasked', 'signup', 'panel'}.contains(state)) return const {'sent': 2, 'opened': 3, 'setup': 3}[stage] ?? byState[state] ?? 1;
    return byState[state] ?? const {'sent': 2, 'opened': 3, 'setup': 3}[stage] ?? 1;
  }

  @override
  Widget build(BuildContext context) {
    const labels = ['أُضيف', 'أُرسلت', 'فتح', 'سجّل', 'اعتُمد', 'يعمل'];
    final cur = at(stage, state);
    final done = cur >= labels.length;
    final one = done ? 'يعمل ✓' : cur == 1 ? 'لم تُرسل' : cur == 4 && state == 'signup' ? 'ينتظرك' : labels[cur];
    const bold = TextStyle(fontSize: 14, fontWeight: FontWeight.w800);
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        for (var k = 0; k < labels.length; k++)
          Expanded(child: Container(height: 7, margin: const EdgeInsets.symmetric(horizontal: 2), decoration: BoxDecoration(borderRadius: BorderRadius.circular(4), color: k < cur ? const Color(0xFF2E9E5B) : k == cur ? const Color(0xFFFB8C00) : const Color(0xFFD9DEE8)))),
      ]),
      const SizedBox(height: 4),
      Row(children: [
        if (!done && cur != 1 && !(cur == 4 && state == 'signup')) ...const [Text('الخطوة التالية', style: bold), Text(': ', style: bold)],
        Flexible(child: Text(one, style: bold)),
      ]),
    ]);
  }
}

/// مسارات الخادم لبطاقة الشخص: للإدارة والمشرف (admin) أو لصاحب المحل (partner) الذي لا يرى إلا فنييه
class PersonApi {
  const PersonApi({required this.tasked, required this.sent, required this.follow, required this.delete, this.lang});
  final String Function(String id) tasked, sent, follow, delete;
  /// مسار تغيير لغة رسالة الدعوة (إن كان لهذه الجهة)
  final String Function(String id)? lang;
  factory PersonApi.admin(String role) => PersonApi(
        tasked: (id) => '/api/admin/people/$role/$id/tasked',
        sent: (id) => '/api/admin/invites/$id/sent',
        follow: (id) => '/api/admin/invites/$id/follow',
        delete: (id) => '/api/admin/invites/$id/delete',
        lang: (id) => '/api/admin/invites/$id/lang',
      );
  /// مؤسسة تضيف عمالها: تتابع دعواتها وحدها
  factory PersonApi.est(String token) => PersonApi(
        tasked: (id) => '/api/est/$token/invites/$id/sent',
        sent: (id) => '/api/est/$token/invites/$id/sent',
        follow: (id) => '/api/est/$token/invites/$id/follow',
        delete: (id) => '/api/est/$token/invites/$id/delete',
        lang: (id) => '/api/est/$token/invites/$id/lang',
      );
  /// الفني ومؤسسته: دعوة واحدة له، فلا معرّف في المسارات
  factory PersonApi.worker() => PersonApi(
        tasked: (id) => '/api/worker/est/sent',
        sent: (id) => '/api/worker/est/sent',
        follow: (id) => '/api/worker/est/follow',
        delete: (id) => '/api/worker/est/remove',
        lang: (id) => '/api/worker/est/lang',
      );
  factory PersonApi.partner(String token) => PersonApi(
        tasked: (id) => '/api/partner/$token/people/$id/tasked',
        sent: (id) => '/api/partner/$token/invites/$id/sent',
        follow: (id) => '/api/partner/$token/invites/$id/follow',
        delete: (id) => '/api/partner/$token/invites/$id/delete',
        lang: (id) => '/api/partner/$token/invites/$id/lang',
      );
}

/// فيديو شرح مهام كل دور (يُرسل ملفاً لمن فقده)
const _guideAsset = {'supervisor': 'v/guide-sup.mp4', 'shop': 'v/guide-shop.mp4', 'worker': 'v/guide-tech.mp4', 'est': 'v/guide-est.mp4'};

const _hideReasons = ['يرفض العمل معنا', 'لم يرد', 'غير مناسب', 'مكرّر'];
const _resendReasons = ['لم تصل فعلاً (كانت تجربة للزر)', 'لم يرد', 'طلب إعادتها', 'تغيّر الرابط'];

class PersonActionCard extends StatefulWidget {
  const PersonActionCard({super.key, required this.role, required this.i, required this.reasons, required this.owner, required this.onChanged, this.api});
  final String role;
  final Map<String, dynamic> i;
  final List<String> reasons;
  final bool owner;
  final Future<void> Function() onChanged;
  final PersonApi? api;
  @override
  State<PersonActionCard> createState() => _PersonActionCardState();
}

class _PersonActionCardState extends State<PersonActionCard> {
  bool open = false, busy = false, more = false;
  /// مصير محلات المشرف عند إزالته: auto | none | delete | معرّف مشرف آخر
  String transfer = 'auto';

  Map<String, dynamic> get i => widget.i;
  bool get linked => i['state'] == 'linked' || i['state'] == 'tasked';
  bool get isSup => widget.role == 'supervisor';
  PersonApi get api => widget.api ?? PersonApi.admin(widget.role);

  Future<void> _after() async => widget.onChanged();

  Future<void> _next() async {
    await sendInvite(context, '${i['wa']}');
    if (!mounted || !await confirmDidSend(context, '${i['name']}')) return;
    // لا نعتمد على بقاء البطاقة: تسجيل «أُرسلت» يغيّر حالتها فتُستبدل ببطاقة جديدة، والطلب الثاني من بطاقة زالت كان عطلاً تقفز معه الشاشات (ياسين 2026-12-11)
    final msg = ScaffoldMessenger.maybeOf(context);
    final id = '${i['id']}', inv = i['inviteId']?.toString(), wasLinked = linked, onChanged = widget.onChanged;
    try {
      if (wasLinked) {
        await Api.post(api.tasked(id), {});
      } else if (inv != null) {
        final sres = await Api.post(api.sent(inv), {});
        await Api.post(api.follow(inv), {'how': 'whatsapp'});
        if (mounted) await offerNextStage(context, sres is Map ? Map<String, dynamic>.from(sres) : null, '${i['name']}', api.sent(inv));
      }
    } on ApiError catch (e) {
      msg?.showSnackBar(SnackBar(content: Text(e.message)));
    }
    await onChanged();
  }

  Future<void> _approveSignup() async {
    final worker = widget.role == 'worker';
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('${worker ? 'توثيق' : 'اعتماد'} ${i['name']}'),
        content: Text(worker ? 'يصير الفني موثّقاً ويستقبل الطلبات.' : 'تُنشأ للمحل لوحة يضيف منها فنييه ويدير طلباته.'),
        actions: [TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')), FilledButton(key: const Key('signup_confirm'), onPressed: () => Navigator.pop(ctx, true), child: Text(worker ? 'وثّق' : 'اعتمد'))],
      ),
    );
    if (ok != true || !mounted) return;
    if (worker) {
      await call(context, () => Api.post('/api/admin/workers/${i['workerId']}/verify', {}));
    } else {
      await call(context, () => Api.post('/api/admin/partners', {'name': i['name'], 'phone': i['phone'], 'shopId': i['shopId']}));
    }
    if (mounted) await _after();
  }

  Future<void> _call() async {
    await safeOpen(context, waUrl('${i['phone']}'));
    if (i['inviteId'] != null && mounted) {
      await call(context, () => Api.post(api.follow('${i['inviteId']}'), {'how': 'call'}));
      if (mounted) await _after();
    }
  }

  Future<void> _linkUser() async {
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
    final j = await call(context, () => Api.post('/api/admin/invites/${i['inviteId']}/link-user', {'userId': picked['id']}));
    if (j != null && mounted) {
      toast(context, 'رُبط ${picked['name']} بدعوة ${i['name']}');
      await _after();
    }
  }

  Future<void> _why() async {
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
              Wrap(spacing: 8, runSpacing: 8, children: [for (final r in widget.reasons) ChoiceChip(key: Key('why_$r'), label: Text(r), selected: reason == r, onSelected: (_) { reason = r; Navigator.pop(ctx, true); })]),
              if (maps(i['log']).isNotEmpty) ...[
                const SizedBox(height: 12),
                const Text('السجل', style: TextStyle(fontWeight: FontWeight.w800)),
                for (final l in maps(i['log'])) Text('• ${_date(l['at'] as num)} · ${l['text']}'),
              ],
            ]),
          ),
        ),
      ),
    );
    if (ok == true && mounted) {
      await call(context, () => Api.post(api.follow('${i['inviteId']}'), {'reason': reason, 'nextDays': days}));
      if (mounted) await _after();
    }
  }

  static String _date(num ms) {
    final d = DateTime.fromMillisecondsSinceEpoch(ms.toInt());
    return '${d.day}/${d.month}';
  }

  /// لغة رسالة الدعوة: يختارها المُرسِل بلغة صاحب الرقم، فيُبنى نص الرسالة ورابط فيديوها بها
  Future<void> _lang() async {
    final cur = '${i['lang'] ?? 'ar'}';
    final pick = await showModalBottomSheet<String>(
      context: context,
      builder: (ctx) => SafeArea(
        child: ListView(shrinkWrap: true, padding: const EdgeInsets.all(14), children: [
          const Text('بأي لغة تصله الرسالة؟', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
          const SizedBox(height: 6),
          for (final e in kLangNames.entries)
            ListTile(key: Key('msglang_${e.key}'), dense: true, title: Text(e.value, style: const TextStyle(fontSize: 18)), trailing: e.key == cur ? const Icon(Icons.check, color: Color(0xFF12805C)) : null, onTap: () => Navigator.pop(ctx, e.key)),
        ]),
      ),
    );
    if (pick == null || pick == cur || !mounted) return;
    final j = await call(context, () => Api.post(api.lang!('${i['inviteId']}'), {'lang': pick}));
    if (j != null && mounted) await _after();
  }

  /// تبديل الدور (للمالك): يُجمَّد دوره الحالي وتبدأ له بطاقة ودعوة جديدتان من الصفر
  Future<void> _convert() async {
    const names = {'supervisor': 'مشرف منطقة', 'shop': 'محل', 'worker': 'فني', 'est': 'مؤسسة'};
    final to = await showModalBottomSheet<String>(
      context: context,
      builder: (ctx) => SafeArea(
        child: ListView(shrinkWrap: true, padding: const EdgeInsets.all(14), children: [
          Text('بدّل دور ${i['name']}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
          const SizedBox(height: 4),
          const Text('يُجمَّد دوره الحالي بلا حذف، وتبدأ له رحلة جديدة من الصفر بدعوة جديدة.', style: TextStyle(color: muted)),
          const SizedBox(height: 8),
          for (final r in names.entries.where((e) => e.key != widget.role))
            ListTile(key: Key('cv_to_${r.key}_${i['id']}'), title: Text('يصير ${r.value}', style: const TextStyle(fontWeight: FontWeight.w800)), trailing: const Icon(Icons.chevron_left), onTap: () => Navigator.pop(ctx, r.key)),
        ]),
      ),
    );
    if (to == null || !mounted) return;
    final body = {'from': widget.role, 'id': '${i['staffId'] ?? i['id']}', 'to': to};
    final pl = await call(context, () => Api.post('/api/admin/people/convert', {...body, 'dryRun': true}));
    if (pl == null || !mounted) return;
    String? transferTo;
    final shops = (pl['shops'] as num?)?.toInt() ?? 0;
    if (shops > 0) {
      final others = maps(i['others']);
      if (others.isEmpty) { toast(context, 'عنده $shops محلات ولا مشرف آخر لتنقلها إليه. أضف مشرفاً أولاً'); return; }
      transferTo = await showModalBottomSheet<String>(
        context: context,
        builder: (ctx) => SafeArea(
          child: ListView(shrinkWrap: true, padding: const EdgeInsets.all(14), children: [
            Text('لمن تنتقل $shops محلات؟', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
            for (final o in others) ListTile(key: Key('cv_tr_${o['id']}'), title: Text('${o['name']}'), onTap: () => Navigator.pop(ctx, '${o['id']}')),
          ]),
        ),
      );
      if (transferTo == null || !mounted) return;
    }
    final extra = [
      if (shops > 0) 'تنتقل محلاته ($shops) إلى المشرف الذي اخترت',
      if (((pl['workers'] as num?) ?? 0) > 0) 'يصير فنيّوه (${pl['workers']}) بلا محل حتى تربطهم',
      if (((pl['due'] as num?) ?? 0) > 0) 'مستحقاته ${pl['due']} ريال تبقى في سجله',
    ];
    if (!await confirmSheet(context, 'تحويل ${i['name']} إلى ${names[to]}؟\n${extra.join('\n')}${extra.isEmpty ? '' : '\n'}يتجمّد دوره القديم ولا يُحذف.', yes: 'بدّل')) return;
    if (!mounted) return;
    final r = await call(context, () => Api.post('/api/admin/people/convert', {...body, if (transferTo != null) 'transferTo': transferTo}));
    if (r == null || !mounted) return;
    await _after();
    if (!mounted) return;
    toast(context, 'صار ${i['name']} ${names[to]}. أرسل له دعوته الجديدة');
    final inv = r['invite'];
    if (inv is Map && inv['wa'] != null) {
      await sendInvite(context, '${inv['wa']}');
      if (mounted && await confirmDidSend(context, '${i['name']}') && mounted) await call(context, () => Api.post('/api/admin/invites/${inv['id']}/sent', {}));
      if (mounted) await _after();
    }
  }

  Future<void> _deleteInvite() async {
    if (!await confirmSheet(context, 'حذف دعوة ${i['name']}؟ يتوقف رابطها عن العمل.', yes: 'احذف')) return;
    await call(context, () => Api.post(api.delete('${i['inviteId']}'), {}));
    if (mounted) await _after();
  }

  Future<void> _settle() async {
    final due = i['due'];
    if (!await confirmSheet(context, 'حوّلتَ $due ريال إلى ${i['name']}؟ التطبيق لا يحوّل مالاً: حوّل من بنكك أولاً ثم سجّل هنا.', yes: 'نعم حوّلت')) return;
    final j = await call(context, () => Api.post('/api/admin/supervisors/${i['staffId']}/settle', {}));
    if (j != null && mounted) await _after();
  }

  String _plan() {
    final n = (i['shopsCount'] as num?) ?? 0;
    if (n == 0) return '';
    if (transfer == 'none') return 'محلاته ($n) تبقى بلا مشرف.';
    if (transfer == 'delete') return 'محلاته ($n) تُحذف نهائياً.';
    if (transfer == 'auto') return 'محلاته ($n) تنتقل تلقائياً إلى مشرف حيّ كل محل، وما لا حيّ له يبقى بلا مشرف.';
    final to = maps(i['others']).where((o) => o['id'] == transfer).firstOrNull;
    return 'محلاته ($n) كلها تنتقل إلى ${to?['name'] ?? ''}.';
  }

  Future<void> _remove({required bool deleteAccount}) async {
    final due = (i['due'] as num?) ?? 0;
    final msg = [
      deleteAccount ? 'حذف ${i['name']} وحسابه نهائياً؟ لا رجعة.' : 'سحب صلاحية ${i['name']}؟ يبقى حسابه عميلاً.',
      if (_plan().isNotEmpty) _plan(),
      if (due > 0) 'مستحقاته ($due ريال) تبقى ظاهرة في «حصص المشرفين».',
    ].join('\n');
    if (!await confirmSheet(context, msg, yes: deleteAccount ? 'احذف' : 'اسحب الصلاحية')) return;
    setState(() => busy = true);
    final j = await call(context, () => Api.post('/api/admin/staff/${i['staffId']}/remove', {'deleteAccount': deleteAccount, 'transferTo': transfer}));
    if (!mounted) return;
    setState(() => busy = false);
    if (j == null) return;
    final left = (j['left'] as num?) ?? 0;
    toast(context, [
      deleteAccount ? (j['deleted'] == true ? 'حُذف ${i['name']} وحسابه' : 'أُزيل من الإشراف ولم يُحذف حسابه: ${j['blocked'] ?? 'لا حساب مرتبط ببريده'}') : 'سُحبت صلاحيته',
      if ((j['movable'] as num? ?? 0) > 0) 'نُقل ${j['movable']} محلاً',
      if ((j['shopsDeleted'] as num? ?? 0) > 0) 'حُذف ${j['shopsDeleted']} محلاً',
      if (left > 0) '$left بلا مشرف',
    ].join(' · '));
    await _after();
  }

  Widget _num(String label, String value, {Key? key}) => Expanded(
        child: Column(key: key, children: [
          Text(value, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900, color: navy)),
          Text(label, style: const TextStyle(fontSize: 13, color: muted)),
        ]),
      );

  Widget _originChip() {
    final o = '${i['origin']}';
    final (icon, text, color) = switch (o) {
      'signup' => (Icons.how_to_reg_outlined, 'سجّل بنفسه', const Color(0xFF6A1B9A)),
      'invite' => (Icons.link, 'جاء من دعوة', const Color(0xFF1565C0)),
      _ => (Icons.person_add_alt_1_outlined, 'أُضيف مباشرة', const Color(0xFF546E7A)),
    };
    return Container(
      key: Key('origin_${i['id']}'),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(color: color.withValues(alpha: .1), borderRadius: BorderRadius.circular(20)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [Icon(icon, size: 14, color: color), const SizedBox(width: 4), Text(text, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: color))]),
    );
  }

  static String _stamp(num ms) {
    final d = DateTime.fromMillisecondsSinceEpoch(ms.toInt());
    String two(int n) => n.toString().padLeft(2, '0');
    return '${d.year}-${two(d.month)}-${two(d.day)} ${two(d.hour)}:${two(d.minute)}';
  }

  /// تفاصيل الشخص: من أين جاء، وكل ما حصل معه بالترتيب
  Future<void> _details() async {
    final ev = maps(i['events']);
    final info = (i['info'] is List) ? (i['info'] as List).whereType<List>().toList() : <List>[];
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => SafeArea(
        child: SingleChildScrollView(
          key: const Key('who_sheet'),
          padding: const EdgeInsets.all(16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('${i['name']}', style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w900)),
            const SizedBox(height: 4),
            Text('${i['originText'] ?? ''}', key: const Key('who_origin'), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
            Text('${_stateAr[i['state']] ?? ''}${i['phone'] != null ? ' · ${ltr(i['phone'])}' : ''}', style: const TextStyle(color: muted)),
            const SizedBox(height: 10),
            // رحلة الدعوة تنتهي حين ينضم: بعدها مكانه الشجرة في «فريقي» (أمر المالك 2026-12-12)
            if (!const {'linked', 'tasked'}.contains('${i['state']}')) JourneyBar('${i['stage'] ?? ''}', state: '${i['state']}'),
            if (info.isNotEmpty) ...[
              const SizedBox(height: 12),
              for (final r in info) Padding(padding: const EdgeInsets.only(bottom: 3), child: Text('${r[0]}: ${r[1]}')),
            ],
            if (ev.isNotEmpty || maps(i['log']).isNotEmpty) ...[
              const SizedBox(height: 12),
              const Text('سجله', style: TextStyle(fontWeight: FontWeight.w800)),
              // سجل واحد مرتّب: أحداث رحلته ومتابعتك معاً
              for (final e in [...ev.map((e) => (e['t'] as num, '${e['text']}')), ...maps(i['log']).map((l) => (l['at'] as num, '${l['text']}'))]..sort((a, b) => a.$1.compareTo(b.$1))) Padding(padding: const EdgeInsets.only(top: 3), child: Text('• ${_stamp(e.$1)} · ${e.$2}')),
            ],
          ]),
        ),
      ),
    );
  }

  static const _green = Color(0xFF12805C), _wa = Color(0xFF25D366), _blue = Color(0xFF1565C0), _amber = Color(0xFFFFD13C);

  /// يربط فنياً ينتظر محلاً بأحد المحلات المعتمدة
  /// ربط الفني بمحل: التطبيق يقترح الأقرب أولاً، والربط اقتراح يقبله المحل بنفسه (لا فرض)
  Future<void> _linkShop() async {
    if (await linkWorkerToShop(context, '${i['workerId']}', '${i['name']}') && mounted) await _after();
  }

  /// علامة «أُرسلت» وُضعت دون إرسال فعلي: يصفّرها المالك بيده
  Future<void> _unsent() async {
    if (!await confirmSheet(context, 'لم تُرسل الدعوة إلى ${i['name']} فعلاً؟ نعيدها «لم تُرسل» ويبقى رابطها كما هو.', yes: 'نعم، لم تُرسل', no: 'أبقِها')) return;
    await call(context, () => Api.post('/api/admin/invites/${i['inviteId']}/unsent', {}));
    if (mounted) await _after();
  }

  Future<void> _untask() async {
    if (!await confirmSheet(context, 'لم تُرسل المهام إلى ${i['name']} فعلاً؟ نعيده «مرتبط · لم تُرسل المهام».', yes: 'نعم، لم تُرسل', no: 'أبقِها')) return;
    await call(context, () => Api.post('/api/admin/people/${widget.role}/${i['id']}/untasked', {}));
    if (mounted) await _after();
  }

  /// قرارك في شخص: أعد دعوته بسبب مكتوب، أو أخفِه بسبب، أو أعده للقائمة. الأسباب تُسجَّل في سجله
  Future<void> _decide() async {
    final hidden = i['hidden'] == true;
    final data = _hideReasons;
    final resend = _resendReasons;
    final canResend = i['phone'] != null && !hidden;   // الرابط يولّده الخادم إن لم يكن له دعوة
    final pick = await showModalBottomSheet<(String, String)>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => SafeArea(
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.of(ctx).size.height * 0.8),
          child: ListView(key: Key('decide_sheet_${i['id']}'), shrinkWrap: true, padding: const EdgeInsets.all(14), children: [
            Text('ماذا تفعل مع $_name؟', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
            if (hidden) ...[
              const SizedBox(height: 6),
              Text('مخفيّ: ${i['hiddenReason'] ?? ''}', style: const TextStyle(color: muted)),
              const SizedBox(height: 10),
              FilledButton(key: Key('restore_${i['id']}'), onPressed: () => Navigator.pop(ctx, ('restore', '')), child: const Text('أعده للقائمة')),
            ] else ...[
              if (canResend) ...[
                const SizedBox(height: 12),
                const Text('أعد إرسال الدعوة، والسبب؟', style: TextStyle(fontWeight: FontWeight.w800)),
                for (final r in resend) ListTile(key: Key('resend_why_${resend.indexOf(r)}'), dense: true, leading: const Icon(Icons.refresh, color: _wa), title: Text(r), onTap: () => Navigator.pop(ctx, ('resend', r))),
              ],
              const SizedBox(height: 12),
              const Text('أخفِه من القائمة، والسبب؟', style: TextStyle(fontWeight: FontWeight.w800)),
              for (final r in data) ListTile(key: Key('hide_why_${data.indexOf(r)}'), dense: true, leading: const Icon(Icons.visibility_off_outlined, color: _red), title: Text(r), onTap: () => Navigator.pop(ctx, ('hide', r))),
              const Padding(padding: EdgeInsets.only(top: 6), child: Text('المخفيّ يبقى سجلّه ويمكن إعادته من «المخفيون».', style: TextStyle(color: muted, fontSize: 13))),
            ],
          ]),
        ),
      ),
    );
    if (pick == null || !mounted) return;
    final j = await call(context, () => Api.post('/api/admin/people/${widget.role}/${i['id']}/decide', {'kind': pick.$1, 'reason': pick.$2}));
    if (j == null || !mounted) return;
    final send = j['send'];
    if (pick.$1 == 'resend' && send is Map) {
      await sendInvite(context, '${send['wa']}');
      if (mounted && await confirmDidSend(context, '${i['name']}') && mounted) await call(context, () => Api.post(api.sent('${send['id']}'), {}));
    }
    if (mounted) await _after();
  }

  /// كل التحكم في مكان واحد: عهدته وقرارك وبدلاؤه وسجله
  /// مشرف المحل: مرتبط، أو ينتظر قبوله، أو بلا مشرف مع زر الربط
  Widget _supRow() {
    final s = (i['sup'] as Map).cast<String, dynamic>();
    final state = '${s['state']}';
    final mine = i['mySupRequest'] == true;
    final text = state == 'linked' ? 'مشرفه: ${s['name']}' : state == 'pending' ? (mine ? 'ينتظر قبولك للإشراف عليه' : 'مشرفه: بانتظار قبول ${s['name']}') : 'بلا مشرف${s['why'] != null ? ' · ${s['why']}' : ''}';
    return Padding(
      padding: const EdgeInsets.only(top: 6),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(text, key: Key('sup_state_${i['id']}'), style: TextStyle(fontWeight: FontWeight.w800, color: state == 'linked' ? navy : const Color(0xFFA14F00))),
        if (mine) Row(children: [
          Expanded(child: FilledButton(key: Key('sup_yes_${i['id']}'), onPressed: () => _supervise({'accept': true}), child: const Text('أقبل الإشراف'))),
          const SizedBox(width: 8),
          Expanded(child: OutlinedButton(key: Key('sup_no_${i['id']}'), onPressed: () => _supervise({'accept': false}), child: const Text('أعتذر'))),
        ]),
        if (widget.owner && widget.api == null && state != 'linked' && s['why'] == null)
          OutlinedButton.icon(key: Key('sup_pick_${i['id']}'), onPressed: _pickSup, icon: const Icon(Icons.supervisor_account_outlined, size: 18), label: Text(state == 'pending' ? 'رشّح غيره' : 'اربطه بمشرف')),
      ]),
    );
  }

  Future<void> _supervise(Map<String, dynamic> body) async {
    final j = await call(context, () => Api.post('/api/admin/supervise/${i['partnerId']}', body));
    if (j != null && mounted) await _after();
  }

  Future<void> _pickSup() async {
    final j = await call(context, () => Api.get('/api/admin/supervise/${i['partnerId']}'));
    if (j == null || !mounted) return;
    final id = await showModalBottomSheet<String>(
      context: context,
      builder: (ctx) => SafeArea(
        child: ListView(shrinkWrap: true, padding: const EdgeInsets.all(14), children: [
          const Text('المشرفون: الأقرب أولاً', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
          for (final s in maps(j['items'])) ListTile(key: Key('sup_opt_${s['id']}'), title: Text('${s['name']}'), subtitle: Text('${s['km']} كم · ${s['districts']} · محلاته ${s['shops']}'), onTap: () => Navigator.pop(ctx, '${s['id']}')),
        ]),
      ),
    );
    if (id != null) await _supervise({'staffId': id});
  }

  /// كل الإجراءات داخل البطاقة نفسها
  bool ctl = false;
  void _control() => setState(() {
        ctl = !ctl;
        more = ctl;
      });

  Future<void> _viewAs() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('معاينة ${i['name']}'),
        content: const Text('ترى تطبيقه كما يراه، للقراءة فقط: لا يمكنك تنفيذ أي إجراء باسمه. تُسجَّل المعاينة في سجل التدقيق وتنتهي بعد 30 دقيقة.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
          FilledButton(key: const Key('viewas_yes'), onPressed: () => Navigator.pop(ctx, true), child: const Text('عاين')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await session.viewAs('${i['userId']}');
      if (mounted) Navigator.of(context).popUntil((r) => r.isFirst);
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  Future<void> _suspend() async {
    if (!await confirmSheet(context, 'إيقاف ${i['name']}؟ لا يستقبل طلبات حتى توثّقه من جديد.', yes: 'أوقفه')) return;
    await call(context, () => Api.post('/api/admin/workers/${i['workerId']}/suspend', {}));
    if (mounted) await _after();
  }

  /// الخطوة التالية لكل مرحلة: جملة تقول ما المطلوب منك الآن، وزر واحد كبير ينفّذه
  ({String say, String? label, Color color, VoidCallback? run, Key? key}) get _step {
    final w = widget.role == 'worker';
    final no = i['wa'] == null;
    final c = '${i['control'] ?? ''}';
    if (c.isNotEmpty) return (say: '${kControlStatus[c] ?? c}${i['controlReason'] != null ? ': ${i['controlReason']}' : ''}', label: 'قرّر في أمره', color: c == 'suspended' ? _amber : _red, run: _control, key: Key('ctl_step_${i['id']}'));
    if (widget.owner && i['ask'] is Map) return (say: 'المشرف ${i['ask']['by']} يطلب إيقافه: ${i['ask']['reason']}', label: 'قرّر', color: _red, run: _control, key: Key('ctl_step_${i['id']}'));
    switch ('${i['state']}') {
      case 'signup':
        if (w && i['waitingShop'] != null && i['waitingShop']['unregistered'] != true) return (say: 'الطلب عند محل «${i['waitingShop']['name']}». الإجراء على صاحبه: يفتح معلم ويقبل.', label: 'أرسله لمحل آخر أو ذكّره', color: _amber, run: _linkShop, key: Key('link_shop_${i['id']}'));
        if (w && i['waitingShop'] != null) return (say: 'معلّق على محل «${i['waitingShop']['name']}» الذي لم يسجّل، فلن يقبله أحد.', label: 'اربطه بمحل مسجّل', color: _amber, run: _linkShop, key: Key('link_shop_${i['id']}'));
        if (w && i['noShop'] == true) return (say: i['suggestedShop'] == true ? 'سجّل بنفسه ومحله لم يقبله بعد. انتظر قبوله أو اقترح غيره.' : 'سجّل بنفسه ولا محل له. اربطه بمحل.', label: 'اربطه بمحل', color: _amber, run: _linkShop, key: Key('link_shop_${i['id']}'));
        return (say: w ? 'سجّل بنفسه. توثيقك له يفتح له الطلبات.' : 'سجّل المحل بنفسه. اعتمادك ينشئ له لوحة.', label: w ? 'وثّق الفني' : 'اعتمد المحل', color: _amber, run: _approveSignup, key: Key('approve_${i['id']}'));
      case 'panel':
        return (say: 'لوحته جاهزة ولم يدخلها صاحبها. قرّر: أعد دعوته أو أخفِه بسبب.', label: 'ماذا تفعل معه؟', color: Colors.blueGrey, run: _decide, key: Key('decide_${i['id']}'));
      case 'tasked':
        return (say: 'اكتملت رحلته. وصلته مهام دوره.', label: no ? null : 'تم ✓', color: Colors.blueGrey, run: no ? null : _next, key: Key('next_${i['id']}'));
      case 'linked':
        return (say: 'ارتبط حسابه. أرسل له مهام دوره.', label: no ? null : 'أرسل المهام', color: _amber, run: no ? null : _next, key: Key('next_${i['id']}'));
      case 'new':
        return (say: 'أُضيف ولم تُرسل له الدعوة بعد.', label: no ? null : 'أرسل الدعوة', color: _wa, run: no ? null : _next, key: Key('next_${i['id']}'));
      case 'opened':
        return (say: 'فتح الرابط ولم يُكمل التسجيل. تابعه.', label: no ? null : 'أعد إرسال الرابط', color: _wa, run: no ? null : _next, key: Key('next_${i['id']}'));
      case 'setup':
        return (say: 'دخل ولم يُكمل إعداد حسابه. تابعه.', label: no ? null : 'أعد إرسال الرابط', color: _wa, run: no ? null : _next, key: Key('next_${i['id']}'));
      default:
        return (say: 'أُرسلت له الدعوة ولم يفتح الرابط. ذكّره.', label: no ? null : 'أعد إرسال الرابط', color: _wa, run: no ? null : _next, key: Key('next_${i['id']}'));
    }
  }

  Widget _primary() {
    final st = _step;
    final dark = st.color == _amber;
    final done = '${i['state']}' == 'tasked';
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (!(done || '${i['state']}' == 'linked') || '${i['control'] ?? ''}'.isNotEmpty || i['ask'] is Map) Container(
        key: Key('say_${i['id']}'),
        margin: const EdgeInsets.only(top: 10),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
        decoration: BoxDecoration(color: st.color.withValues(alpha: .12), borderRadius: BorderRadius.circular(10), border: Border.all(color: st.color.withValues(alpha: .5))),
        child: Row(children: [
          Icon(done ? Icons.check_circle_outline : Icons.arrow_circle_left_outlined, size: 22, color: dark ? const Color(0xFF8A4B00) : st.color),
          const SizedBox(width: 8),
          Expanded(child: Text(st.say, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, height: 1.3))),
        ]),
      ),
      if (st.label != null && st.run != null) ...[
        const SizedBox(height: 8),
        done
            ? OutlinedButton(key: st.key, style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(46)), onPressed: st.run, child: Text(st.label!))
            : FilledButton(key: st.key, style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50), backgroundColor: st.color, foregroundColor: dark ? const Color(0xFF1A2033) : Colors.white, textStyle: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900)), onPressed: st.run, child: Text(st.label!)),
      ] else if (st.label == null && '${i['state']}' != 'panel')
        const Padding(padding: EdgeInsets.only(top: 6), child: Text('لا جوال لإرسال الرسالة', style: TextStyle(color: muted))),
    ]);
  }

  /// الثانويات تحت «المزيد» باسمها: لا تُخفى بلا عنوان
  List<(String, Widget)> get _more {
    final owner = widget.owner;
    final pending = !linked && i['inviteId'] != null;
    final stage = '${i['stage'] ?? ''}';
    return [
      if (pending && api.lang != null) ('لغة الرسالة', OutlinedButton.icon(key: Key('lang_${i['id']}'), onPressed: _lang, icon: const Icon(Icons.translate, size: 18), label: Text('${kLangNames[i['lang'] ?? 'ar'] ?? ''}'))),
      if (pending && stage.isNotEmpty) ('ماذا حصل؟', OutlinedButton(key: Key('fw_why_${i['id']}'), onPressed: _why, child: const Text('ماذا حصل؟'))),
      if (owner && isSup && i['staffId'] != null) ('الصلاحيات', OutlinedButton.icon(key: Key('rm_${i['id']}'), style: OutlinedButton.styleFrom(foregroundColor: _red, side: const BorderSide(color: _red)), onPressed: () => setState(() => open = !open), icon: Icon(open ? Icons.expand_less : Icons.settings_outlined, size: 18), label: const Text('الصلاحيات والحذف'))),
      if (owner && linked) ('الشجرة', OutlinedButton.icon(key: Key('tree_${i['id']}'), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => TreeScreen(role: widget.role, id: '${i['staffId'] ?? i['id']}', name: '${i['name']}'))), icon: const Icon(Icons.account_tree_outlined, size: 18), label: const Text('الشجرة'))),
      if (owner && i['userId'] != null) ('الخط الزمني', OutlinedButton.icon(key: Key('eye_${i['id']}'), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => EyeTimelineScreen(userId: '${i['userId']}', name: '${i['name'] ?? ''}'))), icon: const Icon(Icons.timeline, size: 18), label: const Text('الخط الزمني'))),
      if (owner && i['userId'] != null) ('عاين', OutlinedButton.icon(key: Key('viewas_${i['id']}'), onPressed: busy ? null : _viewAs, icon: const Icon(Icons.visibility_outlined, size: 18), label: const Text('عاين كما يراها'))),
      if (owner && linked) ('بدّل دوره', OutlinedButton.icon(key: Key('cv_${i['id']}'), onPressed: busy ? null : _convert, icon: const Icon(Icons.swap_horiz, size: 18), label: const Text('بدّل دوره'))),
      if (widget.role == 'worker' && widget.api == null && i['workerId'] != null && i['verified'] == true) ('إيقاف', OutlinedButton(key: Key('suspend_${i['id']}'), style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFFFF7043), side: const BorderSide(color: Color(0xFFFF7043))), onPressed: _suspend, child: const Text('إيقاف'))),
      if (widget.role == 'worker' && widget.api == null && i['workerId'] != null && i['verified'] != true && i['state'] == 'signup' && i['noShop'] != true) ('اربطه بمحل آخر', OutlinedButton(key: Key('relink_${i['id']}'), onPressed: _linkShop, child: const Text('اربطه بمحل آخر'))),
      if (owner && widget.api == null && '${i['state']}' != 'signup') (i['hidden'] == true ? 'أعده' : 'أخفِه', OutlinedButton.icon(key: Key('hide_${i['id']}'), onPressed: _decide, icon: Icon(i['hidden'] == true ? Icons.visibility_outlined : Icons.visibility_off_outlined, size: 18), label: Text(i['hidden'] == true ? 'أعده للقائمة' : 'أخفِه أو أعد دعوته بسبب'))),
      if (owner && widget.api == null && '${i['state']}' == 'sent' && i['inviteId'] != null) ('لم أرسلها', OutlinedButton.icon(key: Key('unsent_${i['id']}'), onPressed: _unsent, icon: const Icon(Icons.undo, size: 18), label: const Text('لم أرسلها فعلاً'))),
      if (owner && widget.api == null && '${i['state']}' == 'tasked') ('لم أرسل المهام', OutlinedButton.icon(key: Key('untask_${i['id']}'), onPressed: _untask, icon: const Icon(Icons.undo, size: 18), label: const Text('لم أرسل المهام فعلاً'))),
      if ((owner || widget.api != null) && pending) ('حذف الدعوة', OutlinedButton.icon(key: Key('del_${i['id']}'), style: OutlinedButton.styleFrom(foregroundColor: _red, side: const BorderSide(color: _red)), onPressed: _deleteInvite, icon: const Icon(Icons.delete_outline, size: 18), label: const Text('احذف الدعوة'))),
    ];
  }

  /// اسم للعرض: بلا فواصل وعلامات في أوله تقلب اتجاه النص
  String get _name => '${i['name']}'.replaceFirst(RegExp(r'^[\s،,.\-_]+'), '');

  Widget _panel() => Container(
        key: Key('rm_panel_${i['id']}'),
        margin: const EdgeInsets.only(top: 10),
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(color: const Color(0xFFFFF4EE), borderRadius: BorderRadius.circular(10)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (((i['shopsCount'] as num?) ?? 0) > 0) ...[
            const Text('ماذا يحدث لمحلاته؟', style: TextStyle(fontWeight: FontWeight.w800)),
            const SizedBox(height: 6),
            Wrap(spacing: 8, runSpacing: 6, children: [
              ChoiceChip(key: const Key('sup_tf_auto'), showCheckmark: false, label: const Text('تلقائياً حسب الحي'), selected: transfer == 'auto', onSelected: (_) => setState(() => transfer = 'auto')),
              for (final o in maps(i['others'])) ChoiceChip(key: Key('sup_tf_${o['id']}'), showCheckmark: false, label: Text('كلها إلى ${o['name']}'), selected: transfer == o['id'], onSelected: (_) => setState(() => transfer = '${o['id']}')),
              ChoiceChip(key: const Key('sup_tf_delete'), showCheckmark: false, label: const Text('احذف محلاته'), selected: transfer == 'delete', onSelected: (_) => setState(() => transfer = 'delete')),
              ChoiceChip(key: const Key('sup_tf_none'), showCheckmark: false, label: const Text('تبقى بلا مشرف'), selected: transfer == 'none', onSelected: (_) => setState(() => transfer = 'none')),
            ]),
            const SizedBox(height: 8),
          ],
          Wrap(spacing: 8, runSpacing: 6, children: [
            OutlinedButton.icon(key: const Key('sup_revoke'), style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFFE64A19), side: const BorderSide(color: Color(0xFFFF7043), width: 1.5)), onPressed: busy ? null : () => _remove(deleteAccount: false), icon: const Icon(Icons.person_off_outlined), label: const Text('أزله من الإشراف (يبقى عميلاً)')),
            OutlinedButton.icon(key: const Key('sup_delete'), style: OutlinedButton.styleFrom(foregroundColor: _red, side: const BorderSide(color: _red, width: 1.5)), onPressed: busy ? null : () => _remove(deleteAccount: true), icon: const Icon(Icons.delete_outline), label: const Text('احذفه نهائياً مع حسابه')),
          ]),
        ]),
      );

  @override
  Widget build(BuildContext context) {
    final stage = '${i['stage'] ?? ''}';
    final due = (i['due'] as num?) ?? 0;
    final dist = (i['districtNames'] is List) ? (i['districtNames'] as List).join('، ') : '';
    final owner = widget.owner;
    final extras = _more;
    final sub = [if (dist.isNotEmpty) dist, if (i['phone'] != null) ltr(i['phone']), if (i['shopName'] != null) 'محله: ${i['shopName']}'].join(' · ');
    return Card(
      key: i['staffId'] != null ? Key('person_${i['staffId']}') : Key('person_inv_${i['id']}'),
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          InkWell(
            key: Key('who_${i['id']}'),
            onTap: _details,
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 2),
              child: Row(children: [
                Flexible(child: Text(_name, style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: _stageColor[stage] ?? Colors.black87))),
                const Spacer(),
                const Icon(Icons.chevron_left, size: 20, color: _blue),
              ]),
            ),
          ),
          if (i['origin'] != null) Padding(padding: const EdgeInsets.only(bottom: 3), child: _originChip()),
          if (sub.isNotEmpty) Text(sub, style: const TextStyle(color: muted)),
          if (i['staffId'] != null) ...[
            const SizedBox(height: 8),
            Row(children: [
              _num('محلاته', '${i['shopsCount'] ?? 0}', key: Key('sup_n_shops_${i['staffId']}')),
              _num('طلباته', '${i['orders'] ?? 0}'),
              _num('مستحقاته', '$due ريال', key: Key('sup_n_due_${i['staffId']}')),
            ]),
            if (i['shopNames'] is List && (i['shopNames'] as List).isNotEmpty)
              Text((i['shopNames'] as List).take(4).join('، ') + (((i['shopsCount'] as num?) ?? 0) > 4 ? ' …' : ''), style: const TextStyle(fontSize: 13, color: muted)),
          ],
          if (i['sup'] is Map) _supRow(),
          if (((i['waitingCount'] as num?) ?? 0) > 0) Text('محلات تنتظر قبوله: ${i['waitingCount']}', style: const TextStyle(color: Color(0xFFA14F00), fontWeight: FontWeight.w800)),
          if (i['workerId'] != null) Text([if (i['craftName'] != null) '${i['craftName']}', 'أعماله ${i['jobs'] ?? 0}', if (i['rating'] != null) '★ ${i['rating']}'].join(' · '), style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: navy)),
          const SizedBox(height: 10),
          if (!const {'linked', 'tasked'}.contains('${i['state']}')) JourneyBar(stage, state: '${i['state']}', key: Key('bar_${i['id']}')),
          if (i['reason'] != null && !linked) Padding(padding: const EdgeInsets.only(top: 6), child: Text('السبب: ${i['reason']}')),
          _primary(),
          if (!linked && i['phone'] != null && inviteVideo('${i['wa']}') != null)
            Padding(padding: const EdgeInsets.only(top: 8), child: OutlinedButton.icon(
              key: Key('intro_vid_${i['id']}'),
              style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48), side: const BorderSide(color: Color(0xFF12805C), width: 1.5)),
              onPressed: () => sendGuideVideo(context, name: '${i['name']}', phone: '${i['phone']}'.replaceAll(RegExp(r'\D'), ''), asset: inviteVideo('${i['wa']}')!.asset),
              icon: const Icon(Icons.play_circle_outline),
              label: const Text('أرسل الفيديو التعريفي'),
            )),
          // فيديو المهام ظاهر لا مخبّأ تحت «المزيد»
          if (i['phone'] != null && _guideAsset[widget.role] != null) Padding(padding: const EdgeInsets.only(top: 8), child: SizedBox(width: double.infinity, child: OutlinedButton.icon(key: Key('vid_${i['id']}'), onPressed: () => sendGuideVideo(context, name: '${i['name']}', phone: '${i['phone']}'.replaceAll(RegExp(r'\D'), ''), asset: '${i['guideVideo'] ?? _guideAsset[widget.role]}'), icon: const Icon(Icons.videocam_outlined, size: 18), label: const Text('أرسل فيديو المهام')))),
          const SizedBox(height: 8),
          Wrap(spacing: 8, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
            if (i['phone'] != null) OutlinedButton.icon(key: Key('call_${i['id']}'), onPressed: _call, icon: const Icon(Icons.call, size: 18), label: const Text('اتصال')),
            if (owner && maps(i['candidates']).isNotEmpty) OutlinedButton.icon(key: Key('fw_link_${i['id']}'), style: OutlinedButton.styleFrom(side: const BorderSide(color: _blue, width: 1.5)), onPressed: _linkUser, icon: const Icon(Icons.person_search_outlined, size: 18), label: const Text('سجّل؟ اربطه')),
            if (due > 0 && owner) FilledButton(key: Key('sup_settle_${i['staffId']}'), style: FilledButton.styleFrom(backgroundColor: const Color(0xFFFFC107), foregroundColor: Colors.black87), onPressed: busy ? null : _settle, child: const Text('حوّلتُ له المستحقات')),
            if (widget.api == null) OutlinedButton.icon(key: Key('control_${i['id']}'), onPressed: _control, icon: const Icon(Icons.tune, size: 18), label: const Text('تحكّم')),
            if (i['returned'] == true) const Chip(label: Text('عائد: له سجل سابق')),
            if (extras.isNotEmpty) OutlinedButton.icon(key: Key('more_${i['id']}'), onPressed: () => setState(() => more = !more), icon: Icon(more ? Icons.expand_less : Icons.expand_more, size: 20), label: Text(more ? 'أخفِ' : 'المزيد')),
          ]),
          if (more && extras.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Wrap(key: Key('more_panel_${i['id']}'), spacing: 8, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [for (final e in extras) e.$2])),
          if (ctl) ControlScreen(role: widget.role, id: '${i['id']}', name: _name, embedded: true, onChanged: () { if (mounted) _after(); }, onDelete: isSup && i['staffId'] != null ? () { setState(() => open = true); toast(context, 'اختر «احذف المشرف وحسابه» من قسم الصلاحيات والحذف'); } : null),
          if (open) _panel(),
        ]),
      ),
    );
  }
}

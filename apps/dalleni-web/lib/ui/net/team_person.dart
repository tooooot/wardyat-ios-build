// تفاصيل شخص من «فريقي» (أمر المالك 2026-12-12): ما يثبت أنه مسجَّل فعلاً وأن معلوماته صحيحة،
// ثم تحكّمك فيه: إيقاف، حذف، تغيير دور. لا يُضاف للشجرة من لم يُدعَ.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../ext.dart';
import '../widgets.dart' show confirmSheet;
import 'common.dart';
import '../send_invite.dart' show sendInvite, confirmDidSend;
import 'control_screen.dart';

const _roleAr = {'supervisor': 'مشرف منطقة', 'shop': 'محل', 'worker': 'فني', 'est': 'مؤسسة'};

class TeamPerson extends StatefulWidget {
  const TeamPerson({super.key, required this.role, required this.id, required this.name, this.onChanged});
  final String role, id, name;
  final VoidCallback? onChanged;
  @override
  State<TeamPerson> createState() => _TeamPersonState();
}

class _TeamPersonState extends State<TeamPerson> {
  Map<String, dynamic>? d;

  @override
  void initState() { super.initState(); _load(); }

  Future<void> _load() async {
    final j = await call(context, () => Api.get('/api/admin/team/person/${widget.role}/${Uri.encodeComponent(widget.id)}'));
    if (j != null && mounted) setState(() => d = j);
  }

  Future<void> _convert() async {
    final to = await showModalBottomSheet<String>(context: context, builder: (ctx) => SafeArea(child: ListView(shrinkWrap: true, padding: const EdgeInsets.all(14), children: [
      Text('بدّل دور ${widget.name}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
      const Text('يُجمَّد دوره الحالي بلا حذف، وتبدأ له رحلة جديدة بدعوة جديدة.', style: TextStyle(color: Color(0xFF5B6478))),
      for (final r in _roleAr.entries.where((e) => e.key != widget.role)) ListTile(key: Key('tp_to_${r.key}'), title: Text('يصير ${r.value}', style: const TextStyle(fontWeight: FontWeight.w800)), onTap: () => Navigator.pop(ctx, r.key)),
    ])));
    if (to == null || !mounted) return;
    final body = {'from': widget.role, 'id': widget.id, 'to': to};
    final pl = await call(context, () => Api.post('/api/admin/people/convert', {...body, 'dryRun': true}));
    if (pl == null || !mounted) return;
    if (((pl['shops'] as num?) ?? 0) > 0) { toast(context, 'عنده محلات: انقلها لمشرف آخر من «الأشخاص ← مشرف» أولاً'); return; }
    if (!await confirmSheet(context, 'تحويل ${widget.name} إلى ${_roleAr[to]}؟\nيتجمّد دوره القديم ولا يُحذف.', yes: 'بدّل')) return;
    if (!mounted) return;
    final r = await call(context, () => Api.post('/api/admin/people/convert', body));
    if (r == null || !mounted) return;
    widget.onChanged?.call();
    toast(context, 'صار ${widget.name} ${_roleAr[to]}. أرسل له دعوته الجديدة');
    Navigator.pop(context);
  }

  /// بلا جهاز: يُكمَل بدعوته نفسها (لا دعوة جديدة تربكه) أو يُصرف النظر عنه بالإيقاف/الحذف أدناه
  Widget _chase(Map<String, dynamic> x) {
    final c = x['chase'] is Map ? Map<String, dynamic>.from(x['chase'] as Map) : null;
    return Container(key: const Key('tp_chase'), margin: const EdgeInsets.only(top: 10), padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFFFF4D6), borderRadius: BorderRadius.circular(12)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const Text('كيف نكمل معه؟', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
      const SizedBox(height: 4),
      Text(c == null ? 'ليست له دعوة محفوظة. أنشئ له دعوة من «الأشخاص» (لن تتكرر إن كانت موجودة).' : 'له دعوة قائمة: ${c['sentAt'] == null ? 'لم تُرسل' : 'أُرسلت'}${c['openedAt'] != null ? ' وفتح الرابط' : ''}. أعد إرسال الدعوة نفسها ولا تنشئ ثانية.'),
      if (c != null) Padding(padding: const EdgeInsets.only(top: 8), child: FilledButton.icon(key: const Key('tp_resend'), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)), icon: const Icon(Icons.send), label: const Text('أعد إرسال دعوته نفسها'), onPressed: () async {
        await sendInvite(context, '${c['wa']}');
        if (!mounted || !await confirmDidSend(context, '${x['name'] ?? widget.name}')) return;
        await call(context, () => Api.post('/api/admin/invites/${c['inviteId']}/sent', {}));
        if (mounted) _load();
      })),
      const SizedBox(height: 6),
      const Text('أو اصرف النظر عنه: أوقفه أو احذفه من التحكم أدناه.', style: TextStyle(color: Color(0xFF5B6478))),
    ]));
  }

  /// حذف مشرف من الفريق: يعرض ما يحدث لمحلاته ثم يحذفه مع حسابه (محلاته تنتقل تلقائياً لمشرف حيّها)
  Future<void> _removeSup() async {
    final sid = widget.id.length >= 10 ? widget.id.substring(0, 10) : widget.id;
    final pre = await call(context, () => Api.post('/api/admin/staff/$sid/remove', {'dryRun': true}));
    if (pre == null || !mounted) return;
    final n = (pre['shops'] as num?) ?? 0;
    final msg = [
      'حذف ${widget.name} وحسابه نهائياً؟ لا رجعة.',
      if (n > 0) (pre['movable'] as num? ?? 0) > 0 ? 'محلاته ($n) تنتقل تلقائياً إلى مشرف حيّ كل محل.' : 'محلاته ($n) تبقى بلا مشرف.',
      if ((pre['due'] as num? ?? 0) > 0) 'مستحقاته (${pre['due']} ريال) تبقى ظاهرة في «حصص المشرفين».',
    ].join('\n');
    if (!await confirmSheet(context, msg, yes: 'احذف')) return;
    final j = await call(context, () => Api.post('/api/admin/staff/$sid/remove', {'deleteAccount': true, 'transferTo': 'auto'}));
    if (j == null || !mounted) return;
    toast(context, j['deleted'] == true ? 'حُذف ${widget.name} وحسابه' : 'أُزيل من الإشراف ولم يُحذف حسابه');
    widget.onChanged?.call();
    Navigator.of(context).maybePop();
  }

  @override
  Widget build(BuildContext context) {
    final x = d;
    final facts = x == null ? const [] : maps(x['facts']);
    final tl = x == null ? const [] : maps(x['timeline']);
    final photo = x?['photo']?.toString();
    final reg = x?['registered'] == true;
    return Scaffold(
      appBar: AppBar(title: Text(widget.name)),
      body: x == null ? const Center(child: CircularProgressIndicator()) : ListView(padding: const EdgeInsets.all(14), children: [
        Row(children: [
          CircleAvatar(radius: 34, backgroundColor: const Color(0xFFE8ECF4), backgroundImage: photo != null && photo.isNotEmpty ? NetworkImage(photo.startsWith('http') ? photo : '${Api.base}$photo') : null, child: photo == null || photo.isEmpty ? const Icon(Icons.person, size: 34) : null),
          const SizedBox(width: 12),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('${x['name'] ?? widget.name}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900)),
            Text('${_roleAr[widget.role] ?? ''}${x['phone'] != null ? ' · ${x['phone']}' : ''}'),
          ])),
        ]),
        const SizedBox(height: 10),
        Container(
          key: const Key('tp_registered'), padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(color: (reg ? const Color(0xFF1E8E3E) : const Color(0xFFC8321E)).withValues(alpha: .12), borderRadius: BorderRadius.circular(12)),
          child: Row(children: [Icon(reg ? Icons.verified_user_outlined : Icons.warning_amber_outlined, color: reg ? const Color(0xFF1E8E3E) : const Color(0xFFC8321E)), const SizedBox(width: 8), Expanded(child: Text(!reg ? (x['life'] == 'nodevice' ? 'بلا جهاز: لم يدخل التطبيق قط' : 'لم يسجَّل بعد: دعوة فقط') : x['life'] == 'online' ? 'مسجَّل ومتصل الآن' : x['life'] == 'idle' ? 'مسجَّل لكنه غير نشيط (غاب أكثر من 7 أيام)' : 'مسجَّل ونشيط', style: const TextStyle(fontWeight: FontWeight.w800)))]),
        ),
        if (!reg) _chase(x),
        const SizedBox(height: 12),
        const Text('إثباتات التسجيل ومعلوماته', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w900)),
        for (final f in facts) Padding(padding: const EdgeInsets.symmetric(vertical: 3), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          SizedBox(width: 110, child: Text('${f['k']}', style: const TextStyle(color: Color(0xFF5B6478), fontWeight: FontWeight.w700))),
          Expanded(child: SelectableText('${f['v']}')),
        ])),
        if (tl.isNotEmpty) ...[
          const SizedBox(height: 12),
          const Text('مراحل دعوته', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w900)),
          for (final e in tl) ListTile(dense: true, contentPadding: EdgeInsets.zero, leading: const Icon(Icons.check_circle, color: Color(0xFF1E8E3E), size: 20), title: Text('${e['t']}'), subtitle: Text('${e['at']}')),
        ],
        const SizedBox(height: 12),
        OutlinedButton.icon(key: const Key('tp_convert'), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(50)), onPressed: _convert, icon: const Icon(Icons.swap_horiz), label: const Text('غيّر دوره')),
        const SizedBox(height: 12),
        ControlScreen(role: widget.role, id: widget.id, name: widget.name, embedded: true, onChanged: () { widget.onChanged?.call(); _load(); }, onDelete: widget.role == 'supervisor' ? _removeSup : null),
      ]),
    );
  }
}

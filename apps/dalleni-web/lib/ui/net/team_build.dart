// «ابنِ فريقك» للفني: رحلة بدوائر وبطاقة واحدة وزر واحد (قرار المالك 2026-12-14). كل رسالة يرسلها الفني بيده من واتساب.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../../api.dart';
import '../ext.dart';
import '../send_invite.dart';
import '../widgets.dart' show roleNavBar;
import 'add_people.dart';
import 'common.dart';

const _ink = Color(0xFF1A2033), _cream = Color(0xFFF4F1EA);
const _dot = [Color(0xFFCFCABD), Color(0xFFE8A600), Color(0xFF8A5CF6), Color(0xFF1F7A4D)];

/// حالة الزميل: 0 لم يُراسَل، 1 وصلته الرسالة، 2 وصله الفيديو، 3 سجّل
int teamState(Map<String, dynamic> i) {
  if (i['status'] == 'linked') return 3;
  final n = ((i['stg'] is Map ? i['stg']['n'] : null) as num?)?.toInt() ?? 1;
  return n >= 5 ? 3 : n >= 3 ? 2 : n == 2 ? 1 : 0;
}

/// بطاقة تُعرض مرة واحدة بعد أول طلب مكتمل، ثم تبقى بطاقة هادئة في «الأرباح»
class TeamOfferCard extends StatelessWidget {
  const TeamOfferCard({super.key, this.compact = false});
  final bool compact;
  @override
  Widget build(BuildContext context) => Container(
        key: const Key('team_offer'),
        margin: const EdgeInsets.symmetric(vertical: 6),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(gradient: const LinearGradient(colors: [Color(0xFFFFF7D6), Color(0xFFFFE9A8)]), border: Border.all(color: const Color(0xFFE8A600), width: 2), borderRadius: BorderRadius.circular(16)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('لك زميل يحتاج شغلاً؟', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w900)),
          const SizedBox(height: 4),
          const Text('كل طلب ينجزه زميلك بعد تسجيله، لك منه 3 ريال.'),
          const SizedBox(height: 8),
          FilledButton(
            key: const Key('team_offer_go'),
            style: FilledButton.styleFrom(backgroundColor: const Color(0xFF25D366), foregroundColor: Colors.white, minimumSize: const Size.fromHeight(52)),
            onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const TeamBuildScreen())),
            child: const Text('اختر زميلك', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
          ),
        ]),
      );
}

class TeamBuildScreen extends StatefulWidget {
  const TeamBuildScreen({super.key, this.shopToken, this.embedded = false});
  /// داخل الغلاف الجديد: بلا شريط ولا تبويب سفلي (الغلاف يضيفهما)
  final bool embedded;
  /// للمحل: رمز لوحته (يدعو فنييه بنفس الرحلة)
  final String? shopToken;
  @override
  State<TeamBuildScreen> createState() => _TeamBuildState();
}

class _TeamBuildState extends State<TeamBuildScreen> {
  Map<String, dynamic>? data;
  String? err;
  int _cur = -1;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final t = widget.shopToken;
      var j = t == null ? await Api.get('/api/worker/team') : await Api.get('/api/partner/$t/invites');
      if (t != null) {
        final its = maps(j['items']).where((i) => i['type'] == 'worker').toList();
        j = {'ready': true, 'items': its, 'perOrder': 3, 'shopKeeps': 2, 'stats': {'invited': its.where((i) => i['status'] != 'new').length, 'registered': its.where((i) => i['status'] == 'linked').length}};
      }
      if (mounted) setState(() { data = j; err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Future<void> _send(Map<String, dynamic> inv) async {
    await sendInvite(context, '${inv['wa']}');
    if (!mounted || !await confirmDidSend(context, '${inv['name'] ?? ''}')) return;
    await call(context, () => Api.post(widget.shopToken == null ? '/api/worker/team/invites/${inv['id']}/sent' : '/api/partner/${widget.shopToken}/invites/${inv['id']}/sent', {}));
    if (mounted) await load();
  }

  Future<void> _add() async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => AddPeopleScreen(
          title: widget.shopToken == null ? 'أضف زميلاً' : 'أضف فنياً',
          listPath: widget.shopToken == null ? '/api/worker/team/invites' : '/api/partner/${widget.shopToken}/invites',
          addPath: widget.shopToken == null ? '/api/worker/team/invites' : '/api/partner/${widget.shopToken}/invites',
          sentPath: (id) => widget.shopToken == null ? '/api/worker/team/invites/$id/sent' : '/api/partner/${widget.shopToken}/invites/$id/sent',
          only: 'worker',
        )));
    if (mounted) { _cur = -1; await load(); }
  }

  Widget _num(String n, String l, {bool green = false}) => Expanded(child: Column(children: [
        Text(n, style: TextStyle(color: green ? const Color(0xFF25D366) : Colors.white, fontSize: 22, fontWeight: FontWeight.w900)),
        Text(l, style: const TextStyle(color: Color(0xFFB9C0D4), fontSize: 11)),
      ]));

  @override
  Widget build(BuildContext context) {
    final d = data;
    Widget body;
    if (d == null) {
      body = Center(child: err == null ? const CircularProgressIndicator() : Padding(padding: const EdgeInsets.all(24), child: Text(err!, textAlign: TextAlign.center)));
    } else if (d['ready'] != true) {
      body = const Center(child: Padding(padding: EdgeInsets.all(28), child: Text('تدعو زملاءك بعد أن يقبلك محلك. ننتظر قبول المحل لك أولاً.', textAlign: TextAlign.center, style: TextStyle(fontSize: 17))));
    } else {
      final items = maps(d['items']);
      final s = Map<String, dynamic>.from(d['stats'] as Map);
      final first0 = items.indexWhere((i) => teamState(i) == 0);
      final firstPending = first0 >= 0 ? first0 : items.indexWhere((i) => teamState(i) < 2);
      if (_cur >= items.length || _cur < 0) _cur = firstPending >= 0 ? firstPending : (items.isEmpty ? 0 : items.length - 1);
      final cur = items.isEmpty ? null : items[_cur];
      final st = cur == null ? 0 : teamState(cur);
      final per = (d['perOrder'] as num?) ?? 3, keep = (d['shopKeeps'] as num?) ?? 2;
      const steps = ['الرسالة', 'الفيديو', 'ينتظر تسجيله'];
      body = ListView(key: const Key('team_build'), padding: EdgeInsets.zero, children: [
        Container(color: _ink, padding: const EdgeInsets.symmetric(vertical: 14), child: Row(children: [
          _num('${s['invited']}', 'دعوت'), _num('${s['registered']}', 'سجّل'), if (widget.shopToken == null) ...[_num('${s['orders']}', 'طلباً أنجزوها'), _num('${s['earned']}', 'ريال ربحك', green: true)],
        ])),
        Container(
          margin: const EdgeInsets.fromLTRB(16, 12, 16, 0), padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), boxShadow: const [BoxShadow(color: Color(0x22000000), blurRadius: 8, offset: Offset(0, 2))]),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('طلب بـ 10 ريال: كيف يتوزع؟', style: TextStyle(fontWeight: FontWeight.w800)),
            Text(widget.shopToken == null ? 'زميل جلبته أنت وأضفناه لمحلك:' : 'فني جلبته أنت:', style: const TextStyle(color: muted, fontSize: 12)),
            const SizedBox(height: 6),
            ClipRRect(borderRadius: BorderRadius.circular(8), child: Row(children: [
              for (final e in (widget.shopToken == null ? [('المنصة', 5, _ink), ('المحل', keep, const Color(0xFF667085)), ('أنت', per, const Color(0xFF1F7A4D))] : [('المنصة', 5, _ink), ('محلك', 5, const Color(0xFF1F7A4D))]))
                Expanded(flex: e.$2.toInt(), child: Container(height: 26, alignment: Alignment.center, color: e.$3, child: Text('${e.$1} ${e.$2}', style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700)))),
            ])),
            if (widget.shopToken != null) ...[
              const SizedBox(height: 8),
              const Text('فني جلبه فني آخر وأضفناه لمحلك:', style: TextStyle(color: muted, fontSize: 12)),
              const SizedBox(height: 6),
              ClipRRect(borderRadius: BorderRadius.circular(8), child: Row(children: [
                for (final e in [('المنصة', 5, _ink), ('محلك', keep, const Color(0xFF1F7A4D)), ('من جلبه', per, const Color(0xFF8A5CF6))])
                  Expanded(flex: e.$2.toInt(), child: Container(height: 26, alignment: Alignment.center, color: e.$3, child: Text('${e.$1} ${e.$2}', style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w700)))),
              ])),
            ],
          ]),
        ),
        Padding(padding: const EdgeInsets.fromLTRB(16, 10, 16, 0), child: Wrap(spacing: 10, runSpacing: 4, children: [
          for (final e in const [(0, 'لم تراسله'), (1, 'وصلته الرسالة'), (2, 'وصله الفيديو'), (3, 'سجّل')])
            Row(mainAxisSize: MainAxisSize.min, children: [Container(width: 12, height: 12, decoration: BoxDecoration(color: _dot[e.$1], shape: BoxShape.circle)), const SizedBox(width: 4), Text(e.$2, style: const TextStyle(fontSize: 12))]),
        ])),
        if (items.isNotEmpty)
          Padding(padding: const EdgeInsets.fromLTRB(16, 10, 16, 4), child: Wrap(spacing: 6, runSpacing: 6, children: [
            for (var i = 0; i < items.length; i++)
              GestureDetector(
                key: Key('team_dot_$i'),
                onTap: () => setState(() => _cur = i),
                child: Container(width: 32, height: 32, alignment: Alignment.center, decoration: BoxDecoration(color: _dot[teamState(items[i])], shape: BoxShape.circle, border: Border.all(color: i == _cur ? _ink : Colors.transparent, width: 3)), child: Text('${i + 1}', style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w700))),
              ),
          ])),
        Container(
          key: const Key('team_card'),
          margin: const EdgeInsets.fromLTRB(16, 8, 16, 8), padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), boxShadow: const [BoxShadow(color: Color(0x22000000), blurRadius: 8, offset: Offset(0, 2))]),
          child: cur == null
              ? Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const Text('ابدأ بزميل واحد من جهات اتصالك.', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 10),
                  FilledButton(key: const Key('team_add'), style: FilledButton.styleFrom(backgroundColor: const Color(0xFF25D366), minimumSize: const Size.fromHeight(60)), onPressed: _add, child: const Text('اختر زميلك', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800))),
                ])
              : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4), decoration: BoxDecoration(color: _ink, borderRadius: BorderRadius.circular(10)), child: Text(widget.shopToken == null ? 'زميل من جهات اتصالك' : 'فني من جهات اتصالك', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700))),
                  Padding(padding: const EdgeInsets.only(top: 8, bottom: 8), child: Text('${cur['name']}', style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800))),
                  Row(children: [
                    for (var k = 0; k < 3; k++)
                      Expanded(child: Container(
                        margin: const EdgeInsets.symmetric(horizontal: 3), padding: const EdgeInsets.symmetric(vertical: 8), alignment: Alignment.center,
                        decoration: BoxDecoration(color: k < st ? const Color(0xFFCFE9D9) : k == st ? _ink : const Color(0xFFEEEEEE), borderRadius: BorderRadius.circular(10)),
                        child: Text('${k + 1}. ${steps[k]}', style: TextStyle(fontSize: 12, color: k == st ? Colors.white : null, fontWeight: k == st ? FontWeight.w700 : null)),
                      )),
                  ]),
                  if (st == 1) Container(margin: const EdgeInsets.only(top: 10), padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFE3EDFF), borderRadius: BorderRadius.circular(12)), child: const Text('صار أول محادثة في واتساب: أرسل له الفيديو بلا بحث.')),
                  if (st == 2) Container(margin: const EdgeInsets.only(top: 10), padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFEFE9FF), borderRadius: BorderRadius.circular(12)), child: const Text('أنهيت دورك. ينتظر أن يسجّل بالرابط.')),
                  if (st == 3) Container(margin: const EdgeInsets.only(top: 10), padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFDFF3E6), borderRadius: BorderRadius.circular(12)), child: const Text('سجّل وبدأ يستقبل الطلبات ✓ ربحك منه يصلك مع أول طلب له.', style: TextStyle(fontWeight: FontWeight.w700))),
                  if (st < 2) ...[
                    const SizedBox(height: 10),
                    FilledButton(
                      key: const Key('team_go'),
                      style: FilledButton.styleFrom(backgroundColor: const Color(0xFF25D366), foregroundColor: Colors.white, minimumSize: const Size.fromHeight(62), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
                      onPressed: () => _send(cur),
                      child: Text(st == 0 ? 'أرسل الرسالة والفيديو' : 'أكمل: الفيديو', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
                    ),
                  ],
                ]),
        ),
        if (items.isNotEmpty) Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 24), child: OutlinedButton(key: const Key('team_more'), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(50)), onPressed: _add, child: Text(widget.shopToken == null ? 'أضف زميلاً آخر' : 'أضف فنياً آخر'))),
      ]);
    }
    if (widget.embedded) return ColoredBox(color: _cream, child: body);
    return Scaffold(
      backgroundColor: _cream,
      appBar: AppBar(title: Text(widget.shopToken == null ? 'فريقي' : 'كبّر فريقك')),
      bottomNavigationBar: widget.shopToken == null ? roleNavBar(context, workerIndex: 2) : null,
      body: body,
    );
  }
}

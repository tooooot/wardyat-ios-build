// «فريقي» (أمر المالك 2026-12-12): الداعي يرى جيشه ومواقعهم ويتحكم بهم: شجرة، قائمة، خريطة بمكوّن واحد لكل الأدوار.
// الألوان تغني عن بطاقة رحلة الدعوة: رمادي لم يفتح، أصفر فتح ولم يكمل، أخضر انضم، أحمر توقّف طويلاً.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import '../../api.dart';
import '../dmap.dart';
import '../ext.dart';
import '../send_invite.dart';
import 'common.dart';
import 'team_person.dart';
import '../../main.dart' show session;

const _kindAr = {'owner': 'المالك', 'supervisor': 'مشرف', 'shop': 'محل', 'worker': 'فني'};
const _kindIcon = {'owner': Icons.shield_outlined, 'supervisor': Icons.supervisor_account, 'shop': Icons.storefront, 'worker': Icons.engineering};
const _stAr = {'new': 'لم تُرسل', 'sent': 'لم يفتح الرابط', 'opened': 'فتح الرابط ولم يسجّل', 'setup': 'سجّل ولم يكمل', 'linked': 'جاهز', 'stalled': 'توقّف طويلاً', 'online': 'متصل الآن', 'active': 'نشيط', 'idle': 'غير نشيط', 'nodevice': 'بلا جهاز: لم يدخل التطبيق'};
const _reg = {'online', 'active', 'idle', 'linked'};
Color _stColor(String s) => switch (s) {
      'online' => const Color(0xFF00B050),
      'linked' || 'active' => const Color(0xFF1E8E3E),
      'idle' => const Color(0xFFE67700),
      'nodevice' => const Color(0xFF7B3FA0),
      'opened' || 'setup' => const Color(0xFFF2A900),
      'stalled' => const Color(0xFFC8321E),
      _ => const Color(0xFF9AA3B5),
    };

class TeamTree extends StatefulWidget {
  /// مسار الجلب: /api/admin/team للمالك والمشرف، و/api/partner/<token>/team للمحل
  const TeamTree({super.key, required this.path, this.embedded = false});
  final String path;
  final bool embedded;
  @override
  State<TeamTree> createState() => _TeamTreeState();
}

class _TeamTreeState extends State<TeamTree> {
  Map<String, dynamic>? _d;
  int _view = 0;                      // 0 شجرة، 1 قائمة، 2 خريطة
  final _open = <String>{'root'};     // العقد المفتوحة
  String? _flash;                     // آخر دعوة: توميض أخضر حين تنضم

  @override
  void initState() { super.initState(); _load(); }

  Future<void> _load() async {
    final j = await call(context, () => Api.get(widget.path));
    if (j == null || !mounted) return;
    final prev = _d?['summary']?['last'];
    final now = j['summary']?['last'];
    setState(() {
      _d = j;
      if (prev != null && now != null && prev['id'] == now['id'] && !_reg.contains(prev['status']) && _reg.contains(now['status'])) _flash = '${now['id']}';
    });
  }

  Map<String, dynamic> get _root => Map<String, dynamic>.from(_d!['root'] as Map);
  List<Map<String, dynamic>> _kids(Map n) => [for (final k in (n['kids'] ?? []) as List) Map<String, dynamic>.from(k as Map)];
  List<Map<String, dynamic>> get _flat {
    final out = <Map<String, dynamic>>[];
    void walk(Map<String, dynamic> n, int depth) { for (final k in _kids(n)) { out.add({...k, '_depth': depth}); walk(k, depth + 1); } }
    walk(_root, 0);
    return out;
  }

  /// المالك: صفحة الشخص كاملة (إثباتات تسجيله وتحكّمك فيه). غيره: ورقة الإجراءات السريعة
  void _openNode(Map<String, dynamic> n) {
    final ref = n['ref'] is Map ? Map<String, dynamic>.from(n['ref'] as Map) : null;
    if (ref != null && session.isOwner && n['kind'] != 'owner' && n['pending'] != true) {
      Navigator.of(context).push(MaterialPageRoute(builder: (_) => TeamPerson(role: '${ref['role']}', id: '${ref['id']}', name: '${n['name']}', onChanged: _load)));
      return;
    }
    _actions(n);
  }

  void _actions(Map<String, dynamic> n) {
    showModalBottomSheet<void>(context: context, showDragHandle: true, builder: (ctx) => SafeArea(child: Padding(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          CircleAvatar(backgroundColor: _stColor('${n['status']}'), child: Icon(_kindIcon[n['kind']] ?? Icons.person, color: Colors.white)),
          const SizedBox(width: 10),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('${n['name']}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
            Text('${_kindAr[n['kind']] ?? ''} · ${_stAr['${n['status']}'] ?? ''}'),
          ])),
        ]),
        const SizedBox(height: 14),
        // مراحل الدعوة: تعريف ورابط ← فيديو تعريفي ← (ينتظر تسجيله) ← فيديو المهام ← (ينتظر انضمامه وبدء عمله)
        if (n['pending'] == true) ..._stageButtons(ctx, n),
        if (n['phone'] != null && '${n['phone']}'.isNotEmpty) ...[
          const SizedBox(height: 8),
          OutlinedButton.icon(key: const Key('team_call'), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)), onPressed: () { Navigator.pop(ctx); safeOpen(context, waUrl('${n['phone']}')); }, icon: const Icon(Icons.chat_outlined), label: const Text('راسله')),
        ],
      ]),
    )));
  }

  static const _stLabels = ['رسالة التعريف', 'الفيديو التعريفي', 'التسجيل', 'فيديو المهام', 'الانضمام وبدء العمل'];

  /// نقاط المراحل الخمس تحت اسم المدعو، وزر الرسالة التالية إن كان دورها
  List<Widget> _stageButtons(BuildContext ctx, Map<String, dynamic> n) {
    final stg = n['stg'] is Map ? Map<String, dynamic>.from(n['stg'] as Map) : null;
    final cur = (stg?['n'] as num?)?.toInt() ?? 1;
    final nx = stg?['next'] is Map ? Map<String, dynamic>.from(stg!['next'] as Map) : null;
    final wa = nx == null ? null : (nx['kind'] == 'video' ? n['videoWa'] : nx['kind'] == 'tasks' ? n['tasksWa'] : n['wa']) ?? n['wa'];
    return [
      Padding(padding: const EdgeInsets.only(top: 10, bottom: 6), child: Row(key: const Key('team_stages'), children: [
        for (var i = 0; i < 5; i++) Expanded(child: Column(children: [
          Container(height: 6, margin: const EdgeInsets.symmetric(horizontal: 2), decoration: BoxDecoration(color: i + 1 < cur ? const Color(0xFF1E8E3E) : i + 1 == cur ? const Color(0xFFF2A900) : const Color(0xFFD5DAE5), borderRadius: BorderRadius.circular(3))),
          const SizedBox(height: 3),
          Text(_stLabels[i], textAlign: TextAlign.center, style: TextStyle(fontSize: 10, fontWeight: i + 1 == cur ? FontWeight.w900 : FontWeight.w500)),
        ])),
      ])),
      if (stg?['wait'] != null) Padding(padding: const EdgeInsets.only(bottom: 6), child: Text('${stg!['wait']}', textAlign: TextAlign.center, style: const TextStyle(fontWeight: FontWeight.w700))),
      if (nx != null && wa != null)
        FilledButton.icon(key: const Key('team_remind'), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)), onPressed: () async {
          Navigator.pop(ctx);
          await sendInvite(context, '$wa');
          if (!context.mounted || !await confirmDidSend(context, '${n['name']}')) return;
          final sres = await call(context, () => Api.post('${n['mark']}', {'kind': nx['kind']}));
          if (context.mounted && nx['kind'] == 'intro') await offerNextStage(context, sres, '${n['name']}', '${n['mark']}');
          if (mounted) _load();
        }, icon: const Icon(Icons.chat_outlined), label: Text('أرسل ${nx['label']}')),
    ];
  }

  Widget _node(Map<String, dynamic> n, int depth) {
    final kids = _kids(n); final id = '${n['id']}'; final open = _open.contains(id); final c = _stColor('${n['status']}');
    final flash = _flash == id;
    return Column(children: [
      InkWell(
        key: Key('tn_$id'), onTap: () => _openNode(n), onLongPress: kids.isEmpty ? null : () => setState(() => open ? _open.remove(id) : _open.add(id)),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 600), curve: Curves.easeOut,
          margin: EdgeInsetsDirectional.only(start: 18.0 * depth, top: 3, bottom: 3), padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
          decoration: BoxDecoration(color: flash ? c.withValues(alpha: .25) : Colors.white, borderRadius: BorderRadius.circular(12), border: Border.all(color: c, width: n['pending'] == true ? 1.5 : 2.5)),
          child: Row(children: [
            Icon(_kindIcon[n['kind']] ?? Icons.person, color: c, size: 22),
            const SizedBox(width: 8),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${n['name']}', maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontWeight: FontWeight.w800, color: n['pending'] == true ? const Color(0xFF5B6478) : Colors.black)),
              if (n['pending'] == true) Text(_stAr['${n['status']}'] ?? '', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: c)),
            ])),
            if ((n['count'] ?? 0) > 0) Container(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), decoration: BoxDecoration(color: c.withValues(alpha: .15), borderRadius: BorderRadius.circular(10)), child: Text('${n['count']}', style: TextStyle(fontWeight: FontWeight.w900, color: c))),
            if (kids.isNotEmpty) IconButton(visualDensity: VisualDensity.compact, icon: Icon(open ? Icons.expand_less : Icons.expand_more), onPressed: () => setState(() => open ? _open.remove(id) : _open.add(id))),
          ]),
        ),
      ),
      if (open) for (final k in kids) _node(k, depth + 1),
    ]);
  }

  Widget _list() => Column(children: [
        for (final n in _flat) ListTile(key: Key('tl_${n['id']}'), dense: true, onTap: () => _openNode(n),
            leading: Icon(_kindIcon[n['kind']] ?? Icons.person, color: _stColor('${n['status']}')),
            title: Text('${n['name']}', style: const TextStyle(fontWeight: FontWeight.w800)),
            subtitle: Text('${_kindAr[n['kind']] ?? ''} · ${_stAr['${n['status']}'] ?? ''}'),
            trailing: CircleAvatar(radius: 6, backgroundColor: _stColor('${n['status']}'))),
      ]);

  Widget _map() {
    final pts = [for (final n in _flat) if (n['lat'] is num && n['lng'] is num) n];
    if (pts.isEmpty) return const Padding(padding: EdgeInsets.all(40), child: Text('لا مواقع بعد: تظهر النقاط حين ينضم أصحابها', textAlign: TextAlign.center));
    final c = LatLng((pts.first['lat'] as num).toDouble(), (pts.first['lng'] as num).toDouble());
    return SizedBox(height: 420, child: ClipRRect(borderRadius: BorderRadius.circular(16), child: DMap(controller: MapController(), center: c, zoom: 11, layers: [
      MarkerLayer(markers: [for (final n in pts) pin(LatLng((n['lat'] as num).toDouble(), (n['lng'] as num).toDouble()), _kindIcon[n['kind']] ?? Icons.person, _stColor('${n['status']}'), size: 34, label: '${n['name']}', onTap: () => _openNode(n))]),
    ])));
  }

  @override
  Widget build(BuildContext context) {
    final d = _d;
    final sm = d == null ? null : Map<String, dynamic>.from((d['summary'] ?? {}) as Map);
    final body = d == null ? const Center(child: CircularProgressIndicator()) : RefreshIndicator(onRefresh: _load, child: ListView(padding: const EdgeInsets.all(14), children: [
        Text('لديك ${sm?['linked'] ?? 0} مسجَّلاً', key: const Key('team_count'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w900)),
        Text('${sm?['week'] ?? 0} جديد هذا الأسبوع · ${sm?['pending'] ?? 0} ينتظرون', textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFF5B6478))),
        const SizedBox(height: 8),
        Wrap(key: const Key('team_legend'), alignment: WrapAlignment.center, spacing: 6, runSpacing: 4, children: [
          for (final e in const [('online', 'متصل'), ('active', 'نشيط'), ('idle', 'غير نشيط'), ('nodevice', 'بلا جهاز')])
            if ((((sm?[e.$1 == 'online' ? 'online' : e.$1]) as num?) ?? 0) > 0) Chip(visualDensity: VisualDensity.compact, avatar: CircleAvatar(radius: 6, backgroundColor: _stColor(e.$1)), label: Text('${e.$2} ${sm?[e.$1]}')),
          if ((((sm?['pending']) as num?) ?? 0) > 0) Chip(visualDensity: VisualDensity.compact, avatar: const CircleAvatar(radius: 6, backgroundColor: Color(0xFF9AA3B5)), label: Text('مدعو ${sm?['pending']}')),
        ]),
        const SizedBox(height: 10),
        if (sm?['last'] != null) Container(
          key: const Key('team_last'), padding: const EdgeInsets.all(10), decoration: BoxDecoration(color: _stColor('${sm!['last']['status']}').withValues(alpha: .12), borderRadius: BorderRadius.circular(12)),
          child: Row(children: [const Icon(Icons.person_add_alt_1, size: 20), const SizedBox(width: 8), Expanded(child: Text('آخر دعوتك: ${sm['last']['name']} · ${_stAr['${sm['last']['status']}'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w800)))]),
        ),
        if (sm?['tip'] != null) Padding(padding: const EdgeInsets.only(top: 8), child: Container(key: const Key('team_tip'), padding: const EdgeInsets.all(10), decoration: BoxDecoration(color: const Color(0xFFFFF4CC), borderRadius: BorderRadius.circular(12)), child: Row(children: [const Icon(Icons.lightbulb_outline), const SizedBox(width: 8), Expanded(child: Text('${sm!['tip']['text']}', style: const TextStyle(fontWeight: FontWeight.w700)))]))),
        const SizedBox(height: 12),
        Center(child: SegmentedButton<int>(key: const Key('team_views'), showSelectedIcon: false, segments: const [
          ButtonSegment(value: 0, icon: Icon(Icons.account_tree_outlined), label: Text('شجرة')),
          ButtonSegment(value: 1, icon: Icon(Icons.view_list_outlined), label: Text('قائمة')),
          ButtonSegment(value: 2, icon: Icon(Icons.map_outlined), label: Text('خريطة')),
        ], selected: {_view}, onSelectionChanged: (s) => setState(() => _view = s.first))),
        const SizedBox(height: 10),
        if (_kids(_root).isEmpty) const Padding(padding: EdgeInsets.all(30), child: Text('لا أحد بعد: ادعُ أول شخص وسيظهر هنا', textAlign: TextAlign.center))
        else if (_view == 0) _node(_root, 0) else if (_view == 1) _list() else _map(),
      ]));
    return widget.embedded ? body : Scaffold(appBar: AppBar(title: const Text('فريقي')), body: body);
  }
}

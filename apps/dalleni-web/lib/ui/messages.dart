// «الرسائل»: صندوق واحد بشكل واتساب لكل دور (قرار المالك 2026-12-10، البروتوتايب inbox-proto-t5m2q8):
// «راسلنا» مثبّتة، ثم محادثة لكل طلب مرتبة بالأحدث، والشكوى شارة حمراء على طلبها و«عليك الدور» أولاً.
import 'dart:async';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import '../main.dart' show navy, session;
import 'af_screen.dart' show openAf;
import 'case_screen.dart' show openCase;
import 'chat.dart';
import 'dm_screen.dart';
import 'support_admin.dart';
import 'tickets_admin.dart' show TicketsAdminScreen;
import 'net/common.dart' show maps;

/// عدد غير المقروء وما عليّ دوره: يقرؤه الشريط السفلي للشارة
final ValueNotifier<int> inboxBadge = ValueNotifier<int>(0);

class MessagesView extends StatefulWidget {
  const MessagesView({super.key, this.embedded = false, this.initialFilter = 'all', this.shell = false, this.chips = true, this.dirRow = false});
  /// للعميل: صف «مشرف حيّك ومسؤولو الحرف» أعلى القائمة
  final bool dirRow;
  /// شكل الغلاف الجديد: بحث وقائمة داخل بطاقة بيضاء (البروتوتايب v6)
  final bool shell;
  final bool chips;
  final String initialFilter;
  /// داخل قائمة أخرى (لوحة المحل): أعمدة بلا تمرير خاص
  final bool embedded;
  @override
  State<MessagesView> createState() => _MessagesViewState();
}

class _MessagesViewState extends State<MessagesView> {
  List<Map<String, dynamic>>? items;
  String? err;
  late String filter = widget.initialFilter;
  String _q = '';
  Map<String, dynamic>? _dir;   // دليل العميل: مشرف الحي ومسؤولو الحرف
  Timer? _t;

  @override
  void initState() {
    super.initState();
    final c = Api.peek('/api/me/inbox');
    if (c != null) _apply(c);
    load();
    if (widget.shell && widget.dirRow) Api.get('/api/me/directory').then((j) { if (mounted) setState(() => _dir = j); }).catchError((_) => <String, dynamic>{});
    _t = Timer.periodic(const Duration(seconds: 30), (_) => load());
  }

  @override
  void dispose() {
    _t?.cancel();
    super.dispose();
  }

  void _apply(Map<String, dynamic> j) {
    items = ((j['items'] ?? []) as List).cast<Map<String, dynamic>>();
    final c = (j['counts'] ?? {}) as Map;
    inboxBadge.value = ((c['unread'] ?? 0) as num).toInt() + ((c['turn'] ?? 0) as num).toInt();
    err = null;
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/me/inbox');
      if (mounted) setState(() => _apply(j));
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    } catch (_) {
      if (mounted && items == null) setState(() => err = 'تعذّر التحميل');
    }
  }

  Future<void> _open(Map<String, dynamic> it) async {
    Api.post('/api/me/inbox/seen', {'key': it['key']}).catchError((_) => <String, dynamic>{});
    final nav = Navigator.of(context);
    if (it['kind'] == 'support-user') {
      await nav.push(MaterialPageRoute(builder: (_) => SupportThreadScreen(userId: '${it['userId']}', name: '${it['title']}')));
    } else if (it['kind'] == 'dm') {
      await openDm(context, '${it['requestId']}', '${it['party']}');
    } else if (it['open'] == 'support-admin') {
      await nav.push(MaterialPageRoute(builder: (_) => const SupportAdminScreen()));
    } else if (it['open'] == 'support') {
      await nav.push(MaterialPageRoute(builder: (_) => const ChatScreen(requestId: '', worker: false, peer: 'راسلنا', support: true)));
    } else if (it['requestId'] != null) {
      final c = it['complaint'] as Map?;
      // الشكوى التي عليّ دورها تفتح ملف الإجراء مباشرة، وغيرها المحادثة
      if (c != null && c['mine'] == true) {
        await openAf(context, '${it['requestId']}');
      } else {
        await openCase(context, '${it['requestId']}');
      }
    }
    load();
  }

  static const _filters = [('all', 'الكل'), ('unread', 'غير مقروءة'), ('turn', 'عليّ الدور'), ('complaint', 'شكاوى')];

  List<Map<String, dynamic>> get _shown => (items ?? []).where((x) {
        if (_q.isNotEmpty && !'${x['title']} ${x['sub']}'.contains(_q)) return false;
        final c = x['complaint'] as Map?;
        return switch (filter) {
          'unread' => ((x['unread'] ?? 0) as num) > 0 || maps(x['dms']).any((y) => ((y['unread'] ?? 0) as num) > 0),
          'turn' => c != null && c['mine'] == true,
          'complaint' => c != null,
          _ => true,
        };
      }).toList();

  String _when(num? at) {
    if (at == null || at == 0) return '';
    final d = DateTime.fromMillisecondsSinceEpoch(at.toInt()), n = DateTime.now();
    final today = d.year == n.year && d.month == n.month && d.day == n.day;
    if (today) return '${d.hour % 12 == 0 ? 12 : d.hour % 12}:${d.minute.toString().padLeft(2, '0')} ${d.hour < 12 ? 'ص' : 'م'}';
    final y = n.subtract(const Duration(days: 1));
    if (d.year == y.year && d.month == y.month && d.day == y.day) return 'أمس';
    return '${d.day}/${d.month}';
  }

  static const _colors = [Color(0xFF128C7E), Color(0xFF6B46C1), Color(0xFFB7791F), Color(0xFF2B6CB0), Color(0xFFC05621)];

  /// محادثة خاصة تحت طلبها: صورة الطرف بلون دوره وشارة «خاص · الدور»
  Widget _dmRow(Map<String, dynamic> it) {
    final unread = ((it['unread'] ?? 0) as num).toInt();
    final title = '${it['title'] ?? ''}';
    return InkWell(
      key: Key('inbox_${it['key']}'),
      onTap: () => _open(it),
      child: Container(
        padding: const EdgeInsetsDirectional.fromSTEB(34, 8, 12, 8),
        decoration: const BoxDecoration(color: Color(0xFFFBFCFE), border: Border(bottom: BorderSide(color: Color(0xFFF0F2F6)))),
        child: Row(children: [
          CircleAvatar(radius: 17, backgroundColor: sideColor('${it['party']}'), child: Text(title.isEmpty ? '؟' : title.characters.first, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 13))),
          const SizedBox(width: 10),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Flexible(child: Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontWeight: unread > 0 ? FontWeight.w900 : FontWeight.w800, fontSize: 14))),
              const SizedBox(width: 6),
              Container(padding: const EdgeInsets.symmetric(horizontal: 6), decoration: BoxDecoration(color: const Color(0xFFEFE3FF), borderRadius: BorderRadius.circular(8)), child: Text('${it['tag']}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Color(0xFF6B2FA3)))),
            ]),
            Text('${it['sub'] ?? ''}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, color: Color(0xFF5B6478))),
          ])),
          Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Text(_when(it['at'] as num?), style: TextStyle(fontSize: 11.5, color: unread > 0 ? const Color(0xFF25A35A) : const Color(0xFF5B6478))),
            if (unread > 0) Container(margin: const EdgeInsets.only(top: 4), padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1), decoration: BoxDecoration(color: const Color(0xFF25A35A), borderRadius: BorderRadius.circular(10)), child: Text('$unread', style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w800))),
          ]),
        ]),
      ),
    );
  }

  Widget _row(Map<String, dynamic> it) {
    final c = it['complaint'] as Map?;
    final pinned = it['pinned'] == true;
    final unread = ((it['unread'] ?? 0) as num).toInt();
    final title = '${it['title'] ?? ''}';
    final bg = pinned ? navy : c != null && c['open'] == true ? const Color(0xFFC5392B) : _colors[title.hashCode.abs() % _colors.length];
    return InkWell(
      key: Key('inbox_${it['key']}'),
      onTap: () => _open(it),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: Color(0xFFF0F2F6)))),
        child: Row(children: [
          if (widget.shell) CircleAvatar(radius: 22, backgroundColor: const Color(0xFFE0E7F8), child: Text(pinned ? '🎧' : const {'c': '👤', 't': '👷', 's': '🏪', 'a': '👨‍💼', 'm': '👨‍💼', 'e': '🏢'}['${it['party']}'.split('.').first] ?? (title.isEmpty ? '؟' : title.characters.first), style: const TextStyle(fontSize: 22))) else
          CircleAvatar(radius: 22, backgroundColor: bg, child: pinned
              ? const Icon(Icons.support_agent, color: Colors.white)
              : c != null && c['open'] == true
                  ? const Icon(Icons.priority_high, color: Colors.white)
                  : Text(title.isEmpty ? '؟' : title.characters.first, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800))),
          const SizedBox(width: 10),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Flexible(child: Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontWeight: unread > 0 ? FontWeight.w900 : FontWeight.w800, fontSize: 15))),
              if (it['tag'] != null) ...[
                const SizedBox(width: 6),
                Container(padding: const EdgeInsets.symmetric(horizontal: 6), decoration: BoxDecoration(color: const Color(0xFFE2E9FB), borderRadius: BorderRadius.circular(8)), child: Text('${it['tag']}', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: navy))),
              ],
              if (c != null) ...[
                const SizedBox(width: 6),
                Container(
                  key: Key('inbox_tag_${it['key']}'),
                  padding: const EdgeInsets.symmetric(horizontal: 6),
                  decoration: BoxDecoration(color: c['mine'] == true ? const Color(0xFFC5392B) : c['open'] == true ? const Color(0xFFFDE3E0) : const Color(0xFFE3F6EC), borderRadius: BorderRadius.circular(8)),
                  child: Text(c['mine'] == true ? 'عليك الدور' : c['open'] == true ? 'شكوى' : 'شكوى مغلقة', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: c['mine'] == true ? Colors.white : c['open'] == true ? const Color(0xFFC5392B) : const Color(0xFF12805C))),
                ),
              ],
            ]),
            const SizedBox(height: 2),
            Text('${it['sub'] ?? ''}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5, color: Color(0xFF5B6478))),
          ])),
          const SizedBox(width: 6),
          Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Text(_when(it['at'] as num?), style: TextStyle(fontSize: 11.5, color: unread > 0 ? const Color(0xFF25A35A) : const Color(0xFF5B6478))),
            const SizedBox(height: 4),
            if (unread > 0)
              Container(padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1), decoration: BoxDecoration(color: const Color(0xFF25A35A), borderRadius: BorderRadius.circular(10)), child: Text('$unread', style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w800)))
            else if (pinned)
              const Icon(Icons.push_pin, size: 14, color: Color(0xFF5B6478)),
          ]),
        ]),
      ),
    );
  }

  static const _craftIcon = {'plumbing': '🚰', 'electric': '⚡', 'ac': '❄️', 'paint': '🎨', 'carpentry': '🪚'};

  List<({String icon, String title, String sub, bool sup})> get _dirItems {
    final d = _dir;
    if (d == null) return const [];
    return [
      if (d['sup'] is Map) (icon: '👨‍💼', title: 'مشرف حيّك', sub: '${d['sup']['district'] ?? ''}', sup: true),
      for (final l in maps(d['leads'])) (icon: _craftIcon['${l['craft']}'] ?? '🛠️', title: 'مسؤول ${l['craftName']}', sub: '${l['shop']}', sup: false),
    ];
  }

  Widget _dirStrip() => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Padding(padding: EdgeInsets.fromLTRB(16, 12, 16, 0), child: Text('مشرف حيّك ومسؤولو الحرف', style: TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF233D7B)))),
        SizedBox(
          height: 108,
          child: ListView(key: const Key('dir_strip'), scrollDirection: Axis.horizontal, padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), children: [
            for (final it in _dirItems)
              GestureDetector(
                key: Key('dir_${it.sup ? 'sup' : it.title}'),
                onTap: () => it.sup
                    ? Navigator.of(context).push(MaterialPageRoute(builder: (_) => const ChatScreen(requestId: '', worker: false, peer: 'مشرف حيّك', support: true)))
                    : showModalBottomSheet<void>(context: context, builder: (_) => Padding(padding: const EdgeInsets.all(22), child: Column(mainAxisSize: MainAxisSize.min, children: [
                        Text(it.icon, style: const TextStyle(fontSize: 40)),
                        const SizedBox(height: 6),
                        Text(it.title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                        Text(it.sub, style: const TextStyle(fontSize: 15, color: Color(0xFF5B6478))),
                        const SizedBox(height: 8),
                        Text('هو المحل المسؤول عن هذه الحرفة في حيّك. يصلك منه ما يخصّ طلباتك داخل المحادثات.', textAlign: TextAlign.center, style: const TextStyle(fontSize: 13, color: Color(0xFF5B6478))),
                      ]))),
                child: Container(
                  width: 78,
                  margin: const EdgeInsetsDirectional.only(end: 12),
                  child: Column(children: [
                    Container(width: 56, height: 56, alignment: Alignment.center, decoration: BoxDecoration(shape: BoxShape.circle, color: const Color(0xFFFFF7DD), border: Border.all(color: const Color(0xFFE8A600), width: 2)), child: Text(it.icon, style: const TextStyle(fontSize: 26))),
                    const SizedBox(height: 4),
                    Text(it.title, textAlign: TextAlign.center, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                  ]),
                ),
              ),
          ]),
        ),
      ]);

  Widget _searchBox() => Padding(
        padding: const EdgeInsets.fromLTRB(12, 12, 12, 8),
        child: Material(
          color: Colors.white, elevation: 1.5, shadowColor: const Color(0x44000000), borderRadius: BorderRadius.circular(16),
          child: TextField(
            key: const Key('inbox_search'),
            onChanged: (v) => setState(() => _q = v.trim()),
            decoration: const InputDecoration(hintText: '🔍 ابحث في المحادثات', border: InputBorder.none, contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: 14)),
          ),
        ),
      );

  List<Widget> _children() {
    final rows = [for (final it in _shown) ...[_row(it), for (final x in maps(it['dms'])) _dmRow(x)]];
    final status = <Widget>[
      if (items == null && err == null) const Padding(padding: EdgeInsets.all(40), child: Center(child: CircularProgressIndicator())),
      if (err != null && items == null) Padding(padding: const EdgeInsets.all(30), child: Center(child: Text(err!))),
      if (items != null && _shown.isEmpty) const Padding(padding: EdgeInsets.all(40), child: Center(child: Text('لا شيء هنا', style: TextStyle(color: Color(0xFF5B6478))))),
    ];
    final chipsRow = Padding(
      padding: const EdgeInsets.fromLTRB(10, 8, 10, 4),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(children: [
          for (final (k, l) in _filters)
            Padding(padding: const EdgeInsetsDirectional.only(end: 6), child: ChoiceChip(key: Key('inbox_f_$k'), label: Text(l), selected: filter == k, showCheckmark: false, onSelected: (_) => setState(() => filter = k))),
        ]),
      ),
    );
    if (widget.shell) {
      return [
        if (_dirItems.isNotEmpty) _dirStrip(),
        _searchBox(),
        if (widget.chips) chipsRow,
        ...status,
        if (rows.isNotEmpty)
          Container(
            margin: const EdgeInsets.fromLTRB(12, 4, 12, 16),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 5, offset: Offset(0, 1))]),
            clipBehavior: Clip.antiAlias,
            child: Column(children: rows),
          ),
      ];
    }
    return [chipsRow, ...status.take(2), ...rows, ...status.skip(2)];
  }

  @override
  Widget build(BuildContext context) {
    if (widget.embedded) return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: _children());
    return RefreshIndicator(onRefresh: load, child: ListView(key: const Key('inbox'), padding: EdgeInsets.zero, children: _children()));
  }
}

/// «الشكاوى» (بدل «البلاغات» القديمة): الطلبات التي عليها شكوى، والضغطة تفتح ملف الإجراء أو المحادثة
class ComplaintsScreen extends StatelessWidget {
  const ComplaintsScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('الشكاوى'), actions: [
          // بلاغات الفنيين («العميل لم يدفع») ما زالت في الجدول القديم: لا يغطيها ملف الإجراء بعد
          TextButton.icon(key: const Key('complaints_all'), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const TicketsAdminScreen())), icon: const Icon(Icons.table_rows_outlined, size: 18), label: const Text('كل البلاغات')),
        ]),
        body: const MessagesView(initialFilter: 'complaint'),
      );
}

/// تبويب «الرسائل» بعنوانه (للعميل والفني)
class MessagesTab extends StatelessWidget {
  const MessagesTab({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('الرسائل'), automaticallyImplyLeading: false), body: MessagesView(key: ValueKey(session.user?['id'])));
}

/// أيقونة الرسائل مع شارة غير المقروء للشريط السفلي
Widget inboxIcon({bool selected = false}) => ValueListenableBuilder<int>(
      valueListenable: inboxBadge,
      builder: (_, n, _) => Badge(isLabelVisible: n > 0, label: Text('$n'), child: Icon(selected ? Icons.chat_bubble : Icons.chat_bubble_outline, key: const Key('nav_inbox'))),
    );

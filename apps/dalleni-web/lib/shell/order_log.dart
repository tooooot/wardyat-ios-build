/// سجل الطلب كمحادثة (أسلوب واتساب): يحوّل أحداث الطلب القادمة من الخادم إلى أسطر.
/// الأحداث الحقيقية: {at, type, text, by?: {side, name, role}}، ومن دون by فهي سطر نظام.
enum LineKind { system, person, problem }

/// أنواع أحداث تُعرض بالأحمر (مشكلة أو قرار)
const problemTypes = {'dispute', 'cancelled', 'frozen', 'rejected', 'report', 'ticket'};

class OrderLine {
  final LineKind kind;
  final String text;
  final int at;
  final String side; // c عميل، t فني، shop محل، sup مشرف، own مالك
  final String name;
  final String role;
  final bool me;
  final bool groupStart; // أول سطر للمتحدث: يظهر معه اسمه
  const OrderLine({required this.kind, required this.text, required this.at, this.side = '', this.name = '', this.role = '', this.me = false, this.groupStart = false});
}

/// يدمج أحداث الطلب (نظام وإجراءات بأسماء) مع رسائل المحادثة الحقيقية (r.chat) في سجل واحد مرتب بالوقت.
/// رسائل المحادثة: {from: customer|worker|..., text, at}. رسائل النظام فيها مكررة من الأحداث فتُهمل.
List<OrderLine> orderLines(List<dynamic> events, {required String viewerSide, List<dynamic> chat = const [], String customerName = 'العميل', String workerName = 'الفني'}) {
  final raw = <Map<String, dynamic>>[];
  for (final e in events) {
    if (e is! Map) continue;
    final text = '${e['text'] ?? ''}'.trim();
    if (text.isEmpty) continue;
    final by = e['by'];
    final problem = problemTypes.contains('${e['type'] ?? ''}');
    final hasBy = by is Map && '${by['side'] ?? ''}'.isNotEmpty;
    raw.add({
      'at': (e['at'] is num) ? (e['at'] as num).toInt() : 0,
      'text': text,
      'problem': problem,
      'side': hasBy ? '${by['side']}' : '',
      'name': hasBy ? '${by['name'] ?? ''}' : '',
      'role': hasBy ? '${by['role'] ?? ''}' : '',
    });
  }
  for (final c in chat) {
    if (c is! Map) continue;
    final from = '${c['from'] ?? ''}';
    if (from == 'system' || '${c['kind'] ?? ''}' == 'open') continue;
    final text = '${c['text'] ?? ''}'.trim();
    final hasPhoto = c['photo'] != null;
    if (text.isEmpty && !hasPhoto) continue;
    final side = from == 'customer' ? 'c' : from == 'worker' ? 't' : from == 'shop' ? 'shop' : from == 'staff' || from == 'admin' ? 'sup' : '';
    if (side.isEmpty) continue;
    raw.add({
      'at': (c['at'] is num) ? (c['at'] as num).toInt() : 0,
      'text': text.isEmpty ? '📷 صورة' : text,
      'problem': false,
      'side': side,
      'name': c['by'] != null ? '${c['by']}' : side == 'c' ? customerName : side == 't' ? workerName : '',
      'role': side == 'c' ? 'عميل' : side == 't' ? 'فني' : side == 'shop' ? 'محل' : '',
    });
  }
  raw.sort((a, b) => (a['at'] as int).compareTo(b['at'] as int));
  final out = <OrderLine>[];
  String prev = '';
  for (final r in raw) {
    final side = r['side'] as String;
    final problem = r['problem'] as bool;
    if (side.isNotEmpty) {
      final key = '$side|${r['name']}';
      out.add(OrderLine(
        kind: problem ? LineKind.problem : LineKind.person,
        text: r['text'] as String, at: r['at'] as int, side: side, name: r['name'] as String, role: r['role'] as String,
        me: side == viewerSide, groupStart: key != prev,
      ));
      prev = key;
    } else {
      out.add(OrderLine(kind: problem ? LineKind.problem : LineKind.system, text: r['text'] as String, at: r['at'] as int));
      prev = '';
    }
  }
  return out;
}

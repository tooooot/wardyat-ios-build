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

List<OrderLine> orderLines(List<dynamic> events, {required String viewerSide}) {
  final out = <OrderLine>[];
  String prev = '';
  for (final raw in events) {
    if (raw is! Map) continue;
    final text = '${raw['text'] ?? ''}'.trim();
    if (text.isEmpty) continue;
    final at = (raw['at'] is num) ? (raw['at'] as num).toInt() : 0;
    final type = '${raw['type'] ?? ''}';
    final by = raw['by'];
    final problem = problemTypes.contains(type);
    if (by is Map && '${by['side'] ?? ''}'.isNotEmpty) {
      final side = '${by['side']}';
      final key = '$side|${by['name'] ?? ''}';
      out.add(OrderLine(
        kind: problem ? LineKind.problem : LineKind.person,
        text: text, at: at, side: side, name: '${by['name'] ?? ''}', role: '${by['role'] ?? ''}',
        me: side == viewerSide, groupStart: key != prev,
      ));
      prev = key;
    } else {
      out.add(OrderLine(kind: problem ? LineKind.problem : LineKind.system, text: text, at: at));
      prev = '';
    }
  }
  return out;
}

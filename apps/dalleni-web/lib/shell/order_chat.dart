import 'package:flutter/material.dart';
import 'order_log.dart';

/// ثلاثة ألوان فقط: رمادي للنظام، أبيض/أخضر للأشخاص، أحمر للمشكلة أو القرار.
const _nameColors = <String, Color>{
  'c': Color(0xFF8A5A00), 't': Color(0xFF1B6E3C), 'shop': Color(0xFF233D7B), 'sup': Color(0xFF6A1B9A), 'own': Color(0xFFB71C1C),
};

String _hhmm(int at) {
  if (at <= 0) return '';
  final d = DateTime.fromMillisecondsSinceEpoch(at);
  return '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';
}

class OrderChatView extends StatelessWidget {
  final List<OrderLine> lines;
  final Widget? actionBar; // «إجراؤك التالي»: يظهر فوق الحقل عند دور المستخدم فقط
  final void Function(OrderLine line)? onPerson; // لمس الاسم أو الصورة يفتح ملف الشخص الحقيقي
  const OrderChatView({super.key, required this.lines, this.actionBar, this.onPerson});

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Container(color: const Color(0xFFEFEAE2), child: Column(children: [
        Expanded(
          child: ListView.builder(
            key: const Key('order_chat_list'),
            padding: const EdgeInsets.fromLTRB(10, 8, 10, 8),
            itemCount: lines.length,
            itemBuilder: (_, i) => _row(context, lines[i]),
          ),
        ),
        if (actionBar != null) actionBar!,
      ])),
    );
  }

  Widget _row(BuildContext context, OrderLine l) {
    if (l.kind == LineKind.system) {
      return Center(
        child: Container(
          margin: const EdgeInsets.symmetric(vertical: 4),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
          decoration: BoxDecoration(color: const Color(0xFFFFF3C4), borderRadius: BorderRadius.circular(10)),
          child: Text(l.text, textAlign: TextAlign.center, style: const TextStyle(fontSize: 13, color: Color(0xFF4A3B00))),
        ),
      );
    }
    final problem = l.kind == LineKind.problem;
    final bg = problem ? const Color(0xFFFDECEC) : l.me ? const Color(0xFFD9FDD3) : Colors.white;
    final nameColor = _nameColors[l.side] ?? const Color(0xFF454E66);
    final maxW = MediaQuery.of(context).size.width * 0.78;
    final bubble = Flexible(
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: maxW),
        child: IntrinsicWidth(child: Container(
        margin: EdgeInsets.only(top: l.groupStart ? 8 : 2),
        padding: const EdgeInsets.fromLTRB(10, 6, 10, 4),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.only(topLeft: Radius.circular(l.me ? 10 : 2), topRight: Radius.circular(l.me ? 2 : 10), bottomLeft: const Radius.circular(10), bottomRight: const Radius.circular(10)), border: problem ? Border.all(color: const Color(0xFFE57373)) : null, boxShadow: const [BoxShadow(color: Color(0x22000000), blurRadius: 1, offset: Offset(0, 1))]),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          if (l.groupStart && !l.me)
            GestureDetector(
              onTap: onPerson == null ? null : () => onPerson!(l),
              child: Text('${l.name}${l.role.isEmpty ? '' : ' · ${l.role}'}', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: nameColor)),
            ),
          Text(l.text, style: const TextStyle(fontSize: 15, height: 1.5)),
          Align(alignment: AlignmentDirectional.centerEnd, child: Text(_hhmm(l.at), style: const TextStyle(fontSize: 10, color: Color(0xFF8A90A2)))),
        ]),
      ))),
    );
    final avatar = SizedBox(
      width: 26,
      child: l.groupStart && !l.me
          ? GestureDetector(
              onTap: onPerson == null ? null : () => onPerson!(l),
              child: CircleAvatar(radius: 13, backgroundColor: nameColor, child: Text(l.name.isEmpty ? '?' : l.name.characters.first, style: const TextStyle(fontSize: 12, color: Colors.white))),
            )
          : null,
    );
    return Row(
      mainAxisAlignment: l.me ? MainAxisAlignment.end : MainAxisAlignment.start,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: l.me ? [bubble] : [avatar, const SizedBox(width: 6), bubble],
    );
  }
}

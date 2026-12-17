/// «إجراؤك التالي» في الطلب: يُحسب من حال الطلب ودور المشاهد. إجراء واحد فقط، أو لا شيء.
/// kind: open = يفتح شاشة الطلب الكاملة (فيها القرار بتفاصيله)، status = يرسل حالة بسيطة للخادم.
class NextAction {
  final String label;
  final String kind; // open | status
  final String? status;
  const NextAction(this.label, this.kind, [this.status]);
}

NextAction? nextAction(String role, Map<String, dynamic> r) {
  final st = '${r['status']}';
  switch (role) {
    case 'cust':
      if (const {'inspecting', 'quoted', 'awaiting_payment'}.contains(st)) return const NextAction('يحتاج قرارك: افتح الطلب', 'open');
      if (st == 'done' && r['reviewed'] != true) return const NextAction('قيّم العمل', 'open');
      return null;
    case 'tech':
      if (st == 'assigned') return const NextAction('بدأتُ التحرك إلى العميل', 'status', 'enroute');
      return null;
  }
  return null;
}

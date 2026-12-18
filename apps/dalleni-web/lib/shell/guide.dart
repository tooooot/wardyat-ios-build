import 'package:flutter/foundation.dart';

/// دليل الخطوات للفني والمحل والمشرف: يقودهم لتنمية شجرتهم ودعوة فريقهم.
/// كل خطوة تتحقق بفعل حقيقي (تبويب مفتوح أو علامة من الخادم) وتتقدم وحدها.
class GuideStep {
  final String text; // «اضغط «ملفي»»
  final String meaning; // «ماذا يعني؟» بسطر واحد
  final String? tab; // تبويب يشير إليه الإصبع في الشريط السفلي
  final bool Function(GuideState s) done;
  const GuideStep(this.text, this.meaning, {this.tab, required this.done});
}

/// ما يراه الدليل من حال التطبيق: التبويب الحالي وعلامات منجزة (مثل invited، priced)
class GuideState {
  final String tab;
  final Set<String> flags;
  const GuideState({this.tab = '', this.flags = const {}});
}

const guideRoles = {'tech', 'shop', 'sup'};

List<GuideStep> guideSteps(String role) {
  GuideStep tabStep(String text, String meaning, String tab) => GuideStep(text, meaning, tab: tab, done: (s) => s.tab == tab);
  GuideStep flag(String text, String meaning, String f, {String? tab}) => GuideStep(text, meaning, tab: tab, done: (s) => s.flags.contains(f));
  switch (role) {
    case 'tech':
    case 'shop':
      return [
        tabStep('اضغط «ملفي»', 'راجع بياناتك وأسعارك', 'prof'),
        tabStep('افتح «فريقي»', role == 'shop' ? 'هنا تدعو فنيّي محلك وتتابعهم' : 'هنا تدعو من تعرفهم وتتابعهم', 'team'),
        flag('أرسل دعوة', 'دعوة جاهزة ترسلها من واتساب جهازك', 'invited'),
        flag('أرسل الفيديو', 'فيديو يشرح التطبيق بعد الرسالة', 'video'),
      ];
    default: // sup
      return [
        tabStep('افتح «فريقي»', 'هنا فريق حيّك', 'team'),
        flag('أرسل دعوة', 'دعوة جاهزة ترسلها من واتساب جهازك', 'invited'),
        flag('أرسل الفيديو', 'فيديو يشرح التطبيق بعد الرسالة', 'video'),
        flag('تابع من انضم', 'من يسجّل يظهر في فريقك', 'joined'),
      ];
  }
}

/// يقرأ علامات الدليل من قائمة دعوات المستخدم الحقيقية: invited أُرسلت دعوة، video أُرسل الفيديو، joined انضم أحد
Set<String> guideFlagsFrom(Object? items) {
  final out = <String>{};
  if (items is! List) return out;
  for (final x in items) {
    if (x is! Map) continue;
    final st = '${x['status']}';
    if (st != 'new' && st != 'null' && st.isNotEmpty) out.add('invited');
    final stg = x['stg'];
    if (stg is Map && stg['n'] is num && (stg['n'] as num) >= 3) out.add('video');
    if (st == 'setup' || st == 'linked') out.add('joined');
  }
  return out;
}

class GuideController extends ChangeNotifier {
  final List<GuideStep> steps;
  int i = 0;
  bool active = false;
  bool finished = false;
  GuideController(this.steps);

  GuideStep? get current => active && !finished && i < steps.length ? steps[i] : null;

  void start() { i = 0; active = true; finished = false; notifyListeners(); }
  void end() { active = false; notifyListeners(); }
  void skip() { if (!active || finished) return; _advance(); }

  /// يُستدعى كلما تغيّرت الحال: يتقدم عبر كل الخطوات المنجزة
  void update(GuideState s) {
    if (!active || finished) return;
    var moved = false;
    while (i < steps.length && steps[i].done(s)) { i++; moved = true; }
    if (i >= steps.length) finished = true;
    if (moved) notifyListeners();
  }

  void _advance() {
    i++;
    if (i >= steps.length) finished = true;
    notifyListeners();
  }
}

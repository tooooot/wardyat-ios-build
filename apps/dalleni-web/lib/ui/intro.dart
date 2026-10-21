import 'dart:async';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// شريحة تعريفية: عنوان قصير وسطران يشرحان الفائدة، بنص عربي واضح
class IntroSlide {
  final String emoji, title, body;
  const IntroSlide(this.emoji, this.title, this.body);
}

const introSlides = [
  IntroSlide('🛠️', 'اطلب فنياً موثوقاً', 'اختر الحرفة واكتب العطل، فتصل طلبك فنيون قريبون منك يكفلهم محل مشرف على منطقتك.'),
  IntroSlide('💬', 'اتفق على السعر قبل العمل', 'ترى عروض الفنيين وأسعارهم، وتوافق على الفاتورة قبل أن يبدأ العمل، والدفع كاشاً بعد الإنجاز.'),
  IntroSlide('🛡️', 'ضمان على عملك', 'على كل طلب مدفوع ضمان 7 أيام، وإن عاد العطل يصلحه المحل الكفيل دون مقابل.'),
];

const tourSlides = <String, List<IntroSlide>>{
  'customer': [
    IntroSlide('📍', 'ابدأ من الرئيسية', 'حدّد موقعك، اختر الحرفة، وأرسل طلبك. نراسل محلات الحرفة القريبة ويصلك أول ترشيح بسرعة.'),
    IntroSlide('🧾', 'تابع من «طلباتي»', 'ترى حالة كل طلب لحظة بلحظة: الفني في الطريق، وصل، يعمل، ثم الفاتورة والتقييم.'),
    IntroSlide('🛡️', 'الضمان في طلباتك', 'إن عاد العطل خلال 7 أيام افتح الطلب واضغط «بلّغ» ليصلحه المحل مجاناً.'),
  ],
  'worker': [
    IntroSlide('🔔', 'طلبات قريبة منك', 'فعّل «متصل» لتصلك الطلبات القريبة بصوت وتنبيه، وقدّم عرضك بالسعر والوقت.'),
    IntroSlide('💰', 'أسعارك أنت', 'من تبويب «الأسعار» تحدد سعر كل خدمة، فتصل فاتورتك للعميل جاهزة ويوافق عليها.'),
    IntroSlide('🤝', 'كفيل يدعمك', 'يكفلك محل مشرف على منطقتك. من «الأرباح» ترى مستحقاتك: 5 ريال للمنصة و5 للكفيل على كل طلب مدفوع.'),
  ],
  'staff': [
    IntroSlide('🚨', 'التنبيهات أولاً', 'تبدأ من التنبيهات والواتساب والمحادثات والطلبات لمتابعة التشغيل لحظة بلحظة.'),
    IntroSlide('🗺️', 'الشبكة من «المزيد»', 'الأحياء والمشرفون المسؤولون عن كل مهنة، ودعوتهم واعتمادهم من هناك.'),
    IntroSlide('🛡️', 'الجودة والمال', 'ضبط العمالة ومؤشر الشك وبلاغات الضمان ومقاييس التجربة في قسم «المزيد».'),
  ],
};

/// عرض شرائح بنقاط تقدّم وزر «التالي» و«تخطّي»
class IntroPager extends StatefulWidget {
  final List<IntroSlide> slides;
  final VoidCallback onDone;
  final String doneLabel;
  const IntroPager({super.key, required this.slides, required this.onDone, this.doneLabel = 'ابدأ'});

  @override
  State<IntroPager> createState() => _IntroPagerState();
}

class _IntroPagerState extends State<IntroPager> {
  final _c = PageController();
  int _i = 0;

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  void _next() {
    if (_i == widget.slides.length - 1) {
      widget.onDone();
    } else {
      _c.nextPage(duration: const Duration(milliseconds: 250), curve: Curves.easeOut);
    }
  }

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final last = _i == widget.slides.length - 1;
    return Scaffold(
      body: SafeArea(
        child: Column(children: [
          Align(alignment: AlignmentDirectional.centerEnd, child: TextButton(key: const Key('intro_skip'), onPressed: widget.onDone, child: const Text('تخطّي'))),
          Expanded(
            child: PageView(
              controller: _c,
              onPageChanged: (i) => setState(() => _i = i),
              children: [
                for (final s in widget.slides)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 32),
                    child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                      Text(s.emoji, style: const TextStyle(fontSize: 84)),
                      const SizedBox(height: 28),
                      Text(s.title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w900)),
                      const SizedBox(height: 12),
                      Text(s.body, textAlign: TextAlign.center, style: TextStyle(fontSize: 16, height: 1.7, color: cs.onSurfaceVariant)),
                    ]),
                  ),
              ],
            ),
          ),
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            for (var k = 0; k < widget.slides.length; k++)
              AnimatedContainer(duration: const Duration(milliseconds: 200), margin: const EdgeInsets.all(4), width: k == _i ? 22 : 8, height: 8, decoration: BoxDecoration(color: k == _i ? cs.primary : const Color(0xFFCBD2E3), borderRadius: BorderRadius.circular(8))),
          ]),
          Padding(
            padding: const EdgeInsets.fromLTRB(24, 16, 24, 24),
            child: SizedBox(width: double.infinity, child: FilledButton(key: const Key('intro_next'), onPressed: _next, child: Text(last ? widget.doneLabel : 'التالي'))),
          ),
        ]),
      ),
    );
  }
}

/// قبل الدخول: يعرض التعريف مرة واحدة لكل جهاز ثم يكشف الشاشة المطلوبة
class IntroGate extends StatefulWidget {
  final Widget child;
  const IntroGate({super.key, required this.child});

  @override
  State<IntroGate> createState() => _IntroGateState();
}

class _IntroGateState extends State<IntroGate> {
  bool? _seen;
  Timer? _fallback;

  @override
  void dispose() {
    _fallback?.cancel();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    _fallback = Timer(const Duration(seconds: 3), () { if (mounted && _seen == null) setState(() => _seen = false); });   // لا تبقى الشاشة فارغة إن تأخّر التخزين
    SharedPreferences.getInstance().then((p) { _fallback?.cancel(); if (mounted) setState(() => _seen = p.getBool('intro_seen') ?? false); }).catchError((_) { _fallback?.cancel(); if (mounted) setState(() => _seen = true); });
  }

  Future<void> _done() async {
    setState(() => _seen = true);
    try { (await SharedPreferences.getInstance()).setBool('intro_seen', true); } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    if (_seen == null) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    return _seen! ? widget.child : IntroPager(slides: introSlides, onDone: _done, doneLabel: 'ابدأ الآن');
  }
}

/// بعد الدخول: جولة حسب الدور تظهر مرة واحدة، وتُعاد من «حسابي»
class TourGate extends StatefulWidget {
  final String role;
  final Widget child;
  const TourGate({super.key, required this.role, required this.child});

  @override
  State<TourGate> createState() => _TourGateState();
}

Future<void> showTour(BuildContext context, String role) => Navigator.of(context).push(MaterialPageRoute(
      fullscreenDialog: true,
      builder: (ctx) => IntroPager(slides: tourSlides[role] ?? introSlides, doneLabel: 'فهمت', onDone: () => Navigator.of(ctx).pop()),
    ));

class _TourGateState extends State<TourGate> {
  @override
  void initState() {
    super.initState();
    _check();
  }

  Future<void> _check() async {
    try {
      final p = await SharedPreferences.getInstance();
      if (p.getBool('tour_${widget.role}') ?? false) return;
      await p.setBool('tour_${widget.role}', true);
      if (!mounted) return;
      WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted) showTour(context, widget.role); });
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) => widget.child;
}

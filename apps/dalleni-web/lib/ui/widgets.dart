import 'dart:async';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'footer.dart' show GlobalFooter;
import 'staff_home.dart' show staffNavBar;
import '../api.dart';
import '../main.dart';
import 'ext.dart';
import 'worker_public.dart';
import 'messages.dart' show inboxIcon;

/// رسوم الحرفيين (من تصميم «معلم»، المالك يملك الترخيص). لا رسم للمكيفات والدهان بعد: تبقى الأيقونة.
const _craftArt = {'plumbing': 'plumbing', 'electric': 'electric', 'carpentry': 'carpentry', 'other': 'blacksmith'};
String? craftImage(String? craft) => _craftArt[craft] == null ? null : 'assets/craft/${_craftArt[craft]}.png';

Color stateColor(String? s, ColorScheme cs) => switch (s) {
      'free' => const Color(0xFF5CB85C),
      'busy' => const Color(0xFFFBAA3A),
      _ => const Color(0xFFADADAD),
    };

String stateLabel(String? s) => switch (s) { 'free' => 'متاح الآن', 'busy' => 'مشغول بمهمة', _ => 'غير متصل' };

class Avatar extends StatelessWidget {
  final String? photo;
  final String name;
  final double size;
  final String? craft;
  const Avatar({super.key, this.photo, required this.name, this.size = 48, this.craft});

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return CircleAvatar(
      radius: size / 2,
      backgroundColor: cs.primaryContainer,
      backgroundImage: photo != null ? NetworkImage('${Api.base}$photo') : (craftImage(craft) != null ? AssetImage(craftImage(craft)!) as ImageProvider : null),
      child: photo == null && craftImage(craft) == null ? Text(name.isEmpty ? '؟' : name.characters.first, style: TextStyle(fontSize: size * .42, fontWeight: FontWeight.w800, color: cs.onPrimaryContainer)) : null,
    );
  }
}

/// سطر السمعة: تقييم + أعمال + شارة توثيق
class Reputation extends StatelessWidget {
  final Map<String, dynamic> w;
  const Reputation(this.w, {super.key});

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final rc = (w['ratingCount'] ?? 0) as int;
    return Wrap(spacing: 10, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
      if (rc > 0) Row(mainAxisSize: MainAxisSize.min, children: [const Icon(Icons.star, size: 16, color: Color(0xFFF9A825)), Text(' ${(w['rating'] as num).toStringAsFixed(1)} ($rc)', style: const TextStyle(fontWeight: FontWeight.w700))])
      else Text('جديد', style: TextStyle(color: cs.onSurfaceVariant)),
      if ((w['jobs'] ?? 0) > 0) Text('${w['jobs']} عمل منجز'),
      if (w['verified'] == true) Row(mainAxisSize: MainAxisSize.min, children: [Icon(Icons.verified, size: 16, color: cs.primary), Text(' موثّق', style: TextStyle(color: cs.primary, fontWeight: FontWeight.w700))]),
    ]);
  }
}

void showWorkerSheet(BuildContext context, Map<String, dynamic> w) {
  final cs = Theme.of(context).colorScheme;
  showModalBottomSheet(
    context: context,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
    builder: (_) => Padding(
      padding: const EdgeInsets.all(20),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Avatar(photo: w['photo'], name: w['name'] ?? '', size: 64, craft: w['craft']),
          const SizedBox(width: 14),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(w['name'] ?? '', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
            Text(craftName(w['craft'] ?? '')),
            Row(children: [Icon(Icons.circle, size: 10, color: stateColor(w['state'], cs)), Text(' ${stateLabel(w['state'])}')]),
          ])),
        ]),
        const SizedBox(height: 12),
        Reputation(w),
        if (w['shopName'] != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text('مرشَّح من ${w['shopName']}')),
        if (w['distanceKm'] != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text('على بعد ${w['distanceKm']} كم')),
        const SizedBox(height: 12),
        if (w['id'] != null) SizedBox(width: double.infinity, child: OutlinedButton.icon(key: const Key('open_profile'), onPressed: () { Navigator.of(context).pop(); openWorkerProfile(context, w); }, icon: const Icon(Icons.person_search_outlined), label: const Text('الملف الكامل والتقييمات'))),
        const SizedBox(height: 4),
      ]),
    ),
  );
}

void openWorkerProfile(BuildContext context, Map<String, dynamic> w, {bool own = false}) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => WorkerProfileScreen(workerId: w['id'].toString(), seed: own ? null : w, own: own)));

/// مبدّل الدور الظاهر: عميل | فني (الدور المختار هو ما تراه الآن)
class RoleSwitch extends StatelessWidget {
  final bool worker;
  final bool staff;
  const RoleSwitch({super.key, required this.worker, this.staff = false});

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    Widget chip(String label, IconData icon, bool on, VoidCallback tap) => GestureDetector(
          onTap: on ? null : tap,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
            decoration: BoxDecoration(color: on ? cs.primary : Colors.white, borderRadius: BorderRadius.circular(99)),
            child: Row(mainAxisSize: MainAxisSize.min, children: [Icon(icon, size: 16, color: on ? cs.secondary : cs.primary), const SizedBox(width: 6), Text(label, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: on ? cs.secondary : cs.primary))]),
          ),
        );
    return Material(
      elevation: 3, borderRadius: BorderRadius.circular(99), color: Colors.white,
      child: Padding(
        padding: const EdgeInsets.all(3),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          chip('عميل', Icons.home_outlined, !worker && !staff, () => session.setMode(false)),
          chip('فني', Icons.build_outlined, worker, () => session.setMode(true)),
          if (session.isStaff) chip('الإدارة', Icons.admin_panel_settings_outlined, staff, session.setStaff),
        ]),
      ),
    );
  }
}

class MapLegend extends StatelessWidget {
  const MapLegend({super.key});

  @override
  Widget build(BuildContext context) {
    Widget d(Color c, String t) => Row(mainAxisSize: MainAxisSize.min, children: [Container(width: 9, height: 9, decoration: BoxDecoration(color: c, shape: BoxShape.circle)), const SizedBox(width: 4), Text(t, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700))]);
    return Material(
      elevation: 2, borderRadius: BorderRadius.circular(99), color: Colors.white,
      child: Padding(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6), child: Row(mainAxisSize: MainAxisSize.min, children: [
        d(const Color(0xFF5CB85C), 'متاح'), const SizedBox(width: 10), d(const Color(0xFFFBAA3A), 'مشغول'), const SizedBox(width: 10), d(const Color(0xFFADADAD), 'غير متصل'),
      ])),
    );
  }
}

/// زر فعل موحّد: أيقونة مربعة بزوايا الهوية وتحتها كلمة واحدة. ثلاثة ألوان فقط: متابعة (كحلي) • تأكيد (أخضر) • لا رجوع فيه (أحمر).
enum ActionTone { go, ok, danger, quiet }

class ActionIcon extends StatelessWidget {
  const ActionIcon({super.key, required this.icon, required this.label, required this.onTap, this.tone = ActionTone.go, this.big = false});
  final IconData icon;
  final String label;
  final VoidCallback? onTap;
  final ActionTone tone;
  final bool big;

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final Color c = switch (tone) { ActionTone.go => cs.primary, ActionTone.ok => const Color(0xFF1E8E3E), ActionTone.danger => const Color(0xFFC5392B), ActionTone.quiet => Color(0xFF454E66) };
    final filled = tone == ActionTone.go || tone == ActionTone.ok;
    final d = big ? 56.0 : 46.0;
    final off = onTap == null;
    return Semantics(
      button: true,
      label: label,
      child: InkResponse(
        onTap: onTap,
        radius: d,
        child: Opacity(
          opacity: off ? 0.4 : 1,
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Container(
              width: d,
              height: d,
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), color: filled ? c : Colors.transparent, border: filled ? null : Border.all(color: c, width: 2)),
              child: Icon(icon, color: filled ? Colors.white : c, size: big ? 28 : 24),
            ),
            const SizedBox(height: 4),
            Text(label, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: c)),
          ]),
        ),
      ),
    );
  }
}

/// ورقة تأكيد لفعل لا رجوع فيه: سؤال وزرّان مستطيلان عريضان جنباً إلى جنب.
/// تظهر فوق الشريط السفلي (إن وُجد) فيبقى ظاهراً ولا يبقى فراغ أبيض تحت الأزرار.
Future<bool> confirmSheet(BuildContext context, String question, {String yes = 'نعم', String no = 'لا'}) async {
  Widget body(BuildContext ctx, void Function(bool) done, {required bool safeBottom}) => Material(
        elevation: 14,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
        child: SafeArea(
          top: false,
          bottom: safeBottom,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 10),
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text(question, textAlign: TextAlign.center, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
              const SizedBox(height: 14),
              Row(children: [
                Expanded(child: FilledButton(key: const Key('confirm_yes'), style: FilledButton.styleFrom(backgroundColor: const Color(0xFFC5392B), foregroundColor: Colors.white), onPressed: () => done(true), child: Text(yes))),
                const SizedBox(width: 10),
                Expanded(child: OutlinedButton(key: const Key('confirm_no'), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52), textStyle: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16, fontFamily: 'Tajawal')), onPressed: () => done(false), child: Text(no))),
              ]),
            ]),
          ),
        ),
      );
  final scaffold = Scaffold.maybeOf(context);
  final hasBar = context.findAncestorWidgetOfExactType<Scaffold>()?.bottomNavigationBar != null;
  if (scaffold != null && hasBar) {
    // ورقة دائمة داخل الـScaffold: تجلس فوق الشريط السفلي مباشرة
    late PersistentBottomSheetController ctrl;
    var result = false;
    ctrl = scaffold.showBottomSheet((ctx) => body(ctx, (v) { result = v; ctrl.close(); }, safeBottom: false), backgroundColor: Colors.transparent, elevation: 0, enableDrag: false);
    await ctrl.closed;
    return result;
  }
  final r = await showModalBottomSheet<bool>(
    context: context,
    backgroundColor: Colors.transparent,
    builder: (ctx) => body(ctx, (v) => Navigator.pop(ctx, v), safeBottom: true),
  );
  return r == true;
}

/// أزرار حوار موحّدة: ✕ (إلغاء/لا) ثم ✓ (الفعل). تُعيد false أو true عبر Navigator.pop.
List<Widget> dlgActions(BuildContext ctx, {required Key yesKey, required String yes, IconData yesIcon = Icons.check, String no = 'إلغاء', Key? noKey, ActionTone yesTone = ActionTone.ok}) => [
      ActionIcon(key: noKey, icon: Icons.close, label: no, tone: ActionTone.quiet, onTap: () => Navigator.pop(ctx, false)),
      ActionIcon(key: yesKey, icon: yesIcon, label: yes, tone: yesTone, onTap: () => Navigator.pop(ctx, true)),
    ];

/// نافذة إرشادية بهوية «معلم»: شريط كحلي بالشعار، أيقونة، عنوان واضح، شرح، وزر إجراء يوصل المستخدم لحل المشكلة.
/// تُستدعى بسياق الملاح الجذري ليبقى صالحاً حتى لو أُعيد بناء الشاشة أثناء الانتظار.
Future<void> showGuideDialog(
  BuildContext context, {
  required String title,
  required String message,
  IconData icon = Icons.info_outline,
  String? actionLabel,
  VoidCallback? onAction,
  Key? actionKey,
}) {
  return showDialog<void>(
    context: context,
    builder: (ctx) {
      final cs = Theme.of(ctx).colorScheme;
      return Dialog(
        key: const Key('guide_dialog'),
        clipBehavior: Clip.antiAlias,
        insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Container(
              color: cs.primary,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: Row(children: [
                Image.asset('assets/brand/logo.png', height: 28, errorBuilder: (_, _, _) => const SizedBox(height: 28)),
                const SizedBox(width: 10),
                const Text('معلم', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 16)),
              ]),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 22, 20, 8),
              child: Column(children: [
                CircleAvatar(radius: 28, backgroundColor: cs.secondary.withValues(alpha: .35), child: Icon(icon, size: 30, color: cs.primary)),
                const SizedBox(height: 14),
                Text(title, textAlign: TextAlign.center, style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: cs.primary)),
                const SizedBox(height: 8),
                Text(message, textAlign: TextAlign.center, style: const TextStyle(fontSize: 14.5, height: 1.7, color: Colors.black87)),
              ]),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
              child: Column(children: [
                if (actionLabel != null && onAction != null)
                  FilledButton(
                    key: actionKey ?? const Key('guide_action'),
                    onPressed: () { Navigator.of(ctx).pop(); onAction(); },
                    child: Text(actionLabel),
                  ),
                TextButton(key: const Key('guide_close'), onPressed: () => Navigator.of(ctx).pop(), child: Text(actionLabel == null ? 'حسناً' : 'لاحقاً')),
              ]),
            ),
          ]),
        ),
      );
    },
  );
}

/// يحوّل رسالة رفض الخادم لنافذة إرشاد: عنوان مفهوم وأيقونة، وإجراء مباشر إن وُجد.
({String title, IconData icon, String? action}) guideForApiError(ApiError e) {
  final m = e.message;
  if (m.contains('الكفيل')) return (title: 'أكمل بيانات الكفيل', icon: Icons.badge_outlined, action: 'تعديل ملفي');
  if (m.contains('هويتك') || m.contains('وثّق')) return (title: 'وثّق هويتك أولاً', icon: Icons.verified_user_outlined, action: 'فتح حسابي');
  if (e.status == 402) return (title: 'مستحقات متأخرة', icon: Icons.account_balance_wallet_outlined, action: null);
  if (m.contains('أوقف مشرفك')) return (title: 'الحساب موقوف مؤقتاً', icon: Icons.pause_circle_outline, action: null);
  return (title: 'تعذّر إتمام الطلب', icon: Icons.error_outline, action: null);
}

/// نافذة انتظار بهوية «معلم» (شريط كحلي بالشعار + دوّار + رسالة) لا تُغلق باللمس؛ تُرجع دالة الإغلاق.
VoidCallback showBusyDialog(BuildContext context, String message) {
  Route<dynamic>? route;
  NavigatorState? nav;
  var closed = false;
  void remove() { final r = route, n = nav; if (r != null && n != null && n.mounted && r.isActive) n.removeRoute(r); }
  showDialog<void>(
    context: context,
    barrierDismissible: false,
    builder: (ctx) {
      route = ModalRoute.of(ctx);
      nav = Navigator.of(ctx);
      // أُغلقت قبل أن تُبنى؟ نزيل مسارها هي بالذات لا أعلى نافذة (قد تكون نافذة الإرشاد)
      if (closed) WidgetsBinding.instance.addPostFrameCallback((_) => remove());
      final cs = Theme.of(ctx).colorScheme;
      return PopScope(
        canPop: false,
        child: Dialog(
          key: const Key('busy_dialog'),
          clipBehavior: Clip.antiAlias,
          insetPadding: const EdgeInsets.symmetric(horizontal: 40, vertical: 24),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Container(
              color: cs.primary,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: Row(children: [
                Image.asset('assets/brand/logo.png', height: 28, errorBuilder: (_, _, _) => const SizedBox(height: 28)),
                const SizedBox(width: 10),
                const Text('معلم', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 16)),
              ]),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 24, 20, 26),
              child: Column(children: [
                SizedBox(width: 38, height: 38, child: CircularProgressIndicator(strokeWidth: 4, color: cs.primary)),
                const SizedBox(height: 16),
                Text(message, textAlign: TextAlign.center, style: const TextStyle(fontSize: 15, height: 1.7, fontWeight: FontWeight.w700)),
              ]),
            ),
          ]),
        ),
      );
    },
  );
  return () {
    if (closed) return;
    closed = true;
    remove();
  };
}


/// ورقة سفلية بارتفاع محتواها: لا مساحة بيضاء فارغة تحتها، وتتمرّر فقط إن زادت عن [maxFraction] من الشاشة.
class AutoSheet extends StatelessWidget {
  const AutoSheet({super.key, required this.children, this.padding = const EdgeInsets.fromLTRB(14, 8, 14, 6), this.maxFraction = .85, this.sheetKey});
  final List<Widget> children;
  final EdgeInsets padding;
  final double maxFraction;
  final Key? sheetKey;

  @override
  Widget build(BuildContext context) => Align(
        alignment: Alignment.bottomCenter,
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: MediaQuery.of(context).size.height * maxFraction),
          child: Material(
            key: sheetKey,
            elevation: 14,
            borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
            child: SingleChildScrollView(
              padding: padding,
              child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Center(child: Container(width: 40, height: 4, decoration: BoxDecoration(color: Colors.black26, borderRadius: BorderRadius.circular(2)))),
                const SizedBox(height: 8),
                ...children,
              ]),
            ),
          ),
        ),
      );
}


/// تبويب الفني الحالي (0 الرئيسية، 1 قائمتي، 2 الأرباح، 3 ملفي): يشاركه الهيكل والصفحات المفتوحة فوقه
final ValueNotifier<int> workerTab = ValueNotifier<int>(0);

/// الشريط السفلي للفني، نفسه في الهيكل وفي الصفحات المفتوحة فوقه
class WorkerNavBar extends StatelessWidget {
  const WorkerNavBar({super.key, required this.index, required this.onTap});
  final int index;
  final ValueChanged<int> onTap;

  @override
  Widget build(BuildContext context) => NavigationBar(
        selectedIndex: index,
        onDestinationSelected: onTap,
        destinations: [
          NavigationDestination(icon: Icon(Icons.home_outlined, key: Key('nav_home')), selectedIcon: Icon(Icons.home), label: tr('الرئيسية')),
          NavigationDestination(icon: Icon(Icons.sell_outlined, key: Key('nav_menu')), selectedIcon: Icon(Icons.sell), label: tr('خدماتي')),
          NavigationDestination(icon: Icon(Icons.payments_outlined, key: Key('nav_earnings')), selectedIcon: Icon(Icons.payments), label: tr('الأرباح')),
          NavigationDestination(icon: Icon(Icons.person_outline, key: Key('nav_profile')), selectedIcon: Icon(Icons.person), label: tr('ملفي')),
          NavigationDestination(icon: inboxIcon(), selectedIcon: inboxIcon(selected: true), label: tr('الرسائل')),
        ],
      );
}

/// شريط الدور الحالي لصفحة تُفتح فوق الهيكل (حسابي، المحادثة): يعيد المستخدم إلى تبويبه. الإدارة بلا شريط هنا (أدواتها تُفتح من «المزيد»).
Widget? roleNavBar(BuildContext context, {int customerIndex = 0, int workerIndex = 0, bool customerNeutral = false}) {
  if (GlobalFooter.active) return null;   // الشريط العام يظهر تحت كل صفحة مفتوحة
  if (session.staffMode && session.isStaff) return staffNavBar(context);
  void home() => Navigator.of(context).popUntil((x) => x.isFirst);
  if (session.workerMode) return WorkerNavBar(index: workerIndex, onTap: (v) { workerTab.value = v; home(); });
  return CustomerNavBar(index: customerIndex, neutral: customerNeutral, onTap: (v) { customerTab.value = v; home(); });
}

/// تبويب العميل الحالي (0 الرئيسية، 1 طلباتي، 2 الأسعار): يشاركه الهيكل وصفحة الطلب ليبقى الشريط السفلي ظاهراً في كل صفحة
final ValueNotifier<int> customerTab = ValueNotifier<int>(0);

/// الشريط السفلي للعميل، نفسه في الهيكل وفي صفحة الطلب
class CustomerNavBar extends StatelessWidget {
  const CustomerNavBar({super.key, required this.index, required this.onTap, this.neutral = false});
  final int index;
  /// صفحة ليست من التبويبات (حسابي): لا يُضاء أي تبويب
  final bool neutral;
  final ValueChanged<int> onTap;

  @override
  Widget build(BuildContext context) {
    Widget sel(IconData filled, IconData outlined) => Icon(neutral ? outlined : filled);
    return NavigationBar(
      selectedIndex: index,
      onDestinationSelected: onTap,
      indicatorColor: neutral ? Colors.transparent : null,
      labelTextStyle: neutral ? WidgetStatePropertyAll(TextStyle(fontSize: 13, color: Theme.of(context).colorScheme.onSurfaceVariant)) : null,
      destinations: [
        NavigationDestination(icon: const Icon(Icons.home_outlined, key: Key('nav_home')), selectedIcon: sel(Icons.home, Icons.home_outlined), label: tr('الرئيسية')),
        NavigationDestination(icon: const Icon(Icons.receipt_long_outlined, key: Key('nav_orders')), selectedIcon: sel(Icons.receipt_long, Icons.receipt_long_outlined), label: tr('طلباتي')),
        NavigationDestination(icon: const Icon(Icons.sell_outlined, key: Key('nav_prices')), selectedIcon: sel(Icons.sell, Icons.sell_outlined), label: tr('الأسعار')),
        NavigationDestination(icon: inboxIcon(), selectedIcon: neutral ? inboxIcon() : inboxIcon(selected: true), label: tr('الرسائل')),
      ],
    );
  }
}

/// مرفقات المشكلة التي صوّرها العميل: مصغّرات الصور وزر الفيديو؛ اللمس يكبّر الصورة أو يفتح الفيديو
class RequestPhotos extends StatelessWidget {
  final String id;
  final int n;
  final bool video;
  final double size;
  /// مسار الطلب: العادي للعميل والفني، ومسار الإدارة للمدير
  final String? base;
  /// فيديو الفني بعد العمل بدل فيديو المشكلة
  final bool worker;
  const RequestPhotos({super.key, required this.id, required this.n, this.video = false, this.size = 72, this.base, this.worker = false});

  String get _root => '${Api.base}${base ?? '/api/requests/$id'}';
  String _url(int i) => '$_root/photo/$i';

  Future<void> _play(BuildContext context) async {
    try {
      final j = await Api.get('${base ?? '/api/requests/$id'}/video-url${worker ? '?k=w' : ''}');
      await openExternal(j['url'].toString());
    } on ApiError catch (e) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  @override
  Widget build(BuildContext context) => n <= 0 && !video
      ? const SizedBox.shrink()
      : Padding(
          padding: const EdgeInsets.only(top: 6),
          child: Row(children: [
            if (video)
              Padding(
                padding: const EdgeInsetsDirectional.only(end: 6),
                child: GestureDetector(
                  key: Key(worker ? 'play_worker_video' : 'play_video'),
                  onTap: () => _play(context),
                  child: Container(
                    width: size,
                    height: size,
                    decoration: BoxDecoration(color: const Color(0xFF233D7B), borderRadius: BorderRadius.circular(10)),
                    child: const Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                      Icon(Icons.play_circle_fill, color: Colors.white, size: 34),
                      Text('فيديو', style: TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700)),
                    ]),
                  ),
                ),
              ),
            for (var i = 0; i < n && i < 3; i++)
              Padding(
                padding: const EdgeInsetsDirectional.only(end: 6),
                child: GestureDetector(
                  onTap: () => showDialog<void>(
                    context: context,
                    builder: (_) => Dialog(
                      insetPadding: const EdgeInsets.all(12),
                      child: InteractiveViewer(child: Image.network(_url(i), headers: Api.authHeaders, fit: BoxFit.contain, errorBuilder: (_, _, _) => const Padding(padding: EdgeInsets.all(24), child: Text('تعذّر عرض الصورة')))),
                    ),
                  ),
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(10),
                    child: Image.network(_url(i), headers: Api.authHeaders, width: size, height: size, fit: BoxFit.cover, errorBuilder: (_, _, _) => Container(width: size, height: size, color: Colors.black12, child: const Icon(Icons.broken_image_outlined))),
                  ),
                ),
              ),
          ]),
        );
}

const _craftIcons = {'ac': Icons.ac_unit, 'plumbing': Icons.plumbing, 'electric': Icons.electrical_services, 'paint': Icons.format_paint, 'carpentry': Icons.carpenter, 'other': Icons.handyman};

/// صف المهن بأيقوناتها (الرئيسية والأسعار): لمس مهنة يعيد معرّفها، و[selected] تُبرَز
class CraftTileRow extends StatelessWidget {
  final List<Map<String, String>> crafts;
  final String? selected;
  final ValueChanged<String> onPick;
  final String keyPrefix;
  const CraftTileRow({super.key, required this.crafts, required this.selected, required this.onPick, required this.keyPrefix});

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return SizedBox(
      height: 70,
      child: Row(children: [
        for (var i = 0; i < crafts.length; i++) ...[
          if (i > 0) const SizedBox(width: 6),
          Expanded(child: Builder(builder: (_) {
            final c = crafts[i]; final on = c['id'] == selected;
            return GestureDetector(
              key: Key('$keyPrefix${c['id']}'),
              onTap: () => onPick(c['id']!),
              child: Container(
                decoration: BoxDecoration(color: on ? cs.primaryContainer : Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: on ? cs.primary : Colors.black12, width: on ? 2 : 1)),
                child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                  if (craftImage(c['id']) != null) Image.asset(craftImage(c['id'])!, width: 32, height: 32) else Icon(_craftIcons[c['id']] ?? Icons.handyman, size: 28, color: cs.primary),
                  const SizedBox(height: 3),
                  FittedBox(fit: BoxFit.scaleDown, child: Text(c['name']!, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: cs.primary))),
                ]),
              ),
            );
          })),
        ],
      ]),
    );
  }
}


/// تنبيه رسالة وارد فوق الشريط السفلي: يُغلق بالنقر عليه أو بزر ✕ أو بالسحب، ويختفي وحده بعد 6 ثوانٍ.
/// (SnackBar الذي فيه action يبقى للأبد افتراضياً في Flutter الحديث، فكان يبقى ساعات إن كان العميل خارج التطبيق.)
void showMsgToast(BuildContext context, String text, VoidCallback onOpen) {
  final m = ScaffoldMessenger.of(context);
  m.hideCurrentSnackBar();
  var done = false;
  late final ScaffoldFeatureController<SnackBar, SnackBarClosedReason> c;
  c = m.showSnackBar(SnackBar(
    key: const Key('msg_toast'),
    content: GestureDetector(behavior: HitTestBehavior.opaque, onTap: () { if (!done) c.close(); onOpen(); }, child: Text(text, maxLines: 2, overflow: TextOverflow.ellipsis)),
    action: SnackBarAction(label: 'فتح', onPressed: onOpen),
    showCloseIcon: true,
    persist: false,
    dismissDirection: DismissDirection.horizontal,
    duration: const Duration(seconds: 6),
  ));
  c.closed.then((_) => done = true);
  Timer(const Duration(seconds: 8), () { if (!done) c.close(); });   // احتياط إن لم يُغلق وحده (التطبيق كان في الخلفية)
}

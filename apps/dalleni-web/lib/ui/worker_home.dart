import 'dart:async';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'net/person_card.dart';
import 'net/team_build.dart';
import 'language_screen.dart';
import 'package:geolocator/geolocator.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../api.dart';
import '../realtime.dart';
import 'case_screen.dart';
import 'closing_report.dart';
import 'chat.dart';
import 'notices.dart';
import 'menus.dart';
import 'services.dart';
import 'net/pay_to.dart';
import 'net/common.dart' show PersonCard, TaskCard;
import 'worker_menu.dart';
import 'account.dart';
import 'worker_profile.dart';
import '../native.dart';
import '../main.dart';
import 'dmap.dart';
import 'tracking.dart';
import 'ext.dart';
import 'location.dart';
import 'widgets.dart';
import 'package:image_picker/image_picker.dart';
import 'upload.dart';
import 'dart:convert';
import 'messages.dart' show MessagesTab;
import 'task_flow.dart';

class WorkerHome extends StatelessWidget {
  const WorkerHome({super.key});

  // يستمع للجلسة: بعد حفظ الملف أو ربطه بالدعوة تتحول الشاشة إلى اللوحة فوراً
  @override
  Widget build(BuildContext context) => ListenableBuilder(listenable: session, builder: (_, _) => session.worker == null ? const _Profile() : const _WorkerShell());
}

/// ملف الفني داخل «حسابي»: الصورة، وصفحته الشخصية ورابطها، وتعديل الملف
class _WorkerAccountExtras extends StatefulWidget {
  const _WorkerAccountExtras();

  @override
  State<_WorkerAccountExtras> createState() => _WorkerAccountExtrasState();
}

class _WorkerAccountExtrasState extends State<_WorkerAccountExtras> {
  Future<void> _photo() async {
    await pickAndUpload(context, '/api/worker/photo', after: session.refresh);
    if (mounted) setState(() {});
  }

  Future<void> _uploadId() async {
    await pickAndUpload(context, '/api/worker/identity', width: 1400, after: session.refresh);
    if (mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final w = session.worker ?? const {};
    final cs = Theme.of(context).colorScheme;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Card(
        child: ListTile(
          key: const Key('id_card'),
          leading: Icon(w['idStatus'] == 'approved' ? Icons.verified : Icons.badge_outlined, color: w['idStatus'] == 'approved' ? const Color(0xFF2E9B57) : null),
          title: Text(switch (w['idStatus']) { 'approved' => 'هويتك موثّقة', 'pending' => 'هويتك قيد المراجعة', 'rejected' => 'هويتك تحتاج إعادة رفع', _ => 'وثّق هويتك' }, style: const TextStyle(fontWeight: FontWeight.w800)),
          subtitle: Text(w['idStatus'] == 'rejected' ? (w['idNote'] ?? 'ارفع صورة أوضح') : w['idStatus'] == 'approved' ? 'يراها فريق الإدارة فقط ولا تُعرض للعملاء' : 'ارفع صورة هويتك أو إقامتك. يراها فريق الإدارة فقط ولا تُعرض للعملاء.', style: const TextStyle(fontSize: 13)),
          trailing: w['idStatus'] == 'approved' || w['idStatus'] == 'pending' ? null : const Icon(Icons.chevron_left),
          onTap: w['idStatus'] == 'approved' || w['idStatus'] == 'pending' ? null : _uploadId,
        ),
      ),
      if (w['shop'] is Map) Card(color: const Color(0xFFFFF6D6), child: Padding(padding: const EdgeInsets.all(12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text('محلك: ${w['shop']['name']}', key: const Key('my_shop'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
        Text('${w['shop']['km'] != null ? 'يبعد ${w['shop']['km']} كم عنك. ' : ''}أنت ضمن فريقه، وهو مرجعك ويوثّق حسابك. مرّ عليه وعرّف بنفسك.', style: TextStyle(color: cs.onSurfaceVariant, fontSize: 13)),
        if (w['shop']['phone'] != null) TextButton.icon(onPressed: () => safeOpen(context, 'tel:+${w['shop']['phone']}'), icon: const Icon(Icons.call), label: const Text('اتصل بالمحل')),
      ]))),
      if (w['photo'] == null) Card(child: ListTile(key: const Key('add_photo'), leading: const Icon(Icons.add_a_photo_outlined), title: const Text('أضف صورتك الشخصية'), subtitle: const Text('العملاء يقبلون من يرون وجهه أكثر'), onTap: _photo)),
      const SizedBox(height: 8),
      const Text('صفحتي الشخصية', style: TextStyle(fontWeight: FontWeight.w800)),
      const SizedBox(height: 4),
      Text('أرسل هذا الرابط لعملائك على واتساب ليطلبوك مباشرة', style: TextStyle(color: cs.onSurfaceVariant)),
      const SizedBox(height: 6),
      Row(children: [
        Expanded(child: SelectableText(w['pageUrl'] ?? '', textDirection: TextDirection.ltr, style: const TextStyle(fontSize: 13))),
        IconButton(onPressed: () { Clipboard.setData(ClipboardData(text: w['pageUrl'] ?? '')); ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('نُسخ الرابط'))); }, icon: const Icon(Icons.copy)),
        IconButton(key: const Key('share_page'), tooltip: tr('مشاركة'), onPressed: () => safeOpen(context, 'https://wa.me/?text=${Uri.encodeComponent('اطلبني مباشرة عبر معلم: ${w['pageUrl'] ?? ''}')}'), icon: const Icon(Icons.share_outlined)),
      ]),
      Text('${jobsDone((w['jobs'] as num?)?.toInt() ?? 0)}${(w['ratingCount'] ?? 0) > 0 ? ' · ${(w['rating'] as num).toStringAsFixed(1)} ★' : ''}${w['shopName'] != null ? ' · مرشَّح من ${w['shopName']}' : ''}', style: TextStyle(color: cs.onSurfaceVariant)),
    ]);
  }
}

/// «عمل واحد منجز» • «عملان منجزان» • «5 أعمال منجزة» • «15 عملاً منجزاً»
String jobsDone(int n) => n == 0 ? 'لا أعمال منجزة بعد' : n == 1 ? 'عمل واحد منجز' : n == 2 ? 'عملان منجزان' : n <= 10 ? '$n أعمال منجزة' : '$n عملاً منجزاً';

Widget workerProfileButton(BuildContext context) => ProfileButton(extra: const _WorkerAccountExtras(), onEditWorker: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const _Profile(edit: true))));

/// هيكل الفني: شريط سفلي بأربع مهام (الرئيسية • قائمتي • الأرباح • ملفي)
class _WorkerShell extends StatefulWidget {
  const _WorkerShell();

  @override
  State<_WorkerShell> createState() => _WorkerShellState();
}

class _WorkerShellState extends State<_WorkerShell> {
  @override
  void initState() {
    super.initState();
    workerTab.value = 0;
    workerTab.addListener(_sync);
    final go = Uri.base.queryParameters['go'];
    if (go == 'reviews') {   // للمعاينة واللقطات فقط
      Future<void>.delayed(const Duration(milliseconds: 2500), () {
        if (mounted && session.worker != null) openWorkerProfile(context, {'id': session.worker!['id']}, own: true);
      });
    }
    if (go == 'team') {   // للمعاينة واللقطات فقط: الحملة القديمة نفسها
      Future<void>.delayed(const Duration(milliseconds: 2500), () {
        if (mounted) Navigator.of(context).push(MaterialPageRoute(builder: (_) => const TeamBuildScreen()));
      });
    }
    if (go == 'account' || go == 'edit') {
      Future<void>.delayed(const Duration(milliseconds: 2500), () {
        if (!mounted) return;
        Navigator.of(context).push(MaterialPageRoute(builder: (_) => go == 'edit' ? const _Profile(edit: true) : AccountScreen(extra: const _WorkerAccountExtras(), onEditWorker: () {})));
      });
    }
  }

  @override
  void dispose() {
    workerTab.removeListener(_sync);
    super.dispose();
  }

  void _sync() { if (mounted) setState(() {}); }

  @override
  Widget build(BuildContext context) {
    final i = workerTab.value;
    return Scaffold(
      body: IndexedStack(index: i, children: [
        const _Dashboard(),
        if (i == 1) const MyMenuTab() else const SizedBox.shrink(),
        if (i == 2) const _EarningsTab() else const SizedBox.shrink(),
        if (i == 3) WorkerProfileTab(onEdit: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const _Profile(edit: true)))) else const SizedBox.shrink(),
        if (i == 4) const MessagesTab() else const SizedBox.shrink(),
      ]),
      bottomNavigationBar: WorkerNavBar(index: i, onTap: (v) => workerTab.value = v),
    );
  }
}

/// أين وصلت متابعة عمولتك، ولغة الرسائل التي تصلك عنها
class _CollectionNote extends StatefulWidget {
  const _CollectionNote({required this.worker});
  final Map<String, dynamic> worker;
  @override
  State<_CollectionNote> createState() => _CollectionNoteState();
}

class _CollectionNoteState extends State<_CollectionNote> {
  late String lang = '${widget.worker['lang'] ?? 'ar'}';

  @override
  Widget build(BuildContext context) {
    final c = widget.worker['collection'] == null ? null : Map<String, dynamic>.from(widget.worker['collection'] as Map);
    final left = c?['daysLeft'];
    final text = c == null ? '' : switch ('${c['stage']}') { 'worker' => 'تُدفع بفاتورة الشهر حتى نهاية يوم 5', 'shop' => 'محلك يتابع سدادك الآن', 'supervisor' => 'مشرف الحي يتابع سدادك', _ => 'وصلت المتابعة إلى الإدارة' };
    return Row(children: [
      Expanded(child: Text(text, key: const Key('col_note'), style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700))),
      DropdownButton<String>(
        key: const Key('my_lang'),
        value: lang,
        items: const [DropdownMenuItem(value: 'ar', child: Text('العربية')), DropdownMenuItem(value: 'ur', child: Text('اردو')), DropdownMenuItem(value: 'en', child: Text('English')), DropdownMenuItem(value: 'hi', child: Text('हिन्दी')), DropdownMenuItem(value: 'bn', child: Text('বাংলা'))],
        onChanged: (v) async {
          try {
            await Api.post('/api/me/collections/${widget.worker['id']}/lang', {'lang': v});
            if (mounted) setState(() => lang = v!);
          } on ApiError catch (_) {}
        },
      ),
    ]);
  }
}

/// صفحة الأرباح لمن جاءها من إشعار أو من مربع المستحق
/// الرئيسية للفني في الغلاف الجديد (لوحة المهام نفسها)
class WorkerDashboardView extends StatelessWidget {
  const WorkerDashboardView({super.key});
  @override
  Widget build(BuildContext context) => const _Dashboard();
}

/// تبويب أرباح الفني للغلاف الجديد (نفس الشاشة القديمة)
class WorkerEarningsView extends StatelessWidget {
  const WorkerEarningsView({super.key});
  @override
  Widget build(BuildContext context) => const _EarningsTab();
}

/// شاشة «تعديل ملفي كفني» للغلاف الجديد (نفس الشاشة القديمة)
Route<void> workerEditRoute() => MaterialPageRoute(builder: (_) => const _Profile(edit: true));

Route<void> workerEarningsRoute() => MaterialPageRoute(builder: (_) => const _EarningsTab());

/// الأرباح: اليوم والإجمالي والمستحق للمنصة والكفيل، بأرقام كبيرة
/// يلتقط صورة إيصال التحويل من المعرض ويعيدها نصاً. قابلة للاستبدال في الاختبار.
Future<String?> Function() pickReceipt = () async {
  final x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1400, imageQuality: 70);
  if (x == null) return null;
  return 'data:image/jpeg;base64,${base64Encode(await x.readAsBytes())}';
};

/// المحل الأقرب (ينتقل أو يبقى)، ومن لم يقبله محل
class _ShopNotice extends StatefulWidget {
  const _ShopNotice();
  @override
  State<_ShopNotice> createState() => _ShopNoticeState();
}

class _ShopNoticeState extends State<_ShopNotice> {
  bool _busy = false;

  Future<void> _answer(bool move) async {
    setState(() => _busy = true);
    try {
      await Api.post('/api/worker/nearer', {'move': move});
      await session.refresh();
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final w = session.worker ?? const {};
    final shop = w['shop'] is Map ? w['shop'] as Map : null;
    final n = shop?['nearer'] is Map ? shop!['nearer'] as Map : null;
    if (n != null) {
      return Card(
        key: const Key('nearer_card'),
        color: const Color(0xFFFFF4CC),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text('محل أقرب لك: ${n['name']} · ${n['km']} كم', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
            const Text('بعد الانتقال تتوقف طلباتك حتى يقبلك المحل الجديد.', style: TextStyle(fontSize: 13)),
            const SizedBox(height: 8),
            FilledButton(key: const Key('nearer_move'), onPressed: _busy ? null : () => _answer(true), child: const Text('اطلب الانتقال')),
            TextButton(key: const Key('nearer_stay'), onPressed: _busy ? null : () => _answer(false), child: const Text('أبقى')),
          ]),
        ),
      );
    }
    if (w['shopRejected'] == true) {
      return const Card(
        key: Key('shop_rejected'),
        color: Color(0xFFFFE6C7),
        child: ListTile(leading: Icon(Icons.person_off_outlined), title: Text('لم يقبلك المحل', style: TextStyle(fontWeight: FontWeight.w800)), subtitle: Text('نربطك بأقرب محل آخر ونخبرك. وإن كان لك محل فاطلب منه إضافتك برقم جوالك.')),
      );
    }
    return const SizedBox.shrink();
  }
}

class _EarningsTab extends StatefulWidget {
  const _EarningsTab();

  @override
  State<_EarningsTab> createState() => _EarningsTabState();
}

class _EarningsTabState extends State<_EarningsTab> {
  Map<String, dynamic> today = {'jobs': 0, 'earned': 0};
  Map<String, dynamic> stmt = {'totals': {}, 'items': [], 'payments': []};
  bool loaded = false;

  @override
  void initState() {
    super.initState();
    _load();
    // المالك أكّد حوالتك: يتحدّث كشفك وحدك بلا مغادرة الشاشة
    _rtMoney = Realtime.events.listen((e) { if (mounted && e.type == 'money') _load(); });
  }

  @override
  void dispose() { _rtMoney?.cancel(); super.dispose(); }

  StreamSubscription? _rtMoney;

  Future<void> _load() async {
    try {
      final j = await Api.get('/api/worker/requests');
      Map<String, dynamic> st = stmt;
      try { st = await Api.get('/api/worker/statement'); } catch (_) {}
      await session.refresh();
      if (mounted) setState(() { today = Map<String, dynamic>.from(j['today'] ?? today); stmt = st; loaded = true; });
    } catch (_) {
      if (mounted) setState(() => loaded = true);
    }
  }

  Widget _big(String label, String value, {Color? color}) => Card(
        margin: EdgeInsets.zero,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
            Text(label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Color(0xFF454E66))),
            FittedBox(fit: BoxFit.scaleDown, alignment: AlignmentDirectional.centerStart, child: Text(value, style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: color))),
          ]),
        ),
      );

  Future<void> _pay() async {
    final t = stmt['totals'] as Map;
    final amt = TextEditingController(text: '${t['due'] ?? ''}');
    final ref = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('تسجيل سداد المستحقات'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          PayToCard(payTo: stmt['payTo'] as Map?),
          const SizedBox(height: 8),
          const Text('حوّل المبلغ للإدارة ثم ارفع صورة الإيصال، أو اكتب رقم الحوالة.', style: TextStyle(fontSize: 13)),
          TextField(key: const Key('pay_amount'), controller: amt, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: tr('المبلغ (ريال)'))),
          const SizedBox(height: 8),
          FilledButton.icon(
            key: const Key('pay_image'),
            onPressed: () async {
              String? image;
              try { image = await pickReceipt(); } catch (_) {}
              if (image == null || !ctx.mounted) return;
              Navigator.pop(ctx, false);
              await _sendPayment({'amount': parseNum(amt.text) ?? 0, 'image': image});
            },
            icon: const Icon(Icons.receipt_long_outlined),
            label: const Text('ارفع الإيصال ويُرسل'),
          ),
          TextField(key: const Key('pay_ref'), controller: ref, decoration: InputDecoration(labelText: tr('رقم الحوالة (اختياري)'))),
        ]),
        actions: dlgActions(ctx, yesKey: const Key('pay_send'), yes: 'سجّل'),
      ),
    );
    if (ok != true) return;
    await _sendPayment({'amount': parseNum(amt.text) ?? 0, 'ref': ref.text.trim()});
  }

  Future<void> _sendPayment(Map<String, dynamic> body) async {
    try {
      await Api.post('/api/worker/payments', body);
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('وصل تسجيلك، بانتظار تأكيد الإدارة')));
      await _load();
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  /// اعتراض على عمولة طلب: سبب جاهز بضغطة أو «أخرى» يكتبه
  Future<void> _dispute(Map<String, dynamic> x) async {
    final reasons = Map<String, dynamic>.from((stmt['reasons'] ?? const {'not_paid': 'لم أستلم المبلغ من العميل', 'cancelled': 'الطلب ملغى أو لم يتم', 'wrong': 'المبلغ خطأ', 'other': 'أخرى'}) as Map);
    final note = TextEditingController();
    final pick = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(16, 16, 16, 16 + MediaQuery.of(ctx).viewInsets.bottom),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('اعتراض على عمولة ${money(x['due'])} ريال', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 17)),
          const SizedBox(height: 6),
          TextField(key: const Key('dispute_note'), controller: note, decoration: InputDecoration(hintText: tr('تفاصيل (اختياري، ولـ«أخرى»)'))),
          const SizedBox(height: 8),
          for (final e in reasons.entries) Padding(padding: const EdgeInsets.only(top: 6), child: FilledButton.tonal(key: Key('dsp_${e.key}'), onPressed: () => Navigator.pop(ctx, e.key), child: Text('${e.value}'))),
        ]),
      ),
    );
    if (pick == null) return;
    try {
      final j = await Api.post('/api/worker/commissions/${x['id']}/dispute', {'reason': pick, 'text': note.text.trim()});
      if (mounted) { setState(() => stmt = j); ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('وصل اعتراضك لمحلك، ولا تُلاحق هذه العمولة حتى يُحسم'))); }
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final w = session.worker ?? const {};
    final tt = (stmt['totals'] ?? {}) as Map;
    final due = (w['commissionDue'] ?? 0) as num;
    return Scaffold(
      appBar: AppBar(title: const Text('الأرباح'), leading: workerProfileButton(context), actions: const [NoticesButton(), AppMenuButton()]),
      body: Column(children: [
        if (!loaded) const LinearProgressIndicator(),
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
          child: Column(children: [
            Row(children: [
              Expanded(child: _big('المحصَّل اليوم', '${money(today['earned'])} ريال', color: Theme.of(context).colorScheme.primary)),
              const SizedBox(width: 8),
              Expanded(child: _big('أعمال اليوم', '${today['jobs']}')),
            ]),
            const SizedBox(height: 8),
            Row(children: [
              Expanded(child: _big('أعمالي المنجزة', '${w['jobs'] ?? 0}')),
              const SizedBox(width: 8),
              Expanded(child: _big('تقييمي', (w['ratingCount'] ?? 0) > 0 ? '${(w['rating'] as num).toStringAsFixed(1)} ★' : '—')),
            ]),
            const SizedBox(height: 8),
            // الأرباح تعني ما يبقى معه: ما حصّله من العملاء ناقص عمولاته (يحسبه الخادم)
            Padding(padding: const EdgeInsets.only(bottom: 8), child: _big('صافي ما بقي لك بعد العمولة', '${money(tt['earned'] ?? 0)} ريال', color: const Color(0xFF1E8E3E))),
            Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
              Expanded(child: _big('مستحق عليك', '${money(due)} ريال', color: due > 0 ? const Color(0xFFB23C00) : null)),
              if (due > 0) ...[const SizedBox(width: 8), ActionIcon(key: const Key('pay_btn'), icon: Icons.account_balance_wallet_outlined, label: 'سدّدت', onTap: _pay)],
            ]),
            if ((tt['pending'] ?? 0) > 0) Padding(padding: const EdgeInsets.only(top: 4), child: Text('بانتظار تأكيد الإدارة: ${money(tt['pending'])} ريال', key: const Key('pay_pending'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14))),
            if (due > 0) _CollectionNote(worker: Map<String, dynamic>.from(w)),
            const Padding(padding: EdgeInsets.fromLTRB(2, 10, 2, 2), child: Align(alignment: AlignmentDirectional.centerStart, child: Text('كشف الحساب', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14)))),
          ]),
        ),
        Expanded(
          child: RefreshIndicator(
            onRefresh: _load,
            child: ListView(padding: const EdgeInsets.fromLTRB(12, 0, 12, 8), children: [
              const TeamOfferCard(),
              if (((stmt['items'] ?? []) as List).isEmpty) const Padding(padding: EdgeInsets.all(8), child: Text('لا طلبات مكتملة بعد. بعد كل طلب ستجد هنا المبلغ وعمولة المنصة والمحل وصافيك.', key: Key('stmt_empty'), style: TextStyle(color: Color(0xFF454E66)))),
              if ((stmt['credit'] ?? 0) > 0) Padding(padding: const EdgeInsets.all(4), child: Text('لك رصيد ${money(stmt['credit'])} ريال يُخصم من فاتورتك القادمة', key: const Key('stmt_credit'), style: const TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF1E8E3E)))),
              for (final f in ((stmt['invoices'] ?? []) as List).cast<Map<String, dynamic>>())
                Card(
                  key: Key('inv_${f['period']}'),
                  color: f['status'] == 'overdue' ? const Color(0xFFFFE3DC) : f['status'] == 'due' ? const Color(0xFFFFF0C2) : null,
                  margin: const EdgeInsets.symmetric(vertical: 3),
                  child: ListTile(
                    dense: true,
                    title: Text('فاتورة ${f['label']} · ${f['no']}', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14)),
                    subtitle: Text('${f['orders']} طلبات · العمولات ${money(f['total'])} · المسدَّد ${money(f['paid'])}${(f['disputed'] ?? 0) > 0 ? ' · قيد الاعتراض ${money(f['disputed'])}' : ''}', style: const TextStyle(fontSize: 13)),
                    trailing: Text(switch ('${f['status']}') { 'paid' => 'مسدَّدة', 'overdue' => 'متأخرة ${money(f['due'])}', 'due' => 'عليك ${money(f['due'])}', _ => 'الشهر الجاري' }, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
                  ),
                ),
              for (final x in ((stmt['items'] ?? []) as List).cast<Map<String, dynamic>>())
                Card(margin: const EdgeInsets.symmetric(vertical: 2), child: ListTile(
                  onTap: x['canDispute'] == true ? () => _dispute(x) : null,
                  dense: true,
                  visualDensity: VisualDensity.compact,
                  key: Key('stmt_${x['requestId']}'),
                  title: Text('${craftName(x['craft'])} · ${money(x['collected'])} ريال', style: const TextStyle(fontSize: 14)),
                  subtitle: Text('عليك ${money(x['due'])} ريال (منصة ${money(x['platform'])} + المحل ${money(x['sponsor'])}) · ${(){ final d = DateTime.fromMillisecondsSinceEpoch((x['at'] as num).toInt()); return '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}'; }()}', style: const TextStyle(fontSize: 13)),
                  trailing: x['canDispute'] == true
                      ? Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.end, children: [
                          const Text('مستحق', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14, color: Color(0xFFB23C00))),
                          Text('اعترض', key: Key('dispute_${x['requestId']}'), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: Color(0xFF1A56DB))),
                        ])
                      : Text(x['dispute'] != null ? (x['dispute']['status'] == 'open' ? 'قيد الاعتراض' : x['dispute']['status'] == 'accepted' ? 'حُذفت' : 'ثابتة') : x['status'] == 'paid' ? 'مسدَّد' : x['status'] == 'void' ? 'ملغاة' : 'مستحق', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14, color: x['status'] == 'paid' ? const Color(0xFF1E8E3E) : const Color(0xFFB23C00))),
                )),
              Padding(
                padding: const EdgeInsets.all(6),
                child: Text('عمولات كل شهر في فاتورة تصدر يوم 1، وتُحوَّل لحساب الإدارة حتى نهاية يوم ${stmt['dueDay'] ?? 5} ثم ترفع الإيصال من «سدّدت». بعد الموعد يتوقف استقبال الطلبات حتى التسديد. اضغط أي طلب مستحق لتعترض عليه.', key: const Key('dues_note'), style: const TextStyle(fontSize: 13, color: Color(0xFF454E66))),
              ),
            ]),
          ),
        ),
      ]),
    );
  }
}

/// يقبل الأرقام العربية (٠-٩) والفارسية (۰-۹) والفاصلة العربية، ويعيد null إن لم يكن رقماً
double? parseNum(String t) {
  const ar = '٠١٢٣٤٥٦٧٨٩', fa = '۰۱۲۳۴۵۶۷۸۹';
  final b = StringBuffer();
  for (final c in t.trim().split('')) {
    final i = ar.indexOf(c) >= 0 ? ar.indexOf(c) : fa.indexOf(c);
    b.write(i >= 0 ? '$i' : (c == '٫' || c == '،' || c == ',' ? '.' : c));
  }
  return double.tryParse(b.toString());
}

class _Profile extends StatefulWidget {
  final bool edit;
  const _Profile({this.edit = false});

  @override
  State<_Profile> createState() => _ProfileState();
}

class _ProfileState extends State<_Profile> {
  String? _prev(String k) {
    if (!widget.edit) return null;
    final w = session.worker;
    return w == null ? null : w[k] as String?;
  }

  late final _name = TextEditingController(text: _prev('name') ?? session.user?['name'] ?? '');
  final _phone = TextEditingController();
  final _invite = TextEditingController();
  late final _sponsorName = TextEditingController(text: session.worker?['sponsorName'] ?? '');
  final _sponsorPhone = TextEditingController();
  /// هل يلزم إدخال الكفيل: عند التسجيل الجديد، أو لفني لم يكمل بياناته بعد (المرتبط بمحل لا يحتاج)
  bool get _needSponsor => !widget.edit || session.worker?['needsSponsor'] == true;
  late String _craft = _prev('craft') ?? 'ac';
  bool _busy = false;
  bool _editName = false;
  String? _err;

  Future<void> _save() async {
    setState(() { _busy = true; _err = null; });
    try {
      final loc = await currentLocation();
      await Api.post('/api/worker/profile', {'name': _name.text, 'craft': _craft, if (widget.edit && _needSponsor) 'sponsorName': _sponsorName.text.trim(), if (widget.edit && _needSponsor) 'sponsorPhone': _sponsorPhone.text.trim(), if (session.user?['hasPhone'] != true) 'phone': _phone.text, if (loc != null) 'lat': loc.latitude, if (loc != null) 'lng': loc.longitude});
      await session.refresh();
      if (widget.edit && mounted) Navigator.of(context).pop();
    } on ApiError catch (e) {
      if (mounted) setState(() { _err = e.message; _busy = false; });
    }
  }

  @override
  void initState() {
    super.initState();
    if (!widget.edit) {
      _autoClaim();
      WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted) maybeAskLanguage(context); });   // اللغة أول ما يسجّل فنيّ جديد
    }
  }

  /// رابط دعوة المشرف (?invite=) أو المحفوظ عند الدخول: يربط الملف بالدعوة دون أن يكتب العامل الرمز
  Future<void> _autoClaim() async {
    String? c = Uri.base.queryParameters['invite'];
    SharedPreferences? prefs;
    try { prefs = await SharedPreferences.getInstance(); c ??= prefs.getString('pending_invite'); } catch (_) {}
    if (c == null || c.isEmpty || !mounted) return;
    _invite.text = c.toUpperCase();
    await _claim();
    try { await prefs?.remove('pending_invite'); } catch (_) {}
  }

  Future<void> _claim() async {
    setState(() { _busy = true; _err = null; });
    try {
      await Api.post('/api/worker/claim', {'code': _invite.text});
      await session.refresh();
    } on ApiError catch (e) {
      if (mounted) setState(() { _err = e.message; _busy = false; });
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(widget.edit ? 'تعديل ملفي' : 'تسجيل فني'), actions: widget.edit ? null : [IconButton(key: const Key('signup_close'), tooltip: tr('رجوع لوضع العميل'), onPressed: () => session.setMode(false), icon: const Icon(Icons.close))]),
        body: ListView(padding: const EdgeInsets.all(14), children: [
          if (!widget.edit) ...[const _JoinSteps(), const SizedBox(height: 12), const Text('ما حرفتك؟', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800))],
          if (widget.edit) ...[
            TextField(controller: _name, decoration: InputDecoration(isDense: true, labelText: tr('الاسم'), border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)))),
            const SizedBox(height: 10),
            const Text('الحرفة', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
          ],
          const SizedBox(height: 6),
          LayoutBuilder(builder: (_, c) {
            final w = (c.maxWidth - 8 * 2) / 3;
            return Wrap(spacing: 8, runSpacing: 6, children: [
              for (final cr in crafts)
                SizedBox(
                  width: w,
                  child: GestureDetector(
                    key: Key('craft_${cr['id']}'),
                    onTap: () => setState(() => _craft = cr['id']!),
                    child: Container(
                      padding: const EdgeInsets.symmetric(vertical: 6),
                      decoration: BoxDecoration(color: _craft == cr['id'] ? Theme.of(context).colorScheme.primary.withValues(alpha: .1) : Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: _craft == cr['id'] ? Theme.of(context).colorScheme.primary : Colors.black12, width: _craft == cr['id'] ? 2.5 : 1)),
                      child: Column(children: [SvcIcon(craftEmoji[cr['id']]), Text(cr['name']!, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800))]),
                    ),
                  ),
                ),
            ]);
          }),
          if (widget.edit && _needSponsor) ...[
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(color: const Color(0xFFFFF6D6), borderRadius: BorderRadius.circular(14)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('المحل (اختياري)', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
                const SizedBox(height: 2),
                const Text('إن كنت تتبع محلاً معتمداً يتحمل مسؤولية عمله أضفه الآن، ويمكنك تخطي هذه الخطوة وإضافته لاحقاً من «ملفي». لا يمنعك غيابه من استقبال الطلبات.', style: TextStyle(fontSize: 13, color: Color(0xFF454E66))),
                const SizedBox(height: 6),
                TextField(key: const Key('sponsor_name'), controller: _sponsorName, decoration: InputDecoration(isDense: true, labelText: tr('اسم المحل'), border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)))),
                const SizedBox(height: 6),
                TextField(key: const Key('sponsor_phone'), controller: _sponsorPhone, keyboardType: TextInputType.phone, textDirection: TextDirection.ltr, decoration: InputDecoration(isDense: true, labelText: tr('جوال الكفيل'), hintText: '05xxxxxxxx', border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)))),
              ]),
            ),
          ] else if (widget.edit && session.worker?['sponsorName'] != null)
            Padding(padding: const EdgeInsets.only(top: 14), child: Text('المحل: ${session.worker!['sponsorName']}', style: const TextStyle(fontWeight: FontWeight.w700))),
          if (!widget.edit) ...[
            const SizedBox(height: 12),
            if (_editName || '${session.user?['name'] ?? ''}'.trim().isEmpty)
              TextField(key: const Key('worker_name'), controller: _name, decoration: InputDecoration(isDense: true, labelText: tr('اسمك'), border: OutlineInputBorder(borderRadius: BorderRadius.circular(12))))
            else
              PersonCard(title: _name.text, sub: session.user?['phone'] == null ? '' : '\u2066${localPhone('${session.user!['phone']}')}\u2069', action: 'تغيير', actionKey: const Key('name_change'), onAction: () => setState(() => _editName = true)),
          ],
          if (session.user?['hasPhone'] != true) ...[
            const SizedBox(height: 10),
            TextField(controller: _phone, keyboardType: TextInputType.phone, textDirection: TextDirection.ltr, decoration: InputDecoration(isDense: true, labelText: tr('جوالك (يراه العميل بعد قبولك)'), hintText: '05xxxxxxxx', border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)))),
          ],
          if (_err != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_err!, style: TextStyle(color: Theme.of(context).colorScheme.error))),
          const SizedBox(height: 10),
          FilledButton(key: const Key('profile_save'), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)), onPressed: _busy ? null : _save, child: Text(widget.edit ? 'حفظ' : 'سجّلني')),
        ]),
      );
}

/// ما بعد التسجيل مرئياً: تسجّل ← يقبلك محل ← تصلك الطلبات
class _JoinSteps extends StatelessWidget {
  const _JoinSteps();
  @override
  Widget build(BuildContext context) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        for (final (i, t) in const ['تسجّل', 'يقبلك محل', 'تصلك الطلبات'].indexed)
          Expanded(child: Column(children: [
            CircleAvatar(radius: 15, backgroundColor: i == 0 ? const Color(0xFFFFD13C) : const Color(0xFFE4E7EE), child: Text('${i + 1}', style: const TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF16213C)))),
            const SizedBox(height: 4),
            Text(t, textAlign: TextAlign.center, style: TextStyle(fontSize: 13, color: i == 0 ? const Color(0xFF16213C) : Color(0xFF454E66))),
          ])),
      ]);
}

/// مؤسسة صاحب الإقامة: أُجّلت من التسجيل، تُضاف من هنا أو تُخفى
class _EstTask extends StatefulWidget {
  const _EstTask();
  @override
  State<_EstTask> createState() => _EstTaskState();
}

class _EstTaskState extends State<_EstTask> {
  bool hidden = true;
  /// بطاقة متابعة مؤسسته بعد أن أضافها: مرحلة دعوتها وزر الرابط والفيديو والاتصال
  Map<String, dynamic>? card;
  List<String> reasons = [];

  bool _loading = false;

  void _onSession() {
    if (session.worker?['estName'] != null && card == null && !_loading) _loadCard();
  }

  @override
  void dispose() {
    session.removeListener(_onSession);
    super.dispose();
  }

  Future<void> _loadCard() async {
    _loading = true;
    try {
      final j = await Api.get('/api/worker/est');
      if (!mounted) return;
      setState(() {
        card = j['item'] == null ? null : Map<String, dynamic>.from(j['item'] as Map);
        reasons = ((j['reasons'] as List?) ?? const []).cast<String>();
      });
    } catch (_) {
    } finally {
      _loading = false;
    }
  }

  @override
  void initState() {
    super.initState();
    session.addListener(_onSession);
    if (session.worker?['estName'] != null) _loadCard();
    SharedPreferences.getInstance().then((p) { if (mounted) setState(() => hidden = p.getBool('est_later') ?? false); }).catchError((_) {});
  }

  Future<void> _later() async {
    setState(() => hidden = true);
    try { await (await SharedPreferences.getInstance()).setBool('est_later', true); } catch (_) {}
  }

  Future<void> _add() async {
    final name = TextEditingController(), phone = TextEditingController();
    final ok = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.of(ctx).viewInsets.bottom),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Text('من صاحب إقامتك؟', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
          OutlinedButton.icon(
            onPressed: () async { final c = await Native.pickContactFn(); if (c != null) { name.text = c['name'] ?? ''; phone.text = c['phone'] ?? ''; } },
            icon: const Icon(Icons.contacts_outlined),
            label: const Text('من جهات الاتصال'),
          ),
          TextField(key: const Key('est_name'), controller: name, decoration: InputDecoration(labelText: tr('اسم المؤسسة'))),
          TextField(key: const Key('est_phone'), controller: phone, keyboardType: TextInputType.phone, decoration: InputDecoration(labelText: tr('جوالها'))),
          const SizedBox(height: 12),
          FilledButton(key: const Key('est_save'), onPressed: () => Navigator.pop(ctx, true), child: const Text('حفظ')),
        ]),
      ),
    );
    if (ok != true) return;
    try {
      await Api.post('/api/worker/est', {'name': name.text.trim(), 'phone': phone.text.trim()});
      await session.refresh();
      await _loadCard();
      if (mounted) setState(() {});
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    // تظهر لمن يعرف الخادم أنه بلا مؤسسة فقط
    final w = session.worker;
    if (w != null && w['estName'] != null) {
      final c = card;
      if (c == null || c['state'] == 'linked') return const SizedBox.shrink();
      return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Padding(padding: EdgeInsets.fromLTRB(4, 6, 4, 6), child: Text('مؤسستك: تابع دعوتها', key: Key('est_card_title'), style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17))),
        PersonActionCard(key: ValueKey('${c['id']}:${c['state']}:${c['stage']}'), role: 'est', i: c, reasons: reasons, owner: false, api: PersonApi.worker(), onChanged: () async { await _loadCard(); await session.refresh(); }),
      ]);
    }
    if (hidden || w == null || !w.containsKey('estName')) return const SizedBox.shrink();
    return Card(
      key: const Key('est_task'),
      child: ListTile(
        leading: const Icon(Icons.apartment),
        title: const Text('أضف مؤسسة إقامتك'),
        subtitle: const Text('لا توقف عملك'),
        onTap: _add,
        trailing: IconButton(key: const Key('est_hide'), tooltip: tr('لاحقاً'), icon: const Icon(Icons.close), onPressed: _later),
      ),
    );
  }
}

class _Dashboard extends StatefulWidget {
  const _Dashboard();

  @override
  State<_Dashboard> createState() => _DashboardState();
}

class _DashboardState extends State<_Dashboard> {
  final _map = MapController();
  LatLng _pos = jeddah;
  List<Map<String, dynamic>> _open = [], _assigned = [], _hot = [], _hubs = [], _peers = [];
  RouteInfo? _routeInfo;
  /// المهمة الجارية التي يتجه إليها الفني الآن (تُرسم على الخريطة بطريقها)
  Map<String, dynamic>? get _activeJob {
    for (final r in _assigned) { if (['assigned', 'enroute', 'arrived'].contains(r['status']) && r['lat'] != null && r['lng'] != null) return r; }
    return null;
  }
  LatLng? get _jobPoint { final j = _activeJob; return j == null ? null : LatLng((j['lat'] as num).toDouble(), (j['lng'] as num).toDouble()); }
  Map<String, dynamic> _today = {'jobs': 0, 'earned': 0};
  Set<String> _seen = {};
  bool _firstLoad = true;
  Timer? _t, _clock, _peersT;
  StreamSubscription<RtEvent>? _rt;
  int _tick = 0;
  int _tab = 0;
  int _pushSeq = 0;
  int _tickets = 0;
  String? _msg;

  Map<String, dynamic> get w => session.worker!;
  bool get online => w['online'] == true;

  @override
  void initState() {
    super.initState();
    _boot();
    _t = Timer.periodic(const Duration(seconds: 4), (_) => _poll());
    _peersT = Timer.periodic(const Duration(seconds: 60), (_) => _loadPeers());
    _rt = Realtime.events.listen(_onRt);
    if (online) { Realtime.keepAwake(true); Native.startTracking(); }
    _clock = Timer.periodic(const Duration(seconds: 1), (_) { if (mounted && _open.isNotEmpty) setState(() {}); });
  }

  @override
  void dispose() {
    _t?.cancel();
    _peersT?.cancel();
    _clock?.cancel();
    _rt?.cancel();
    Realtime.keepAwake(false);
    super.dispose();
  }

  /// خريطة الفني تمتلئ دائماً: مراكز الحرف + الفنيون الآخرون (بموقع مموّه)، حتى بلا طلبات
  Future<void> _loadPeers() async {
    try {
      final h = await Api.get('/api/hubs?lat=${_pos.latitude}&lng=${_pos.longitude}&r=25');
      if (mounted) setState(() => _hubs = ((h['hubs'] ?? []) as List).cast<Map<String, dynamic>>());
    } catch (_) {}
    try {
      final c = await Api.get('/api/coverage?lat=${_pos.latitude}&lng=${_pos.longitude}&craft=all');
      if (mounted) setState(() => _peers = ((c['technicians'] ?? []) as List).cast<Map<String, dynamic>>().where((t) => t['id'] != w['id']).toList());
    } catch (_) {}
  }

  Future<void> _boot() async {
    final l = await currentLocation();
    if (l != null && mounted) { setState(() => _pos = l); _map.move(LatLng(l.latitude - 0.021, l.longitude), 13); }   // موقعك يظهر في الجزء المكشوف فوق اللوح لا تحته
    _loadPeers();
    await session.refresh();
    _poll();
  }

  bool _cardOpen = false;

  String? _cardId;

  /// نافذة منبثقة فوق أي شاشة أثناء فتح التطبيق: ملخص الطلب الجديد وزر تقديم العرض
  Future<void> _newRequestCard(Map<String, dynamic> r) async {
    if (_cardOpen || !mounted || ModalRoute.of(context)?.isCurrent != true) return;
    _cardOpen = true;
    _cardId = r['id']?.toString();
    final go = await showDialog<bool>(
      context: context,
      barrierDismissible: true,
      builder: (ctx) => Dialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22)),
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text('طلب جديد', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: Theme.of(ctx).colorScheme.primary)),
            const SizedBox(height: 8),
            Text('${craftName(r['craft'])} · على بعد ${r['distanceKm']} كم', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
            if (((r['services'] ?? []) as List).isNotEmpty) ...[const SizedBox(height: 10), ServiceChips(r['services'], size: 24)],
            RequestPhotos(id: r['id'].toString(), n: (r['photos'] ?? 0) as int, video: r['video'] == true),
            if ((r['quote'] ?? 0) > 0) ...[const SizedBox(height: 10), Text('سعر قائمتك: ${money(r['quote'])} ريال', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: Color(0xFF1E8E3E)))],
            const SizedBox(height: 16),
            Row(mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: [
              ActionIcon(key: const Key('card_later'), icon: Icons.schedule, label: 'لاحقاً', tone: ActionTone.quiet, big: true, onTap: () => Navigator.pop(ctx, false)),
              ActionIcon(key: const Key('card_offer'), icon: Icons.local_offer_outlined, label: 'عرضي', big: true, onTap: () => Navigator.pop(ctx, true)),
            ]),
          ]),
        ),
      ),
    );
    _cardOpen = false;
    if (go == true && mounted) _offer(r);
  }

  void _onRt(RtEvent e) {
    if (!mounted) return;
    if (e.type == 'newRequest' || e.type == 'requestClosed') _pushSeq++;
    if (e.type == 'newRequest') {
      final id = e.data['id'] as String;
      if (_open.any((r) => r['id'] == id)) return;
      _seen.add(id);
      Realtime.alert();
      setState(() { _open = [Map<String, dynamic>.from(e.data), ..._open]..sort((a, b) => ((a['distanceKm'] ?? 0) as num).compareTo((b['distanceKm'] ?? 0) as num)); _tab = 0; });
      Native.notify('طلب جديد: ${craftName(e.data['craft'])}', 'على بعد ${e.data['distanceKm']} كم');
      _newRequestCard(Map<String, dynamic>.from(e.data));
    } else if (e.type == 'requestClosed') {
      if (_cardOpen && _cardId == e.data['id']?.toString()) Navigator.of(context).pop(false);   // الطلب أُغلق: تُغلق نافذته
      setState(() => _open = _open.where((r) => r['id'] != e.data['id']).toList());
    } else if (e.type == 'chat' && e.data['msg']['from'] == 'customer' && ModalRoute.of(context)?.isCurrent == true) {
      Realtime.alert();
      Native.notify('رسالة من العميل', '${e.data['msg']['text']}');
      showMsgToast(context, 'العميل: ${e.data['msg']['text']}', () => openCase(context, '${e.data['requestId']}'));
    } else if (e.type == 'open') {
      setState(() => _tab = e.data['type'] == 'newRequest' ? 0 : 1);
    } else if (e.type == 'assigned') {
      if (_cardOpen && _cardId == e.data['id']?.toString()) Navigator.of(context).pop(false);   // قُبل عرضك: تُغلق نافذة الطلب فوراً
      setState(() => _tab = 1);                                    // يُعرض فوراً تبويب «مهامي»
      Realtime.alert();
      Native.notify('تم اختيارك!', 'العميل قبل عرضك');
      _poll();
    }
  }

  Future<void> _poll() async {
    _tick++;
    final seq = _pushSeq;
    try {
      final onJob = _assigned.any((r) => ['assigned', 'enroute'].contains(r['status']));
      if (online && (onJob || _tick % 3 == 0)) {
        final l = await currentLocation();
        if (l != null) { _pos = l; await Api.post('/api/worker/online', {'lat': l.latitude, 'lng': l.longitude}); }
      }
      final j = await Api.get('/api/worker/requests');
      if (_tick % 6 == 0) await session.refresh();
      final open = (j['open'] as List).cast<Map<String, dynamic>>();
      final fresh = open.where((r) => !_seen.contains(r['id'])).toList();
      if (fresh.isNotEmpty && !_firstLoad) {
        SystemSound.play(SystemSoundType.alert);
        HapticFeedback.heavyImpact();
        Realtime.alert();
      }
      _seen = open.map((r) => r['id'] as String).toSet();
      final wasFirst = _firstLoad;
      _firstLoad = false;
      if (mounted) {
        setState(() {
          if (seq == _pushSeq) _open = open;   // دفعٌ وصل أثناء الطلب أحدث من ردّه
          _assigned = (j['assigned'] as List).cast();
          // فتح التطبيق وفي يد الفني مهمة جارية: تظهر مباشرة في «مهامي» بدل أن تختبئ خلف «الجديد» الفارغ
          if (wasFirst && _assigned.isNotEmpty && open.isEmpty) _tab = 1;
          _hot = (j['hot'] as List).cast();
          _today = Map<String, dynamic>.from(j['today'] ?? _today);
        });
      }
    } on ApiError catch (_) {}
  }

  /// الاتصال متوقف على توثيق الإدارة: نقولها بنافذة صريحة بدل زر لا يستجيب
  void _needApproval() => showGuideDialog(Navigator.of(context, rootNavigator: true).context,
      title: w['suspended'] == true ? 'حسابك موقوف مؤقتاً' : 'حسابك بانتظار موافقة الإدارة', icon: w['suspended'] == true ? Icons.pause_circle_outline : Icons.hourglass_top_outlined,
      message: w['suspended'] == true ? 'أوقفت الإدارة حسابك مؤقتاً فلا يصلك طلب. للمراجعة تواصل مع مشرفك أو مع الدعم، وسيعود حسابك بمجرد رفع الإيقاف.' : 'لا تظهر للعملاء ولا يصلك طلب قبل أن تعتمد الإدارة بياناتك. نراجعها عادةً خلال يوم. وإن رشّحك محل فسيصلك الطلب عبره مباشرة.');

  Future<void> _toggle(bool v) async {
    // سياق الملاح الجذري صالح حتى لو أُعيد بناء الشاشة أثناء الانتظار، فلا تضيع رسالة الخطأ
    final root = Navigator.of(context, rootNavigator: true).context;
    final editProfile = () => Navigator.of(root).push(MaterialPageRoute(builder: (_) => const _Profile(edit: true)));
    final closeBusy = showBusyDialog(root, v ? 'جارٍ تحديد موقعك وتفعيل الاتصال…\nلحظات من فضلك' : 'جارٍ إيقاف الاتصال…');
    try {
      // لا ننتظر GPS عالي الدقة طويلاً: إن عُرف آخر موقع للفني نكتفي به بعد 3 ثوانٍ
      final sLat = (session.worker?['lat'] as num?)?.toDouble(), sLng = (session.worker?['lng'] as num?)?.toDouble();
      final stored = sLat != null && sLng != null ? LatLng(sLat, sLng) : null;
      final l = stored != null ? await currentLocation().timeout(const Duration(seconds: 3), onTimeout: () => stored) : await currentLocation();
      if (v && l == null) {
        closeBusy();
        await showGuideDialog(root, title: 'فعّل الموقع', icon: Icons.location_off_outlined,
            message: 'فعّل الموقع لتظهر للعملاء القريبين', actionLabel: 'فتح إعدادات الموقع', onAction: () => Geolocator.openLocationSettings());
        return;
      }
      await Api.post('/api/worker/online', {'online': v, if (l != null) 'lat': l.latitude, if (l != null) 'lng': l.longitude});
      Realtime.keepAwake(v);
      v ? Native.startTracking() : Native.stopTracking();   // الإشعار والتتبع فوراً دون انتظار تحديث الجلسة
      await session.refresh();
      closeBusy();
    } on ApiError catch (e) {
      closeBusy();
      final g = guideForApiError(e);
      await showGuideDialog(root, title: g.title, icon: g.icon, message: e.message, actionLabel: g.action, onAction: g.action == null ? null : editProfile);
    } catch (_) {
      closeBusy();
      rethrow;
    }
  }

  Future<void> _offer(Map<String, dynamic> r) async {
    final body = await showOfferSheet(context, r);
    if (body == null) return;
    if (body['addCar'] == true) { workerTab.value = 3; return; }
    try {
      await Api.post('/api/worker/requests/${r['id']}/offer', body);
      _poll();
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  Future<void> _advance(Map<String, dynamic> r) async {
    final st = r['status'] as String;
    Map<String, dynamic> j;
    try {
      if (st == 'inspecting') {
        // بعد المعاينة: الفني يسجّل الفاتورة ويرسلها للعميل ليوافق عليها (الفارغة = كشف مجاني بلا عمل)
        final bill = await showBillSheet(context, craft: r['craft'].toString(), prices: (session.worker?['prices'] ?? {}) as Map, preselected: (r['services'] ?? []) as List, mine: (session.worker?['myServices'] ?? []) as List, order: (session.worker?['serviceOrder'] ?? []) as List);
        if (bill == null) return;
        j = await Api.post('/api/worker/requests/${r['id']}/bill', {'bill': bill});
        // كشف بلا عمل ينتهي فوراً: تقريره بعده
        if (j['status'] == 'done' && j['report'] == null && mounted) await askClosingReport(context, '${r['id']}', finishing: false);
      } else if (st == 'awaiting_payment') {
        // الزر نفسه صريح («استلمت المبلغ كاشاً»): لا تأكيد ثانٍ يكرره (قرار 2026-12-12 لتقليل الخطوات)
        j = await Api.post('/api/worker/requests/${r['id']}/status', {'status': 'done', 'cashReceived': true});
      } else {
        const next = {'assigned': 'enroute', 'enroute': 'arrived', 'arrived': 'inspecting', 'working': 'awaiting_payment'};
        if (next[st] == null) return;
        // لا «أنجزت» بلا تقرير
        if (st == 'working' && r['report'] == null && !await askClosingReport(context, '${r['id']}')) return;
        // «وصلت» تُقبل فقط قرب العميل: نرسل موقعك الحالي ليتحقق الخادم
        final loc = next[st] == 'arrived' ? await currentLocation() : null;
        j = await Api.post('/api/worker/requests/${r['id']}/status', {'status': next[st], if (loc != null) 'lat': loc.latitude, if (loc != null) 'lng': loc.longitude});
      }
      // نحدّث البطاقة من ردّ الخادم فوراً (لا ننتظر الاستطلاع) كي لا يرسل ضغطٌ ثانٍ سريع الحالة القديمة
      if (mounted && j['id'] != null) setState(() => _assigned = [for (final x in _assigned) x['id'] == j['id'] ? {...x, ...j} : x]);
      _poll();
    } on ApiError catch (e) {
      _poll();                                                  // حالة قديمة؟ نعيد المزامنة
      if (e.message.contains('رمز الوصول') || e.message.contains('الرمز غير صحيح')) {
        await _enterCode(r, e.message);
      } else if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
      }
    }
  }

  static const _cats = {'unpaid': 'العميل لم يدفع', 'unsafe': 'الموقع غير آمن', 'no_show': 'العميل غير موجود', 'abuse': 'إساءة أو تهديد', 'other': 'أخرى'};

  /// بلاغ الفني: يصل الإدارة مباشرة ويراه مشرفك للعلم
  Future<void> _report(Map<String, dynamic> r) async {
    final c = TextEditingController();
    String cat = 'unpaid';
    final ok = await showDialog<bool>(
      context: context,
      builder: (_) => StatefulBuilder(
        builder: (ctx, set) => AlertDialog(
          title: const Text('بلاغ للإدارة'),
          content: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              Wrap(spacing: 6, children: [for (final e in _cats.entries) ChoiceChip(key: Key('wcat_${e.key}'), label: Text(e.value), selected: cat == e.key, onSelected: (_) => set(() => cat = e.key))]),
              const SizedBox(height: 8),
              TextField(key: const Key('wreport_text'), controller: c, maxLines: 3, decoration: InputDecoration(hintText: tr('اشرح باختصار'))),
            ]),
          ),
          actions: dlgActions(ctx, yesKey: const Key('wreport_send'), yes: 'أرسل', yesIcon: Icons.send),
        ),
      ),
    );
    if (ok != true) return;
    try {
      await Api.post('/api/worker/requests/${r['id']}/report', {'category': cat, 'text': c.text.trim()});
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('وصل بلاغك للإدارة')));
    } on ApiError catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  /// بديل الموقع: العميل يرى رمزاً من 4 أرقام في تطبيقه ويعطيه للفني عند الباب
  Future<void> _enterCode(Map<String, dynamic> r, String reason) async {
    final c = TextEditingController();
    final go = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('أدخل رمز الوصول'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          Text(reason, style: const TextStyle(fontSize: 13)),
          TextField(key: const Key('arrival_code_input'), controller: c, keyboardType: TextInputType.number, maxLength: 4, textAlign: TextAlign.center, style: const TextStyle(fontSize: 26, letterSpacing: 6), decoration: const InputDecoration(hintText: '0000')),
        ]),
        actions: dlgActions(ctx, yesKey: const Key('arrival_code_send'), yes: 'وصلت'),
      ),
    );
    if (go != true || c.text.trim().isEmpty) return;
    try {
      final j = await Api.post('/api/worker/requests/${r['id']}/status', {'status': 'arrived', 'code': c.text.trim()});
      if (mounted && j['id'] != null) setState(() => _assigned = [for (final x in _assigned) x['id'] == j['id'] ? {...x, ...j} : x]);
      _poll();
    } on ApiError catch (e) {
      if (!mounted) return;
      if (e.message.contains('الرمز غير صحيح')) {
        await _enterCode(r, e.message);
      } else {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
      }
    }
  }

  Widget _requestCard(Map<String, dynamic> r, bool top, ColorScheme cs) {
    final left = (((r['expiresAt'] as num) - DateTime.now().millisecondsSinceEpoch) / 1000).round();
    final total = ((r['expiresAt'] as num) - (r['createdAt'] as num)) / 1000;
    final frac = total <= 0 ? 0.0 : (left / total).clamp(0.0, 1.0);
    final mm = (left ~/ 60).clamp(0, 999), ss = (left % 60).clamp(0, 59);
    return Card(
      shape: top ? RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: BorderSide(color: cs.primary, width: 2)) : null,
      margin: const EdgeInsets.symmetric(vertical: 3),
      child: Padding(
        padding: const EdgeInsets.all(10),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Text(craftName(r['craft']), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
            if (top) Container(margin: const EdgeInsetsDirectional.only(start: 8), padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2), decoration: BoxDecoration(color: cs.secondary, borderRadius: BorderRadius.circular(99)), child: Text('الأقرب', style: TextStyle(color: cs.onSecondary, fontSize: 12, fontWeight: FontWeight.w800))),
            const Spacer(),
            Icon(Icons.near_me, size: 16, color: cs.primary),
            Text(' ${r['distanceKm']} كم', style: const TextStyle(fontWeight: FontWeight.w700)),
          ]),
          if (((r['services'] ?? []) as List).isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Row(children: [Expanded(child: ServiceChips(r['services'], size: 26)), if ((r['quote'] ?? 0) > 0) Text('${money(r['quote'])} ريال', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900, color: Color(0xFF1E8E3E)))]))
          else if ((r['desc'] ?? '').toString().isNotEmpty) Padding(padding: const EdgeInsets.only(top: 4), child: Text(r['desc'], maxLines: 2, overflow: TextOverflow.ellipsis)),
          RequestPhotos(id: r['id'].toString(), n: (r['photos'] ?? 0) as int, video: r['video'] == true),
          const SizedBox(height: 8),
          ClipRRect(borderRadius: BorderRadius.circular(4), child: LinearProgressIndicator(value: frac, minHeight: 5, color: frac < .2 ? Colors.red : cs.primary)),
          const SizedBox(height: 8),
          Row(children: [
            Text(left > 0 ? 'ينتهي خلال $mm:${ss.toString().padLeft(2, '0')}' : 'انتهى الوقت', style: const TextStyle(fontSize: 13)),
            if ((r['offers'] ?? 0) > 0) Text(' · ${r['offers']} عروض', style: const TextStyle(fontSize: 13)),
            const Spacer(),
            ActionIcon(key: Key('offer_${r['id']}'), icon: r['myOffer'] != null ? Icons.edit_outlined : Icons.local_offer_outlined, label: r['myOffer'] != null ? 'عدّل عرضي' : 'عرضي', onTap: left > 0 ? () => _offer(r) : null),
          ]),
        ]),
      ),
    );
  }


  /// عمل جارٍ أو طلب جديد: الشاشة للمهمة وحدها (الإعداد والإحصاء والعمولة تنتظر في «ملفي» و«الأرباح»)
  bool get _busy => _open.isNotEmpty || _assigned.any((x) => x['status'] != 'done');

  /// بطاقة واحدة: ما يفعله الفني الآن
  Widget? _next() {
    final job = _assigned.where((x) => x['status'] != 'done' && x['status'] != 'quoted').firstOrNull;
    final due = (w['commissionDue'] ?? 0) as num;
    final unpaid = due > 0 && ((w['paymentPending'] ?? 0) as num) < due;
    final (String, String, IconData, VoidCallback)? t = job != null
        ? ('التالي لك: عملك الجاري', 'افتح «مهامي» وأكمله', Icons.build, () => setState(() => _tab = 1))
        : _open.isNotEmpty
            ? ('التالي لك: طلب قريب', 'قدّم عرضك قبل أن ينتهي', Icons.local_offer, () => setState(() => _tab = 0))
            : unpaid
                ? ('التالي لك: سدّد العمولة', 'حوّلها ثم ارفع الإيصال', Icons.account_balance_wallet, () => Navigator.of(context).push(workerEarningsRoute()))
                : null;
    return t == null ? null : Padding(padding: const EdgeInsets.only(bottom: 8), child: TaskCard(key: const Key('next_task'), icon: t.$3, title: t.$1, sub: t.$2, onTap: t.$4));
  }

  Widget _mini(String label, Widget btn) => Column(mainAxisSize: MainAxisSize.min, children: [btn, Text(label, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700))]);

  static const _stageText = {'assigned': 'مقبول', 'enroute': 'في الطريق', 'arrived': 'وصلت', 'inspecting': 'تعاين', 'quoted': 'فاتورة بانتظار العميل', 'working': 'تعمل', 'awaiting_payment': 'بانتظار الدفع كاشاً', 'done': 'بانتظار تقييم العميل'};
  static const _label = {'assigned': 'أنا في الطريق', 'enroute': 'وصلت', 'arrived': 'بدأت الكشف', 'inspecting': 'أرسل الفاتورة للعميل', 'working': 'أنجزت العمل', 'awaiting_payment': 'استلمت المبلغ كاشاً'};

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return Scaffold(
      body: Stack(children: [
        DMap(controller: _map, center: _pos, zoom: 13, layers: [
          CircleLayer(circles: [
            for (final h in _hot) CircleMarker(point: LatLng((h['lat'] as num).toDouble(), (h['lng'] as num).toDouble()), radius: 28 + 10.0 * ((h['n'] as int).clamp(1, 5)), color: const Color(0x44FFD13C), borderColor: const Color(0xAAFFD13C), borderStrokeWidth: 2),
          ]),
          HubLayer(hubs: _hubs),
          if (_jobPoint != null) RouteLayer(from: _pos, to: _jobPoint!, controller: _map, fitPadding: EdgeInsets.fromLTRB(80, 200, 80, MediaQuery.of(context).size.height * .5), onInfo: (i) { if (mounted) setState(() => _routeInfo = i); }),
          MarkerLayer(markers: [
            if (_jobPoint != null) pin(_jobPoint!, Icons.home, const Color(0xFF233D7B), label: 'العميل', size: 44),
            for (final t in _peers) pin(LatLng((t['lat'] as num).toDouble(), (t['lng'] as num).toDouble()), Icons.build, stateColor(t['state'], Theme.of(context).colorScheme), image: craftImage(t['craft']), size: 38),
            dot(_pos, Theme.of(context).colorScheme.primary),
            for (final r in _open) pin(LatLng((r['lat'] as num).toDouble(), (r['lng'] as num).toDouble()), Icons.build_circle, const Color(0xFFFF7043), image: craftImage(r['craft']), size: 42),
          ]),
        ]),
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 0),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Material(
            elevation: 4, borderRadius: BorderRadius.circular(16), color: Colors.white,
            child: Padding(
              padding: const EdgeInsetsDirectional.only(start: 4, end: 0, top: 4, bottom: 4),
              child: Row(children: [
                workerProfileButton(context),
                Expanded(
                  child: InkWell(
                    borderRadius: BorderRadius.circular(12),
                    child: Row(children: [
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(w['suspended'] == true ? 'حسابك موقوف مؤقتاً من الإدارة' : w['verified'] == true ? (online ? 'أنت متصل: تصلك الطلبات القريبة' : '') : 'قيد التوثيق', key: const Key('worker_status_line'), style: TextStyle(fontSize: 13, fontWeight: w['suspended'] == true ? FontWeight.w800 : null, color: w['suspended'] == true ? const Color(0xFFD64545) : w['verified'] == true && online ? cs.primary : Color(0xFF454E66))),
                  ]),
                ),
                    ]),
                  ),
                ),
                Container(
                  decoration: BoxDecoration(color: cs.primary, borderRadius: BorderRadius.circular(99)),
                  padding: const EdgeInsets.all(3),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    for (final on in [true, false])
                      GestureDetector(
                        behavior: HitTestBehavior.opaque,
                        onTap: online != on ? (w['verified'] == true ? () => _toggle(on) : _needApproval) : null,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                          decoration: BoxDecoration(color: online == on ? cs.secondary : Colors.transparent, borderRadius: BorderRadius.circular(99)),
                          child: Text(on ? 'متصل' : 'غير متصل', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: online == on ? cs.onSecondary : Colors.white70)),
                        ),
                      ),
                  ]),
                ),
                const AppMenuButton(),
              ]),
            ),
          ),
              // «السكرتير» للفني: سطر واحد بأهم خطوة (طلب جارٍ، قبول المحل، الاستقبال، الهوية، العمولة) وزر حلّها
              Padding(padding: const EdgeInsets.only(top: 8), child: TaskFlow(key: const Key('worker_secretary'), compact: true, hide: ['wr:', if (_busy) ...['wid:', 'winv:', 'card:', 'wshop:']], path: '/api/worker/tasks', onGo: (go) {
                if (go == 'online') { _toggle(true); } else if (go == 'identity') { pickAndUpload(context, '/api/worker/identity', width: 1400, after: session.refresh); } else if (go == 'collect') { Navigator.of(context).push(workerEarningsRoute()); }
              })),
            ]),
          ),
        ),
        if (_jobPoint != null) Positioned(top: 0, left: 0, right: 0, child: SafeArea(child: Padding(padding: const EdgeInsets.only(top: 74), child: Center(child: EtaChip(min: _routeInfo?.min, km: _routeInfo?.km, label: 'إلى العميل'))))),
        Builder(builder: (_) {
          final onJobTab = _assigned.isNotEmpty && _tab == 1;
          final init = onJobTab ? .4 : .5;
          // ورقة قابلة للسحب: المهمة الجارية وزرّها أولاً، والأرباح والمستحقات بعدها، والخريطة تبقى ظاهرة فوقها
          final head = <Widget>[
              if (w['verified'] != true)
                Card(color: cs.tertiary.withValues(alpha: .1), child: const Padding(padding: EdgeInsets.all(12), child: Text('نراجع بياناتك قبل ظهورك للعملاء. وإن كنت مرشَّحاً من محل فسيصلك الطلب عبره مباشرة.', style: TextStyle(height: 1.6)))),
              // شكوى، ثم عمل جارٍ، ثم دفع، ثم طلب جديد
              if (_tickets == 0) ?_next(),
              if (!_busy) Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(color: cs.primary.withValues(alpha: .1), borderRadius: BorderRadius.circular(14)),
                child: Row(children: [
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    const Text('اليوم', style: TextStyle(fontSize: 12)),
                    Text('${_today['earned']} ريال', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: cs.primary)),
                  ])),
                  Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                    Text('${_today['jobs']} ${(_today['jobs'] as num) == 1 ? 'عمل' : 'أعمال'}', style: const TextStyle(fontWeight: FontWeight.w700)),
                    Text((w['ratingCount'] ?? 0) > 0 ? '${(w['rating'] as num).toStringAsFixed(1)} ★' : 'بلا تقييم بعد', style: const TextStyle(fontSize: 13)),
                  ]),
                ]),
              ),
              if (!_busy) const _ShopNotice(),
              if (!_busy) const _EstTask(),
              if (w['needsSponsor'] == true)
                Card(color: const Color(0xFFFFE6C7), child: ListTile(key: const Key('sponsor_banner'), leading: const Icon(Icons.warning_amber_rounded), title: const Text('أكمل بيانات المحل لتصلك الطلبات'), trailing: const Icon(Icons.chevron_left), onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const _Profile(edit: true))))),
              if (!_busy && (w['commissionDue'] ?? 0) > 0)
                GestureDetector(
                  onTap: () => Navigator.of(context).push(workerEarningsRoute()),
                  child: Container(
                  key: const Key('commission_due'),
                  margin: const EdgeInsets.only(top: 8),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(color: const Color(0xFFFFE6C7), borderRadius: BorderRadius.circular(14), border: Border.all(color: const Color(0xFFB23C00), width: 1.5)),
                  child: Row(children: [
                    const Icon(Icons.account_balance_wallet_outlined, color: Color(0xFFB23C00)),
                    const SizedBox(width: 10),
                    Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('مستحق عليك: ${money(w['commissionDue'])} ريال', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: Color(0xFF7A2A00))),
                      if (((w['paymentPending'] ?? 0) as num) > 0) Text('إيصالك (${money(w['paymentPending'])} ريال) بانتظار تأكيد الإدارة', key: const Key('due_waiting'), style: const TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF12805C))),
                    ])),
                    const SizedBox(width: 8),
                    FilledButton(key: const Key('due_pay'), style: FilledButton.styleFrom(minimumSize: const Size(84, 44)), onPressed: () => Navigator.of(context).push(workerEarningsRoute()), child: const Text('سدّدت')),
                  ]),
                )),
];
          final tabs = <Widget>[
              const SizedBox(height: 8),
              Row(children: [
                for (final t in [(0, 'الجديد', _open.length), (1, 'مهامي', _assigned.where((x) => x['status'] != 'done').length)])
                  Expanded(
                    child: GestureDetector(
                      onTap: () => setState(() => _tab = t.$1),
                      child: Container(
                        padding: const EdgeInsets.symmetric(vertical: 6),
                        decoration: BoxDecoration(border: Border(bottom: BorderSide(color: _tab == t.$1 ? cs.primary : Colors.black12, width: _tab == t.$1 ? 3 : 1))),
                        child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                          Text(t.$2, style: TextStyle(fontSize: 14, fontWeight: _tab == t.$1 ? FontWeight.w800 : FontWeight.w500, color: _tab == t.$1 ? cs.primary : Color(0xFF454E66))),
                          if (t.$3 > 0) Container(margin: const EdgeInsetsDirectional.only(start: 6), padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1), decoration: BoxDecoration(color: t.$1 == 0 ? const Color(0xFFFF7043) : cs.secondary, borderRadius: BorderRadius.circular(99)), child: Text('${t.$3}', style: TextStyle(color: t.$1 == 0 ? Colors.white : cs.onSecondary, fontSize: 13, fontWeight: FontWeight.w800))),
                        ]),
                      ),
                    ),
                  ),
              ]),
];
          final cards = <Widget>[              const SizedBox(height: 8),
              if (_tab == 1) ...[
                if (_assigned.isEmpty) const Padding(padding: EdgeInsets.symmetric(vertical: 12), child: Text('لا مهام حالياً. تظهر هنا الطلبات التي يقبل العميل عرضك فيها.', style: TextStyle(color: Color(0xFF454E66)))),
                for (final r in [..._assigned.where((x) => x['status'] != 'done'), ..._assigned.where((x) => x['status'] == 'done')])   // الجارية أولاً، والمنتهية بانتظار التقييم أسفلها
                  if (r['status'] == 'done')
                    // المنتهي لا يحتاج من الفني شيئاً: سطر خافت بلا أزرار ولا يُحسب في العدّاد
                    Padding(padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 4), child: Row(children: [const Icon(Icons.hourglass_empty, size: 16, color: Color(0xFF454E66)), const SizedBox(width: 6), Expanded(child: Text('${craftName(r['craft'])} · بانتظار تقييم العميل', style: const TextStyle(color: Color(0xFF454E66)))), OutlinedButton(key: Key('case_${r['id']}'), style: OutlinedButton.styleFrom(minimumSize: const Size(72, 40)), onPressed: () => openCase(context, '${r['id']}'), child: const Text('الملف'))]))
                  else Card(
                    margin: const EdgeInsets.symmetric(vertical: 3),
                    child: Padding(
                      padding: const EdgeInsets.all(10),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text('${craftName(r['craft'])} · ${_stageText[r['status']] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w800)),
                        if (r['status'] == 'inspecting' && r['billNote'] != null) Container(margin: const EdgeInsets.only(top: 6), padding: const EdgeInsets.all(8), decoration: BoxDecoration(color: const Color(0xFFFFE6C7), borderRadius: BorderRadius.circular(10)), child: Text('رفض العميل الفاتورة: ${r['billNote']}')),
                        if (['quoted', 'working', 'awaiting_payment'].contains(r['status']) && r['bill'] != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text('الفاتورة: ${money(r['bill']['total'])} ريال', style: const TextStyle(fontWeight: FontWeight.w900, color: Color(0xFF1E8E3E), fontSize: 18))),
                        if (((r['services'] ?? []) as List).isNotEmpty) ServiceChips(r['services'], size: 26) else if ((r['desc'] ?? '').toString().isNotEmpty) Text(r['desc']),
                        RequestPhotos(id: r['id'].toString(), n: (r['photos'] ?? 0) as int, video: r['video'] == true),
                        // الفني الجديد يقرأ ما جرى قبل أن يصل
                        if (((r['visits'] ?? 1) as num) > 1 || r['warrantyJob'] == true) OutlinedButton.icon(key: Key('case_${r['id']}'), onPressed: () => openCase(context, '${r['id']}'), icon: const Icon(Icons.folder_open_outlined), label: Text('اقرأ ملف المشكلة (${r['visits'] ?? 1} زيارات)')),
                        const SizedBox(height: 8),
                        // الزر الرئيسي بعرض البطاقة كاملاً حتى لا ينكسر نصه، وأزرار الاتصال والمحادثة والطريق والبلاغ في صف تحته
                        if (r['status'] == 'quoted') const Padding(padding: EdgeInsets.symmetric(vertical: 10), child: Text('بانتظار موافقة العميل على الفاتورة…', style: TextStyle(fontWeight: FontWeight.w700)))
                        else if (r['status'] != 'done') SizedBox(width: double.infinity, child: FilledButton(key: Key('advance_${r['id']}'), onPressed: () => _advance(r), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)), child: Text(_label[r['status']] ?? '', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)))),
                        const SizedBox(height: 6),
                        Row(mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: [
                          _mini('اتصال', IconButton.filledTonal(iconSize: 24, constraints: const BoxConstraints(minWidth: 48, minHeight: 48), onPressed: () => safeOpen(context, 'tel:+${r['customerPhone']}', error: 'تعذّر فتح الاتصال'), icon: const Icon(Icons.call))),
                          _mini('محادثة', IconButton.filledTonal(iconSize: 24, constraints: const BoxConstraints(minWidth: 48, minHeight: 48), tooltip: tr('محادثة'), onPressed: () => openCase(context, '${r['id']}'), icon: const Icon(Icons.chat_bubble_outline))),
                          _mini('الطريق', IconButton.filledTonal(
                            iconSize: 24, constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
                            onPressed: () => safeOpen(context, 'https://www.google.com/maps/search/?api=1&query=${r['lat']},${r['lng']}', error: 'تعذّر فتح الخرائط'),
                            icon: const Icon(Icons.navigation_outlined),
                          )),
                          _mini('بلاغ', IconButton.filledTonal(iconSize: 24, constraints: const BoxConstraints(minWidth: 48, minHeight: 48), key: Key('report_${r['id']}'), tooltip: tr('بلاغ للإدارة'), onPressed: () => _report(r), icon: const Icon(Icons.flag_outlined))),
                        ]),
                      ]),
                    ),
                  ),
              ] else ...[
                if (_open.isEmpty) Padding(
                  padding: const EdgeInsets.symmetric(vertical: 18),
                  child: Column(children: [
                    Icon(online ? Icons.notifications_active_outlined : Icons.power_settings_new, size: 40, color: Colors.black38),
                    const SizedBox(height: 8),
                    Text(w['suspended'] == true ? 'حسابك موقوف مؤقتاً' : online ? 'لا طلبات قريبة الآن' : 'أنت غير متصل', key: const Key('worker_empty'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                    const SizedBox(height: 4),
                    Text(w['suspended'] == true ? 'أوقفت الإدارة حسابك مؤقتاً فلا يصلك طلب. تواصل مع مشرفك أو الدعم لإعادته.' : online ? 'سنُنبّهك بصوت فور وصول طلب.' : 'فعّل الاتصال لترى الطلبات القريبة وتصلك التنبيهات.', textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFF454E66))),
                    const SizedBox(height: 12),
                    if (w['suspended'] == true) const SizedBox.shrink()
                    else if (!online && w['verified'] == true) FilledButton(key: const Key('empty_go_online'), onPressed: () => _toggle(true), child: const Text('اتصل الآن'))
                    else OutlinedButton(key: const Key('empty_profile'), onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const _Profile(edit: true))), child: const Text('وسّع نطاق عملك')),
                  ]),
                ),
                for (var i = 0; i < _open.length; i++) _requestCard(_open[i], i == 0, cs),
              ],
        ];
          return DraggableScrollableSheet(
            key: ValueKey('wsheet_$onJobTab'),
            initialChildSize: init, minChildSize: .16, maxChildSize: .92, snap: true, snapSizes: [.22, init, .9],
            builder: (ctx, sc) => Material(
              key: const Key('worker_sheet'),
              elevation: 14,
              borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
              child: ListView(controller: sc, padding: const EdgeInsets.fromLTRB(14, 8, 14, 16), children: [
                Center(child: Container(width: 40, height: 4, decoration: BoxDecoration(color: Colors.black26, borderRadius: BorderRadius.circular(2)))),
                const SizedBox(height: 8),
                if (_msg != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_msg!, style: TextStyle(color: cs.error))),
                WorkerTickets(key: const Key('wtickets'), onCount: (n) { if (mounted && n != _tickets) setState(() => _tickets = n); }),
                ...(onJobTab ? [...tabs, ...cards, ...head] : [...head, ...tabs, ...cards]),
              ]),
            ),
          );
        }),
      ]),
    );
  }
}

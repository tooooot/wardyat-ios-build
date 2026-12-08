import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../main.dart' show session;
import '../api.dart';

const _green = Color(0xFF1E8E3E);

/// قائمة خدمات كل حرفة (الأيقونة والاسم القصير والسعر المبدئي) من الخادم، تُحمَّل مرة وتُحفظ.
class Catalog {
  static Map<String, List<Map<String, dynamic>>>? _c;
  static void inject(Map<String, List<Map<String, dynamic>>>? c) => _c = c;

  static Future<List<Map<String, dynamic>>> of(String craft) async {
    if (_c == null) {
      final j = await Api.get('/api/catalog');
      _c = (j['catalog'] as Map).map((k, v) => MapEntry(k as String, (v as List).cast<Map<String, dynamic>>()));
    }
    return _c![craft] ?? const [];
  }
}

const craftEmoji = {'ac': '❄️', 'plumbing': '🚿', 'electric': '⚡', 'paint': '🎨', 'carpentry': '🪚', 'other': '🛠️'};

const _svcIcons = {'🔍': Icons.search, '🧼': Icons.cleaning_services_outlined, '❄️': Icons.ac_unit, '🔧': Icons.build_outlined, '📦': Icons.inventory_2_outlined, '⚙️': Icons.settings_outlined, '🔌': Icons.power_outlined, '💧': Icons.water_drop_outlined, '🚽': Icons.plumbing, '🚿': Icons.shower_outlined, '♨️': Icons.hot_tub_outlined, '⛽': Icons.water_outlined, '🚾': Icons.wc_outlined, '🔩': Icons.hardware_outlined, '💡': Icons.lightbulb_outline, '⚡': Icons.bolt, '🌀': Icons.mode_fan_off_outlined, '🧵': Icons.cable_outlined, '🗄️': Icons.dashboard_outlined, '🔥': Icons.local_fire_department_outlined, '🏠': Icons.house_outlined, '⬆️': Icons.roofing_outlined, '🚪': Icons.door_front_door_outlined, '🧱': Icons.view_quilt_outlined, '🪣': Icons.format_color_fill_outlined, '🖼️': Icons.wallpaper_outlined, '🏢': Icons.apartment_outlined, '🩹': Icons.healing_outlined, '🔐': Icons.lock_outline, '🍳': Icons.kitchen_outlined, '🧥': Icons.checkroom_outlined, '🛏️': Icons.bed_outlined, '🪚': Icons.carpenter_outlined, '🛠️': Icons.handyman_outlined, '🧹': Icons.cleaning_services_outlined, '🪟': Icons.window_outlined, '➕': Icons.add_circle_outline, '🎨': Icons.palette_outlined};

/// أيقونة خدمة أو حرفة بخط التطبيق نفسه؛ ما لا نعرفه (خدمة خاصة) يبقى برمزه
class SvcIcon extends StatelessWidget {
  const SvcIcon(this.emoji, {super.key, this.size = 26});
  final Object? emoji;
  final double size;
  @override
  Widget build(BuildContext context) {
    final i = _svcIcons['${emoji ?? '🛠️'}'];
    return i == null ? Text('$emoji', style: TextStyle(fontSize: size)) : Icon(i, size: size * 1.1, color: const Color(0xFF233D7B));
  }
}

String money(num v) => v == v.roundToDouble() ? '${v.round()}' : v.toStringAsFixed(1);

/// بلاطة خدمة: أيقونة كبيرة، اسم قصير، سعر عريض ملوّن.
class ServiceTile extends StatelessWidget {
  final Map<String, dynamic> s;
  final num? price;
  final bool on;
  final VoidCallback? onTap;
  final Widget? trailing;
  const ServiceTile({super.key, required this.s, this.price, this.on = false, this.onTap, this.trailing});

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 120),
        padding: const EdgeInsets.symmetric(vertical: 5, horizontal: 3),
        decoration: BoxDecoration(
          color: on ? cs.primary.withValues(alpha: .10) : Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: on ? cs.primary : Colors.black12, width: on ? 2.5 : 1),
        ),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          SvcIcon(s['icon']),
          Text(s['name'].toString(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
          Text(money(price ?? s['price'] as num), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900, color: _green)),
          const Text('ريال', style: TextStyle(fontSize: 12, color: Color(0xFF454E66))),
          if (trailing != null) trailing!,
        ]),
      ),
    );
  }
}

/// شبكة 4 أعمدة دون تمرير (الخدمات ثمانية).
class ServiceGrid extends StatelessWidget {
  final List<Map<String, dynamic>> items;
  final Widget Function(Map<String, dynamic>) tile;
  const ServiceGrid({super.key, required this.items, required this.tile});

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (_, c) {
        const gap = 6.0;
        final w = (c.maxWidth - gap * 3) / 4;
        return Wrap(spacing: gap, runSpacing: gap, children: [for (final s in items) SizedBox(width: w, child: tile(s))]);
      });
}

/// شريط أيقونات صغيرة لخدمات الطلب (بدل جملة الوصف).
class ServiceChips extends StatelessWidget {
  final List services;
  final double size;
  const ServiceChips(this.services, {super.key, this.size = 22});

  @override
  Widget build(BuildContext context) => services.isEmpty
      ? const SizedBox.shrink()
      : Wrap(spacing: 8, runSpacing: 4, children: [
          for (final s in services)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(color: Colors.black.withValues(alpha: .05), borderRadius: BorderRadius.circular(99)),
              child: Row(mainAxisSize: MainAxisSize.min, children: [SvcIcon(s['icon'], size: size * .8), const SizedBox(width: 4), Text('${s['name'] ?? ''}', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700))]),
            ),
        ]);
}

/// خانة العميل: يختار خدماته بالأيقونات ويرى المجموع.
class ServicePicker extends StatelessWidget {
  final String craft;
  final Set<String> selected;
  final void Function(String) onToggle;
  final void Function(num total) onTotal;
  const ServicePicker({super.key, required this.craft, required this.selected, required this.onToggle, required this.onTotal});

  @override
  Widget build(BuildContext context) => FutureBuilder<List<Map<String, dynamic>>>(
        future: Catalog.of(craft),
        builder: (_, snap) {
          if (!snap.hasData) return const SizedBox(height: 120, child: Center(child: CircularProgressIndicator()));
          final items = snap.data!;
          final total = items.where((s) => selected.contains(s['id'])).fold<num>(0, (a, s) => a + (s['price'] as num));
          WidgetsBinding.instance.addPostFrameCallback((_) => onTotal(total));
          return ServiceGrid(items: items, tile: (s) => ServiceTile(s: s, on: selected.contains(s['id']), onTap: () => onToggle(s['id'] as String)));
        },
      );
}

/// «كاشير» الفني: أسعار خدماته بأزرار ± وخيار السيارة.
class CashierPanel extends StatefulWidget {
  final String craft;
  final Map<String, dynamic> worker;
  final Future<void> Function(Map<String, dynamic> body) save;
  final bool showCar;
  const CashierPanel({super.key, required this.craft, required this.worker, required this.save, this.showCar = true});

  @override
  State<CashierPanel> createState() => _CashierPanelState();
}

class _CashierPanelState extends State<CashierPanel> {
  late final Map<String, num> _p = {for (final e in ((widget.worker['prices'] ?? {}) as Map).entries) e.key as String: e.value as num};
  late bool _car = widget.worker['hasCar'] == true;
  late final Set<String> _off = {for (final x in ((widget.worker['disabledServices'] ?? []) as List)) x.toString()};
  late List _order = [...((widget.worker['serviceOrder'] ?? []) as List)];

  void _step(Map<String, dynamic> s, int d) {
    final id = s['id'] as String;
    final cur = _p[id] ?? s['price'] as num;
    final next = (cur + d * 5).clamp(5, 5000);
    setState(() => _p[id] = next);
    widget.save({'prices': {id: next}});
  }

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (widget.showCar) GestureDetector(
          onTap: () {
            setState(() => _car = !_car);
            widget.save({'hasCar': _car});
          },
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 10),
            decoration: BoxDecoration(color: _car ? _green : Colors.black12, borderRadius: BorderRadius.circular(16)),
            child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              const Text('🚗', style: TextStyle(fontSize: 26)),
              const SizedBox(width: 10),
              Text(_car ? '✓  لدي سيارة: أقدّم الكشف المجاني' : 'لدي سيارة: أقدّم الكشف المجاني', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: _car ? Colors.white : Color(0xFF454E66))),
            ]),
          ),
        ),
        if (widget.showCar) const SizedBox(height: 12),
        FutureBuilder<List<Map<String, dynamic>>>(
          future: Catalog.of(widget.craft),
          builder: (_, snap) => !snap.hasData
              ? const SizedBox(height: 100, child: Center(child: CircularProgressIndicator()))
              : ServiceGrid(
                  items: orderItems(snap.data!, _order),
                  tile: (s) {
                    final off = _off.contains(s['id']);
                    return Opacity(
                      key: Key('svc_${s['id']}'),
                      opacity: off ? .4 : 1,
                      child: ServiceTile(
                        s: s,
                        price: _p[s['id']],
                        on: !off && _p.containsKey(s['id']),
                        onTap: () {
                          setState(() { if (off) { _off.remove(s['id']); } else { _off.add(s['id'] as String); } });
                          widget.save({'disabled': _off.toList()});
                        },
                        trailing: off
                            ? const Padding(padding: EdgeInsets.symmetric(vertical: 4), child: Text('موقوفة', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)))
                            : Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                                InkResponse(onTap: () => _step(s, -1), child: const Padding(padding: EdgeInsets.all(6), child: Icon(Icons.remove_circle, size: 24, color: Colors.redAccent))),
                                InkResponse(onTap: () => _step(s, 1), child: const Padding(padding: EdgeInsets.all(6), child: Icon(Icons.add_circle, size: 24, color: _green))),
                              ]),
                      ),
                    );
                  },
                ),
        ),
      ]);
}

/// ورقة العرض: مجاني أولاً (لمن لديه سيارة)، ثم سعر قائمتي، ثم أسعار سريعة، مع أزرار وقت الوصول. تعيد جسم الطلب.
Future<Map<String, dynamic>?> showOfferSheet(BuildContext context, Map<String, dynamic> r) {
  return showModalBottomSheet<Map<String, dynamic>>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (_) => _OfferSheet(r: r),
  );
}

class _OfferSheet extends StatefulWidget {
  final Map<String, dynamic> r;
  const _OfferSheet({required this.r});

  @override
  State<_OfferSheet> createState() => _OfferSheetState();
}

class _OfferSheetState extends State<_OfferSheet> {
  int _eta = 15;
  bool _other = false;   // «سعر آخر» يفتح الأسعار السريعة
  num? _picked;
  static const _etas = [10, 15, 30, 60];
  static const _quick = [50, 80, 100, 150, 200, 300];

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final r = widget.r;
    final quote = (r['quote'] ?? 0) as num;
    final canFree = r['canFree'] == true;
    final pending = session.worker?['vehicle']?['status'] == 'pending';
    final showQuick = _other || (quote <= 0);
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.of(context).viewInsets.bottom),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Expanded(child: ServiceChips((r['services'] ?? []) as List, size: 28)),
          const Icon(Icons.near_me, size: 18),
          Text(' ${r['distanceKm']} كم', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
        ]),
        const SizedBox(height: 10),
        const Text('أصل خلال (دقيقة)', style: TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 6),
        Wrap(alignment: WrapAlignment.center, spacing: 10, children: [
          for (final e in _etas)
            ChoiceChip(key: Key('eta_$e'), label: Text('$e', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)), selected: _eta == e, onSelected: (_) => setState(() => _eta = e)),
        ]),
        const SizedBox(height: 14),
        if (canFree)
          FilledButton(
            key: const Key('offer_free'),
            style: FilledButton.styleFrom(backgroundColor: _green, foregroundColor: Colors.white, minimumSize: const Size.fromHeight(96), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20))),
            onPressed: () => Navigator.pop(context, {'free': true, 'etaMin': _eta}),
            child: const Column(mainAxisSize: MainAxisSize.min, children: [
              Text('أعرض كشفاً مجانياً', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w900, color: Colors.white)),
              SizedBox(height: 4),
              Text('تظهر للعميل أولاً. تعاين بلا مقابل، وأجرة الإصلاح بعد موافقته.', textAlign: TextAlign.center, style: TextStyle(fontSize: 13, color: Colors.white)),
            ]),
          )
        else
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(color: const Color(0xFFFFF4CC), borderRadius: BorderRadius.circular(20)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const Text('الكشف المجاني يظهرك أولاً', textAlign: TextAlign.center, style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
              Text(pending ? 'سيارتك بانتظار اعتماد الإدارة' : 'يتطلب سيارة معتمدة', textAlign: TextAlign.center),
              if (!pending) ...[
                const SizedBox(height: 8),
                FilledButton.icon(key: const Key('offer_add_car'), onPressed: () => Navigator.pop(context, {'addCar': true}), icon: const Icon(Icons.directions_car), label: const Text('أضف سيارتك')),
              ],
            ]),
          ),
        const SizedBox(height: 10),
        if (quote > 0)
          Row(children: [
            Expanded(child: OutlinedButton(key: const Key('offer_quote'), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(50)), onPressed: () => Navigator.pop(context, {'etaMin': _eta, 'price': quote}), child: Text('بسعري: ${money(quote)} ريال'))),
            const SizedBox(width: 8),
            Expanded(child: OutlinedButton(key: const Key('offer_other'), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(50), backgroundColor: _other ? cs.primaryContainer : null), onPressed: () => setState(() => _other = !_other), child: const Text('سعر آخر'))),
          ]),
        if (showQuick) ...[
          const SizedBox(height: 10),
          Wrap(alignment: WrapAlignment.center, spacing: 8, runSpacing: 8, children: [
            for (final p in _quick)
              ChoiceChip(label: Text('$p ريال', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)), selected: _picked == p, onSelected: (_) => setState(() => _picked = p)),
          ]),
          const SizedBox(height: 10),
          // لا يُرسل السعر بلمسة: يُختار ثم يُرسل
          OutlinedButton(key: const Key('offer_send_price'), style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(50)), onPressed: _picked == null ? null : () => Navigator.pop(context, {'etaMin': _eta, 'price': _picked}), child: Text(_picked == null ? 'اختر السعر ثم أرسل' : 'أرسل: ${money(_picked!)} ريال')),
        ],
      ]),
    );
  }
}

/// فاتورة الإنهاء: يضغط الفني الخدمات المنجزة (كل ضغطة +1)، ويرى المجموع. تعيد قائمة [{id, qty}] أو null عند الإلغاء.
Future<List<Map<String, dynamic>>?> showBillSheet(BuildContext context, {required String craft, required Map prices, required List preselected, List mine = const [], List order = const []}) {
  return showModalBottomSheet<List<Map<String, dynamic>>>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (_) => _BillSheet(craft: craft, prices: prices, preselected: preselected, mine: mine, order: order),
  );
}

class _BillSheet extends StatefulWidget {
  final String craft;
  final Map prices;
  final List preselected;
  final List mine;
  final List order;
  const _BillSheet({required this.craft, required this.prices, required this.preselected, this.mine = const [], this.order = const []});

  @override
  State<_BillSheet> createState() => _BillSheetState();
}

class _BillSheetState extends State<_BillSheet> {
  late final Map<String, int> _q = {for (final s in widget.preselected) (s is Map ? s['id'] : s).toString(): 1};

  num _price(Map<String, dynamic> s) => (widget.prices[s['id']] as num?) ?? s['price'] as num;

  @override
  Widget build(BuildContext context) => Padding(
        padding: EdgeInsets.fromLTRB(16, 0, 16, 16 + MediaQuery.of(context).viewInsets.bottom),
        child: FutureBuilder<List<Map<String, dynamic>>>(
          future: Catalog.of(widget.craft),
          builder: (_, snap) {
            if (!snap.hasData) return const SizedBox(height: 160, child: Center(child: CircularProgressIndicator()));
            final items = orderItems([...snap.data!, for (final x in widget.mine) {...(x as Map).cast<String, dynamic>(), 'own': true}], widget.order);
            final total = items.fold<num>(0, (a, s) => a + _price(s) * (_q[s['id']] ?? 0));
            return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const Center(child: Text('فاتورة الإنهاء', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800))),
              const Center(child: Text('اضغط الخدمة لكل مرة أنجزتها', style: TextStyle(fontSize: 13, color: Color(0xFF454E66)))),
              const SizedBox(height: 10),
              ServiceGrid(
                items: items,
                tile: (s) {
                  final n = _q[s['id']] ?? 0;
                  return Stack(clipBehavior: Clip.none, children: [
                    ServiceTile(s: s, price: _price(s), on: n > 0, trailing: s['own'] == true ? const Text('خاصة', style: TextStyle(fontSize: 12, color: Color(0xFF454E66))) : null, onTap: () => setState(() => _q[s['id'] as String] = n >= 9 ? 9 : n + 1)),
                    if (n > 0)
                      Positioned(
                        top: -6,
                        right: -2,
                        child: GestureDetector(
                          onTap: () => setState(() => n == 1 ? _q.remove(s['id']) : _q[s['id'] as String] = n - 1),
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                            decoration: BoxDecoration(color: Colors.redAccent, borderRadius: BorderRadius.circular(12)),
                            child: Text('×$n  ✕', style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w800)),
                          ),
                        ),
                      ),
                  ]);
                },
              ),
              const SizedBox(height: 14),
              FilledButton(
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(60), backgroundColor: _green, foregroundColor: Colors.white),
                onPressed: () => Navigator.pop(context, [for (final e in _q.entries) {'id': e.key, 'qty': e.value}]),
                child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                  Text(total == 0 ? 'إنهاء الكشف بلا عمل' : 'أرسل الفاتورة للعميل'),
                  if (total > 0) Text('  ·  ${money(total)} ريال', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900)),
                ]),
              ),
            ]);
          },
        ),
      );
}

/// فاتورة للعرض عند العميل: بنود برموزها وكمياتها ثم المجموع عريضاً.
class BillView extends StatelessWidget {
  final Map bill;
  const BillView(this.bill, {super.key});

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: Colors.black12)),
        child: Column(children: [
          Wrap(spacing: 14, runSpacing: 6, alignment: WrapAlignment.center, children: [
            for (final i in (bill['items'] as List))
              Column(mainAxisSize: MainAxisSize.min, children: [
                Row(mainAxisSize: MainAxisSize.min, children: [SvcIcon(i['icon']), if (i['qty'] > 1) Text(' ×${i['qty']}', style: const TextStyle(fontSize: 18))]),
                Text('${i['name'] ?? ''}', style: const TextStyle(fontSize: 13)),
                Text('${money((i['price'] as num) * (i['qty'] as num))} ريال', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: _green)),
              ]),
          ]),
          const Divider(height: 18),
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            const Text('الإجمالي', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
            const SizedBox(width: 12),
            Text('${money(bill['total'] as num)} ريال', style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w900, color: _green)),
          ]),
        ]),
      );
}


/// يرتّب الخدمات بترتيب الفني المحفوظ (ما لم يُرتَّب يبقى في آخرها بترتيبه الأصلي)
List<Map<String, dynamic>> orderItems(List<Map<String, dynamic>> items, List order) {
  final idx = {for (var i = 0; i < order.length; i++) order[i].toString(): i};
  final l = [...items];
  l.sort((a, b) => (idx[a['id']] ?? 999).compareTo(idx[b['id']] ?? 999));
  return l;
}

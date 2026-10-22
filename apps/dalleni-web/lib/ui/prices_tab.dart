import 'package:flutter/material.dart';
import '../api.dart';
import 'location.dart';
import 'services.dart';
import 'menus.dart';

/// طلب يبدأ من تبويب الأسعار: الحرفة والخدمة المختارة. تلتقطه الشاشة الرئيسية وتفتح نموذج الطلب.
typedef PendingOrder = ({String craft, String service});
final pendingOrder = ValueNotifier<PendingOrder?>(null);

/// أسعار الخدمات للعميل قبل الطلب: سعر المنصة التقريبي لكل خدمة، و«من … إلى …» إن توفر ثلاثة فنيين قرب موقعه. بلا أسماء.
class PricesTab extends StatefulWidget {
  final void Function() onOrder;
  const PricesTab({super.key, required this.onOrder});

  @override
  State<PricesTab> createState() => _PricesTabState();
}

class _PricesTabState extends State<PricesTab> {
  String _craft = 'ac';
  Map<String, dynamic>? _data;
  String? _err;
  double? _lat, _lng;

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    final l = lastKnownPos;   // لا نطلب إذن الموقع هنا: نستعمل ما عرفته الشاشة الرئيسية
    if (l != null) { _lat = l.latitude; _lng = l.longitude; }
    _load();
  }

  Future<void> _load() async {
    setState(() { _data = null; _err = null; });
    try {
      final q = _lat != null ? '&lat=$_lat&lng=$_lng' : '';
      final j = await Api.get('/api/prices?craft=$_craft$q');
      if (mounted) setState(() => _data = j);
    } on ApiError catch (e) {
      if (mounted) setState(() => _err = e.message);
    }
  }

  String _range(Map<String, dynamic> s) => s['from'] != null ? '${money(s['from'])}–${money(s['to'])}' : '≈ ${money(s['price'] as num)}';

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final items = ((_data?['items'] ?? []) as List).cast<Map<String, dynamic>>();
    return Scaffold(
      appBar: AppBar(title: const Text('الأسعار'), leading: const ProfileButton(), actions: const [AppMenuButton()]),
      body: ListView(padding: const EdgeInsets.all(12), children: [
        SizedBox(
          height: 36,
          child: Row(children: [
            for (var i = 0; i < crafts.length; i++) ...[
              if (i > 0) const SizedBox(width: 4),
              Expanded(
                child: ChoiceChip(
                  key: Key('pr_${crafts[i]['id']}'),
                  padding: EdgeInsets.zero, labelPadding: const EdgeInsets.symmetric(horizontal: 2), visualDensity: VisualDensity.compact, showCheckmark: false,
                  label: FittedBox(fit: BoxFit.scaleDown, child: Text(crafts[i]['name']!, style: const TextStyle(fontSize: 12))),
                  selected: _craft == crafts[i]['id'],
                  onSelected: (_) { _craft = crafts[i]['id']!; _load(); },
                ),
              ),
            ],
          ]),
        ),
        const SizedBox(height: 12),
        if (_err != null) Padding(padding: const EdgeInsets.all(20), child: Text(_err!))
        else if (_data == null) const Padding(padding: EdgeInsets.all(40), child: Center(child: CircularProgressIndicator()))
        else ...[
          LayoutBuilder(builder: (_, c) {
            const gap = 6.0;
            final w = (c.maxWidth - gap * 3) / 4;
            return Wrap(spacing: gap, runSpacing: gap, children: [
              for (final s in items)
                SizedBox(
                  width: w,
                  child: GestureDetector(
                    key: Key('price_${s['id']}'),
                    onTap: () { pendingOrder.value = (craft: _craft, service: s['id'].toString()); widget.onOrder(); },
                    child: Container(
                      padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 2),
                      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: Colors.black12)),
                      child: Column(mainAxisSize: MainAxisSize.min, children: [
                        Text(s['icon'].toString(), style: const TextStyle(fontSize: 26)),
                        Text(s['name'].toString(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                        FittedBox(fit: BoxFit.scaleDown, child: Text(_range(s), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w900, color: Color(0xFF1E8E3E)))),
                        FittedBox(fit: BoxFit.scaleDown, child: Text(s['from'] != null ? 'ريال · من ${s['n']} فنيين' : 'ريال · تقريبي', style: const TextStyle(fontSize: 9, color: Colors.black54))),
                      ]),
                    ),
                  ),
                ),
            ]);
          }),
          const SizedBox(height: 12),
          Text('اضغط على خدمة لتطلبها. الأسعار كاش للفني، ويتفق عليها قبل البدء. ${(_data!['nearby'] ?? 0) > 0 ? 'قرب موقعك ${_data!['nearby']} فنيين موثّقين.' : ''}', style: TextStyle(fontSize: 12, color: cs.onSurfaceVariant, height: 1.5)),
        ],
      ]),
    );
  }
}

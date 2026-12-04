import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'location.dart';
import 'services.dart';
import 'menus.dart';
import 'widgets.dart';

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

  String _range(Map<String, dynamic> s) => s['from'] != null ? '${money(s['from'])}–${money(s['to'])}' : '${money(s['price'] as num)}';

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final items = ((_data?['items'] ?? []) as List).cast<Map<String, dynamic>>();
    return Scaffold(
      appBar: AppBar(title: const Text('الأسعار'), leading: const ProfileButton(), actions: const [AppMenuButton()]),
      body: ListView(padding: const EdgeInsets.all(12), children: [
        CraftTileRow(keyPrefix: 'pr_', crafts: crafts, selected: _craft, onPick: (id) { setState(() => _craft = id); _load(); }),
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
                        FittedBox(fit: BoxFit.scaleDown, child: Text(s['from'] != null ? 'ريال · من ${s['n']} فنيين' : 'ريال', style: const TextStyle(fontSize: 10, color: Colors.black54))),
                      ]),
                    ),
                  ),
                ),
            ]);
          }),
          const SizedBox(height: 12),
          Text('اضغط على خدمة لتطلبها. الأسعار تقريبية وكاش للفني، ويتفق عليها قبل البدء. ${(_data!['nearby'] ?? 0) > 0 ? 'قرب موقعك ${verifiedTechs((_data!['nearby'] as num).toInt())}.' : ''}', style: TextStyle(fontSize: 12, color: cs.onSurfaceVariant, height: 1.5)),
        ],
      ]),
    );
  }
}


/// «فني واحد موثّق» • «فنيان موثّقان» • «5 فنيين موثّقين» • «12 فنياً موثّقاً»
String verifiedTechs(int n) => n == 1 ? 'فني واحد موثّق' : n == 2 ? 'فنيان موثّقان' : n <= 10 ? '$n فنيين موثّقين' : '$n فنياً موثّقاً';

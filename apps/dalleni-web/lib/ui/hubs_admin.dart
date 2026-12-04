import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import '../api.dart';
import 'dmap.dart';
import 'services.dart';
import 'hub.dart';

const _crafts = {'ac': 'تكييف', 'plumbing': 'سباكة', 'electric': 'كهرباء', 'paint': 'دهان', 'carpentry': 'نجارة'};

/// مراكز الخريطة اليدوية: يثبّت المدير نقطة «مركز عمال» بحرفة، فتظهر للعميل أيقونة باهتة بلا اسم ولا موقع دقيق.
class HubsAdminScreen extends StatefulWidget {
  const HubsAdminScreen({super.key});

  @override
  State<HubsAdminScreen> createState() => _HubsAdminScreenState();
}

class _HubsAdminScreenState extends State<HubsAdminScreen> {
  final _map = MapController();
  List<Map<String, dynamic>> _items = [];
  LatLng _pos = const LatLng(22.7986, 39.0349);
  bool _picked = false;
  String _craft = 'ac';
  final _name = TextEditingController();
  final _phone = TextEditingController();
  String? _msg;

  @override
  void initState() {
    super.initState();
    final c = Api.peek('/api/admin/hubs');
    if (c != null) _apply(c);
    _load();
  }

  void _apply(Map<String, dynamic> j) => setState(() => _items = ((j['items'] ?? []) as List).cast<Map<String, dynamic>>());

  Future<void> _load() async {
    try {
      final j = await Api.get('/api/admin/hubs');
      if (mounted) _apply(j);
    } on ApiError catch (e) {
      if (mounted) setState(() => _msg = e.message);
    }
  }

  Future<void> _add() async {
    if (!_picked) { setState(() => _msg = 'اضغط على الخريطة لتحديد الموقع أولاً'); return; }
    try {
      await Api.post('/api/admin/hubs', {'craft': _craft, 'lat': _pos.latitude, 'lng': _pos.longitude, 'name': _name.text.trim(), 'phone': _phone.text.trim()});
      _name.clear(); _phone.clear();
      setState(() { _picked = false; _msg = 'أُضيف المركز'; });
      await _load();
    } on ApiError catch (e) {
      if (mounted) setState(() => _msg = e.message);
    }
  }

  Future<void> _del(Map<String, dynamic> it) async {
    try {
      await Api.post('/api/admin/hubs/${it['id']}/delete', {});
      await _load();
    } on ApiError catch (e) {
      if (mounted) setState(() => _msg = e.message);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: hubBar(context, AppBar(title: const Text('مراكز الخريطة'))),
        body: ListView(children: [
          SizedBox(
            height: 280,
            child: DMap(
              controller: _map,
              center: _pos,
              zoom: 12,
              onTap: (p) => setState(() { _pos = p; _picked = true; _msg = null; }),
              layers: [
                HubLayer(hubs: _items.cast<Map<String, dynamic>>()),
                MarkerLayer(markers: [
                  if (_picked) dot(_pos, Theme.of(context).colorScheme.primary),
                ]),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(12),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              const Text('اضغط على الخريطة لتحديد المكان، ثم اختر الحرفة', style: TextStyle(fontWeight: FontWeight.w700)),
              const SizedBox(height: 8),
              Wrap(spacing: 8, children: [
                for (final e in _crafts.entries)
                  ChoiceChip(key: Key('hub_craft_${e.key}'), label: Text('${craftEmoji[e.key]} ${e.value}'), selected: _craft == e.key, onSelected: (_) => setState(() => _craft = e.key)),
              ]),
              TextField(key: const Key('hub_name'), controller: _name, decoration: const InputDecoration(labelText: 'اسم داخلي (لا يراه العميل) — اختياري')),
              TextField(key: const Key('hub_phone'), controller: _phone, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'جوال المحل للدعوة — اختياري')),
              const SizedBox(height: 10),
              FilledButton.icon(key: const Key('hub_add'), onPressed: _add, icon: const Icon(Icons.add_location_alt_outlined), label: const Text('أضف المركز')),
              if (_msg != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_msg!, key: const Key('hub_msg'))),
              const Divider(height: 28),
              Text('المراكز المضافة (${_items.length})', style: const TextStyle(fontWeight: FontWeight.w800)),
              for (final it in _items)
                ListTile(
                  key: Key('hub_${it['id']}'),
                  leading: Text(craftEmoji[it['craft']] ?? '🛠️', style: const TextStyle(fontSize: 24)),
                  title: Text(it['name'] ?? ''),
                  subtitle: Text(it['phone'] == null ? 'بلا جوال' : '${it['phone']}'),
                  trailing: IconButton(key: Key('hub_del_${it['id']}'), icon: const Icon(Icons.delete_outline), onPressed: () => _del(it)),
                ),
            ]),
          ),
        ]),
      );
}

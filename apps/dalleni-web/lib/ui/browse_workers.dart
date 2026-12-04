// تصفّح الفنيين القريبين: بالمهنة، ثم صفحة الفني بأعماله وتقييماته. مواقعهم تقريبية.
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:latlong2/latlong.dart';
import '../api.dart';
import 'login.dart' show needLogin;
import 'widgets.dart';

class BrowseWorkersScreen extends StatefulWidget {
  const BrowseWorkersScreen({super.key, required this.pos, required this.crafts});
  final LatLng pos;
  final List<Map<String, String>> crafts;
  @override
  State<BrowseWorkersScreen> createState() => _BrowseState();
}

class _BrowseState extends State<BrowseWorkersScreen> {
  List<Map<String, dynamic>>? list;
  String craft = 'all';
  String? err;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final j = await Api.get('/api/coverage?lat=${widget.pos.latitude}&lng=${widget.pos.longitude}&craft=all');
      if (mounted) setState(() { list = ((j['technicians'] ?? []) as List).map((e) => Map<String, dynamic>.from(e as Map)).toList(); err = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final shown = (list ?? const <Map<String, dynamic>>[]).where((w) => craft == 'all' || w['craft'] == craft).toList();
    return Scaffold(
      appBar: AppBar(title: const Text('الفنيون القريبون')),
      body: Column(children: [
        SizedBox(
          height: 56,
          child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.all(8), children: [
            for (final c in [{'id': 'all', 'name': 'الكل'}, ...widget.crafts])
              Padding(padding: const EdgeInsetsDirectional.only(end: 8), child: ChoiceChip(key: Key('browse_${c['id']}'), label: Text(c['name']!), selected: craft == c['id'], onSelected: (_) => setState(() => craft = c['id']!))),
          ]),
        ),
        Expanded(
          child: list == null
              ? Center(child: err == null ? const CircularProgressIndicator() : Text(err!))
              : shown.isEmpty
                  ? const Center(child: Padding(padding: EdgeInsets.all(30), child: Text('لا فنيين قريبين بعد. أرسل طلبك ونبحث لك.', textAlign: TextAlign.center)))
                  : ListView(key: const Key('browse_list'), children: [
                      for (final w in shown)
                        ListTile(
                          key: Key('worker_${w['id']}'),
                          leading: Avatar(photo: w['photo'], name: '${w['name'] ?? ''}', size: 46, craft: w['craft']),
                          title: Text('${w['name']}', style: const TextStyle(fontWeight: FontWeight.w800)),
                          subtitle: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Reputation(w),
                            Text([craftName('${w['craft']}'), if (w['shopName'] != null) '${w['shopName']}'].join(' · ')),
                          ]),
                          trailing: Text('${w['distanceKm']} كم'),
                          onTap: () async {
                            if (!await needLogin(context)) return;
                            if (context.mounted) openWorkerProfile(context, w);
                          },
                        ),
                    ]),
        ),
      ]),
    );
  }
}

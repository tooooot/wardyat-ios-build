import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import '../api.dart';
import 'hub.dart';

/// مقاييس التجربة الأولى (10 طلبات حقيقية): أرقام لا انطباعات، وثلاث بوابات للانتقال للمرحلة التالية.
class MetricsScreen extends StatefulWidget {
  const MetricsScreen({super.key});

  @override
  State<MetricsScreen> createState() => _MetricsScreenState();
}

class _MetricsScreenState extends State<MetricsScreen> {
  Map<String, dynamic>? m;
  String? err;

  @override
  void initState() {
    super.initState();
    final c = Api.peek('/api/admin/metrics');
    if (c != null) _apply(c);
    load();
  }

  void _apply(Map<String, dynamic> j) => setState(() { m = j; err = null; });

  Future<void> load() async {
    try {
      final j = await Api.get('/api/admin/metrics');
      if (mounted) _apply(j);
    } on ApiError catch (e) {
      if (mounted) setState(() => err = e.message);
    }
  }

  Widget _kv(String k, Object? v) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(children: [Expanded(child: Text(k)), Text(v == null ? '—' : '$v', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))]),
      );

  @override
  Widget build(BuildContext context) {
    final x = m;
    return Scaffold(
      appBar: hubBar(context, AppBar(title: const Text('مقاييس التجربة'), actions: [IconButton(onPressed: load, icon: const Icon(Icons.refresh))])),
      body: x == null
          ? Center(child: err != null ? Text(err!) : const CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: load,
              child: ListView(padding: const EdgeInsets.all(14), children: [
                Card(
                  color: x['ready'] == true ? const Color(0xFFD7F0DD) : null,
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('${x['total']} من ${x['target']} طلباً حقيقياً', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900)),
                      const SizedBox(height: 6),
                      LinearProgressIndicator(value: ((x['total'] as num) / (x['target'] as num)).clamp(0, 1).toDouble(), minHeight: 8),
                      const SizedBox(height: 8),
                      Text(x['ready'] == true ? 'اجتزنا البوابات الثلاث: يمكن الانتقال للمرحلة التالية' : 'لم نجتز البوابات بعد: لا ميزات جديدة قبل ذلك', style: const TextStyle(fontWeight: FontWeight.w700)),
                    ]),
                  ),
                ),
                const SizedBox(height: 8),
                for (final g in (x['gates'] as List).cast<Map<String, dynamic>>())
                  Card(
                    child: ListTile(
                      leading: Icon(g['pass'] == true ? Icons.check_circle : Icons.radio_button_unchecked, color: g['pass'] == true ? const Color(0xFF1E8E3E) : Colors.black38, size: 30),
                      title: Text(g['name'].toString(), style: const TextStyle(fontWeight: FontWeight.w700)),
                      subtitle: Text('الهدف: ${g['target']}'),
                      trailing: Text(g['value'] == null ? '—' : '${g['value']}%', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: g['pass'] == true ? const Color(0xFF1E8E3E) : Colors.black87)),
                    ),
                  ),
                const SizedBox(height: 8),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(children: [
                      _kv('وسيط أول استجابة (دقيقة)', x['medianFirstResponseMin']),
                      _kv('وسيط قبول العميل (دقيقة)', x['medianAcceptMin']),
                      _kv('محلات راسلناها', x['shopsContacted']),
                      _kv('ردّت (ترشيح أو اعتذار)', x['shopsAnswered']),
                      _kv('رشّحت عاملاً', x['shopsNominated']),
                      _kv('طلبات اكتملت', x['done']),
                      _kv('ملغاة', x['cancelled']),
                      _kv('مفتوحة الآن', x['open']),
                      _kv('متوسط الفاتورة (ريال)', x['avgBill']),
                    ]),
                  ),
                ),
              ]),
            ),
    );
  }
}

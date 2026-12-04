import 'dart:convert';
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import '../api.dart';
import '../main.dart' show session;
import 'request_screen.dart';
import 'worker_home.dart';

// طرق قيادة حقيقية من OSRM بين النقطتين (للعرض التجريبي فقط)
const _routeToHome = <List<double>>[[21.55024, 39.18099], [21.55016, 39.18058], [21.55006, 39.18003], [21.54998, 39.17958], [21.54977, 39.17849], [21.54967, 39.17794], [21.54957, 39.17744], [21.54918, 39.17536], [21.54989, 39.17521], [21.55024, 39.17514], [21.55065, 39.17507], [21.55116, 39.17498], [21.55218, 39.17479], [21.55236, 39.17475], [21.55312, 39.17459], [21.55353, 39.1745], [21.55365, 39.17447], [21.55473, 39.17422], [21.55507, 39.17414], [21.55537, 39.17397], [21.55542, 39.17395], [21.55549, 39.17384], [21.55548, 39.17379], [21.55542, 39.17374], [21.55522, 39.17373], [21.55506, 39.17374], [21.55397, 39.17399], [21.55228, 39.17437], [21.55202, 39.17439], [21.55125, 39.17453], [21.5511, 39.17457], [21.54981, 39.17486], [21.54972, 39.17488], [21.54912, 39.175], [21.549, 39.17502], [21.54883, 39.17506], [21.54759, 39.17531], [21.54663, 39.1755], [21.54567, 39.17574], [21.54478, 39.17594], [21.54474, 39.17594], [21.54471, 39.17592], [21.54469, 39.1759], [21.54465, 39.17585], [21.54443, 39.17473], [21.54418, 39.1735], [21.54402, 39.17269], [21.54397, 39.17242], [21.54329, 39.17257], [21.54326, 39.17258], [21.54326, 39.17258]];
const _routeToHomeInfo = [3.0, 4];
const _routeToJob = <List<double>>[[21.54326, 39.17258], [21.54329, 39.17257], [21.54397, 39.17242], [21.54402, 39.17269], [21.54418, 39.1735], [21.54443, 39.17473], [21.54465, 39.17585], [21.54463, 39.1759], [21.54461, 39.17594], [21.54456, 39.17599], [21.54292, 39.17635], [21.54273, 39.17643], [21.54252, 39.17649], [21.54222, 39.17661], [21.5414, 39.17679], [21.53901, 39.17731], [21.53588, 39.17796], [21.53274, 39.17868], [21.53085, 39.17905], [21.53065, 39.17913], [21.52988, 39.17938], [21.52978, 39.17943], [21.5297, 39.17951], [21.52966, 39.17963], [21.52966, 39.17976], [21.52972, 39.17992], [21.52981, 39.18002], [21.52989, 39.18006], [21.52997, 39.18007], [21.53004, 39.18006], [21.53012, 39.18005], [21.53031, 39.17994], [21.5305, 39.17977], [21.53071, 39.17956], [21.53097, 39.17934], [21.5311, 39.17925], [21.53127, 39.17916], [21.53161, 39.17906], [21.53577, 39.17812], [21.53742, 39.17789], [21.53803, 39.17777], [21.5384, 39.17767], [21.53875, 39.17762], [21.53937, 39.17749], [21.53945, 39.17748], [21.54009, 39.17735], [21.5402, 39.17732], [21.54163, 39.17701], [21.54178, 39.17698], [21.54192, 39.17695], [21.54229, 39.17686], [21.5431, 39.17669], [21.54325, 39.17665], [21.54398, 39.1765], [21.54404, 39.17648], [21.5441, 39.17647], [21.54483, 39.17631], [21.54598, 39.17605], [21.54607, 39.17603], [21.54669, 39.1759], [21.54691, 39.17586], [21.54766, 39.17572], [21.54776, 39.1757], [21.5485, 39.1755], [21.5486, 39.17548], [21.54862, 39.17547], [21.54918, 39.17536], [21.54989, 39.17521], [21.55002, 39.17531], [21.55005, 39.17539], [21.55008, 39.17556], [21.55014, 39.17585], [21.55038, 39.17727], [21.55058, 39.1783], [21.55078, 39.17938], [21.55097, 39.18039], [21.55016, 39.18058], [21.55024, 39.18099], [21.55024, 39.18099]];
const _routeToJobInfo = [5.2, 6];

http.Response _j(Object o) => http.Response(jsonEncode(o), 200, headers: {'content-type': 'application/json; charset=utf-8'});

http.Response _route(Uri u) {
  final a = (u.queryParameters['a'] ?? '').split(',');
  final fromWorker = a.isNotEmpty && a[0].startsWith('21.55');
  return _j({'points': fromWorker ? _routeToHome : _routeToJob, 'km': (fromWorker ? _routeToHomeInfo : _routeToJobInfo)[0], 'min': (fromWorker ? _routeToHomeInfo : _routeToJobInfo)[1]});
}

/// عرض تجريبي لشاشة التتبع عند العميل (?demo=track&st=enroute): خادم وهمي داخل المتصفح، بلا اتصال حقيقي
class TrackDemo extends StatelessWidget {
  final String status;
  const TrackDemo({super.key, this.status = 'enroute'});

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now().millisecondsSinceEpoch;
    final req = {
      'id': 'q1', 'craft': 'ac', 'desc': 'المكيف لا يبرد', 'lat': 21.5433, 'lng': 39.1728, 'path': 'app', 'status': status,
      'createdAt': now - 600000, 'deadline': now + 3000000, 'offers': [], 'nominated': [], 'events': [{'text': 'استُلم الطلب'}, {'text': 'قبلت العرض'}],
      'price': 90, 'reviewed': false, 'arrivalCode': '4821', 'services': [],
      'progress': {'contacted': 3, 'delivered': 2, 'windowEndsAt': now + 25 * 60000, 'declined': 0},
      'worker': {'id': 'w1', 'name': 'أبو خالد', 'craft': 'ac', 'phone': '966555000111', 'distanceKm': 3.0, 'etaMin': 4, 'lat': 21.5502, 'lng': 39.1810, 'rating': 4.9, 'ratingCount': 87, 'jobs': 142, 'verified': true, 'shopName': 'مؤسسة النور للتكييف', 'photo': null, 'state': 'busy'},
    };
    Api.client = MockClient((r) async {
      if (r.url.path == '/api/route') return _route(r.url);
      if (r.url.path.startsWith('/api/requests/')) return _j(req);
      return _j({});
    });
    return const RequestScreen(requestId: 'q1');
  }
}

/// عرض تجريبي للوحة الفني بمهمة جارية (?demo=trackw&st=enroute)
class TrackWorkerDemo extends StatelessWidget {
  final String status;
  const TrackWorkerDemo({super.key, this.status = 'enroute'});

  @override
  Widget build(BuildContext context) {
    final w = {'id': 'w1', 'name': 'أبو خالد', 'craft': 'ac', 'online': true, 'verified': true, 'claimed': true, 'slug': 'abu-khaled', 'rating': 4.9, 'ratingCount': 87, 'jobs': 142, 'photo': null, 'shopName': null, 'lat': 21.5433, 'lng': 39.1728, 'pageUrl': 'https://moallem.wardyat.net/w/abu-khaled'};
    session.user = {'id': 'u1', 'phone': '966555000111', 'role': 'worker', 'name': 'أبو خالد', 'hasPhone': true, 'staff': null};
    session.worker = w;
    session.workerMode = true;
    session.loading = false;
    Api.client = MockClient((r) async {
      final p = r.url.path;
      if (p == '/api/route') return _route(r.url);
      if (p == '/api/worker/requests') {
        return _j({'assigned': [{'id': 'q7', 'craft': 'ac', 'desc': 'المكيف لا يبرد', 'status': status, 'lat': 21.5502, 'lng': 39.1810, 'customerPhone': '966507000001', 'services': []}], 'open': [], 'today': {'jobs': 3, 'earned': 340}, 'hot': []});
      }
      if (p == '/api/me') return _j({'user': session.user, 'worker': w});
      return _j({});
    });
    return const WorkerHome();
  }
}

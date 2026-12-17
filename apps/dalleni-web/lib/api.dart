import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

class ApiError implements Exception {
  final String message;
  final int status;
  ApiError(this.message, this.status);
  @override
  String toString() => message;
}

class Api {
  static const _prod = 'https://moallem.wardyat.net';
  /// داخل الغلاف المضمَّن (الواجهة على الجوال) الأصل localhost فنكلّم الخادم الحقيقي؛ على الويب نفس الأصل
  static String get base => kIsWeb && !kDebugMode && Uri.base.host != 'localhost' ? Uri.base.origin : _prod;
  static String? token;
  static Map<String, String> get authHeaders => {if (token != null) 'authorization': 'Bearer $token'};
  /// قابل للاستبدال في الاختبارات (MockClient)
  static http.Client client = http.Client();

  static Future<void> loadToken() async {
    try {
      token = (await SharedPreferences.getInstance()).getString('token');
    } catch (_) {}
  }

  static Future<void> saveToken(String? t) async {
    token = t;
    _cache.clear();
    try {
      final p = await SharedPreferences.getInstance();
      t == null ? await p.remove('token') : await p.setString('token', t);
    } catch (_) {}
  }

  /// عين معلم: يُبلَّغ بفشل الاتصال أو عطل الخادم (لا أخطاء 4xx العادية) لالتقاط لقطة المشكلة
  static void Function(String why)? onFail;

  static Future<Map<String, dynamic>> _go(String m, String path, [Object? body]) async {
    final uri = Uri.parse('$base$path');
    final h = {'content-type': 'application/json', if (token != null) 'authorization': 'Bearer $token'};
    try {
      final r = m == 'GET'
          ? await client.get(uri, headers: h).timeout(const Duration(seconds: 20))
          : await client.post(uri, headers: h, body: jsonEncode(body ?? {})).timeout(const Duration(seconds: 30));
      final j = r.body.isEmpty ? <String, dynamic>{} : jsonDecode(utf8.decode(r.bodyBytes)) as Map<String, dynamic>;
      if (r.statusCode >= 500) onFail?.call('عطل الخادم $m $path ${r.statusCode}');
      if (r.statusCode >= 400) throw ApiError((j['error'] ?? 'خطأ غير متوقع').toString(), r.statusCode);
      return j;
    } on ApiError {
      rethrow;
    } catch (_) {
      if (!path.startsWith('/api/screen-')) onFail?.call('فشل الاتصال $m $path');
      throw ApiError('تعذّر الاتصال بالخادم. تحقق من الإنترنت.', 0);
    }
  }

  /// رفع ملف خام (فيديو المشكلة): يعيد استجابة JSON
  static Future<Map<String, dynamic>> postBytes(String path, Uint8List bytes, String contentType) async {
    try {
      final r = await client.post(Uri.parse('$base$path'), headers: {'content-type': contentType, if (token != null) 'authorization': 'Bearer $token'}, body: bytes).timeout(const Duration(minutes: 3));
      final j = r.body.isEmpty ? <String, dynamic>{} : jsonDecode(utf8.decode(r.bodyBytes)) as Map<String, dynamic>;
      if (r.statusCode >= 400) throw ApiError((j['error'] ?? 'تعذّر رفع الفيديو').toString(), r.statusCode);
      return j;
    } on ApiError {
      rethrow;
    } catch (_) {
      throw ApiError('تعذّر رفع الفيديو. تحقق من الإنترنت.', 0);
    }
  }

  /// آخر استجابة ناجحة لمسارات الإدارة: تُعرض فوراً عند فتح الصفحة ثم تُحدَّث (بلا دوّامة تحميل)
  static final Map<String, Map<String, dynamic>> _cache = {};
  static Map<String, dynamic>? peek(String p) => _cache[p];
  static void clearCache() => _cache.clear();

  static Future<Map<String, dynamic>> get(String p) async {
    final j = await _go('GET', p);
    if (p.startsWith('/api/admin/') || p == '/api/support') _cache[p] = j;
    return j;
  }

  /// يحمّل صفحات الإدارة مسبقاً بالتوازي (أربعة في آن واحد) لتُفتح فوراً؛ أي فشل (صلاحية/شبكة) يُتجاهل
  static Future<void> prefetch(List<String> paths, {int parallel = 4}) async {
    final q = List<String>.of(paths);
    Future<void> worker() async {
      while (q.isNotEmpty) {
        final p = q.removeAt(0);
        try { await get(p); } catch (_) {}
      }
    }
    await Future.wait(List.generate(parallel, (_) => worker()));
  }
  static Future<Map<String, dynamic>> post(String p, [Object? b]) => _go('POST', p, b);
}

const crafts = <Map<String, String>>[
  {'id': 'ac', 'name': 'مكيفات'},
  {'id': 'plumbing', 'name': 'سباكة'},
  {'id': 'electric', 'name': 'كهرباء'},
  {'id': 'paint', 'name': 'دهان'},
  {'id': 'carpentry', 'name': 'نجارة'},
  {'id': 'other', 'name': 'أخرى'},
];

String craftName(Object? id) => id == null ? 'طلب' : crafts.firstWhere((c) => c['id'] == id, orElse: () => {'name': '$id'})['name']!;   // عمولة بلا حرفة (craft: null) لا تُسقط الشاشة

// لغة المستخدم: العربية أصل كل النصوص، وغيرها يُترجم بقاموس يُبحث فيه بالنص العربي نفسه (فما لم يُترجم يبقى عربياً).
// «Text» هنا يحلّ محل نص المواد فيترجم عند البناء ويتحدّث وحده حين تتغيّر اللغة، حتى داخل الشاشات الثابتة.
import 'dart:ui' as ui;
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart' as m;
import 'package:shared_preferences/shared_preferences.dart';
import 'strings_bn.dart';
import 'strings_en.dart';
import 'strings_fil.dart';
import 'strings_hi.dart';
import 'strings_tpl.dart';
import 'strings_ur.dart';

/// اللغات المدعومة باسمها بخطّها (لا بالعربية) ليعرفها صاحبها
const kLangNames = {'ar': 'العربية', 'ur': 'اردو', 'bn': 'বাংলা', 'hi': 'हिन्दी', 'en': 'English', 'fil': 'Filipino'};
const kRtl = {'ar', 'ur'};

class I18n {
  static final ValueNotifier<String> lang = ValueNotifier<String>('ar');
  static const _prefKey = 'lang';
  static const _dicts = {'ur': kUr, 'bn': kBn, 'hi': kHi, 'en': kEn, 'fil': kFil};

  static bool get rtl => kRtl.contains(lang.value);
  static ui.TextDirection get direction => rtl ? ui.TextDirection.rtl : ui.TextDirection.ltr;

  /// يترجم النص العربي إلى لغة المستخدم؛ غير المترجم يبقى كما هو
  static String t(String ar) {
    final l = lang.value;
    if (l == 'ar') return ar;
    return _dicts[l]?[ar] ?? _tpl(ar, l) ?? ar;
  }

  static const _langIdx = {'ur': 0, 'bn': 1, 'hi': 2, 'en': 3, 'fil': 4};
  static List<_Tpl>? _tpls;
  static final Map<String, String?> _tplCache = {};

  /// قوالب فيها متغيرات: يطابق النص المُركَّب ويعيد الترجمة بنفس القيم (والقيم النصية تُترجم إن أمكن)
  @visibleForTesting
  static String? tplMatch(String ar, String l) => _tpl(ar, l);

  static String? _tpl(String ar, String l) {
    final i = _langIdx[l];
    if (i == null) return null;
    final key = '$l|$ar';
    if (_tplCache.containsKey(key)) return _tplCache[key];
    _tpls ??= (kTpl.entries.map((e) => _Tpl(e.key, e.value)).toList()..sort((a, b) => b.literal.length.compareTo(a.literal.length)));
    String? out;
    for (final t in _tpls!) {
      final mt = t.re.firstMatch(ar);
      if (mt == null) continue;
      out = t.out[i].replaceAllMapped(RegExp(r'\{(\d)\}'), (x) {
        final v = mt.group(int.parse(x.group(1)!)) ?? '';
        return _dicts[l]?[v] ?? _tpl(v, l) ?? v;
      });
      break;
    }
    // سطر مركّب من أجزاء تفصلها «·»: كل جزء يُترجم على حدة
    if (out == null && ar.contains('·')) {
      var any = false;
      final parts = ar.split('·').map((p) {
        final x = p.trim();
        final r = _dicts[l]?[x] ?? _tpl(x, l);
        if (r != null) any = true;
        return r ?? x;
      }).toList();
      if (any) out = parts.join(' · ');
    }
    if (_tplCache.length > 2000) _tplCache.clear();
    return _tplCache[key] = out;
  }

  /// اللغة المحفوظة على الجهاز، وإلا لغة الجوال إن كانت مدعومة (اقتراح لا فرض)
  static Future<void> load() async {
    try {
      final p = await SharedPreferences.getInstance();
      final v = p.getString(_prefKey);
      if (v != null && kLangNames.containsKey(v)) lang.value = v;
    } catch (_) {}
  }

  /// تُحفظ على الجهاز. وإن كان مسجّلاً يزامنها الاستدعاء من الشاشة مع الخادم
  static Future<void> set(String l) async {
    if (!kLangNames.containsKey(l)) return;
    lang.value = l;
    try { await (await SharedPreferences.getInstance()).setString(_prefKey, l); } catch (_) {}
  }

  /// لغة محفوظة في حساب المستخدم تُطبَّق إن لم يكن اختار لغة على هذا الجهاز بعد
  static Future<void> applyServer(String l) async {
    if (!kLangNames.containsKey(l)) return;
    try {
      final p = await SharedPreferences.getInstance();
      if (p.getString(_prefKey) == null) await set(l);
    } catch (_) {}
  }

  /// لغة الجوال إن كانت من المدعومة (للاقتراح الأولي في شاشة الاختيار)
  static String suggested() {
    final c = ui.PlatformDispatcher.instance.locale.languageCode.toLowerCase();
    final map = {'tl': 'fil', 'fil': 'fil', 'ur': 'ur', 'bn': 'bn', 'hi': 'hi', 'en': 'en', 'ar': 'ar'};
    return map[c] ?? 'ar';
  }
}

/// ترجمة نص عربي حيث لا يصلح «Text» (مثل labelText وSnackBar)
String tr(String ar) => I18n.t(ar);

/// نص يحلّ محل نص المواد: نفس الوسائط، ويترجم ويتحدّث بتغيّر اللغة
class Text extends m.StatelessWidget {
  const Text(this.data, {super.key, this.style, this.textAlign, this.textDirection, this.softWrap, this.overflow, this.maxLines, this.semanticsLabel, this.textScaler, this.locale, this.strutStyle, this.textWidthBasis, this.textHeightBehavior, this.selectionColor})
      : textSpan = null;
  const Text.rich(this.textSpan, {super.key, this.style, this.textAlign, this.textDirection, this.softWrap, this.overflow, this.maxLines, this.semanticsLabel, this.textScaler, this.locale, this.strutStyle, this.textWidthBasis, this.textHeightBehavior, this.selectionColor})
      : data = null;

  final String? data;
  final m.InlineSpan? textSpan;
  final m.TextStyle? style;
  final m.TextAlign? textAlign;
  final ui.TextDirection? textDirection;
  final bool? softWrap;
  final m.TextOverflow? overflow;
  final int? maxLines;
  final String? semanticsLabel;
  final m.TextScaler? textScaler;
  final ui.Locale? locale;
  final m.StrutStyle? strutStyle;
  final m.TextWidthBasis? textWidthBasis;
  final ui.TextHeightBehavior? textHeightBehavior;
  final ui.Color? selectionColor;

  @override
  m.Widget build(m.BuildContext context) => m.ValueListenableBuilder<String>(
        valueListenable: I18n.lang,
        builder: (c, l, _) {
          final d = data;
          if (d == null) {
            return m.Text.rich(textSpan!, style: style, textAlign: textAlign, textDirection: textDirection, softWrap: softWrap, overflow: overflow, maxLines: maxLines, semanticsLabel: semanticsLabel, textScaler: textScaler, locale: locale, strutStyle: strutStyle, textWidthBasis: textWidthBasis, textHeightBehavior: textHeightBehavior, selectionColor: selectionColor);
          }
          return m.Text(l == 'ar' ? d : I18n.t(d), style: style, textAlign: textAlign, textDirection: textDirection, softWrap: softWrap, overflow: overflow, maxLines: maxLines, semanticsLabel: semanticsLabel, textScaler: textScaler, locale: locale, strutStyle: strutStyle, textWidthBasis: textWidthBasis, textHeightBehavior: textHeightBehavior, selectionColor: selectionColor);
        },
      );
}

class _Tpl {
  _Tpl(String key, this.out) {
    final parts = key.split(RegExp(r'(\{#\}|\{\})'));
    final marks = RegExp(r'\{#\}|\{\}').allMatches(key).map((m) => m.group(0)!).toList();
    final b = StringBuffer('^');
    for (var i = 0; i < parts.length; i++) {
      b.write(RegExp.escape(parts[i]));
      if (i < marks.length) b.write(marks[i] == '{#}' ? r'([\d.,٠-٩]+)' : r'(.+?)');
    }
    b.write(r'$');
    re = RegExp(b.toString(), dotAll: true);
    literal = key.replaceAll(RegExp(r'\{#\}|\{\}'), '');
  }
  final List<String> out;
  late final RegExp re;
  late final String literal;
}

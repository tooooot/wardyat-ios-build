// اختيار اللغة: أسماء اللغات بخطّها ليعرفها صاحبها، وتُحفظ على الجهاز وفي حسابه فيصله كل شيء بها (الرسائل والفيديوهات لاحقاً)
import 'package:flutter/material.dart' hide Text;
import 'package:fanni/i18n/i18n.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../api.dart';
import '../main.dart' show session;

class LanguageScreen extends StatefulWidget {
  const LanguageScreen({super.key});
  @override
  State<LanguageScreen> createState() => _LanguageScreenState();
}

class _LanguageScreenState extends State<LanguageScreen> {
  late String sel = I18n.lang.value;

  Future<void> _pick(String l) async {
    setState(() => sel = l);
    await I18n.set(l);
    if (session.loggedIn) {
      try { await Api.post('/api/me/lang', {'lang': l}); } catch (_) {}
    }
    try { await (await SharedPreferences.getInstance()).setBool('lang_asked', true); } catch (_) {}
    if (mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final suggested = I18n.suggested();
    return Scaffold(
      key: const Key('language_screen'),
      appBar: AppBar(title: const Text('اللغة · Language')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        for (final e in kLangNames.entries)
          Card(
            color: sel == e.key ? const Color(0xFFE8F5E9) : null,
            child: ListTile(
              key: Key('lang_${e.key}'),
              minVerticalPadding: 14,
              title: Text(e.value, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
              subtitle: suggested == e.key && sel != e.key ? const Text('لغة جوالك · Your phone language') : null,
              trailing: sel == e.key ? const Icon(Icons.check_circle, color: Color(0xFF12805C)) : null,
              onTap: () => _pick(e.key),
            ),
          ),
      ]),
    );
  }
}

/// مرة واحدة للفني الجديد: «اختر لغتك» ما لم يختر من قبل
Future<void> maybeAskLanguage(BuildContext context) async {
  try {
    final p = await SharedPreferences.getInstance();
    if (p.getBool('lang_asked') == true || p.getString('lang') != null) return;
    await p.setBool('lang_asked', true);
    if (!context.mounted) return;
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const LanguageScreen()));
  } catch (_) {}
}

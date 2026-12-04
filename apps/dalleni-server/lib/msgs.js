// رسائل الدعوة والمهام بلغة المدعو. اللغة: ما اختارها المُرسِل للدعوة، وإلا قرينة من رمز دولة الجوال، وإلا العربية.
// المسودات تحتاج مراجعة متحدث أصلي لكل لغة.
const fs = require('fs'); const path = require('path');

const LANGS = ['ar', 'ur', 'bn', 'hi', 'en', 'fil'];
// رمز الدولة (بعد التطبيع الدولي) → لغة مقترحة. أرقام السعودية (966) لا تدل على لغة فتبقى العربية
const CC = [['92', 'ur'], ['880', 'bn'], ['91', 'hi'], ['63', 'fil'], ['977', 'hi'], ['94', 'en'], ['254', 'en'], ['256', 'en'], ['234', 'en'], ['44', 'en'], ['1', 'en']];
function inferLang(phone) {
  const p = String(phone || '').replace(/\D/g, '');
  if (p.startsWith('966') || !p) return 'ar';
  for (const [c, l] of CC) if (p.startsWith(c)) return l;
  return 'ar';
}

const SUP = (n) => ({
  ar: 'أضفتك مشرف منطقة في «معلم»: تضيف محلات منطقتك وتتابعها.',
  ur: 'ہم نے آپ کو «معلّم» میں علاقے کا سپروائزر بنایا ہے: آپ اپنے علاقے کی دکانیں شامل کریں گے اور ان کا فالو اپ کریں گے۔',
  bn: 'আমরা আপনাকে «মুআল্লিম»-এ এলাকার সুপারভাইজার করেছি: আপনি আপনার এলাকার দোকান যোগ করবেন ও অনুসরণ করবেন।',
  hi: 'हमने आपको «मुअल्लिम» में इलाके का सुपरवाइज़र बनाया है: आप अपने इलाके की दुकानें जोड़ेंगे और उनका फ़ॉलो-अप करेंगे।',
  en: 'We added you as an area supervisor in "Mu\'allim": you add the shops of your area and follow them up.',
  fil: 'Idinagdag ka namin bilang area supervisor sa "Mu\'allim": idadagdag mo ang mga tindahan sa lugar mo at susubaybayan mo sila.',
});
const FIRST = {
  shop: {
    ar: 'أضفنا محلكم في «معلم»: تصلكم طلبات الصيانة وتضيفون فنييكم.',
    ur: 'ہم نے آپ کی دکان «معلّم» میں شامل کر دی ہے: آپ کو مرمت کے آرڈر ملیں گے اور آپ اپنے فنی شامل کریں گے۔',
    bn: 'আমরা আপনার দোকান «মুআল্লিম»-এ যোগ করেছি: আপনি রক্ষণাবেক্ষণের অর্ডার পাবেন এবং নিজের টেকনিশিয়ান যোগ করবেন।',
    hi: 'हमने आपकी दुकान «मुअल्लिम» में जोड़ दी है: आपको मरम्मत के ऑर्डर मिलेंगे और आप अपने तकनीशियन जोड़ेंगे।',
    en: 'We added your shop to "Mu\'allim": you will receive maintenance orders and add your technicians.',
    fil: 'Idinagdag namin ang tindahan mo sa "Mu\'allim": makakatanggap ka ng mga order sa maintenance at magdadagdag ka ng mga technician.',
  },
  worker: {
    ar: 'أضفتك فنياً في «معلم»: تصلك طلبات صيانة قريبة منك.',
    ur: 'ہم نے آپ کو «معلّم» میں فنی کے طور پر شامل کیا ہے: آپ کے قریب کے مرمت کے آرڈر آپ کو ملیں گے۔',
    bn: 'আমরা আপনাকে «মুআল্লিম»-এ টেকনিশিয়ান হিসেবে যোগ করেছি: আপনার কাছের রক্ষণাবেক্ষণ অর্ডার আপনি পাবেন।',
    hi: 'हमने आपको «मुअल्लिम» में तकनीशियन के रूप में जोड़ा है: आपके पास के मरम्मत ऑर्डर आपको मिलेंगे।',
    en: 'We added you as a technician in "Mu\'allim": you will get maintenance orders near you.',
    fil: 'Idinagdag ka namin bilang technician sa "Mu\'allim": makakatanggap ka ng mga order sa maintenance na malapit sa iyo.',
  },
  est: {
    ar: 'عمالكم مسجّلون في «معلم». من لوحة مؤسستكم تتابعونهم وتضيفون وتوقفون.',
    ur: 'آپ کے کارکن «معلّم» میں رجسٹر ہیں۔ اپنے ادارے کے پینل سے ان کا فالو اپ کریں، شامل کریں اور روکیں۔',
    bn: 'আপনার কর্মীরা «মুআল্লিম»-এ নিবন্ধিত। প্রতিষ্ঠানের প্যানেল থেকে তাদের অনুসরণ করুন, যোগ করুন ও স্থগিত করুন।',
    hi: 'आपके कर्मचारी «मुअल्लिम» में पंजीकृत हैं। अपनी संस्था के पैनल से उन्हें फ़ॉलो करें, जोड़ें और रोकें।',
    en: 'Your workers are registered in "Mu\'allim". From your establishment panel you follow them, add and pause them.',
    fil: 'Nakarehistro ang mga manggagawa mo sa "Mu\'allim". Sa panel ng establisimyento mo, masusubaybayan, maidaragdag at mapapahinto mo sila.',
  },
};
const W = {
  hello: { ar: (n) => `السلام عليكم ${n} 👋`, ur: (n) => `السلام علیکم ${n} 👋`, bn: (n) => `আসসালামু আলাইকুম ${n} 👋`, hi: (n) => `अस्सलामु अलैकुम ${n} 👋`, en: (n) => `Peace be upon you ${n} 👋`, fil: (n) => `Assalamu alaikum ${n} 👋` },
  from: { ar: 'من', ur: 'منجانب', bn: 'প্রেরক', hi: 'की ओर से', en: 'From', fil: 'Mula kay' },
  video: { ar: 'مقطع قصير', ur: 'مختصر ویڈیو', bn: 'ছোট ভিডিও', hi: 'छोटा वीडियो', en: 'Short video', fil: 'Maikling video' },
  link: { ar: 'ثم اضغط رابطك الخاص (لا تشاركه)', ur: 'پھر اپنے ذاتی لنک پر دبائیں (کسی کو نہ دیں)', bn: 'তারপর আপনার ব্যক্তিগত লিঙ্কে চাপ দিন (কাউকে দেবেন না)', hi: 'फिर अपने निजी लिंक पर दबाएँ (किसी को न दें)', en: 'Then tap your private link (do not share it)', fil: 'Pagkatapos, pindutin ang iyong pribadong link (huwag ibahagi)' },
  linked: { ar: (r) => `تم ربط حسابك في «معلم». هذا شرح ${r} خطوة خطوة.`, ur: (r) => `آپ کا اکاؤنٹ «معلّم» میں جڑ گیا۔ یہ ${r} کی مرحلہ وار وضاحت ہے۔`, bn: (r) => `আপনার অ্যাকাউন্ট «মুআল্লিম»-এ যুক্ত হয়েছে। এটি ${r} ধাপে ধাপে ব্যাখ্যা।`, hi: (r) => `आपका खाता «मुअल्लिम» में जुड़ गया। यह ${r} का चरण-दर-चरण विवरण है।`, en: (r) => `Your account is linked in "Mu'allim". This explains ${r} step by step.`, fil: (r) => `Naka-link na ang account mo sa "Mu'allim". Ito ang paliwanag ng ${r} hakbang-hakbang.` },
  start: { ar: 'ثم افتح التطبيق وابدأ.', ur: 'پھر ایپ کھولیں اور شروع کریں۔', bn: 'তারপর অ্যাপ খুলে শুরু করুন।', hi: 'फिर ऐप खोलें और शुरू करें।', en: 'Then open the app and start.', fil: 'Pagkatapos, buksan ang app at magsimula.' },
};
const ROLE = {
  supervisor: { ar: 'مهامك مشرفاً', ur: 'سپروائزر کے طور پر آپ کے کام', bn: 'সুপারভাইজার হিসেবে আপনার কাজ', hi: 'सुपरवाइज़र के रूप में आपके काम', en: 'your tasks as a supervisor', fil: 'ang mga gawain mo bilang supervisor' },
  shop: { ar: 'مهام المحل', ur: 'دکان کے کام', bn: 'দোকানের কাজ', hi: 'दुकान के काम', en: 'the shop tasks', fil: 'ang mga gawain ng tindahan' },
  worker: { ar: 'مهامك فنياً', ur: 'فنی کے طور پر آپ کے کام', bn: 'টেকনিশিয়ান হিসেবে আপনার কাজ', hi: 'तकनीशियन के रूप में आपके काम', en: 'your tasks as a technician', fil: 'ang mga gawain mo bilang technician' },
  est: { ar: 'مهام المؤسسة', ur: 'ادارے کے کام', bn: 'প্রতিষ্ঠানের কাজ', hi: 'संस्था के काम', en: 'the establishment tasks', fil: 'ang mga gawain ng establisimyento' },
};

/** اسم ملف الفيديو بلغة المدعو إن وُجد، وإلا العربي */
function videoFor(base, lang, publicDir) {
  if (lang !== 'ar') { const f = `${base}-${lang}.mp4`; try { if (fs.existsSync(path.join(publicDir, 'v', f))) return f.replace(/\.mp4$/, ''); } catch (_) {} }
  return base;
}

module.exports = { LANGS, inferLang, SUP, FIRST, W, ROLE, videoFor };

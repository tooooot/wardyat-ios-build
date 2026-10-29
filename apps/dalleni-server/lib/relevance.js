// صلة المحل بالحرفة المنزلية: محلات السيارات والبطاريات تأتي من البحث الآلي (كهربائي سيارات...) ولا تصلح مرشحة
const AUTO = /سيار|سيّار|ميكانيك|ميكا\b|بطاري|كفر|إطار|اطار|زيوت|عفش|سمكر|ونش|\bcars?\b|\bauto\b|battery|batteries|\btires?\b|\btyres?\b|motors?|garage|automotive/i;
const MOBILE_HOME = /متنقل/;
const unfit = (name) => { const n = String(name || ''); return AUTO.test(n) && !(MOBILE_HOME.test(n) && !/كهربائي سيار|مركز/.test(n)); };

// كلمات كل حرفة في اسم المحل: +1 اسمه يحمل حرفته، -1 يحمل حرفة أخرى فقط، 0 محايد
const KW = {
  ac: /مكيف|تكييف|تكيف|تبريد|فريون|هفاك|hvac|air\s*cond|\ba\/c\b/i,
  plumbing: /سباك|سباكة|صحي|مواسير|تسليك|بلمبر|plumb|sanitary/i,
  electric: /كهرب|تمديدات|إضاءة|اضاءة|انارة|إنارة|electric|lighting/i,
  paint: /دهان|دهانات|بويات|بوية|طلاء|paint/i,
  carpentry: /نجار|نجارة|خشب|أخشاب|اخشاب|carpent|wood/i,
};
const craftFit = (name, craft) => {
  const n = String(name || ''); if (!KW[craft]) return 0;
  if (KW[craft].test(n)) return 1;
  return Object.entries(KW).some(([c, re]) => c !== craft && re.test(n)) ? -1 : 0;
};
// رابط موقع المحل لتتأكد الإدارة منه: بمعرّف المكان إن وُجد (يُحفظ دائماً)، وإلا بإحداثياته
const mapUrl = (s) => s && s.placeId ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.name || 'محل')}&query_place_id=${encodeURIComponent(s.placeId)}`
  : s && s.lat != null && s.lng != null ? `https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}` : null;
module.exports = { unfit, craftFit, mapUrl };

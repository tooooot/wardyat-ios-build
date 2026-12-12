// خطوات الفني التلقائية من موقعه (قرار 2026-12-12: تقليل الضغطات): «في الطريق» إذا ابتعد عن مكانه، و«وصل» إذا اقترب من العميل.
// الأزرار اليدوية تبقى احتياطاً (GPS ضعيف). تُحسب هنا فقط؛ تطبيق الانتقال في server.js كما في المسار اليدوي.
const MOVE_M = Number(process.env.AUTO_MOVE_M || 150);     // ابتعاد عن أول موقع بعد القبول = «في الطريق»
const ARRIVE_M = Number(process.env.AUTO_ARRIVE_M || 150); // قرب من العميل = «وصل» (أشد من حدّ الزر اليدوي 250 م)

const meters = (a, b) => {
  const R = 6371000, rad = (x) => (x * Math.PI) / 180, dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

// يعيد قائمة الانتقالات بالترتيب ([] إن لم يتغير شيء) ويحدّث r.trk0 (أول موقع بعد القبول)
function decide(r, w) {
  if (!r || !w || w.lat == null || w.lng == null || r.lat == null || r.lng == null) return [];
  if (!['assigned', 'enroute'].includes(r.status) || r.noAuto) return [];
  const here = { lat: Number(w.lat), lng: Number(w.lng) };
  const dist = Math.round(meters(here, { lat: Number(r.lat), lng: Number(r.lng) }));
  const out = [];
  if (r.status === 'assigned') {
    if (!r.trk0) { r.trk0 = { ...here, at: Date.now() }; }
    const moved = meters(r.trk0, here);
    if (dist <= ARRIVE_M) out.push({ to: 'enroute' }, { to: 'arrived', distM: dist });   // كان عند العميل أصلاً
    else if (moved >= MOVE_M) out.push({ to: 'enroute' });
  } else if (r.status === 'enroute' && dist <= ARRIVE_M) out.push({ to: 'arrived', distM: dist });
  return out;
}

module.exports = { decide, meters, MOVE_M, ARRIVE_M };

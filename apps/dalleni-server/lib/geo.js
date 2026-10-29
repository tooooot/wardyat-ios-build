const R = 6371;
const rad = (d) => (d * Math.PI) / 180;

function km(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// موقع تقريبي قبل قبول العرض: تقريب إلى ~300م مع إزاحة ثابتة لكل معرّف
function approx(p, seed) {
  let h = 0;
  for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const dx = ((h % 1000) / 1000 - 0.5) * 0.004;
  const dy = (((h >> 10) % 1000) / 1000 - 0.5) * 0.004;
  return { lat: Math.round((p.lat + dy) * 300) / 300, lng: Math.round((p.lng + dx) * 300) / 300 };
}

function normPhone(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0') && d.length === 10) d = '966' + d.slice(1);
  if (d.length === 9 && d.startsWith('5')) d = '966' + d;
  return /^9665\d{8}$/.test(d) ? d : null;
}

module.exports = { km, approx, normPhone };

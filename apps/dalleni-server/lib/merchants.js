// تجار مرشَّحون للاستثمار في حيّ: أصحاب محلات مواد وشركات راسخة (من بيانات المحلات المكتشفة والمصنَّفة بالذكاء الاصطناعي).
// الترتيب بحجم النشاط العام (عدد التقييمات والتقدير) وتعدد الحرف؛ لا نعرف رأس مالهم ولا رغبتهم، فهم مرشَّحون للاتصال فقط.
const store = require('./store');
const districts = require('./districts');
const relevance = require('./relevance');
const { km } = require('./geo');
const mobile = (p) => /^9665\d{8}$/.test(String(p || ''));
const CLS = { material_store: 'محل مواد', company: 'شركة / مؤسسة' };

function list({ districtId, city, limit = 40 } = {}) {
  const d = store.data(); const dd = districtId ? (d.districts || {})[districtId] : null;
  const jr = new Set(Object.values(d.journeyContacts || {}).map((c) => c.phone).filter(Boolean));
  const taken = new Set(Object.values(d.partners || {}).map((p) => p.phone).filter(Boolean));
  const by = {};
  for (const s of Object.values(d.shops || {})) {
    if (!s.ai || !CLS[s.ai.cls] || !mobile(s.phone) || s.optedOut || s.status === 'suspended' || relevance.unfit(s.name)) continue;
    if (city && s.city !== city) continue;
    const g = (by[s.phone] = by[s.phone] || { phone: s.phone, shops: [] }); g.shops.push(s);
  }
  const rows = Object.values(by).map((g) => {
    const main = g.shops.slice().sort((a, b) => (b.ratingCount || 0) - (a.ratingCount || 0))[0];
    const rc = Math.max(...g.shops.map((s) => s.ratingCount || 0)), rt = main.rating || 0;
    const crafts = [...new Set(g.shops.map((s) => s.craft))];
    const company = g.shops.some((s) => s.ai.cls === 'company');
    const dist = dd ? Math.round(km(dd, main) * 10) / 10 : null;
    const reasons = [];
    if (rc >= 100) reasons.push(`نشاط كبير: ${rc} تقييماً`); else if (rc >= 30) reasons.push(`نشاط جيد: ${rc} تقييماً`); else reasons.push(rc ? `${rc} تقييماً فقط` : 'بلا تقييمات');
    if (rt >= 4.2) reasons.push(`سمعة عالية ${rt}`); else if (rt && rt < 3.6) reasons.push(`سمعة متوسطة ${rt}`);
    if (crafts.length > 1) reasons.push(`يخدم ${crafts.length} حرف`);
    if (company) reasons.push('شركة أو مؤسسة');
    if (dist != null) reasons.push(`${dist} كم عن مركز الحي`);
    // الدرجة: حجم النشاط (لوغاريتمي) + السمعة + التنوع + الكيان، وتُخصم المسافة من حي الهدف
    const score = Math.round((Math.log10(1 + rc) * 22 + rt * 6 + (crafts.length - 1) * 6 + (company ? 8 : 0) - (dist != null ? Math.min(dist, 15) * 1.2 : 0)) * 10) / 10;
    const near = districts.nearest(main);
    return { name: main.name.replace(/\s+/g, ' ').slice(0, 70), phone: g.phone, kind: CLS[main.ai.cls], crafts, rating: rt || null, reviews: rc, district: near ? near.name : null, km: dist, score, reasons, mapUrl: relevance.mapUrl(main), queued: jr.has(g.phone), partner: taken.has(g.phone), small: rc < 30 };
  }).filter((r) => !r.partner && (dd ? r.km <= 25 : true));
  return rows.sort((a, b) => b.score - a.score).slice(0, limit);
}
module.exports = { list };

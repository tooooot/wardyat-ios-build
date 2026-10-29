// تغطية المحلات الشريكة: هدف محل شريك نشط على بعد COVER_KM (الافتراضي 5 كم) أو أقل من كل حي.
// المقياس على مراكز الأحياء المسجّلة (تقريبي)، والترشيح بحثٌ جشع عن أقل عدد من المحلات المسحوبة تُغطي الأحياء المكشوفة.
const store = require('./store');
const { km } = require('./geo');
const relevance = require('./relevance');
const d = () => store.data();
const target = () => Number(process.env.COVER_KM || 5);
const CRAFT = { ac: 'مكيفات وتبريد', plumbing: 'سباكة وأدوات صحية', electric: 'كهرباء وإنارة', paint: 'دهانات', carpentry: 'نجارة' };
// رسالة دعوة جاهزة للنسخ (الإرسال يدوي بواتساب من المسوّق، لا بوتات)
const inviteText = (s, covers) => `السلام عليكم ورحمة الله، ${s.name}\nمن فريق تطبيق «معلم»، دليل ثقة لصيانة المنازل في جدة: فنيون موثّقو الهوية وأسعار واضحة قبل التنفيذ.\nنبحث عن محل ${CRAFT[s.craft] || 'صيانة'} موثوق في ${covers.length > 1 ? 'أحياء' : 'حي'} ${covers.join('، ')} ليكون «شريك منطقة» عندنا:\n• تصلك طلبات الصيانة في حيّك أولاً.\n• تضيف عمالك وتتابعهم من لوحة خاصة بمحلك، ولك 5 ريال على كل عمل ينجزه عامل أضفته.\n• تضع باركود معلم في محلك، ولك 5 ريال على كل عمل لعميل جاء من باركودك.\n• التسجيل مجاني، وتظهر العمولات في كشف حسابك.\nإن أحببت أرسل لك التفاصيل وأفعّل لوحتك.`;

function report() {
  const x = d(); const R = target(); const dists = require('./districts').list();
  const parts = Object.values(x.partners || {}).filter((p) => p.status === 'active' && p.type === 'shop').map((p) => ({ p, s: x.shops[p.shopId] })).filter((e) => e.s && e.s.lat != null);
  const rows = dists.map((dd) => { let b = null; for (const e of parts) { const k = km(dd, e.s); if (!b || k < b.k) b = { k, name: e.p.name }; } return { id: dd.id, name: dd.name, nearestKm: b ? Math.round(b.k * 10) / 10 : null, nearest: b ? b.name : null, covered: !!b && b.k <= R, lat: dd.lat, lng: dd.lng }; });
  let open = dists.filter((dd) => rows.find((r) => r.id === dd.id && !r.covered));
  const taken = new Set(parts.map((e) => e.s.id));
  const cand = Object.values(x.shops).filter((s) => s.lat != null && s.phone && !s.optedOut && s.status !== 'suspended' && !taken.has(s.id) && !relevance.unfit(s.name));
  const plan = [];
  while (open.length) {
    let best = null; for (const s of cand) { const c = open.filter((dd) => km(dd, s) <= R); if (c.length && (!best || c.length > best.c.length)) best = { s, c }; }
    if (!best) break;
    const covers = best.c.map((dd) => dd.name); const text = inviteText(best.s, covers); const ph = String(best.s.phone).replace(/\D/g, '');
    plan.push({ id: best.s.id, name: best.s.name, phone: best.s.phone, craft: best.s.craft, mapUrl: relevance.mapUrl(best.s), covers, text, wa: `https://wa.me/${ph}?text=${encodeURIComponent(text)}`, contactedAt: (x.coverageContacts || {})[best.s.id] || null });
    open = open.filter((dd) => !best.c.includes(dd));
  }
  return { targetKm: R, districts: rows.length, covered: rows.filter((r) => r.covered).length, rows: rows.sort((a, b) => (a.covered - b.covered) || ((b.nearestKm || 99) - (a.nearestKm || 99))), plan, unreachable: open.map((dd) => dd.name) };
}
function mark(id, undo) {
  const x = d(); if (!x.shops[id]) return false; x.coverageContacts = x.coverageContacts || {};
  if (undo) delete x.coverageContacts[id]; else x.coverageContacts[id] = Date.now();
  store.save(); return true;
}
module.exports = { report, target, mark, inviteText };

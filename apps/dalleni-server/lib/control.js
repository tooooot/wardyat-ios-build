// ضبط العمالة: إثبات الوصول، مؤشر الشك، المباشر للمحل، ضمان الخدمة ورصيد التعويض
const store = require('./store');
const { km } = require('./geo');
const d = () => store.data();
const DAY = 24 * 3600 * 1000;

const arrivalM = () => Number(process.env.ARRIVAL_M || 250);
const warrantyDays = () => Number(process.env.WARRANTY_DAYS || 7);
const fundPerOrder = () => Number(process.env.FUND_PER_ORDER || 1);

// وصل الفني فعلاً؟ يُقاس بموقعه الأخير (أحدث من دقيقتين) أو الذي أرسله مع الطلب
function checkArrival(r, w, body) {
  // بديل الموقع: الرمز المكوّن من 4 أرقام الذي يراه العميل في تطبيقه (للمباني الطويلة وضعف GPS). خمس محاولات فقط
  if (body && body.code != null && String(body.code).trim() !== '') {
    r.codeTries = (r.codeTries || 0) + 1;
    if (r.codeTries > 5) return { ok: false, error: 'تجاوزت عدد المحاولات، اطلب من العميل المساعدة' };
    if (String(body.code).trim() === String(r.arrivalCode)) return { ok: true, distM: null, by: 'code' };
    return { ok: false, error: `الرمز غير صحيح (محاولة ${r.codeTries} من 5)` };
  }
  const lat = Number(body && body.lat); const lng = Number(body && body.lng);
  const here = Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : (w.lat != null && Date.now() - (w.lastSeen || 0) < 2 * 60 * 1000 ? { lat: w.lat, lng: w.lng } : null);
  if (!here) return { ok: false, error: 'فعّل الموقع ليتأكد التطبيق من وصولك' };
  const m = Math.round(km(r, here) * 1000);
  if (m > arrivalM()) return { ok: false, error: `لم تصل بعد، أنت على بعد ${m} م من العميل. إن كان الموقع غير دقيق اطلب من العميل رمز الوصول`, canUseCode: true };
  return { ok: true, distM: m };
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

// مؤشر الشك لفني: نسبة المعاينات المجانية، إلغاءات بعد الوصول، فواتير أقل بكثير من المتوسط، تكرار عميل بلا فاتورة، ونزاعات
function suspicion(w) {
  const rs = Object.values(d().requests).filter((r) => r.assignedWorkerId === w.id && !r.test && !r.internal);
  const done = rs.filter((r) => r.status === 'done'); const reasons = []; let score = 0;
  const free = done.filter((r) => r.paymentMethod === 'none');
  if (done.length >= 4 && free.length / done.length >= 0.5) { score += 2; reasons.push(`معاينات مجانية ${free.length} من ${done.length}`); }
  const cancelled = rs.filter((r) => r.status === 'cancelled' && r.arrivedAt);
  if (cancelled.length >= 2) { score += cancelled.length; reasons.push(`إلغاء بعد الوصول ${cancelled.length} مرة`); }
  const peers = Object.values(d().requests).filter((r) => r.craft === w.craft && r.status === 'done' && r.price > 0 && !r.test && !r.internal).map((r) => r.price);
  if (peers.length >= 5) {
    const med = median(peers); const low = done.filter((r) => r.price > 0 && r.price < med * 0.5);
    if (low.length >= 3) { score += 2; reasons.push(`فواتير أقل من نصف المتوسط ${low.length} مرات`); }
  }
  const byCust = {}; for (const r of free) byCust[r.customerId] = (byCust[r.customerId] || 0) + 1;
  const rep = Object.values(byCust).filter((n) => n >= 2).length;
  if (rep) { score += 2 * rep; reasons.push('عميل تكررت زيارته بلا فاتورة'); }
  const disputes = rs.filter((r) => (r.disputes || []).length).length;
  if (disputes) { score += disputes; reasons.push(`بلاغات ${disputes}`); }
  return { score, level: score >= 4 ? 'high' : score >= 2 ? 'watch' : 'ok', reasons };
}

// ما يراه المحل عن عماله الآن: الحالة والموقع (للمتصل أو صاحب المهمة فقط) والمهمة الجارية
function live(p, workersOf) {
  const reqs = Object.values(d().requests);
  return workersOf(p).map((w) => {
    const job = reqs.find((r) => r.assignedWorkerId === w.id && ['assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working', 'awaiting_payment'].includes(r.status));
    const fresh = Date.now() - (w.lastSeen || 0) < 3 * 60 * 1000;
    const visible = !!(job || (w.online && fresh));
    const out = { id: w.id, name: w.name, craft: w.craft, phone: w.phone, verified: !!w.verified, online: !!(w.online && fresh), state: job ? 'busy' : (w.online && fresh) ? 'free' : 'offline', lastSeen: w.lastSeen || null,
      lat: visible ? w.lat : null, lng: visible ? w.lng : null, suspicion: suspicion(w) };
    if (job) {
      out.job = { id: job.id, status: job.status, craft: job.craft, createdAt: job.createdAt };
      if (['assigned', 'enroute'].includes(job.status) && w.lat != null) { out.job.distanceM = Math.round(km(job, w) * 1000); out.job.late = job.assignedAt && Date.now() - job.assignedAt > 30 * 60 * 1000 && job.status !== 'arrived'; }
      if (job.arrivalProof) out.job.arrivalM = job.arrivalProof.distM;
    }
    return out;
  });
}

// ضمان الخدمة: يفتحه العميل خلال المدة على طلب مدفوع، ويجمّد حصة الكفيل لذلك الطلب حتى القرار
function fund() { const x = d(); x.fund = x.fund || { in: 0, out: 0, claims: [] }; return x.fund; }
function onDone(r) { if (r.price > 0) { fund().in += fundPerOrder(); r.warrantyUntil = Date.now() + warrantyDays() * DAY; } }
function claim(r, text) {
  if (r.status !== 'done' || !(r.price > 0)) return { ok: false, error: 'الضمان للطلبات المدفوعة فقط' };
  if (!r.warrantyUntil || Date.now() > r.warrantyUntil) return { ok: false, error: 'انتهت مدة الضمان' };
  const f = fund(); if (f.claims.some((c) => c.requestId === r.id)) return { ok: false, error: 'سبق فتح بلاغ ضمان لهذا الطلب' };
  const c = { id: store.id('g'), requestId: r.id, workerId: r.assignedWorkerId, text: String(text || '').slice(0, 500), at: Date.now(), status: 'open', paid: 0 };
  f.claims.push(c);
  for (const e of (d().ledger || []).filter((x) => x.requestId === r.id && x.status === 'accrued')) { e.status = 'held'; e.heldFor = c.id; }
  store.save(); return { ok: true, claim: c };
}
function resolveClaim(id, { outcome, amount, note }) {
  const f = fund(); const c = f.claims.find((x) => x.id === id); if (!c || c.status !== 'open') return { ok: false, error: 'غير موجود أو محسوم' };
  const es = (d().ledger || []).filter((x) => x.heldFor === id);
  if (outcome === 'split') {   // حُسمت بتعويض مقسّم على الأطراف: تُفك الحصص ولا يُصرف من الصندوق
    for (const e of es) { e.status = 'accrued'; delete e.heldFor; }
    c.status = 'upheld'; c.paid = 0; c.note = String(note || '').slice(0, 300); c.resolvedAt = Date.now(); c.split = true; store.save(); return { ok: true, claim: c };
  }
  if (outcome === 'upheld') {   // الضمان مستحق: يُصلح الكفيل مجاناً، ويُعوَّض العميل من الرصيد عند الحاجة، وتسقط حصة الكفيل
    const amt = Math.max(0, Math.min(Number(amount) || 0, f.in - f.out, Number(process.env.CLAIM_CAP || 200)));
    f.out += amt; c.paid = amt; for (const e of es) e.status = 'void';
  } else for (const e of es) { e.status = 'accrued'; delete e.heldFor; }
  c.status = outcome === 'upheld' ? 'upheld' : 'rejected'; c.note = String(note || '').slice(0, 300); c.resolvedAt = Date.now(); store.save(); return { ok: true, claim: c };
}
function claimsOf(p, workersOf) { const ids = new Set(workersOf(p).map((w) => w.id)); return fund().claims.filter((c) => ids.has(c.workerId)); }

// بعد حذف طلبات الاختبار: يسقط ما تعلّق بها من بلاغات وعمولات ودفتر، ويُعاد حساب رصيد الضمان من الطلبات الباقية
function reconcile() {
  const x = d(); const f = fund(); const has = (id) => !!x.requests[id];
  f.claims = f.claims.filter((c) => has(c.requestId));
  x.commissions = (x.commissions || []).filter((c) => has(c.requestId));
  x.ledger = (x.ledger || []).filter((l) => has(l.requestId));
  f.in = Object.values(x.requests).filter((r) => r.warrantyUntil).length * fundPerOrder();
  f.out = f.claims.reduce((a, c) => a + (c.paid || 0), 0);
}

module.exports = { reconcile, arrivalM, warrantyDays, checkArrival, suspicion, live, onDone, claim, resolveClaim, claimsOf, fund };

// منطق مشترك بين صفحات الويب ووكيل واتساب
const crypto = require('crypto');
const store = require('./store');
const engine = require('./engine');

const crypto6 = () => crypto.randomBytes(4).toString('hex').slice(0, 6).toUpperCase();

function slugify(name) {
  const base = (String(name).trim().replace(/\s+/g, '-').replace(/[^\p{L}\p{N}-]/gu, '') || 'fanni').slice(0, 24);
  let s = base; let i = 1;
  while (Object.values(store.data().workers).some((w) => w.slug === s)) s = `${base}-${++i}`;
  return s;
}

// ترشيح عامل لطلب من محل (نفس المسار للصفحة ولوكيل واتساب)
function nominate({ ref, shop, req, name, phone, eta }) {
  const d = store.data();
  let w = Object.values(d.workers).find((x) => x.phone === phone);
  if (!w) {
    w = { id: store.id('w'), phone, name, craft: req.craft, slug: slugify(name), claimed: false, verified: false, online: false, jobs: 0, rating: 0, ratingCount: 0,
      nominatedBy: shop.id, inviteToken: store.token(), inviteCode: crypto6(), createdAt: Date.now() };
    d.workers[w.id] = w;
  }
  const pt = require('./partners').byShop(shop.id); if (pt && !w.partnerId) { w.partnerId = pt.id; w.partnerSince = Date.now(); }
  ref.status = 'nominated'; ref.workerId = w.id; ref.etaMin = Math.min(180, Math.max(5, Number(eta) || 30)); ref.nominatedAt = Date.now();
  shop.responses = (shop.responses || 0) + 1;
  if (req.status === 'searching' || req.status === 'waiting') { req.status = 'searching'; req.deadline = Math.max(req.deadline, Date.now() + 15 * 60000); }
  if (!w.inviteToken) w.inviteToken = store.token();
  if (!w.inviteCode) w.inviteCode = crypto6();
  engine.event(req, 'nominated', `رشّح ${shop.name} العامل ${w.name}`);
  store.save();
  return w;
}

module.exports = { crypto6, slugify, nominate };

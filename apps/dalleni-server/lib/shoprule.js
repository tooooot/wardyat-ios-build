// «لا فني بلا محل» (REQUIRE_SHOP=1): يسجّل الفني بحرية، لكنه لا يظهر للعملاء ولا يعمل حتى يقبله محل.
// يُربط آلياً بأقرب محل وافق على الانضمام (سجّل بنفسه أو اعتمده المدير بعد 2026-11-29)، ويبقى autoPlaced حتى يقبله المحل من لوحته.
const store = require('./store');

const on = () => process.env.REQUIRE_SHOP === '1';
const d = () => store.data();
// المؤسسة (REQUIRE_EST=1): صاحبة إقامة العامل مسجَّلة، فتحت لوحتها، ولم توقفه
function estOk(w) {
  if (process.env.REQUIRE_EST !== '1' || w.test) return true;
  const e = w.estId && (d().establishments || {})[w.estId];
  return !!(e && e.confirmedAt && e.status !== 'suspended' && !w.estPaused);
}
const shopOk = (w) => shopPart(w) && estOk(w);
function shopPart(w) {
  if (!on() || w.test) return true;
  const p = w.partnerId && !w.partnerRemoved && (d().partners || {})[w.partnerId];
  return !!(p && p.status === 'active' && !w.autoPlaced);
}
// محل يقبل أن يُربط به فنيون آلياً: لا نربط بسجلات أنشأناها دون موافقة أصحابها
const consenting = (p) => !(p.ownerLeft && !p.userId) && (!on() || !!(p.consent || ((d().shops || {})[p.shopId] || {}).source === 'signup'));
// من وُثّق بلا محل يُعلَّق (يرجع حين يقبله محل)
function enforce() {
  if (!on() && process.env.REQUIRE_EST !== '1') return 0;
  let n = 0;
  for (const w of Object.values(d().workers)) if (w.verified && !shopOk(w)) { w.verified = false; w.online = false; w.heldForShop = Date.now(); n++; }
  if (n) store.save();
  return n;
}

module.exports = { on, shopOk, shopPart, estOk, consenting, enforce };

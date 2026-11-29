// «لا فني بلا محل» (REQUIRE_SHOP=1): يسجّل الفني بحرية، لكنه لا يظهر للعملاء ولا يعمل حتى يقبله محل.
// يُربط آلياً بأقرب محل وافق على الانضمام (سجّل بنفسه أو اعتمده المدير بعد 2026-11-29)، ويبقى autoPlaced حتى يقبله المحل من لوحته.
const store = require('./store');

const on = () => process.env.REQUIRE_SHOP === '1';
const d = () => store.data();
function shopOk(w) {
  if (!on() || w.test) return true;
  const p = w.partnerId && !w.partnerRemoved && (d().partners || {})[w.partnerId];
  return !!(p && p.status === 'active' && !w.autoPlaced);
}
// محل يقبل أن يُربط به فنيون آلياً: لا نربط بسجلات أنشأناها دون موافقة أصحابها
const consenting = (p) => !on() || !!(p.consent || ((d().shops || {})[p.shopId] || {}).source === 'signup');
// من وُثّق بلا محل يُعلَّق (يرجع حين يقبله محل)
function enforce() {
  if (!on()) return 0;
  let n = 0;
  for (const w of Object.values(d().workers)) if (w.verified && !shopOk(w)) { w.verified = false; w.online = false; w.heldForShop = Date.now(); n++; }
  if (n) store.save();
  return n;
}

module.exports = { on, shopOk, consenting, enforce };

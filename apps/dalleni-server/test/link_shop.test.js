const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
process.env.DATA_DIR = fs.mkdtempSync(require('os').tmpdir() + '/lk-');
const store = require('../lib/store');
const partners = require('../lib/partners');
const shoprule = require('../lib/shoprule');
const account = require('../lib/account');
const actions = require('../lib/actions');

test('محل له حساب يقبل بنفسه، وبلا حساب يُربط مباشرة، وحذف صاحبه يوقف ترشيحه الآلي', () => {
  process.env.REQUIRE_SHOP = '1';
  const d = store.data();
  d.shops.s1 = { id: 's1', name: 'محل', phone: '966500000011', lat: 21.5, lng: 39.1, source: 'signup' };
  const p = partners.create({ name: 'محل', phone: '966500000011', type: 'shop', shopId: 's1' });
  const w = d.workers.w1 = { id: 'w1', name: 'فني', phone: '966500000012', craft: 'ac', claimed: true, verified: false, createdAt: Date.now() };
  assert.strictEqual(partners.hasAccount(p), false);
  partners.linkTo(w, p, true, 'المالك');
  assert.ok(shoprule.shopPart(w) && !w.autoPlaced);
  const u = d.users.u1 = { id: 'u1', name: 'صاحب', phone: p.phone, role: 'customer' }; p.userId = 'u1';
  assert.strictEqual(partners.hasAccount(p), true);
  partners.linkTo(w, p, false, 'المالك');
  assert.strictEqual(shoprule.shopPart(w), false);
  account.remove(u, { by: 'المالك' });
  assert.ok(p.ownerLeft && !p.userId);
  assert.strictEqual(shoprule.consenting(p), false);
});

test('الفني الجديد بطاقة في أعلى «اليوم»', () => {
  const r = actions.compute({ role: 'owner', name: 'المالك' }, { inScope: () => true, userInScope: () => true });
  assert.strictEqual(r.cards[0].key, 'newworker');
});

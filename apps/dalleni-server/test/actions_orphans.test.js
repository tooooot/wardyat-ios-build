// كل فني خارج الشجرة (بلا محل) له بطاقة عند المالك في «اليوم».
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-actorph-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_EMAILS: 'boss@example.com' });
const store = require('../lib/store'); const actions = require('../lib/actions');
const scope = { inScope: () => true, userInScope: () => true };

test('فني موثّق بلا محل، وفني أزاله محله: بطاقة «فنيون بلا محل» للمالك، ولا تُعدّ من له محل', () => {
  const d = store.data();
  d.partners = d.partners || {}; d.workers = d.workers || {};
  d.partners.p1 = { id: 'p1', name: 'محل', status: 'active', phone: '966500000001' };
  d.workers.w1 = { id: 'w1', name: 'سالم', claimed: true, verified: true, userId: 'u1' };
  d.workers.w2 = { id: 'w2', name: 'ماجد', claimed: true, verified: true, userId: 'u2', partnerId: 'p1', partnerRemoved: true };
  d.workers.w3 = { id: 'w3', name: 'نبيل', claimed: true, verified: true, userId: 'u3', partnerId: 'p1' };
  const c = actions.compute({ role: 'owner' }, scope).cards.find((x) => x.key === 'orphans');
  assert.ok(c, 'لا بطاقة'); assert.equal(c.count, 2); assert.ok(!c.tops.includes('نبيل'));
});

test('مؤسسة تنتظر اعتماد المالك: بطاقة عنده، وتظهر في الشجرة مع فنيّيها ولا يُحسب فنيّها «بلا محل»', () => {
  const d = store.data();
  d.establishments = { e1: { id: 'e1', name: 'مؤسسة النخبة', phone: '966500000002' } };
  d.workers.w4 = { id: 'w4', name: 'هاني', claimed: true, verified: true, userId: 'u4', estId: 'e1' };
  const cards = actions.compute({ role: 'owner' }, scope).cards;
  assert.equal(cards.find((x) => x.key === 'est_wait').count, 1);
  assert.ok(!cards.find((x) => x.key === 'orphans').tops.includes('هاني'));
  const t = require('../lib/tree').full().root;
  const g = t.children.find((x) => x.id === 'ests'); assert.ok(g, 'لا مجموعة مؤسسات');
  assert.equal(g.children[0].children[0].name, 'هاني');
  const free = t.children.find((x) => x.id === 'free'); assert.ok(!free || !free.children.some((x) => x.name === 'هاني'));
});

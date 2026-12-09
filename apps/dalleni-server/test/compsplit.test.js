// تقسيم التعويض 50/30/20 وتحويل التأكيد للمالك وحده
const test = require('node:test'); const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
Object.assign(process.env, { DB_FILE: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dl-cs-')), 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t' });
const store = require('../lib/store'); const cs = require('../lib/compsplit');

test('الخطة: 50/30/20 بمشرف، وبلا مشرف تعود حصته للمحل، وبلا محل تتحمل المنصة حصة المحل', () => {
  const d = store.data();
  d.partners = { p1: { id: 'p1', shopId: 's1' }, p2: { id: 'p2', shopId: 's2' }, p3: { id: 'p3' } };
  d.shops = { s1: { id: 's1', supervisorId: 'abcdef1234', phone: '966511' }, s2: { id: 's2' }, };
  d.staff = { abcdef1234xxxxxxxx: { name: 'سعد', phone: '966599' } };
  const a = cs.plan({ partnerId: 'p1' }, 100); assert.deepEqual([a.worker, a.shop, a.supervisor, a.platform], [50, 30, 20, 0]);
  const b = cs.plan({ partnerId: 'p2' }, 100); assert.deepEqual([b.worker, b.shop, b.supervisor], [50, 50, 0]);
  const c = cs.plan({ partnerId: 'p3' }, 100); assert.equal(c.worker + c.shop + c.supervisor + c.platform, 100);
  const e = cs.plan({}, 100); assert.deepEqual([e.worker, e.shop, e.platform], [50, 0, 50]);
  assert.equal(cs.plan({ partnerId: 'p1' }, 33).worker + cs.plan({ partnerId: 'p1' }, 33).shop + cs.plan({ partnerId: 'p1' }, 33).supervisor, 33);
});
test('apply: قيود الفني والمحل والمشرف مرة واحدة، وتعويض الضمان لا يُخصم', () => {
  const d = store.data(); d.ledger = []; d.commissions = [];
  const t = { id: 't1', partnerId: 'p1', workerId: 'w1', requestId: 'r1', compensation: { amount: 100, status: 'owed', charge: true } }; t.compensation.split = cs.plan(t, 100);
  cs.apply(t, 'owner'); cs.apply(t, 'owner');
  assert.equal(d.commissions.length, 1); assert.equal(d.commissions[0].amount, 50);
  assert.equal(d.ledger.length, 2); assert.equal(d.ledger.find((x) => x.kind === 'compensation').share, -30); const sup = d.ledger.find((x) => x.kind === 'supervisor'); assert.equal(sup.share, -20); assert.equal(sup.comp, true);
  const w = { id: 't2', partnerId: 'p1', workerId: 'w1', requestId: 'r1', compensation: { amount: 50, charge: false, split: cs.plan({ partnerId: 'p1' }, 50) } };
  cs.apply(w, 'owner'); assert.equal(d.ledger.length, 2, 'الضمان لا يخصم من الأطراف');
});

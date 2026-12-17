// طلبات المحل كمحادثة: يرى فقط الطلبات التي أُحيلت إليه، مع سجل أحداثها
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-pord-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0', DEV_OTP: '1' });
const { server } = require('../server');
const store = require('../lib/store'); const partners = require('../lib/partners');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const get = async (p) => { const r = await fetch(base + p); return { s: r.status, j: await r.json().catch(() => ({})) }; };

test('المحل يرى طلباته المحالة فقط ومعها الأحداث', async () => {
  const d = store.data();
  d.shops.sa = { id: 'sa', name: 'محل أ', craft: 'plumbing', phone: '966555000111', status: 'responsible', source: 'places', lat: 21.5, lng: 39.2 };
  d.shops.sb = { id: 'sb', name: 'محل ب', craft: 'plumbing', phone: '966555000222', status: 'responsible', source: 'places', lat: 21.5, lng: 39.2 };
  const pa = partners.create({ name: 'محل أ', phone: '966555000111', type: 'shop', shopId: 'sa' });
  d.requests.r1 = { id: 'r1', craft: 'plumbing', status: 'open', createdAt: 10, customerId: 'u1', referrals: ['f1'], events: [{ at: 1, type: 'open', text: 'وصل الطلب' }, { at: 2, type: 'msg', text: 'مرحبا', by: { side: 'c', name: 'سعد', role: 'عميل' } }] };
  d.requests.r2 = { id: 'r2', craft: 'plumbing', status: 'open', createdAt: 20, customerId: 'u1', referrals: ['f2'], events: [{ at: 1, type: 'open', text: 'سري لمحل آخر' }] };
  d.referrals.f1 = { id: 'f1', requestId: 'r1', shopId: 'sa', status: 'sent', token: 't1' };
  d.referrals.f2 = { id: 'f2', requestId: 'r2', shopId: 'sb', status: 'sent', token: 't2' };
  store.save();
  const tk = pa.token || (pa.panel ? pa.panel.split('/p/')[1] : null) || Object.values(d.partners).find((x) => x.shopId === 'sa').token;
  const r = await get(`/api/partner/${tk}/orders`);
  assert.equal(r.s, 200);
  assert.deepEqual(r.j.items.map((x) => x.id), ['r1']);
  assert.equal(r.j.items[0].events.length, 2);
  assert.equal(r.j.items[0].craftName.length > 0, true);
  assert.equal(JSON.stringify(r.j).includes('سري لمحل آخر'), false);
});

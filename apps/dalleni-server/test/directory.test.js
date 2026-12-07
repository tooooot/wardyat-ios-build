// كل من سجّل يظهر للمالك (خطأ 2026-12-07: عميل سجّل ولم يظهر لأنه لم يطلب)
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-dir-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
const store = require('../lib/store');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const get = async (p) => (await fetch(base + p, { headers: { 'x-admin-key': 'k' } })).json();

test('كل أنواع الحسابات تظهر في قائمتها، ولا أحد مفقود', async () => {
  const d = store.data(); const now = Date.now(); d.partners = d.partners || {}; d.establishments = d.establishments || {};
  const u = (id, extra) => { d.users[id] = { id, name: id, role: 'customer', createdAt: now, ...extra }; };
  u('cust_new', { email: 'a@x.com' }); u('cust_nophone'); u('wk'); u('wk_removed'); u('wk_unclaimed'); u('shopu'); u('shop_susp'); u('estu');
  d.workers.w1 = { id: 'w1', userId: 'wk', name: 'ف', phone: '966500000001', craft: 'ac', claimed: true, verified: true, createdAt: now };
  d.workers.w2 = { id: 'w2', userId: 'wk_removed', name: 'ف٢', phone: '966500000002', craft: 'ac', claimed: true, verified: false, partnerRemoved: now, createdAt: now };
  d.workers.w3 = { id: 'w3', userId: 'wk_unclaimed', name: 'ف٣', craft: 'ac', claimed: false, verified: true, createdAt: now };
  d.partners.p1 = { id: 'p1', userId: 'shopu', name: 'محل', phone: '966500000003', status: 'active', createdAt: now };
  d.partners.p2 = { id: 'p2', userId: 'shop_susp', name: 'محل٢', phone: '966500000004', status: 'suspended', createdAt: now };
  d.establishments.e1 = { id: 'e1', userId: 'estu', name: 'مؤسسة', phone: '966500000005', confirmedAt: now, createdAt: now };
  const c = await get('/api/admin/customers');
  for (const id of ['cust_new', 'cust_nophone']) assert.ok(c.items.some((x) => x.userId === id), 'عميل بلا طلب غير ظاهر: ' + id);
  const r = await get('/api/admin/reconcile');
  assert.deepStrictEqual(r.missing, [], JSON.stringify(r.missing));
  const rec = require('../lib/directory').recent();
  assert.ok(rec.some((x) => x.sub === 'cust_new' && x.go === 'customers'), 'لا سطر في الجرس للمسجّل الجديد');
});

// «مشرف حيّك ومسؤولو الحرف»: دليل العميل من آخر طلب له
process.env.EXPANSION = '0';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-dir-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t' });
const { server } = require('../server'); const store = require('../lib/store'); const districts = require('../lib/districts'); const partners = require('../lib/partners');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const get = async (tok, p) => { const r = await fetch(base + p, { headers: { authorization: `Bearer ${tok}` } }); return { s: r.status, j: await r.json().catch(() => ({})) }; };

test('الدليل: مشرف الحي والمحل المسؤول لكل حرفة، وفارغ بلا طلب', async () => {
  const d = store.data();
  d.users = { c1: { id: 'c1', name: 'هند', phone: '966500000001' }, c2: { id: 'c2', name: 'جديدة', phone: '966500000002' } };
  d.sessions = { t1: 'c1', t2: 'c2' };
  districts.ensure();
  d.districts.dx = { id: 'dx', name: 'حي التجربة', lat: 21.5, lng: 39.2 };
  d.shops.sx = { id: 'sx', name: 'محل النور', phone: '966555000333', craft: 'plumbing', status: 'responsible', source: 'places', lat: 21.5, lng: 39.2 };
  partners.create({ name: 'محل النور', phone: '966555000333', type: 'shop', shopId: 'sx' });
  assert.equal(districts.assign('dx', 'plumbing', 'sx').ok, true);
  d.staff = { h1: { name: 'مشرف التجربة', role: 'area', email: 'a@x.com', districts: ['dx'] }, h2: { name: 'مجرب', role: 'area', test: true, districts: ['dx'] } };
  d.requests = { r1: { id: 'r1', customerId: 'c1', craft: 'plumbing', lat: 21.5, lng: 39.2, status: 'open', createdAt: 5 } };
  store.save();
  const a = await get('t1', '/api/me/directory');
  assert.equal(a.s, 200);
  assert.equal(a.j.sup.name, 'مشرف التجربة');
  assert.equal(a.j.sup.district, 'حي التجربة');
  assert.deepEqual(a.j.leads.map((x) => [x.craft, x.shop]), [['plumbing', 'محل النور']]);
  const b = await get('t2', '/api/me/directory');
  assert.equal(b.s, 200);
  assert.equal(b.j.sup, null);
  assert.deepEqual(b.j.leads, []);
});

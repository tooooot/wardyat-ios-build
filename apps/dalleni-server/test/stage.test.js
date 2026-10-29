// المرحلة: لا يُقفل حي إلا باكتمال حرفه الخمس بمحل شريك وصورة باركود، والمالك وحده يقفل
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-stage-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'owner-k', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
const store = require('../lib/store');
const cfg = require('../lib/config');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body, tok) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-requested-with': 'dalleni', ...(tok ? { authorization: `Bearer ${tok}` } : { 'x-admin-key': 'owner-k' }) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

test('الحي الأول مفتوح وخاناته الخمس فارغة، ولا يُقفل', async () => {
  const v = (await call('GET', '/api/admin/stage')).j; assert.ok(v.current); assert.equal(v.slots.length, 5);
  assert.equal(v.canClose, false); assert.equal((await call('POST', '/api/admin/stage/close')).s, 400);
});

test('محل منضم + صورة باركود لكل حرفة ثم يُقفل ويُفتح التالي', async () => {
  const dist = require('../lib/districts'); const x = store.data(); dist.ensure();
  const cur = (await call('GET', '/api/admin/stage')).j.current.id;
  const partners = require('../lib/partners');
  for (const c of cfg.crafts.filter((k) => k.id !== 'other')) {
    const id = `s_${c.id}`; x.shops[id] = { id, name: 'محل ' + c.id, craft: c.id, phone: '966500000001', lat: 21.58, lng: 39.14 };
    x.partners = x.partners || {}; x.partners['p_' + id] = { id: 'p_' + id, name: x.shops[id].name, type: 'shop', shopId: id, status: 'active', code: id, token: id };
    x.responsibles[cur] = { ...(x.responsibles[cur] || {}), [c.id]: id };
  }
  let v = (await call('GET', '/api/admin/stage')).j; assert.equal(v.joined, 5); assert.equal(v.placed, 0); assert.equal(v.canClose, false);
  assert.equal((await call('POST', '/api/admin/stage/qr', { shopId: 's_ac', image: 'bad' })).s, 400);
  assert.equal((await call('POST', '/api/admin/stage/qr', { shopId: 'nope', image: PNG })).s, 400);
  const area = (await call('POST', '/api/admin/try', { as: 'area' })).j.token;
  for (const c of ['ac', 'plumbing', 'electric', 'paint', 'carpentry']) assert.equal((await call('POST', '/api/admin/stage/qr', { shopId: 's_' + c, image: PNG }, area)).s, 200);
  v = (await call('GET', '/api/admin/stage')).j; assert.equal(v.placed, 5); assert.equal(v.canClose, true);
  assert.equal((await call('POST', '/api/admin/stage/close', {}, area)).s, 403);   // المسوّق لا يقفل
  const r = (await call('POST', '/api/admin/stage/close')).j; assert.equal(r.ok, true);
  const v2 = (await call('GET', '/api/admin/stage')).j; assert.notEqual(v2.current.id, cur); assert.equal(v2.closedCount, 1);
  void partners;
});

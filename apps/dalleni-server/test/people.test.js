// «الأشخاص»: خطوة تالية واحدة لكل اسم، وشرح المهام بعد الارتباط
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-ppl-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', ADMIN_EMAILS: 'boss@example.com', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
const store = require('../lib/store'); const network = require('../lib/network');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body, key = 'k') => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-admin-key': key }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { s: r.status, j: await r.json().catch(() => ({})) }; };

test('مشرف: لم تُرسل ← أُرسلت ← مرتبط ← أُرسلت المهام، وفيديو كل خطوة', async () => {
  const add = (await call('POST', '/api/admin/invites', { type: 'supervisor', items: [{ name: 'سعد', phone: '0555100001' }] })).j.added[0];
  let it = (await call('GET', '/api/admin/people/supervisor')).j.items[0];
  assert.equal(it.state, 'new'); assert.doesNotMatch(decodeURIComponent(it.wa), /\/v\//);   // مراحل الدعوة (2026-12-12): الأولى تعريف ورابط فقط
  assert.match(decodeURIComponent(network.view(network.invites()[add.id]).videoWa), /\/v\/sup\.mp4/);   // والفيديو رسالة ثانية
  assert.equal((await call('POST', `/api/admin/people/supervisor/${it.id}/tasked`, {})).s, 404);   // لا مهام قبل الارتباط
  await call('POST', `/api/admin/invites/${add.id}/sent`, {});
  assert.equal((await call('GET', '/api/admin/people/supervisor')).j.items[0].state, 'sent');
  store.data().users.u1 = { id: 'u1', email: 's@example.com', emailVerified: true, name: 'u1', role: 'customer', createdAt: 1 };
  assert.equal(network.bind(add.link.split('/l/')[1], store.data().users.u1, { email: 's@example.com', email_verified: true }, { identityFor: () => null, ua: 't' }).ok, true);
  const list = (await call('GET', '/api/admin/people/supervisor')).j.items;
  assert.equal(list.length, 1); it = list[0];
  assert.equal(it.state, 'linked'); assert.equal(it.inviteId, null); assert.match(decodeURIComponent(it.wa), /\/v\/guide-sup\.mp4/);
  const after = await call('POST', `/api/admin/people/supervisor/${it.id}/tasked`, {});
  assert.equal(after.s, 200); assert.equal(after.j.items[0].state, 'tasked');
});

test('كل دور له قائمة، والمقاطع مفتوحة بلا دخول', async () => {
  for (const r of ['shop', 'worker', 'est']) assert.equal((await call('GET', `/api/admin/people/${r}`)).s, 200);
  assert.equal((await call('GET', '/api/admin/people/shop', null, 'bad')).s, 401);
  for (const f of ['sup', 'shop-v2', 'tech-v2', 'est', 'guide-sup', 'guide-shop', 'guide-tech', 'guide-est']) {
    const r = await fetch(`${base}/v/${f}.mp4`, { headers: { range: 'bytes=0-9' } });
    assert.notEqual(r.status, 404, f);
  }
});

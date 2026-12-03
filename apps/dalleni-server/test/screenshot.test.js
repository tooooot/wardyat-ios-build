const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-shot-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const post = async (p, body) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64').toString('base64');

test('لقطة الشاشة: تُقبل من النسخة التجريبية وحدها وتُحفظ بفهرس، وتُرفض من غيرها', async () => {
  assert.equal((await post('/api/screen-shot', { pkg: 'net.wardyat.dalleni', png: PNG })).s, 400);
  assert.equal((await post('/api/screen-shot', { pkg: 'net.wardyat.dalleni.test', png: 5 })).s, 400);
  const ok = await post('/api/screen-shot', { pkg: 'net.wardyat.dalleni.test', v: '1.6.2-t', png: PNG, why: 'تغيّرت الشاشة' });
  assert.equal(ok.s, 200);
  const sd = path.join(dir, 'screens');
  const files = fs.readdirSync(sd).filter((f) => f.endsWith('.png'));
  assert.equal(files.length, 1);
  assert.ok(fs.readFileSync(path.join(sd, files[0])).length > 20);
  const idx = fs.readFileSync(path.join(sd, 'index.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(idx[0].why, 'تغيّرت الشاشة'); assert.equal(idx[0].file, files[0]);
});

test('سجل الطلبات: يحمل الحالة والزمن، ولا يسجّل لقطات الشاشة نفسها', async () => {
  await (await fetch(base + '/api/catalog')).text(); await new Promise((r) => setTimeout(r, 50));
  const r = await (await fetch(base + '/api/admin/recent?n=20', { headers: { 'x-admin-key': 'k' } })).json();
  const cat = r.items.find((x) => x.p === '/api/catalog');
  assert.ok(cat && typeof cat.s === 'number' && typeof cat.ms === 'number');
  assert.ok(!r.items.some((x) => x.p === '/api/screen-shot'));
});

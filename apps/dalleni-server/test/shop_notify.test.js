// المحل يُشعَر (Web Push) بالبلاغ وبالفني المنتظر مرة واحدة، ومشرف المنطقة على التطبيق
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs'); const crypto = require('crypto');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-shopnote-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
const store = require('../lib/store'); const partners = require('../lib/partners'); const notify = require('../lib/shopnotify');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { s: r.status, j: await r.json() }; };
const EP = 'https://fcm.googleapis.com/fcm/send/abc123';

test('الاشتراك، ثم إشعار البلاغ والفني المنتظر مرة واحدة، مع توقيع VAPID سليم', async () => {
  const d = store.data(); const calls = []; const pings = [];
  notify.setHttp(async (url, o) => { calls.push({ url, o }); return { status: 201 }; });
  d.shops.s1 = { id: 's1', name: 'محل', lat: 21.54, lng: 39.17, craft: 'ac', status: 'responsible' };
  const p = partners.create({ name: 'محل', phone: '966555000001', type: 'shop', shopId: 's1' });
  const districts = require('../lib/districts'); const dd = districts.nearest({ lat: 21.54, lng: 39.17 }) || districts.list()[0];
  d.staff = { aaaaaaaaaa1111: { name: 'مشرف', role: 'area', email: 'sup@example.com', districts: [dd.id] } };
  d.users.sup = { id: 'sup', email: 'sup@example.com', emailVerified: true, name: 'مشرف' };
  assert.equal((await call('POST', `/api/partner/${p.token}/push`, { endpoint: 'https://evil.example.com/x' })).s, 400);
  assert.equal((await call('POST', `/api/partner/${p.token}/push`, { endpoint: EP })).s, 200);
  d.workers.w1 = { id: 'w1', name: 'سالم', craft: 'ac', claimed: true, verified: false, partnerId: p.id };
  let out = await notify.run((id, m) => pings.push({ id, m }));
  assert.deepEqual(out.map((e) => e.kind), ['worker']); assert.equal(out[0].sent, 1);
  assert.equal((await notify.run(() => {})).length, 0);
  assert.equal((await call('POST', '/api/webpush/notices', { endpoint: EP })).j.title, 'فني ينتظر التفعيل');
  d.tickets = { t1: { id: 't1', status: 'open_supervisor', partnerId: p.id, workerId: 'w1', category: 'quality' } };
  out = await notify.run((id, m) => pings.push({ id, m }));
  assert.deepEqual(out.map((e) => e.kind), ['ticket']);
  assert.equal((await notify.run(() => {})).length, 0);
  assert.equal((await call('POST', '/api/webpush/notices', { endpoint: EP })).j.url, `/p/${p.token}`);
  assert.ok(pings.length >= 2 && pings.every((x) => x.id === 'sup'));
  // توقيع VAPID يُتحقق منه بالمفتاح العام
  const [, jwt, k] = calls[0].o.headers.authorization.match(/^vapid t=([^,]+), k=(.+)$/);
  const raw = Buffer.from(k, 'base64url'); const pub = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') }, format: 'jwk' });
  const [h, c, sg] = jwt.split('.');
  assert.ok(crypto.verify('sha256', Buffer.from(`${h}.${c}`), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(sg, 'base64url')));
  assert.equal(JSON.parse(Buffer.from(c, 'base64url')).aud, 'https://fcm.googleapis.com');
});

test('لوحة المحل وملفاتها', async () => {
  const p = Object.values(store.data().partners)[0];
  const html = await (await fetch(`${base}/p/${p.token}`)).text();
  assert.match(html, /webmanifest/); assert.match(html, /فعّل الإشعارات/);
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new Function(m[1]));
  assert.equal((await fetch(`${base}/p/${p.token}.webmanifest`)).status, 200);
  assert.doesNotThrow(() => new Function(notify.SW));
});

test('المحل يتبع المشرف الذي أضافه برابطه وحده', async () => {
  const d = store.data();
  d.staff.bbbbbbbbbb2222 = { name: 'سعد', role: 'area', email: 'saad@example.com', districts: [] };
  d.users.saad = { id: 'saad', email: 'saad@example.com', emailVerified: true };
  const r = await call('POST', '/api/shop-signup', { name: 'محل سعد', contact: 'م', phone: '0555000777', crafts: ['ac'], lat: 21.54, lng: 39.17, owner: true, s: 'bbbbbbbbbb' });
  assert.equal(r.s, 200);
  const sh = Object.values(d.shops).find((x) => x.name === 'محل سعد'); assert.equal(sh.supervisorId, 'bbbbbbbbbb');
  const a = await fetch(`${base}/api/admin/partners`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': 'k' }, body: JSON.stringify({ name: sh.name, phone: sh.phone, shopId: sh.id }) });
  assert.equal(a.status, 200);
  const p = Object.values(d.partners).find((x) => x.shopId === sh.id);
  assert.equal(p.area, 'مشرف: سعد');
  assert.deepEqual(notify.supervisorsOf(p).map((u) => u.id), ['saad']);
});

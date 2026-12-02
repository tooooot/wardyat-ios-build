// التسلسل كاملاً: المدير ← مشرف ← محل ← عامل ← مؤسسة، بالدعوة والربط، مع سجل الأخطاء
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-net-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', ADMIN_EMAILS: 'boss@example.com', BASE_URL: 'http://t', EXPANSION: '0', REQUIRE_SHOP: '1', REQUIRE_EST: '1' });
const { server } = require('../server');
const store = require('../lib/store'); const network = require('../lib/network'); const netpages = require('../lib/netpages');
const shoprule = require('../lib/shoprule'); const notify = require('../lib/shopnotify');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body, key) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(key ? { 'x-admin-key': key } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { s: r.status, j: await r.json() }; };
const page = async (p) => { const r = await fetch(base + p); return { s: r.status, t: await r.text() }; };
const scriptsOk = (t) => { for (const m of t.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new Function(m[1])); };
const mkUser = (id, email) => (store.data().users[id] = { id, email, emailVerified: true, name: id, role: 'customer', createdAt: 1 });
const claims = (email) => ({ email, email_verified: true });
const identityFor = (em) => (em === 'boss@example.com' ? { role: 'owner' } : null);
const bind = (inv, user, email) => network.bind(inv.link.split('/l/')[1], user, claims(email), { identityFor, ua: 'test' });
const AT = { lat: 21.54, lng: 39.17 };
let supKey; let shopPanel; let est;

test('المدير يضيف مشرفاً: رابط شخصي، وربط يصنع حساب المشرف', async () => {
  const r = await call('POST', '/api/admin/invites', { type: 'supervisor', items: [{ name: 'سعد', phone: '0555100001' }, { name: 'خطأ', phone: '12' }] }, 'k');
  assert.equal(r.s, 200); assert.equal(r.j.added.length, 1); assert.equal(r.j.failed.length, 1);
  const inv = r.j.added[0]; assert.match(inv.wa, /^https:\/\/wa\.me\/966555100001\?text=/); assert.equal(inv.status, 'new');
  const p = await page(inv.link.replace('http://t', '')); assert.equal(p.s, 200); assert.match(p.t, /أهلاً سعد/); scriptsOk(p.t);
  assert.equal((await call('POST', `/api/admin/invites/${inv.id}/sent`, {}, 'k')).s, 200);
  const u = mkUser('u_sup', 'saad@example.com');
  const b = bind(inv, u, 'saad@example.com'); assert.equal(b.ok, true); assert.equal(network.next(b.inv), '/team');
  assert.ok(Object.values(store.data().staff).some((s) => s.email === 'saad@example.com' && s.role === 'area'));
  // الرابط نفسه بحساب آخر يُرفض ويُسجَّل ويظهر للمدير
  assert.ok(bind(inv, mkUser('u_other', 'other@example.com'), 'other@example.com').error);
  const cards = (await call('GET', '/api/admin/actions', null, 'k')).j.cards; assert.ok(cards.some((c) => c.key === 'linkerr'));
  const L = (await call('GET', '/api/admin/linklog', null, 'k')).j.items; assert.equal(L[0].kind, 'used');
  assert.equal((await call('POST', `/api/admin/linklog/${L[0].id}/resolve`, {}, 'k')).s, 200);
  assert.equal(network.openErrors().length, 0);
  scriptsOk((await page('/team')).t);
});

test('المشرف يضيف محلاً: لا يضيف مشرفين، والمحل يرتبط به بعد إكمال بياناته', async () => {
  const mk = await call('POST', '/api/admin/staff', { name: 'ريم', role: 'area', districts: [(require('../lib/districts').list()[0]).id] }, 'k');
  supKey = mk.j.key;
  assert.equal((await call('POST', '/api/admin/invites', { type: 'supervisor', items: [{ name: 'x', phone: '0555100002' }] }, supKey)).s, 403);
  assert.equal((await call('GET', '/api/admin/linklog', null, supKey)).s, 403);
  const r = await call('POST', '/api/admin/invites', { type: 'shop', items: [{ name: 'محل الأمانة', phone: '0555200001' }] }, supKey); assert.equal(r.s, 200);
  const b = bind(r.j.added[0], mkUser('u_shop', 'shop@example.com'), 'shop@example.com'); assert.equal(b.ok, true); assert.equal(network.next(b.inv), null);
  scriptsOk(netpages.setupPage(b.inv));
  const tok = b.inv.token;
  assert.equal((await call('POST', `/api/link/setup/${tok}`, { key: 'bad' })).s, 400);
  assert.equal((await call('POST', `/api/link/setup/${tok}`, { key: b.inv.setupKey, crafts: [] })).s, 400);
  const s = await call('POST', `/api/link/setup/${tok}`, { key: b.inv.setupKey, crafts: ['ac'], ...AT }); assert.equal(s.s, 200); shopPanel = s.j.go.split('/p/')[1];
  const pt = Object.values(store.data().partners).find((p) => p.token === shopPanel);
  assert.equal(pt.area, 'مشرف: ريم'); assert.ok(store.data().shops[pt.shopId].supervisorId);
  const list = (await call('GET', '/api/admin/invites', null, supKey)).j; assert.equal(list.items.length, 1); assert.equal(list.items[0].status, 'linked');
});

test('المحل يضيف عاملاً: يكمل حرفته ومؤسسته، ولا يعمل حتى تفتح المؤسسة لوحتها', async () => {
  const h = await page(`/p/${shopPanel}`); assert.match(h.t, new RegExp(`/add/p/${shopPanel}`)); scriptsOk(h.t);
  scriptsOk((await page(`/add/p/${shopPanel}`)).t);
  const r = await call('POST', `/api/partner/${shopPanel}/invites`, { items: [{ name: 'سالم', phone: '0555300001' }] }); assert.equal(r.j.added.length, 1);
  const b = bind(r.j.added[0], mkUser('u_w', 'w@example.com'), 'w@example.com'); assert.equal(b.ok, true);
  scriptsOk(netpages.setupPage(b.inv));
  assert.equal((await call('POST', `/api/link/setup/${b.inv.token}`, { key: b.inv.setupKey, craft: 'ac', estName: 'ناقصة' })).s, 400);   // اسم بلا رقم
  const s = await call('POST', `/api/link/setup/${b.inv.token}`, { key: b.inv.setupKey, craft: 'ac', estName: 'مؤسسة البناء', estPhone: '0555400001' });
  assert.equal(s.s, 200); assert.match(s.j.waiting, /مؤسسة/);
  const w = Object.values(store.data().workers).find((x) => x.name === 'سالم'); assert.equal(w.verified, false); assert.equal(w.userId, 'u_w');
  // المشرف يرى المؤسسة المنتظرة ويرسل رابطها
  const list = (await call('GET', '/api/admin/invites', null, supKey)).j; assert.equal(list.ests.length, 1);
  est = Object.values(network.ests())[0];
  const link = decodeURIComponent(list.ests[0].wa).match(/http:\/\/t\/l\/([a-f0-9]{32})/)[1];
  const eb = network.bind(link, mkUser('u_est', 'est@example.com'), claims('est@example.com'), { identityFor, ua: 't' });
  assert.equal(eb.ok, true); assert.equal(network.next(eb.inv), `/e/${est.token}`);
  assert.equal(w.verified, true); assert.equal(shoprule.shopOk(w), true);   // اكتمل الشرطان
});

test('لوحة المؤسسة: توقف وتشغّل، وتضيف تحت محل فينتظر قبوله، وتُشعَر بالبلاغ', async () => {
  const h = await page(`/e/${est.token}`); assert.equal(h.s, 200); scriptsOk(h.t); assert.match(h.t, /register\('\/sw-shop\.js',\{scope:SCOPE\}\)/);
  let st = (await call('GET', `/api/est/${est.token}/state`)).j; assert.equal(st.workers.length, 1); assert.equal(st.shops.length, 1);
  const w = Object.values(store.data().workers).find((x) => x.name === 'سالم');
  assert.equal((await call('POST', `/api/est/${est.token}/workers/${w.id}/pause`, {})).s, 200); assert.equal(w.verified, false);
  assert.equal((await call('POST', `/api/est/${est.token}/workers/${w.id}/resume`, {})).s, 200); assert.equal(w.verified, true);
  const r = await call('POST', `/api/est/${est.token}/invites`, { shopId: st.shops[0].id, items: [{ name: 'نادر', phone: '0555300002' }] }); assert.equal(r.j.added.length, 1);
  const b = bind(r.j.added[0], mkUser('u_w2', 'w2@example.com'), 'w2@example.com');
  const s = await call('POST', `/api/link/setup/${b.inv.token}`, { key: b.inv.setupKey, craft: 'ac' }); assert.equal(s.j.waiting, 'بانتظار قبول المحل');
  const w2 = Object.values(store.data().workers).find((x) => x.name === 'نادر'); assert.equal(w2.estId, est.id); assert.equal(w2.verified, false);
  assert.equal((await call('POST', `/api/partner/${shopPanel}/workers/${w2.id}/approve`, {})).s, 200); assert.equal(w2.verified, true);
  await notify.run(() => {});
  store.data().tickets = { t1: { id: 't1', status: 'open_supervisor', reporter: 'customer', partnerId: w.partnerId, workerId: w.id, category: 'quality', createdAt: 1 } };
  const out = await notify.run(() => {}); assert.equal(out.filter((e) => e.est).length, 1);
  st = (await call('GET', `/api/est/${est.token}/state`)).j; assert.equal(st.tickets.length, 1);
});

test('رابط تالف أو منتهٍ أو لم يكتمل يُسجَّل', async () => {
  assert.equal((await page(`/l/${'0'.repeat(32)}`)).s, 404);
  const r = await call('POST', '/api/admin/invites', { type: 'shop', items: [{ name: 'محل متأخر', phone: '0555200009' }] }, 'k');
  const inv = network.invites()[r.j.added[0].id];
  inv.openedAt = Date.now() - 3 * 3600e3; network.sweep(); network.sweep();
  inv.expiresAt = 1; assert.equal((await page(`/l/${inv.token}`)).s, 404);
  const kinds = network.openErrors().map((e) => e.kind);
  assert.ok(kinds.includes('bad_token') && kinds.includes('expired'));
  assert.equal(network.linklog().filter((e) => e.kind === 'stuck' && e.inviteId === inv.id).length, 1);
});

test('معاينة رابط واتساب (UA يبدأ بـWhatsApp/) لا تُعدّ فتحاً من المرشح', async () => {
  const r = await call('POST', '/api/admin/invites', { type: 'supervisor', items: [{ name: 'مرشح معاينة', phone: '0555200010' }] }, 'k');
  const inv = network.invites()[r.j.added[0].id];
  const before = network.linklog().length;
  const p = network.open(inv.token, 'WhatsApp/2.23.20.0');
  assert.equal(p.preview, true); assert.ok(!inv.openedAt); assert.equal(network.linklog().length, before);
  const real = network.open(inv.token, 'Mozilla/5.0 (Linux; Android 14; wv) Chrome/120 Mobile Safari/537.36');
  assert.ok(inv.openedAt && !real.preview);
});

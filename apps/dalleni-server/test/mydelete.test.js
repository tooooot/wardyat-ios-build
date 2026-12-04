const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-md-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
const store = require('../lib/store'); const network = require('../lib/network');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());

const bound = (id, uid) => ({ id, token: id.padEnd(32, 'a'), type: 'shop', name: 'محل ' + id, phone: '96655' + id, by: { type: 'owner', id: 'owner', name: 'x' }, createdAt: Date.now(), expiresAt: Date.now() + 1e9, sentAt: Date.now(), openedAt: Date.now(), boundAt: Date.now(), doneAt: Date.now(), userId: uid, partnerId: 'p' + id });

test('حذف الحساب بنفسه يحرّر دعوته المربوطة (فلا يبقى المحل «مربوطاً» بحساب محذوف)', async () => {
  const d = store.data(); d.users = { u1: { id: 'u1', role: 'customer', name: 'أ', phone: null, createdAt: Date.now() } }; d.sessions = { tok1: 'u1' };
  d.partners = { pa: { id: 'pa', userId: 'u1', status: 'active', name: 'محل a', phone: '96655a' } };
  d.invites = { a: bound('a', 'u1') };
  const r = await fetch(base + '/api/me/delete', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer tok1' }, body: JSON.stringify({ confirm: true }) });
  assert.equal(r.status, 200);
  assert.ok(!d.users.u1);
  assert.ok(!d.invites.a.doneAt && !d.invites.a.userId && !d.invites.a.boundAt, 'عادت الدعوة قابلة للربط');
});

test('دعوات مربوطة بحسابات محذوفة سابقاً تُحرَّر عند الإقلاع، ولا تُمسّ دعوات الأحياء', () => {
  const d = store.data(); d.users = { live: { id: 'live', role: 'customer', name: 'ب', createdAt: 1 } };
  d.invites = { dead: bound('dead', 'gone'), ok: bound('ok', 'live') };
  assert.equal(network.releaseOrphans(), 1);
  assert.ok(!d.invites.dead.doneAt); assert.ok(d.invites.ok.doneAt);
});

test('بطاقات فنيي المحل: قائمة بمراحل دعواتهم، والمتابعة والحذف لدعواته وحدها', async () => {
  const d = store.data(); d.users = {}; d.sessions = {}; d.workers = {}; d.invites = {};
  d.partners = { pp: { id: 'pp', status: 'active', name: 'محل النور', phone: '96655pp', token: 'a'.repeat(32), shopId: 's1' }, pz: { id: 'pz', status: 'active', name: 'محل آخر', phone: '96655pz', token: 'b'.repeat(32) } };
  const mk = (id, by) => ({ id, token: id.padEnd(32, 'c'), type: 'worker', name: 'فني ' + id, phone: '96655' + id, by, createdAt: Date.now(), expiresAt: Date.now() + 1e9, sentAt: Date.now(), shopPartnerId: by.id });
  d.invites = { w1: mk('w1', { type: 'shop', id: 'pp', name: 'محل النور' }), w2: mk('w2', { type: 'shop', id: 'pz', name: 'محل آخر' }) };
  const get = async (p) => (await fetch(base + p)).json();
  const post = async (p, b) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b || {}) }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
  const L = await get('/api/partner/' + 'a'.repeat(32) + '/people');
  assert.deepEqual(L.items.map((x) => x.id), ['w1']);                                  // فنيو محله وحده
  assert.equal(L.items[0].stage, 'sent'); assert.ok(Array.isArray(L.reasons) && L.reasons.length > 3);
  const base1 = '/api/partner/' + 'a'.repeat(32) + '/invites/';
  assert.equal((await post(base1 + 'w2/follow', { reason: 'لم يرد', nextDays: 1 })).s, 400);   // دعوة محل آخر لا تُمسّ
  assert.equal((await post(base1 + 'w1/follow', { reason: 'لم يرد', nextDays: 1 })).s, 200);
  assert.equal((await get('/api/partner/' + 'a'.repeat(32) + '/people')).items[0].reason, 'لم يرد');
  assert.equal((await post(base1 + 'w2/delete')).s, 404);
  assert.equal((await post(base1 + 'w1/delete')).s, 200);
  assert.ok(!d.invites.w1 && d.invites.w2);
});

test('بطاقات عمّال المؤسسة: قائمة بدعواتهم، ومتابعة وحذف دعواتها وحدها', async () => {
  const d = store.data(); d.invites = {}; d.workers = {};
  const e = network.findOrCreateEst('مؤسسة الأمل', '966500000055'); e.confirmedAt = Date.now();
  const e2 = network.findOrCreateEst('مؤسسة أخرى', '966500000066'); e2.confirmedAt = Date.now();
  const mk = (id, est) => ({ id, token: id.padEnd(32, 'd'), type: 'worker', name: 'عامل ' + id, phone: '96655' + id, by: { type: 'est', id: est.id, name: est.name }, createdAt: Date.now(), expiresAt: Date.now() + 1e9, sentAt: Date.now(), estId: est.id });
  d.invites = { x1: mk('x1', e), x2: mk('x2', e2) };
  const get = async (p) => (await fetch(base + p)).json();
  const post = async (p, b) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b || {}) }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
  const L = await get(`/api/est/${e.token}/people`);
  assert.deepEqual(L.items.map((x) => x.id), ['x1']); assert.equal(L.items[0].stage, 'sent');
  assert.equal((await post(`/api/est/${e.token}/invites/x2/follow`, { reason: 'لم يرد', nextDays: 1 })).s, 404);   // دعوة مؤسسة أخرى لا تُمسّ
  assert.equal((await post(`/api/est/${e.token}/invites/x1/follow`, { reason: 'لم يرد', nextDays: 1 })).s, 200);
  assert.equal((await post(`/api/est/${e.token}/invites/x1/delete`)).s, 200);
  assert.ok(!d.invites.x1 && d.invites.x2);
});

test('لغة المستخدم: تُحفظ في حسابه بلغة معروفة فقط، وتُرفض غيرها وغير المسجّل', async () => {
  const d = store.data(); d.users = { u9: { id: 'u9', role: 'customer', name: 'ع', createdAt: 1 } }; d.sessions = { tok9: 'u9' }; d.workers = {};
  const post = async (b, tok) => { const r = await fetch(base + '/api/me/lang', { method: 'POST', headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(b) }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
  assert.equal((await post({ lang: 'ur' })).s, 401);
  assert.equal((await post({ lang: 'xx' }, 'tok9')).s, 400);
  assert.equal((await post({ lang: 'fil' }, 'tok9')).s, 200);
  assert.equal(d.users.u9.lang, 'fil');
  const me = await (await fetch(base + '/api/me', { headers: { authorization: 'Bearer tok9' } })).json();
  assert.equal(me.user.lang, 'fil');
});

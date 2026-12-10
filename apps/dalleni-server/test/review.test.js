// نقد 2026-12-10: ما صار آلياً لا يظهر مهمة، والبديل يصل فعلاً، وملف الشخص و«حسابي» يعرضان ما يلزم للقرار
process.env.EXPANSION = '0';
const test = require('node:test'); const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-rev-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', ADMIN_EMAILS: 'boss@x.com', CHASE: '0' });
const { server, chaseFx } = require('../server'); const store = require('../lib/store'); const tasks = require('../lib/tasks'); const uc = require('../lib/usercontrol');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const call = async (tok, p, body) => { const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const now = Date.now();

function seed() {
  const d = store.data();
  d.users = { boss: { id: 'boss', name: 'محمد', email: 'boss@x.com', emailVerified: true }, cust: { id: 'cust', name: 'هند', phone: '966500000001' }, uw1: { id: 'uw1', name: 'صبا', identities: [{ provider: 'google' }] }, uw2: { id: 'uw2', name: 'بعيد' } };
  d.sessions = { m: 'boss', w1: 'uw1', c: 'cust' };
  d.shops = { s1: { id: 's1', lat: 22.8, lng: 39.03 } };
  d.partners = { p1: { id: 'p1', name: 'ريموش', status: 'active', userId: 'boss2', shopId: 's1', token: 'e'.repeat(32) } };
  const W = (id, uid, lat) => ({ id, name: uid === 'uw1' ? 'صبا' : 'بعيد', craft: 'plumbing', verified: true, claimed: true, online: true, userId: uid, partnerId: 'p1', lat, lng: 39.03, phone: '9665' + id });
  d.workers = { w1: W('w1', 'uw1', 22.8), w2: W('w2', 'uw2', 24.7) };   // w2 على بعد ~210 كم
  d.requests = {
    r1: { id: 'r1', customerId: 'cust', craft: 'plumbing', status: 'cancelled', cancelReason: 'too_slow', cancelledAt: now - 2 * 864e5, createdAt: now - 3 * 864e5, lat: 22.8, lng: 39.03, events: [], referrals: [], offers: [], dropped: [{ workerId: 'w1', at: now - 3600e3 }] },
    rt: { id: 'rt', test: true, customerId: 'cust', craft: 'plumbing', status: 'waiting', createdAt: now - 3 * 864e5, events: [] },
  };
}

test('لا بطاقة «خسرناه» ولا «اسأل عن رضاه»: يُسأل العميل آلياً مرة واحدة', async () => {
  seed(); const d = store.data();
  const own = tasks.list({ role: 'owner', name: 'محمد' }, { inScope: () => true, userInScope: () => true }, {}).items;
  assert.ok(!own.some((x) => /^(lost|ask|area|shopsup|shopsfar):/.test(x.id)), own.map((x) => x.id).join());
  const rv = await call('m', '/api/admin/requests/r1/revive', {}); assert.equal(rv.s, 200, JSON.stringify(rv.j));
  assert.ok(['searching', 'open', 'waiting'].includes(d.requests.r1.status), 'عاد للبحث'); assert.ok(d.requests.r1.priority);
  assert.ok(d.requests.r1.events.some((e) => e.type === 'revived' && e.by && e.by.name === 'محمد'));
});

test('البديل التلقائي لا يُعرض على فني أبعد من 30 كم', () => {
  seed(); const d = store.data(); d.workers.w1.online = false;
  const r = { id: 'rx', craft: 'plumbing', lat: 22.8, lng: 39.03, assignedWorkerId: 'w9', dropped: [] };
  assert.deepEqual(chaseFx.subs(r), [], 'الفني الوحيد على بعد 210 كم');
});

test('ملف الفني: طلباته، أداؤه، «جمّده حتى يبرر» ثم «أعده»، وحالته «مجمّد»', () => {
  seed(); const d = store.data(); const by = { type: 'owner', name: 'محمد' };
  const v = uc.view('worker', 'w1', by); assert.ok(v.requests.some((x) => x.id === 'r1' && x.late)); assert.equal(v.record.late, 1); assert.ok(v.actions.includes('hold'));
  uc.act('worker', 'w1', by, { action: 'hold', reason: 'تأخر' }); assert.ok(d.workers.w1.hold);
  const v2 = uc.view('worker', 'w1', by); assert.equal(v2.status, 'frozen'); assert.ok(v2.actions.includes('release'));
  uc.act('worker', 'w1', by, { action: 'release' }); assert.ok(!d.workers.w1.hold);
});

test('«حسابي»: من أنا وحالتي وزر حلّها، وطريقة الدخول', async () => {
  seed(); store.data().workers.w1.online = false;
  const f = await call('w1', '/api/me/file'); assert.equal(f.s, 200, JSON.stringify(f.j));
  assert.match(f.j.lines[0], /في محل ريموش/); assert.equal(f.j.status.go, 'online'); assert.deepEqual(f.j.signIn, ['Google']); assert.equal(f.j.record.late, 1);
});

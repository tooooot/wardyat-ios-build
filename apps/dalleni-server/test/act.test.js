// القرار بضغطة (أمر المالك 2026-12-10): الأفعال قبل الأقوال، والاتصال بعد الحل.
// طلب سُحب من فنيه: كرت المحل «أرسل فلان»، وكرت المالك «أرسل فلان من المحل»، والفني المسحوب منه «ما السبب؟» بأزرار جاهزة،
// و«جمّد حتى يبرر» ثم قرار بعد المبرر.
process.env.EXPANSION = '0';
const test = require('node:test'); const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-act-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', ADMIN_EMAILS: 'boss@x.com', CHASE: '0' });
const { server } = require('../server'); const store = require('../lib/store'); const tasks = require('../lib/tasks');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const call = async (tok, p, body) => { const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };

test('طلب السخان: كل دور قراره زر، والفعل قبل الاتصال', async () => {
  const d = store.data(); const now = Date.now();
  d.users = { cust: { id: 'cust', name: 'هند', phone: '966500000001' }, boss: { id: 'boss', name: 'محمد', email: 'boss@x.com', emailVerified: true }, us: { id: 'us', name: 'ريما' }, uw1: { id: 'uw1', name: 'صبا' }, uw2: { id: 'uw2', name: 'نورة' } };
  d.sessions = { m: 'boss', w1: 'uw1', w2: 'uw2' };
  d.shops = { s1: { id: 's1', craft: 'plumbing', lat: 21.45, lng: 39.28 } };
  d.partners = { p1: { id: 'p1', name: 'ريموش', status: 'active', shopId: 's1', userId: 'us', token: 'a'.repeat(32) } };
  const W = (id, uid) => ({ id, name: uid === 'uw1' ? 'صبا' : 'نورة', craft: 'plumbing', verified: true, claimed: true, online: true, userId: uid, partnerId: 'p1', phone: '9665' + id, lat: 21.45, lng: 39.28 });
  d.workers = { w1: W('w1', 'uw1'), w2: W('w2', 'uw2') };
  d.requests = { r1: { id: 'r1', customerId: 'cust', craft: 'plumbing', lat: 21.45, lng: 39.28, status: 'waiting', price: 50, etaMin: 10, createdAt: now - 30 * 3600e3, events: [], referrals: [], offers: [], notified: [], dropped: [{ workerId: 'w1', at: now - 3600e3, by: 'المالك' }] } };
  // المحل: الزر الرئيسي «أرسل نورة» لا الاتصال، و«جمّد صبا حتى يبرر» بديل
  const st = tasks.forShop(d.partners.p1).find((t) => t.id === 'swait:r1');
  assert.equal(st.fix.op, 'post'); assert.match(st.fix.label, /أرسل نورة/);
  assert.ok(st.alts.some((a) => /جمّد صبا حتى يبرر/.test(a.label)));
  assert.ok(!st.alts.some((a) => /أرسل صبا/.test(a.label)), 'المسحوب منه بلا مبرر لا يُرسل');
  // المالك: الزر الرئيسي «أرسل نورة من ريموش»، والإغلاق ليس رئيسياً
  const own = tasks.list({ role: 'owner', name: 'محمد' }, { inScope: () => true, userInScope: () => true }, {}).items.find((t) => t.id === 'req:r1');
  if (own) { assert.match(own.fix.label, /أرسل نورة من ريموش/); assert.notEqual(own.fix.label, 'أغلق الطلب'); }
  // الفني المسحوب منه: «ما السبب؟» بأزرار جاهزة
  const wj = tasks.forWorker(d.workers.w1).find((t) => t.id === 'wjust:r1');
  assert.equal(wj.fix.op, 'reply'); assert.ok(wj.fix.quick.includes('تعطلت سيارتي'));
  // المالك يجمّد صبا: لا عروض حتى تبرر
  assert.equal((await call('m', '/api/admin/requests/r1/hold', { workerId: 'w1' })).s, 200);
  assert.ok(d.workers.w1.hold); assert.ok(d.requests.r1.events.some((e) => e.type === 'frozen' && e.by && e.by.name === 'محمد'));
  // صبا تبرر بضغطة
  assert.equal((await call('w1', '/api/worker/requests/r1/justify', { text: 'تعطلت سيارتي' })).s, 200);
  assert.equal(d.workers.w1.hold.justified.text, 'تعطلت سيارتي');
  const hd = tasks.list({ role: 'owner', name: 'محمد' }, { inScope: () => true, userInScope: () => true }, {}).items.find((t) => t.id === 'hold:w1');
  assert.ok(hd, 'المالك يقرّر بعد المبرر'); assert.match(hd.fix.label, /أعده وأرسله للطلب/);
  // المحل يرسل نورة بضغطة: يُسند الطلب ويُبلَّغ العميل
  const sp = await call(null, `/api/partner/${'a'.repeat(32)}/requests/r1/send`, { workerId: 'w2' }); assert.equal(sp.s, 200, JSON.stringify(sp.j));
  assert.equal(d.requests.r1.assignedWorkerId, 'w2'); assert.equal(d.requests.r1.status, 'assigned');
  assert.ok(d.requests.r1.events.some((e) => e.type === 'assigned' && e.by && e.by.name === 'ريموش'));
  // المالك يعيد صبا للعمل فقط (الطلب لم يعد ينتظر)
  assert.equal((await call('m', '/api/admin/workers/w1/release', {})).s, 200); assert.ok(!d.workers.w1.hold);
});

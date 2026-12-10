// البلاغات بضغطة من السكرتير لكل دور (قرار المالك 2026-12-10):
// استرجاع المال، «ما جاني حقي»، وادعاء الضرر — العميل والفني والمحل والمشرف والمالك.
process.env.EXPANSION = '0';
const test = require('node:test'); const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-tka-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', ADMIN_EMAILS: 'boss@x.com', CHASE: '0', CLAIM_CAP: '200' });
const { server } = require('../server'); const store = require('../lib/store'); const tasks = require('../lib/tasks'); const tickets = require('../lib/tickets');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const call = async (tok, p, body) => { const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const PT = 'b'.repeat(32); const PNG = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a', 'hex').toString('base64');
const ownerList = () => tasks.list({ role: 'owner', name: 'محمد' }, { inScope: () => true, userInScope: () => true }, {}).items;

function seed() {
  const d = store.data(); const now = Date.now();
  d.users = { cust: { id: 'cust', name: 'هند', phone: '966500000001' }, boss: { id: 'boss', name: 'محمد', email: 'boss@x.com', emailVerified: true }, us: { id: 'us', name: 'ريما' }, uw1: { id: 'uw1', name: 'صبا' }, uw2: { id: 'uw2', name: 'نورة' } };
  d.sessions = { c: 'cust', m: 'boss', w1: 'uw1' };
  d.partners = { p1: { id: 'p1', name: 'ريموش', status: 'active', userId: 'us', token: PT } };
  const W = (id, uid, name) => ({ id, name, craft: 'plumbing', verified: true, claimed: true, online: true, userId: uid, partnerId: 'p1', phone: '9665' + id });
  d.workers = { w1: W('w1', 'uw1', 'صبا'), w2: W('w2', 'uw2', 'نورة') };
  const Q = (id, price) => ({ id, customerId: 'cust', craft: 'plumbing', status: 'done', price, assignedWorkerId: 'w1', doneAt: now, warrantyUntil: now + 7 * 864e5, createdAt: now - 3600e3, events: [], referrals: [], offers: [] });
  d.requests = { r1: Q('r1', 120), r2: Q('r2', 300), r3: Q('r3', 80) };
  d.tickets = {}; d.fund = { in: 0, out: 0, claims: [] };
}

test('استرجاع المال: الفني يرد بضغطة، والمحل يسترجع كاملاً بضغطة؛ وفوق السقف يقرّه المالك', async () => {
  seed();
  const c = await call('c', '/api/requests/r1/complain', { category: 'quality', text: 'عاد التسريب' }); assert.equal(c.s, 200, JSON.stringify(c.j));
  const tid = c.j.ticketId;
  const wt = tasks.forWorker(store.data().workers.w1).find((x) => x.id === `wtk:${tid}`); assert.equal(wt.fix.op, 'reply'); assert.ok(wt.fix.quick.includes('لم يحدث'));
  assert.equal((await call('w1', wt.fix.path, { text: 'حدث وأتحمله، أصلحه مجاناً' })).s, 200);
  const st = tasks.forShop(store.data().partners.p1).find((x) => x.id === `stk:${tid}`);
  assert.equal(st.fix.op, 'post'); assert.match(st.why, /ردّ الفني/);
  const full = [st.fix, ...st.alts].find((a) => /كامل المبلغ 120/.test(a.label)); assert.ok(full);
  const f = await call(null, full.path, full.body); assert.equal(f.s, 200, JSON.stringify(f.j));
  assert.equal(store.data().tickets[tid].compensation.amount, 120);
  // 300 ريال فوق السقف: يصعد للمالك ويوافق بضغطة
  const c2 = await call('c', '/api/requests/r2/complain', { category: 'quality', text: 'خربان' }); const t2 = c2.j.ticketId;
  const s2 = tasks.forShop(store.data().partners.p1).find((x) => x.id === `stk:${t2}`); const f2 = [s2.fix, ...s2.alts].find((a) => /كامل المبلغ 300/.test(a.label));
  assert.equal((await call(null, f2.path, f2.body)).s, 200); assert.equal(store.data().tickets[t2].status, 'open_admin');
  const ot = ownerList().find((x) => x.id === `tk:${t2}`); assert.match(ot.fix.label, /وافق: عوّضه 300/);
  assert.equal((await call('m', ot.fix.path, ot.fix.body)).s, 200); assert.equal(store.data().tickets[t2].compensation.amount, 300);
});

test('ما جاني حقي: يبدأ عند المحل، والعميل يجيب بضغطة، والمحل يؤكد فيحسمه المالك بضغطة', async () => {
  seed();
  const rp = await call('w1', '/api/worker/requests/r3/report', { category: 'unpaid', text: 'لم يدفع' }); assert.equal(rp.s, 200);
  const tid = rp.j.ticketId; assert.equal(store.data().tickets[tid].status, 'open_supervisor', 'المحل أولاً');
  const v = await call('c', '/api/requests/r3'); assert.equal(v.j.unpaidAsk, true);
  assert.equal((await call('c', '/api/requests/r3/unpaid', { answer: 'not' })).s, 200);
  const st = tasks.forShop(store.data().partners.p1).find((x) => x.id === `stk:${tid}`);
  assert.equal(st.fix.label, 'تأكدت: لم يدفع'); assert.match(st.why, /لم أدفع بعد/);
  assert.equal((await call(null, st.fix.path, st.fix.body)).s, 200); assert.equal(store.data().tickets[tid].status, 'open_admin');
  const ot = ownerList().find((x) => x.id === `tk:${tid}`); assert.match(ot.fix.label, /وافق: البلاغ ثابت/);
  assert.equal((await call('m', ot.fix.path, ot.fix.body)).s, 200);
  assert.ok(store.data().users.cust.unpaidHold, 'طلبات العميل موقوفة حتى يسدد');
});

test('الضرر: الصورة إلزامية، والفني ينكر، فيصير «الإصلاح» أولاً و«لا يثبت» يصعد للمشرف أو المالك', async () => {
  seed();
  assert.equal((await call('c', '/api/requests/r1/complain', { category: 'damage', text: 'كسر البلاط' })).s, 400, 'بلا صورة يُرفض');
  const c = await call('c', '/api/requests/r1/complain', { category: 'damage', text: 'كسر البلاط', photos: [PNG] }); assert.equal(c.s, 200, JSON.stringify(c.j));
  const tid = c.j.ticketId; assert.equal(store.data().tickets[tid].category, 'damage');
  assert.equal((await call('w1', '/api/worker/requests/r1/treply', { text: 'لم يحدث' })).s, 200);
  const st = tasks.forShop(store.data().partners.p1).find((x) => x.id === `stk:${tid}`);
  assert.match(st.fix.label, /يصلح الضرر مجاناً/); assert.ok(st.alts.some((a) => /أرسل نورة/.test(a.label)));
  const deny = st.alts.find((a) => /لا يثبت/.test(a.label)); assert.equal((await call(null, deny.path, deny.body)).s, 200);
  assert.ok(tickets.OPEN.includes(store.data().tickets[tid].status) && store.data().tickets[tid].status !== 'open_supervisor', 'صعد');
  const ot = ownerList().find((x) => x.id === `tk:${tid}`); assert.ok(ot, 'بلا مشرف: عند المالك'); assert.equal(ot.fix.label, 'وافق: لا يثبت');
  assert.ok(store.data().requests.r1.events.some((e) => e.type === 'ticket' && e.by && e.by.name === 'ريموش'), 'كل قرار بطاقة باسم منفّذه');
});

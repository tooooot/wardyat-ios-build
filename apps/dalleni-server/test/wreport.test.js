// بلاغ الفني داخل الطلب: زر في محادثة الطلب، بطاقة باسمه لا يراها العميل، وقرار المالك من الطلب يوقف العميل غير الدافع
process.env.EXPANSION = '0';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-wrep-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', ADMIN_EMAILS: 'boss@x.com' });
const { server } = require('../server'); const store = require('../lib/store'); const sat = require('../lib/sat');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const call = async (tok, p, body) => { const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json() }; };
const now = Date.now();

test('الفني يبلّغ «لم يدفع» من الطلب، والمالك يثبته من الطلب نفسه', async () => {
  const d = store.data();
  d.users = { cust: { id: 'cust', name: 'هند', phone: '966500000001' }, boss: { id: 'boss', name: 'محمد', email: 'boss@x.com', emailVerified: true }, u1: { id: 'u1', name: 'سالم' } };
  d.sessions = { c: 'cust', m: 'boss', t: 'u1' };
  d.workers = { w1: { id: 'w1', userId: 'u1', name: 'سالم', craft: 'ac', verified: true, claimed: true } };
  d.requests = { r1: { id: 'r1', customerId: 'cust', craft: 'ac', lat: 21.5, lng: 39.2, desc: 'مكيف', photos: [], services: [], status: 'awaiting_payment', createdAt: now - 3600e3, deadline: now, offers: [], referrals: [], events: [], round: 1, assignedWorkerId: 'w1', assignedAt: now - 3000e3, price: 150 } };
  d.commissions = [{ requestId: 'r1', status: 'due', amount: 2 }];

  const tv = (await call('t', '/api/me/case/r1')).j;
  assert.ok(tv.acts.some((a) => a.key === 'wreport'), 'زر البلاغ في الطلب');
  assert.equal(tv.reportCats.unpaid, 'العميل لم يدفع');
  assert.equal((await call('t', '/api/worker/requests/r1/report', { category: 'unpaid', text: 'رفض يدفع' })).s, 200);

  const tv2 = (await call('t', '/api/me/case/r1')).j;
  assert.ok(!tv2.acts.some((a) => a.key === 'wreport'), 'لا بلاغ ثانٍ والأول مفتوح');
  assert.equal(tv2.workerReport.open, true);
  const card = tv2.items.find((x) => x.ev === 'ticket');
  assert.equal(card.actor.name, 'سالم'); assert.match(card.text, /العميل لم يدفع/);

  const cv = (await call('c', '/api/me/case/r1')).j;
  assert.equal(cv.workerReport, null, 'العميل لا يرى بلاغ الفني');
  assert.equal(sat.of(d.requests.r1).level, 'grey', 'بلاغ الفني ليس رأي العميل');

  const mv = (await call('m', '/api/me/case/r1')).j;
  const up = mv.acts.find((a) => a.key === 'wt_up'); assert.ok(up, 'المالك يحسم من الطلب');
  assert.equal((await call('m', up.endpoint, up.body)).s, 200);
  assert.ok(d.users.cust.unpaidHold, 'طلبات العميل موقوفة حتى يسدد');
  assert.equal(d.commissions[0].status, 'void', 'سقطت العمولة');
  const mv2 = (await call('m', '/api/me/case/r1')).j;
  const dec = mv2.items.filter((x) => x.ev === 'ticket').pop();
  assert.match(dec.text, /ثبت بلاغ الفني/); assert.equal(dec.actor.name, 'محمد');
  assert.equal(mv2.acts.length, 0);
});

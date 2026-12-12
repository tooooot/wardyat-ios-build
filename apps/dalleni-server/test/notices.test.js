// الإشعارات المحسوبة لكل دور، وإيصال السداد صورةً يراها المدير
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-notices-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
const store = require('../lib/store'); const notices = require('../lib/notices'); const finance = require('../lib/finance');
test.after(() => server.close());

test('لكل دور سطوره، والعاجل أولاً، ويزول السطر بتنفيذه', () => {
  const d = store.data(); const now = Date.now();
  d.requests.r1 = { id: 'r1', customerId: 'u1', craft: 'ac', status: 'quoted', createdAt: now };
  d.partners = { p1: { id: 'p1', userId: 'u2', status: 'active' } };
  d.workers.w1 = { id: 'w1', userId: 'u3', partnerId: 'p1', name: 'نادر', craft: 'ac', claimed: true, verified: false };
  d.tickets = { t1: { id: 't1', workerId: 'w1', partnerId: 'p1', reporter: 'customer', status: 'open_supervisor', requestId: 'r1' } };
  d.commissions = [{ workerId: 'w1', amount: 12, status: 'due' }];
  assert.deepEqual(notices.forUser({ id: 'u1' }).items.map((x) => x.kind), ['bill']);
  assert.deepEqual(notices.forUser({ id: 'u2' }).items.map((x) => x.kind), ['shop_ticket', 'pending_worker']);
  assert.deepEqual(notices.forUser({ id: 'u3' }).items.map((x) => x.kind), ['work_ticket', 'dues']);
  d.workers.w1.verified = true; d.tickets.t1.status = 'resolved';
  assert.deepEqual(notices.forUser({ id: 'u2' }).items, []);
});

test('السداد بصورة بلا مرجع، والصورة للإدارة فقط', async () => {
  assert.equal(finance.recordPayment({ id: 'w1' }, { amount: 10 }).ok, true);   // الرقم صار اختيارياً (2026-12-12)
  const x = finance.recordPayment({ id: 'w1' }, { amount: 10 }, 'w1-pay-x.png'); assert.equal(x.ok, true);
  fs.mkdirSync(path.join(dir, 'private'), { recursive: true }); fs.writeFileSync(path.join(dir, 'private', 'w1-pay-x.png'), Buffer.from('img'));
  await new Promise((r) => server.listen(0, r));
  const url = `http://127.0.0.1:${server.address().port}/api/admin/payments/${x.payment.id}/receipt`;
  assert.equal((await fetch(url)).status, 401);
  const j = await (await fetch(url, { headers: { 'x-admin-key': 'k' } })).json();
  assert.equal(j.image, `data:image/png;base64,${Buffer.from('img').toString('base64')}`);
});

test('كل سطر يحمل ما يفتحه، ومشرف المنطقة يرى بلاغ حيّه، والمحل يعلم بالتصعيد وقرب المهلة', async () => {
  const d = store.data(); const now = Date.now(); const shopnotify = require('../lib/shopnotify');
  d.shops = { s9: { id: 's9', supervisorId: 'abcdefabcd' } }; d.staff = { abcdefabcd1111: { name: 'مشرف', role: 'area', email: 'a@x.com', districts: [] } };
  d.users.sup9 = { id: 'sup9', email: 'a@x.com', emailVerified: true };
  d.partners = { p9: { id: 'p9', userId: 'o9', status: 'active', shopId: 's9', name: 'محل' } };
  d.workers = { w9: { id: 'w9', userId: 'u9', partnerId: 'p9', name: 'نادر', claimed: true, verified: true, approvedAt: now } };
  d.requests = { r9: { id: 'r9', customerId: 'c9', craft: 'ac', status: 'done', customerPhone: '966500000009', createdAt: now } };
  d.tickets = { t9: { id: 't9', workerId: 'w9', partnerId: 'p9', reporter: 'customer', status: 'open_supervisor', requestId: 'r9', text: 'لا يبرد', createdAt: now - 3600e3, dueAt: now + 1800e3 } };
  d.commissions = []; d.payments = [{ workerId: 'w9', amount: 10, status: 'rejected', at: now }];
  const w = notices.forUser({ id: 'u9' }).items;
  assert.deepEqual(w.map((x) => x.kind).sort(), ['approved', 'pay_rejected', 'work_ticket']);
  const wt = w.find((x) => x.kind === 'work_ticket'); assert.equal(wt.customerPhone, '966500000009'); assert.equal(wt.text, 'لا يبرد');
  assert.deepEqual(notices.forUser({ id: 'sup9' }, now, { area: true }).items.map((x) => [x.kind, x.ticketId]), [['area_ticket', 't9']]);
  const pings = []; const ping = (id, m) => pings.push([id, m.data.type, m.data.kind, m.data.id]);
  let out = await shopnotify.run(ping);
  assert.deepEqual(out.map((e) => e.kind), ['ticket', 'due']);
  assert.ok(pings.some((x) => x[0] === 'o9' && x[2] === 'due' && x[3] === 't9') && pings.some((x) => x[0] === 'sup9' && x[1] === 'area'));
  assert.equal((await shopnotify.run(ping)).length, 0);
  require('../lib/tickets').escalate('t9', 'system');
  out = await shopnotify.run(ping); assert.deepEqual(out.map((e) => e.kind), ['escalated']);
  assert.deepEqual(notices.forUser({ id: 'o9' }).items.map((x) => x.kind), ['shop_escalated']);
});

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
  assert.equal(finance.recordPayment({ id: 'w1' }, { amount: 10 }).ok, false);
  const x = finance.recordPayment({ id: 'w1' }, { amount: 10 }, 'w1-pay-x.png'); assert.equal(x.ok, true);
  fs.mkdirSync(path.join(dir, 'private'), { recursive: true }); fs.writeFileSync(path.join(dir, 'private', 'w1-pay-x.png'), Buffer.from('img'));
  await new Promise((r) => server.listen(0, r));
  const url = `http://127.0.0.1:${server.address().port}/api/admin/payments/${x.payment.id}/receipt`;
  assert.equal((await fetch(url)).status, 401);
  const j = await (await fetch(url, { headers: { 'x-admin-key': 'k' } })).json();
  assert.equal(j.image, `data:image/png;base64,${Buffer.from('img').toString('base64')}`);
});

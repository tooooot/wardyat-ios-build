// المال بضغطة لكل دور (قرار المالك 2026-12-10): فاتورة شهرية، اعتراض، تحصيل المحل، الصرف الشهري وتأكيد الوصول، والرصيد الزائد
process.env.EXPANSION = '0';
const test = require('node:test'); const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-money-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', ADMIN_EMAILS: 'boss@x.com', CHASE: '0' });
const { server } = require('../server'); const store = require('../lib/store'); const tasks = require('../lib/tasks'); const inv = require('../lib/invoices'); const col = require('../lib/collection'); const finance = require('../lib/finance');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const call = async (tok, p, body) => { const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const PT = 'c'.repeat(32); const DAY = 864e5;
const ownerList = () => tasks.list({ role: 'owner', name: 'محمد' }, { inScope: () => true, userInScope: () => true }, {}).items;
const lastMonth = () => inv.monthStart() - 10 * DAY;

function seed() {
  const d = store.data(); const now = Date.now();
  d.users = { boss: { id: 'boss', name: 'محمد', email: 'boss@x.com', emailVerified: true }, us: { id: 'us', name: 'ريما' }, uw1: { id: 'uw1', name: 'صبا' }, cust: { id: 'cust', name: 'هند' } };
  d.sessions = { m: 'boss', w1: 'uw1' };
  d.partners = { p1: { id: 'p1', name: 'ريموش', status: 'active', userId: 'us', token: PT } };
  d.workers = { w1: { id: 'w1', name: 'صبا', craft: 'plumbing', verified: true, claimed: true, userId: 'uw1', partnerId: 'p1', phone: '966500000011' } };
  d.requests = { r1: { id: 'r1', customerId: 'cust', craft: 'plumbing', status: 'done', price: 100, assignedWorkerId: 'w1', events: [], createdAt: now }, r2: { id: 'r2', customerId: 'cust', craft: 'plumbing', status: 'done', price: 80, assignedWorkerId: 'w1', events: [], createdAt: now } };
  const at = lastMonth();
  d.commissions = [{ id: 'c1', requestId: 'r1', workerId: 'w1', amount: 10, platform: 5, sponsor: 5, status: 'due', at }, { id: 'c2', requestId: 'r2', workerId: 'w1', amount: 10, platform: 5, sponsor: 5, status: 'due', at: at + 1000 }];
  d.ledger = [{ id: 'l1', requestId: 'r1', partnerId: 'p1', workerId: 'w1', share: 5, status: 'accrued', at }, { id: 'l2', requestId: 'r2', partnerId: 'p1', workerId: 'w1', share: 5, status: 'accrued', at: at + 1000 }];
  d.payments = []; d.credits = {}; d.settings = {};
}

test('فاتورة الشهر الماضي في سكرتير الفني، والاعتراض يحسمه المحل بضغطة فتُلغى العمولة وحصتها', async () => {
  seed(); const d = store.data();
  const f = inv.forWorker(d.workers.w1)[0]; assert.equal(f.due, 20); assert.ok(f.closed); assert.match(f.no, /^F-/);
  const card = tasks.forWorker(d.workers.w1).find((x) => x.id === `winv:${f.period}`); assert.ok(card); assert.equal(card.fix.go, 'collect');
  const st = await call('w1', '/api/worker/statement'); assert.equal(st.j.invoices[0].due, 20); assert.equal(st.j.items.find((x) => x.id === 'c2').canDispute, true);
  const dz = await call('w1', '/api/worker/commissions/c2/dispute', { reason: 'cancelled' }); assert.equal(dz.s, 200, JSON.stringify(dz.j));
  assert.equal(inv.forWorker(d.workers.w1)[0].due, 10, 'المعترض عليها خارج المطالبة'); assert.equal(inv.forWorker(d.workers.w1)[0].disputed, 10);
  const sc = tasks.forShop(d.partners.p1).find((x) => x.id === 'sdsp:c2'); assert.ok(sc); assert.match(sc.fix.label, /احذف العمولة/);
  assert.equal((await call(null, sc.fix.path, {})).s, 200);
  assert.equal(d.commissions[1].status, 'void'); assert.equal(d.ledger[1].status, 'void', 'حصة المحل عن الطلب أُلغيت معها');
  assert.ok(d.requests.r2.events.some((e) => e.by && e.by.name === 'ريموش'), 'بطاقة باسم من حسم');
});

test('بعد يوم 5 بلا سداد: يتوقف الفني، والمحل «استلمت نقداً» بضغطة فيعود، والمالك يؤكد الحوالة', async () => {
  seed(); const d = store.data(); d.commissions.forEach((c) => { c.dueAt = Date.now() - 2 * DAY; });
  assert.equal(col.overdue(d.workers.w1), true);
  const sc = tasks.forShop(d.partners.p1).find((x) => x.id === 'scol:w1'); assert.ok(sc); assert.match(sc.fix.label, /استلمت 20 ريال/);
  assert.equal((await call(null, sc.fix.path, {})).s, 200);
  assert.equal(col.overdue(d.workers.w1), false, 'الإيصال المعلّق يغطي المبلغ');
  const pc = ownerList().find((x) => x.id.startsWith('pay:')); assert.ok(pc); assert.match(pc.why, /ريموش نقداً/);
});

test('الرصيد الزائد يسدد ما بعده، والصرف الشهري للمحل بضغطة ثم «لم تصلني» يصل المالك', async () => {
  seed(); const d = store.data();
  const p = finance.recordPayment(d.workers.w1, { amount: 25, ref: 'SARIE-1' }).payment; finance.confirmPayment(p.id, 'محمد');
  assert.equal(inv.credit('w1'), 5); assert.ok(d.commissions.every((c) => c.status === 'paid'));
  d.commissions.push({ id: 'c3', requestId: 'r3', workerId: 'w1', amount: 5, status: 'due', at: Date.now() }); inv.addCredit('w1', 0.0001);
  assert.equal(d.commissions[2].status, 'paid', 'الرصيد سدّد العمولة الجديدة');
  const po = ownerList().find((x) => x.id === 'pout:all'); assert.ok(po, 'صرف حصص الشهر الماضي'); assert.match(po.what, /10 ريال/);
  assert.equal((await call('m', po.fix.path, po.fix.body)).s, 200); assert.ok(d.ledger.every((e) => e.status === 'paid'));
  const ack = tasks.forShop(d.partners.p1).find((x) => x.id === 'sack:p1'); assert.ok(ack);
  const miss = ack.alts[0]; assert.equal((await call(null, miss.path, {})).s, 200);
  const pm = ownerList().find((x) => x.id === 'pmis:p1'); assert.ok(pm);
  assert.equal((await call('m', pm.fix.path, {})).s, 200); assert.ok(d.ledger.every((e) => e.status === 'accrued'), 'عادت مستحقة');
});

test('حصة مصروفة لمحل: تُعتبر وصلت تلقائياً بعد 3 أيام ما لم يعترض', () => {
  const store = require('../lib/store'); const inv = require('../lib/invoices'); const D = store.data(); const t = Date.now();
  D.ledger = [{ id: 'a', partnerId: 'p', status: 'paid', paidAt: t - 4 * 86400e3, share: 5 }, { id: 'b', partnerId: 'p', status: 'paid', paidAt: t - 86400e3, share: 5 }, { id: 'c', partnerId: 'p', status: 'paid', paidAt: t - 9 * 86400e3, share: 5, ack: 'missing' }];
  assert.equal(inv.autoAck(t), 1);
  assert.equal(D.ledger[0].ack, 'auto'); assert.ok(!D.ledger[1].ack); assert.equal(D.ledger[2].ack, 'missing');
});

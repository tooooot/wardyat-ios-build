// التحصيل: المراحل الزمنية، من يرى من، رفع الإيصال عن الفني، رقم الإيصال، والعقوبات المطفأة حتى يفعّلها المالك
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-col-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0', ADMIN_EMAILS: 'boss@x.com' });
const { server } = require('../server');
const store = require('../lib/store'); const col = require('../lib/collection');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const DAY = 24 * 3600e3;
const call = async (tok, m, p, body) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok === 'k' ? { 'x-admin-key': 'k' } : tok ? { authorization: `Bearer ${tok}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { s: r.status, j: await r.json() }; };

test('المحل ثم المشرف ثم المدير، والإيصال يُرفع ويتأكد برقم', async () => {
  const d = store.data(); const now = Date.now();
  d.shops = { s1: { id: 's1', supervisorId: 'aaaaaaaaaa' } };
  d.staff = { aaaaaaaaaa11: { name: 'مشرف', role: 'area', email: 'a@x.com', districts: [] } };
  d.users = { boss: { id: 'boss', email: 'boss@x.com', emailVerified: true }, sup: { id: 'sup', email: 'a@x.com', emailVerified: true, name: 'مشرف' }, own: { id: 'own', name: 'صاحب' }, other: { id: 'other' }, tec: { id: 'tec' } };
  d.sessions = { b: 'boss', s: 'sup', o: 'own', x: 'other', t: 'tec' };
  d.partners = { p1: { id: 'p1', userId: 'own', status: 'active', shopId: 's1', name: 'محل' } };
  d.workers = { w1: { id: 'w1', userId: 'tec', partnerId: 'p1', name: 'سعيد', phone: '966500000001', verified: true, claimed: true } };
  d.settings = { collectionSince: now - 30 * DAY };
  // منذ 2026-12-10: العمر من استحقاق الفاتورة (يوم 5)؛ قبله الفني، ثم المحل، فالمشرف بعد 3 أيام، فالمالك بعد 5
  const age = (n) => { d.commissions = [{ id: 'c1', requestId: 'r1', workerId: 'w1', amount: 10, status: 'due', at: now, dueAt: now - n * DAY - 1000 }]; };
  for (const [n, stage] of [[-1, 'worker'], [0, 'shop'], [3, 'supervisor'], [5, 'manager']]) { age(n); assert.equal(col.stageOf(d.workers.w1).stage, stage); }

  // تنبيه واحد لكل انتقال
  const pings = []; const ping = (id, m) => pings.push([id, m.data.type]); const owners = () => [d.users.boss];
  age(-1); col.tick(ping, owners); assert.equal(pings.length, 0);
  age(0); col.tick(ping, owners); col.tick(ping, owners);
  assert.deepEqual(pings, [['own', 'collect'], ['tec', 'dues']]);

  assert.equal((await call('x', 'GET', '/api/me/collections')).j.items.length, 0);
  const mine = (await call('o', 'GET', '/api/me/collections')).j;
  assert.equal(mine.items[0].blocked, true, 'مضى موعد الفاتورة: يتوقف استقباله بلا حد مبلغ');
  assert.equal(mine.items[0].yours, true); assert.equal(mine.items[0].as, 'shop'); assert.equal(mine.canToggle, false);
  assert.match(decodeURIComponent(mine.items[0].wa), /عمولة معلم 10 ريال/);
  assert.equal((await call('s', 'GET', '/api/me/collections')).j.items[0].yours, false);   // لم تصل المشرف بعد
  assert.equal((await call('x', 'POST', '/api/me/collections/w1/contact', {})).s, 404);
  assert.equal((await call('o', 'POST', '/api/me/collections/w1/lang', { lang: 'ur' })).s, 200);
  assert.match(decodeURIComponent((await call('o', 'GET', '/api/me/collections')).j.items[0].wa), /معلم کی کمیشن/);
  assert.equal((await call('o', 'POST', '/api/me/collections/w1/contact', { how: 'call' })).s, 200);

  // الإيقاف والحجز مطفآن حتى يفعّلهما المالك
  age(5); d.ledger = [{ id: 'l1', requestId: 'r1', partnerId: 'p1', workerId: 'w1', share: 5, status: 'accrued' }];
  assert.equal(col.overdue(d.workers.w1), true); assert.equal(col.isHeld(d.ledger[0]), false, 'حجز الحصص مطفأ حتى يفعّله المالك');
  assert.equal((await call('o', 'POST', '/api/me/collections-enforce', { on: true })).s, 403);
  assert.equal((await call('b', 'POST', '/api/me/collections-enforce', { on: true })).j.enforce, true);
  assert.equal(col.overdue(d.workers.w1), true); assert.equal(col.isHeld(d.ledger[0]), true);

  const img = 'data:image/png;base64,' + Buffer.from('\x89PNG receipt one').toString('base64');
  const up = await call('o', 'POST', '/api/me/collections/w1/receipt', { amount: 10, image: img });
  assert.equal(up.s, 200, JSON.stringify(up.j));
  assert.equal(col.overdue(d.workers.w1), false);   // رفع إيصالاً يغطي المبلغ
  assert.equal(d.payments[0].uploadedBy, 'المحل صاحب');
  const ok = await call('k', 'POST', `/api/admin/payments/${up.j.id}/confirm`, {});
  assert.equal(ok.j.payment.number, 'R-000001');
  assert.equal(col.isHeld(d.ledger[0]), false);     // وصل المال فعاد الحجز
  assert.equal(col.stageOf(d.workers.w1), null);
});

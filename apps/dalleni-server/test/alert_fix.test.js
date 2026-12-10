// كل تنبيه بحل مقترح بضغطة: تحويل الطلب لفني آخر، وإزالة خطأ الربط، وبطاقة واحدة للطلب
process.env.EXPANSION = '0'; process.env.PLACES_PAGES = '0';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-fix-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), DEV_OTP: '1', ADMIN_KEY: 'k', BASE_URL: 'http://t', ADMIN_EMAILS: 'boss@x.com' });
const { server } = require('../server'); const store = require('../lib/store'); const alerts = require('../lib/alerts');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const call = async (m, p, body) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-admin-key': 'k' }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };

test('فني قُبل واختفى: بطاقة واحدة بزر «حوّل لفني آخر» ينفّذ فعلاً', async () => {
  const d = store.data(); const now = Date.now();
  d.users.c1 = { id: 'c1', name: 'عميل', phone: '966555000001', role: 'customer' };
  d.workers.w1 = { id: 'w1', name: 'سامي', phone: '966555000009', craft: 'plumbing', verified: true, claimed: true, online: true, lat: 22.8, lng: 39.03, lastSeen: now - 600 * 60000 };
  d.requests.q1 = { id: 'q1', customerId: 'c1', craft: 'plumbing', status: 'assigned', assignedWorkerId: 'w1', assignedAt: now - 120 * 60000, createdAt: now - 130 * 60000, etaMin: 10, lat: 22.8, lng: 39.03, events: [], referrals: [], offers: [], notified: ['w1'] };
  store.save();
  const mine = alerts.compute({ ignoreSnooze: true }).filter((a) => a.requestId === 'q1' && ['late', 'lost', 'idle'].includes(a.kind));
  assert.equal(mine.length, 1, 'تأخر + انقطع + لم يتحرك = بطاقة واحدة');
  assert.equal(mine[0].keys.length, 3);
  assert.equal(mine[0].fix.op, 'post'); assert.equal(mine[0].fix.path, '/api/admin/requests/q1/reassign');
  const r = await call('POST', mine[0].fix.path, {}); assert.equal(r.s, 200, JSON.stringify(r.j));
  const q = store.data().requests.q1;
  assert.equal(q.assignedWorkerId, null); assert.ok(['searching', 'waiting', 'open'].includes(q.status));
  assert.ok(!(q.notified || []).includes('w1'), 'الفني المسحوب منه لا يُعاد إليه');
  assert.equal(q.dropped[0].workerId, 'w1');
  assert.ok(!alerts.compute({ ignoreSnooze: true }).some((a) => a.requestId === 'q1' && ['late', 'lost', 'idle'].includes(a.kind)));
  assert.equal((await call('POST', '/api/admin/requests/q1/reassign', {})).s, 400, 'لا يُسحب مرتين');
});

test('تأجيل البطاقة المدموجة يؤجل كل مفاتيحها', async () => {
  const d = store.data(); const now = Date.now();
  d.requests.q2 = { ...d.requests.q1, id: 'q2', status: 'assigned', assignedWorkerId: 'w1', assignedAt: now - 120 * 60000, dropped: undefined };
  store.save();
  const a = alerts.compute().find((x) => x.requestId === 'q2' && x.kind === 'late');
  assert.equal((await call('POST', '/api/admin/alerts/snooze', { key: a.key, minutes: 30 })).s, 200);
  assert.ok(!alerts.compute().some((x) => x.requestId === 'q2' && ['late', 'lost', 'idle'].includes(x.kind)), 'لا يظهر بدله «انقطع» أو «لم يتحرك»');
});

test('خطأ الربط: زر «أزل التنبيه» له مسار يعمل', async () => {
  const net = require('../lib/network');
  const d = store.data(); d.linklog = [{ id: 'e1', at: Date.now(), level: 'error', kind: 'expired', type: 'shop', name: 'محل', message: 'انتهى' }]; store.save();
  const a = alerts.compute({ ignoreSnooze: true }).find((x) => x.kind === 'link');
  assert.ok(a && a.fix && a.fix.op === 'post');
  assert.equal((await call('POST', a.fix.path, {})).s, 200);
  assert.equal(net.openErrors().length, 0);
});

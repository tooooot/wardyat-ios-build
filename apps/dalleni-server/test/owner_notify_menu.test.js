// 2026-12-10: محل أضاف بنداً في قائمته ولم يصل المالك شيء. كل تعديل فعلي واقتراح خدمة يصل المالك،
// والبند الجديد الذي يصل خلال مهلة العشر دقائق لا يضيع بل يُبلَّغ بعدها.
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs'); const crypto = require('crypto');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-menu-'));
const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const P8 = path.join(dir, 'AuthKey_TESTKEY123.p8'); fs.writeFileSync(P8, privateKey.export({ type: 'pkcs8', format: 'pem' }));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), APNS_P8_FILE: P8, APNS_KEY_ID: 'TESTKEY123', APNS_TEAM_ID: 'TEAM123456', ADMIN_EMAILS: 'boss@example.com', EXPANSION: '0', ADMIN_KEY: 'k' });
const { server, rtSweep } = require('../server');
const store = require('../lib/store'); const push = require('../lib/push');
const IOS = 'ab12cd34'.repeat(8);
let base;
test.before(async () => { await new Promise((r) => server.listen(0, r)); base = `http://127.0.0.1:${server.address().port}`; });
test.after(() => { server.close(); });
const wait = (ms = 80) => new Promise((r) => setTimeout(r, ms));
const post = (p, b) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(async (r) => ({ status: r.status, j: await r.json() }));

test('تعديل قائمة المحل واقتراح خدمة يصلان المالك، والحفظ بلا تغيير لا يزعج أحداً', async () => {
  const d = store.data(); const calls = [];
  push.setApns(async (host, headers, payload) => { calls.push(JSON.parse(payload)); return { status: 200, body: '' }; });
  d.users.boss = { id: 'boss', name: 'المالك', email: 'boss@example.com', emailVerified: true, role: 'customer', createdAt: 1 };
  push.register(d.users.boss, IOS, 'ios');
  const sp = require('../lib/partners').create({ name: 'ريموش', phone: '966500777101', type: 'shop', area: 'جدة' });
  d.workers.wp = { id: 'wp', phone: '966500777102', name: 'ع', craft: 'plumbing', partnerId: sp.id, verified: true, claimed: true, prices: {} };
  sp.menu = { pl_check: 10 }; store.save();
  let r = await post(`/api/partner/${sp.token}/menu`, { prices: { pl_check: 10, pl_leak: 90 } });
  assert.equal(r.status, 200); await wait();
  const a = calls.filter((c) => c.aps.alert);
  assert.equal(a.length, 1); assert.match(a[0].aps.alert.title, /ريموش عدّل قائمة أسعاره/); assert.match(a[0].aps.alert.body, /أضاف .*90 ريال/);
  r = await post(`/api/partner/${sp.token}/menu`, { prices: { pl_check: 10, pl_leak: 90 } });   // بلا تغيير
  await wait(); assert.equal(calls.filter((c) => c.aps.alert).length, 1);
  r = await post(`/api/partner/${sp.token}/menu`, { craft: 'plumbing', suggest: { name: 'تركيب سخان شمسي', price: 300 } });
  assert.equal(r.status, 200); await wait();
  const b = calls.filter((c) => c.aps.alert);
  assert.equal(b.length, 2); assert.match(b[1].aps.alert.title, /خدمة مقترحة تنتظر اعتمادك/); assert.match(b[1].aps.alert.body, /ريموش: تركيب سخان شمسي 300/);
});

test('«اليوم»: الخدمة المقترحة بطاقة، والبند الجديد داخل مهلة العشر دقائق لا يضيع', async () => {
  const d = store.data(); const calls = [];
  push.setApns(async (host, headers, payload) => { calls.push(JSON.parse(payload)); return { status: 200, body: '' }; });
  const actions = require('../lib/actions');
  const cards = actions.compute({ role: 'owner' }, { inScope: () => true, userInScope: () => true }).cards;
  const sv = cards.find((c) => c.key === 'services'); assert.ok(sv); assert.equal(sv.go, 'services'); assert.equal(sv.count, 1);
  rtSweep(); await wait();                                                        // أول قراءة
  const n0 = calls.filter((c) => c.aps.alert).length;
  d.workers.w1 = { id: 'w1', name: 'فهد', phone: '966500000551', craft: 'ac', idStatus: 'pending' };
  rtSweep(); await wait();
  assert.equal(calls.filter((c) => c.aps.alert).length, n0 + 1);                 // أُبلغ
  d.workers.w2 = { id: 'w2', name: 'سالم', phone: '966500000552', craft: 'ac', idStatus: 'pending' };
  rtSweep(); await wait();
  assert.equal(calls.filter((c) => c.aps.alert).length, n0 + 1);                 // داخل المهلة: ينتظر
  const _now = Date.now; Date.now = () => _now() + 11 * 60e3;
  try { rtSweep(); await wait(); } finally { Date.now = _now; }
  const last = calls.filter((c) => c.aps.alert);
  assert.equal(last.length, n0 + 2); assert.match(last[last.length - 1].aps.alert.title, /السكرتير: هوية/);   // يسمّي أهم مهمة (الأقدم أولاً)   // بعد المهلة يصل ولا يضيع
});

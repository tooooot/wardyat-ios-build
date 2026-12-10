// إشعار «اليوم» الهادئ: إجراء جديد ← إشعار واحد برقم الأيقونة، وما نُفّذ ينقص الرقم بصمت
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs'); const crypto = require('crypto');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-actpush-'));
const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const P8 = path.join(dir, 'AuthKey_TESTKEY123.p8'); fs.writeFileSync(P8, privateKey.export({ type: 'pkcs8', format: 'pem' }));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), APNS_P8_FILE: P8, APNS_KEY_ID: 'TESTKEY123', APNS_TEAM_ID: 'TEAM123456', ADMIN_EMAILS: 'boss@example.com', EXPANSION: '0', ADMIN_KEY: 'k' });
const { server, rtSweep } = require('../server');
const store = require('../lib/store'); const push = require('../lib/push');
const IOS = 'ab12cd34'.repeat(8);
test.after(() => { server.close(); });

test('إجراء جديد يدفع إشعاراً واحداً برقم الأيقونة، وتنفيذه يُنقص الرقم بصمت، وبلا إزعاج عند الإقلاع', async () => {
  const d = store.data(); const calls = [];
  push.setApns(async (host, headers, payload) => { calls.push(JSON.parse(payload)); return { status: 200, body: '' }; });
  d.users.boss = { id: 'boss', name: 'المالك', email: 'boss@example.com', emailVerified: true, role: 'customer', createdAt: 1 };
  push.register(d.users.boss, IOS, 'ios');
  const wait = () => new Promise((r) => setTimeout(r, 60));
  rtSweep(); await wait();                                        // أول قراءة: لا إشعار
  assert.equal(calls.length, 0);
  d.workers.wid = { id: 'wid', name: 'فهد', phone: '966500000555', craft: 'ac', idStatus: 'pending', idAt: Date.now() };   // إجراء ليس تنبيهاً: هوية تنتظر المراجعة
  rtSweep(); await wait();
  const a = calls.filter((c) => c.aps.alert); assert.equal(a.length, 1);
  assert.equal(a[0].aps.badge, 1); assert.match(a[0].aps.alert.title, /السكرتير: هوية فهد تنتظر مراجعتك/); assert.match(a[0].aps.alert.body, /وثّقها/);   // السكرتير يسمّي المهمة والمطلوب (2026-12-10)
  rtSweep(); await wait(); assert.equal(calls.filter((c) => c.aps.alert).length, 1);       // لا تكرار بلا تغيّر
  // تنبيه عاجل (رسالة عميل) يحمل رقم الأيقونة المحدَّث بدل إشعارين
  d.support = d.support || {}; d.support.uZ = { userId: 'uZ', name: 'منى', unread: 1, at: Date.now() - 3 * 3600e3, messages: [{ from: 'user', text: 'مرحبا', at: 1 }] };
  rtSweep(); await wait();
  const al = calls.filter((c) => c.aps.alert); assert.equal(al.length, 2); assert.equal(al[1].aps.alert.title, 'تنبيه من معلم'); assert.equal(al[1].aps.badge, 2);
  assert.equal(calls.filter((c) => !c.aps.alert).length, 0);                                     // ولا إشعار رقم صامت زائد
  d.support.uZ.unread = 0; delete d.workers.wid.idStatus;                                       // نُفِّذت الإجراءات
  rtSweep(); await wait();
  const b = calls[calls.length - 1]; assert.deepEqual(b.aps, { badge: 0 });                    // رقم فقط، بلا نص ولا صوت
});

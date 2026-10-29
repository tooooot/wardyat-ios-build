const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs'); const crypto = require('crypto');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-apns-'));
const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const P8 = path.join(dir, 'AuthKey_TESTKEY123.p8'); fs.writeFileSync(P8, privateKey.export({ type: 'pkcs8', format: 'pem' }));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), APNS_P8_FILE: P8, APNS_KEY_ID: 'TESTKEY123', APNS_TEAM_ID: 'TEAM123456' });
const store = require('../lib/store'); const push = require('../lib/push');
const IOS = 'a1b2c3d4'.repeat(8);          // رمز APNs: 64 خانة سداسية
const FCM = 'fcm-token:' + 'x'.repeat(40);

test('iOS: الرمز السداسي الطويل يُسجَّل iOS تلقائياً، والإرسال عبر APNs بترويسات وحمولة صحيحة وتوقيع ES256 صالح', async () => {
  const u = { id: 'u1', devices: [] };
  assert.equal(push.register(u, IOS, 'android'), true); assert.equal(u.devices[0].platform, 'ios');   // حتى لو ادّعى التطبيق android
  assert.equal(push.register(u, FCM, 'android'), true); assert.equal(u.devices[1].platform, 'android');
  const calls = [];
  push.setApns(async (host, headers, payload) => { calls.push({ host, headers, payload }); return { status: 200, body: '' }; });
  assert.equal(push.state().apns.configured, true); assert.equal(push.state().apns.keyId, 'TESTKEY123');
  const n = await push.send({ ...u, devices: [u.devices[0]] }, { title: 'طلب جديد', body: 'سباكة قريبة منك', data: { type: 'newRequest', id: 'q1' }, tag: 'req', urgent: true });
  assert.equal(n, 1); assert.equal(calls.length, 1);
  const c = calls[0]; assert.equal(c.host, 'api.push.apple.com');
  assert.equal(c.headers[':path'], `/3/device/${IOS}`); assert.equal(c.headers['apns-topic'], 'net.wardyat.dalleni');
  assert.equal(c.headers['apns-push-type'], 'alert'); assert.equal(c.headers['apns-priority'], '10');
  const body = JSON.parse(c.payload); assert.deepEqual(body.aps.alert, { title: 'طلب جديد', body: 'سباكة قريبة منك' }); assert.equal(body.aps.sound, 'default'); assert.equal(body.aps['thread-id'], 'req');
  assert.equal(body.type, 'newRequest'); assert.equal(body.id, 'q1');
  // توقيع JWT صالح بالمفتاح العام وبمعرّف المفتاح والفريق
  const [h, cl, sig] = c.headers.authorization.replace('bearer ', '').split('.');
  assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url')), { alg: 'ES256', kid: 'TESTKEY123' }); assert.equal(JSON.parse(Buffer.from(cl, 'base64url')).iss, 'TEAM123456');
  assert.equal(crypto.verify('sha256', Buffer.from(`${h}.${cl}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')), true);
});

test('iOS: رمز غير صالح (410 أو BadDeviceToken) يُحذف، وأي خطأ آخر لا يحذفه، ولا يمنع أجهزة أندرويد الأخرى', async () => {
  const u = { id: 'u2', devices: [] }; push.register(u, IOS, 'ios');
  push.setApns(async () => ({ status: 410, body: '{"reason":"Unregistered"}' }));
  assert.equal(await push.send(u, { title: 'x', body: 'y' }), 0); assert.equal(u.devices.length, 0);
  push.register(u, IOS, 'ios'); push.setApns(async () => ({ status: 429, body: '{"reason":"TooManyRequests"}' }));
  assert.equal(await push.send(u, { title: 'x', body: 'y' }), 0); assert.equal(u.devices.length, 1);
  push.setApns(async () => ({ status: 400, body: '{"reason":"BadDeviceToken"}' }));
  await push.send(u, { title: 'x', body: 'y' }); assert.equal(u.devices.length, 0);
  push.setApns(async () => { throw new Error('network down'); }); push.register(u, IOS, 'ios');
  assert.equal(await push.send(u, { title: 'x', body: 'y' }), 0); assert.equal(u.devices.length, 1);     // خطأ شبكة: يبقى الرمز
});

test('بلا مفتاح APNs: iOS يُسجَّل «تخطّي» بصدق ولا يحدث انهيار', async () => {
  const keep = process.env.APNS_KEY_ID; delete process.env.APNS_KEY_ID;
  const u = { id: 'u3', devices: [] }; push.register(u, IOS, 'ios');
  assert.equal(await push.send(u, { title: 'x', body: 'y' }), 0); assert.equal(push.state().apns.configured, false); assert.equal(u.devices.length, 1);
  process.env.APNS_KEY_ID = keep;
});

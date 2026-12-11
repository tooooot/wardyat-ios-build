// مراقبة السكرتير (2026-12-11): صفحة سرية تعرض مهام كل عضو؛ السر الخاطئ 404
process.env.EXPANSION = '0';
const test = require('node:test'); const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-sec-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', ADMIN_EMAILS: 'boss@x.com', CHASE: '0' });
const { server } = require('../server'); const store = require('../lib/store');
let base; const SEC = 'a'.repeat(24);
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });

test('السر الخاطئ 404، والصحيح يعرض المالك والمحل والفني بمهامهم', async () => {
  fs.writeFileSync(path.join(dir, 'diag_secret'), SEC);
  const d = store.data();
  d.users = { boss: { id: 'boss', name: 'محمد', email: 'boss@x.com', emailVerified: true }, so: { id: 'so', name: 'صاحب' }, uw: { id: 'uw', name: 'صبا' } };
  d.partners = { p1: { id: 'p1', name: 'ريموش', status: 'active', userId: 'so', token: 'e'.repeat(32) } };
  d.workers = { w1: { id: 'w1', name: 'صبا', craft: 'plumbing', userId: 'uw', partnerId: 'p1', claimed: true, verified: false } };
  assert.equal((await fetch(base + '/sec/' + 'b'.repeat(24))).status, 404);
  const page = await fetch(base + '/sec/' + SEC); assert.equal(page.status, 200); assert.match(await page.text(), /مراقبة السكرتير/);
  const j = await (await fetch(base + '/sec/' + SEC + '/list')).json();
  const kinds = j.people.map((p) => p.kind);
  assert.ok(kinds.includes('المالك')); assert.ok(kinds.includes('محل')); assert.ok(kinds.includes('فني'));
  const shop = j.people.find((p) => p.kind === 'محل');
  assert.ok(shop.items.some((t) => /صبا/.test(t.what)), 'فني المحل غير الموثق مهمة عند المحل: ' + JSON.stringify(shop.items));
});

test('عين معلم: لقطة المشكلة لا تُقبل إلا بموافقة صاحبها، وتظهر عنده في صفحة المراقبة (2026-12-11)', async () => {
  const d = store.data(); d.sessions = d.sessions || {}; d.sessions.tw = 'uw';
  const H = { 'content-type': 'application/json', authorization: 'Bearer tw' };
  const png = Buffer.from('89504e470d0a1a0a', 'hex').toString('base64');
  const shot = () => fetch(base + '/api/screen-shot', { method: 'POST', headers: H, body: JSON.stringify({ problem: true, why: 'شاشة فارغة: الأرباح', png }) });
  assert.equal((await shot()).status, 403, 'بلا موافقة: مرفوضة');
  const me0 = await (await fetch(base + '/api/me', { headers: H })).json(); assert.equal(me0.user.eyeOk, null, 'لم يُسأل بعد');
  assert.equal((await fetch(base + '/api/me/eye', { method: 'POST', headers: H, body: JSON.stringify({ on: true }) })).status, 200);
  assert.equal((await shot()).status, 200);
  const j = await (await fetch(base + '/sec/' + SEC + '/list')).json();
  const w = j.people.find((p) => p.kind === 'فني');
  assert.equal(w.eye, true); assert.equal(w.shots.length, 1); assert.match(w.shots[0].why, /شاشة فارغة/);
  const img = await fetch(base + '/sec/' + SEC + '/shot/' + w.shots[0].file); assert.equal(img.status, 200); assert.equal(img.headers.get('content-type'), 'image/png');
  assert.equal((await fetch(base + '/sec/' + 'b'.repeat(24) + '/shot/' + w.shots[0].file)).status, 404, 'الصورة بالسر فقط');
  await fetch(base + '/api/me/eye', { method: 'POST', headers: H, body: JSON.stringify({ on: false }) });
  assert.equal((await shot()).status, 403, 'أوقفها: لا لقطات');
});

test('تصوير الشاشات لكل مستخدم بموافقته: يبدأ التسجيل، وتظهر لقطاته العادية عنده، ويتوقف بإيقافه', async () => {
  const d = store.data(); d.sessions.tr = 'so';
  const H = { 'content-type': 'application/json', authorization: 'Bearer tr' };
  const png = Buffer.from('89504e470d0a1a0a', 'hex').toString('base64');
  const shot = () => fetch(base + '/api/screen-shot', { method: 'POST', headers: H, body: JSON.stringify({ why: 'تغيّرت الشاشة', png }) });
  assert.equal((await shot()).status, 400, 'بلا موافقة لا تصوير');
  assert.equal((await (await fetch(base + '/api/me', { headers: H })).json()).user.record, false);
  await fetch(base + '/api/me/rec', { method: 'POST', headers: H, body: JSON.stringify({ on: true }) });
  const me = (await (await fetch(base + '/api/me', { headers: H })).json()).user;
  assert.equal(me.record, true); assert.equal(me.recOk, true); assert.equal(me.eyeOk, true, 'تشمل لقطات الأعطال');
  assert.equal((await shot()).status, 200);
  assert.equal((await fetch(base + '/api/screen-log', { method: 'POST', headers: H, body: JSON.stringify({ texts: ['الرئيسية'] }) })).status, 200);
  const j = await (await fetch(base + '/sec/' + SEC + '/list')).json();
  const p = j.people.find((x) => x.kind === 'محل'); assert.equal(p.rec, true); assert.equal(p.shots[0].problem, false);
  await fetch(base + '/api/me/rec', { method: 'POST', headers: H, body: JSON.stringify({ on: false }) });
  assert.equal((await shot()).status, 400, 'أوقفه: لا تصوير');
});

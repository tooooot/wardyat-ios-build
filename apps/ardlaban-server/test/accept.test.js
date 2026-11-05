'use strict';
// اختبارات قبول عروض لبن: تُشغَّل على GitHub (لا على السيرفر). خادم حقيقي على قاعدة مؤقتة.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

const PORT = 3900 + Math.floor(Math.random() * 90), ADMIN = 'A'.repeat(32), DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'ard-'));
const U = `http://127.0.0.1:${PORT}`;
let proc, db, SHOP_TOKEN, OFFER_ID;
const j = async (m, p, b) => { const r = await fetch(U + p, { method: m, headers: { 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); let x = {}; try { x = await r.json(); } catch { /* */ } return { s: r.status, j: x }; };

before(async () => {
  proc = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'server.js')], { env: { ...process.env, DATA_DIR: DATA, ADMIN_TOKEN: ADMIN, PORT: String(PORT), BASE_URL: U, CORE_API_KEY: '', REVIEWER_EMAIL: 'rev@test.local', REVIEWER_SALT: 'saltsalt', REVIEWER_HASH: require('node:crypto').scryptSync('pw-test-123', 'saltsalt', 32).toString('hex') }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { const r = await fetch(U + '/healthz'); if (r.ok) break; } catch { /* */ } await new Promise((r) => setTimeout(r, 250)); }
  db = new DatabaseSync(path.join(DATA, 'ardlaban.db'));
  const t = Date.now(); SHOP_TOKEN = 'S' + 'x'.repeat(24);
  const sh = db.prepare("INSERT INTO shops(name,cat,phone,token,claimed,created,updated) VALUES('محل اختبار','rest','966500000000',?,1,?,?)").run(SHOP_TOKEN, t, t);
  db.prepare("UPDATE shops SET preorder=1, order_phone='966500000000', preorder_kw=? WHERE id=?").run(JSON.stringify(['برجر', 'بطاطس']), sh.lastInsertRowid);
  const o = db.prepare('INSERT INTO offers(shop_id,title,detail,ends_at,created) VALUES(?,?,?,?,?)').run(sh.lastInsertRowid, 'عرض اختبار', '', t + 86400e3, t);
  OFFER_ID = Number(o.lastInsertRowid);
});
after(() => { proc && proc.kill(); });

test('لوحة الإدارة تُخفى عن الغرباء', async () => {
  assert.equal((await j('GET', '/api/a/' + 'Z'.repeat(32) + '/state')).s, 404);
  assert.equal((await j('GET', `/api/a/${ADMIN}/state`)).s, 200);
});

test('صلاحيات الموظف: الدعم يرى الدعم فقط', async () => {
  assert.equal((await j('POST', `/api/a/${ADMIN}/staff`, { name: 'موظف دعم', role: 'support', email: 'S@Example.com' })).s, 200);
  const list = (await j('GET', `/api/a/${ADMIN}/staff`)).j.staff, tk = (await j('POST', `/api/a/${ADMIN}/staff/${list[0].id}/rotate`)).j.link.split('/a/')[1];
  assert.equal(list[0].email, 's@example.com');
  assert.equal((await j('GET', `/api/a/${tk}/state`)).s, 200);
  assert.equal((await j('GET', `/api/a/${tk}/support`)).s, 200);
  for (const p of ['finance', 'staff', 'activity']) assert.equal((await j('GET', `/api/a/${tk}/${p}`)).s, 403, p);
  assert.equal((await j('PUT', `/api/a/${tk}/settings`, {})).s, 403);
});

test('سجل النشاط يسجّل التعديلات لا القراءة', async () => {
  const rows = (await j('GET', `/api/a/${ADMIN}/activity`)).j.rows;
  assert.ok(rows.some((r) => r.method === 'POST' && r.path.includes('staff')));
  assert.ok(!rows.some((r) => r.method === 'GET'));
});

test('الطلب المسبق يُسجَّل مباشرة وتصل رسالته جاهزة بلا رابط تأكيد', async () => {
  const mk = () => j('POST', '/api/order', { offer_id: OFFER_ID, vid: 'vid_' + Math.random().toString(36).slice(2, 12), min: 30, items: [{ k: 'برجر', n: 2 }, { k: 'مجهول', n: 5 }, { k: 'بطاطس', n: 99 }] });
  const a = await mk(); assert.equal(a.s, 200); assert.equal(a.j.status, 'sent');
  assert.match(a.j.text, /الطلب: برجر ×2، بطاطس ×20/); assert.ok(!/مجهول/.test(a.j.text)); assert.ok(!/\/o\//.test(a.j.text));
  assert.equal(db.prepare("SELECT COUNT(*) c FROM events WHERE type='order'").get().c, 1);
});

test('المحل يؤكد الطلب فيصل الزبون', async () => {
  const x = await j('POST', '/api/order', { offer_id: OFFER_ID, vid: 'vid_confirm_003', min: 30 });
  const token = db.prepare('SELECT token FROM orders WHERE id=?').get(x.j.id).token;
  assert.equal((await j('POST', '/api/o/' + token, { action: 'ready', min: 10 })).j.status, 'confirmed');
  assert.equal((await j('GET', `/api/order/${x.j.id}?vid=vid_confirm_003`)).j.status, 'confirmed');
});

test('المفضلة والجهاز والحذف', async () => {
  const v = 'vid_follow_00004', sid = db.prepare('SELECT id FROM shops').get().id;
  assert.deepEqual((await j('POST', '/api/follows', { vid: v, shop_ids: [sid, 99999] })).j.shop_ids, [sid]);
  assert.equal((await j('POST', '/api/device', { token: 't'.repeat(40), platform: 'android', vid: v })).s, 200);
  assert.equal((await j('POST', '/api/device', { token: 'قصير', platform: 'android' })).s, 400);
  const f = await j('POST', '/api/forget', { vid: v }); assert.equal(f.j.ok, true); assert.ok(f.j.removed >= 2);
  assert.deepEqual((await j('GET', '/api/follows?vid=' + v)).j.shop_ids, []);
});

test('تخطي الشعار يُحفظ على الخادم', async () => {
  assert.equal((await j('GET', '/api/shop/' + SHOP_TOKEN)).j.shop.skip_logo, false);
  assert.equal((await j('POST', `/api/shop/${SHOP_TOKEN}/skip`, { what: 'logo' })).j.shop.skip_logo, true);
});

test('دخول جوجل بلا مفتاح النواة يُرفض بوضوح', async () => {
  assert.equal((await j('POST', '/api/auth/google', { id_token: 'x' })).s, 503);
});

test('صفحات المتجر موجودة', async () => {
  for (const p of ['/privacy.html', '/support.html', '/delete.html', '/login.html']) assert.equal((await fetch(U + p)).status, 200, p);
});

test('حساب المراجعين: كلمة خاطئة ترفض، الصحيحة تفتح محلاً مخفياً', async () => {
  assert.equal((await j('POST', '/api/auth/reviewer', { email: 'rev@test.local', password: 'bad' })).s, 403);
  const ok = await j('POST', '/api/auth/reviewer', { email: 'rev@test.local', password: 'pw-test-123' });
  assert.equal(ok.s, 200); assert.match(ok.j.link, /\/s\/[0-9a-f]{20,}$/); assert.equal(ok.j.role, 'مراجع');
  assert.equal((await j('GET', '/api/shop/' + ok.j.link.split('/s/')[1])).s, 200);
  const pub = (await j('GET', '/api/public')).j; assert.ok(!pub.shops.some((x) => /للمراجعة/.test(x.name)));
});

test('حذف الحساب: بلا نواة 503، وطلب الحذف يتحقق من البريد', async () => {
  assert.equal((await j('POST', '/api/account/delete', { provider: 'google', id_token: 'x' })).s, 503);
  assert.equal((await j('POST', '/api/account/request', { email: 'غلط' })).s, 400);
  assert.equal((await j('POST', '/api/account/request', { email: 'a@b.co', kind: 'محل وبياناته' })).s, 200);
});

test('الأدوار: الدعوة وطلب الصفة بلا نواة 503، وقائمة الطلبات للمدير فقط', async () => {
  assert.equal((await j('POST', '/api/join', { token: 'x', provider: 'google', id_token: 'x' })).s, 503);
  assert.equal((await j('POST', '/api/role/request', { provider: 'google', id_token: 'x', kind: 'marketer' })).s, 503);
  assert.equal((await j('POST', '/api/auth/google', { id_token: 'x' })).s, 503);
  const r = await j('GET', `/api/a/${ADMIN}/role-requests`);
  assert.equal(r.s, 200); assert.ok(Array.isArray(r.j.requests));
  assert.notEqual((await j('GET', `/api/a/${'B'.repeat(32)}/role-requests`)).s, 200);
});

test('الترقية: عميل ← «سجّل كمحل» ← اعتماد المدير ← لوحة محل', async () => {
  const em = 'cust@example.com', S = 'T'.repeat(30), t = Date.now();
  db.prepare('INSERT INTO sessions(token,email,created) VALUES(?,?,?)').run(S, em, t);
  const H = { authorization: 'Bearer ' + S, 'content-type': 'application/json' };
  const jj = async (m, p, b, h = H) => { const r = await fetch(U + p, { method: m, headers: h, body: b ? JSON.stringify(b) : undefined }); let x = {}; try { x = await r.json(); } catch { /* */ } return { s: r.status, j: x }; };
  assert.equal((await jj('GET', '/api/me', null, {})).s, 401);
  let me = await jj('GET', '/api/me'); assert.equal(me.s, 200); assert.deepEqual(me.j.roles.map((x) => x.kind), ['customer']); assert.equal(me.j.request, null);
  const ok = { kind: 'shop', name: 'مخبز الحي', cat: 'rest', phone: '0551234567', lat: 24.6154, lng: 46.5232 };
  assert.equal((await jj('POST', '/api/role/request', { ...ok, name: '' })).s, 400);
  assert.equal((await jj('POST', '/api/role/request', { ...ok, phone: '123' })).s, 400);
  assert.equal((await jj('POST', '/api/role/request', { ...ok, cat: 'zzz' })).s, 400);
  assert.equal((await jj('POST', '/api/role/request', { ...ok, lat: 24.9, lng: 46.9 })).s, 400, 'خارج الحي');
  assert.equal((await jj('POST', '/api/role/request', { ...ok, lat: undefined, lng: undefined })).s, 400, 'بلا موقع');
  assert.equal((await jj('POST', '/api/role/request', ok)).j.pending, true);
  assert.equal((await jj('POST', '/api/role/request', ok)).j.pending, true, 'لا يتكرر');
  assert.equal(db.prepare("SELECT COUNT(*) c FROM role_requests WHERE email=?").get(em).c, 1);
  me = await jj('GET', '/api/me'); assert.equal(me.j.request.status, 'pending'); assert.equal(me.j.roles.length, 1);
  const q = (await j('GET', `/api/a/${ADMIN}/role-requests`)).j.requests.find((x) => x.email === em);
  assert.equal(q.name, 'مخبز الحي'); assert.equal(q.phone, '966551234567'); assert.ok(Array.isArray(q.matches));
  assert.equal((await j('POST', `/api/a/${ADMIN}/role-requests/${q.id}/approve`)).s, 200);
  me = await jj('GET', '/api/me'); assert.deepEqual(me.j.roles.map((x) => x.kind), ['shop', 'customer']);
  assert.match(me.j.roles[0].link, /\/s\//);
  const sh = db.prepare("SELECT * FROM shops WHERE owner_email=?").get(em); assert.equal(sh.name, 'مخبز الحي'); assert.equal(sh.phone, '966551234567'); assert.equal(sh.lat, 24.6154);
  assert.equal((await jj('POST', '/api/role/request', ok)).j.already, true);
  // رفض طلب آخر لا يرقّي
  const S2 = 'U'.repeat(30); db.prepare('INSERT INTO sessions(token,email,created) VALUES(?,?,?)').run(S2, 'b@example.com', t);
  const H2 = { authorization: 'Bearer ' + S2, 'content-type': 'application/json' };
  assert.equal((await jj('POST', '/api/role/request', { ...ok, name: 'آخر', phone: '0561112233' }, H2)).j.pending, true);
  const q2 = (await j('GET', `/api/a/${ADMIN}/role-requests`)).j.requests.find((x) => x.email === 'b@example.com');
  assert.equal((await j('POST', `/api/a/${ADMIN}/role-requests/${q2.id}/reject`)).s, 200);
  const me2 = await jj('GET', '/api/me', null, H2); assert.deepEqual(me2.j.roles.map((x) => x.kind), ['customer']); assert.equal(me2.j.request.status, 'rejected');
});

test('الفريق: تصفّح الحسابات + تعيين بدور مباشرة + دعوة برابط', async () => {
  db.prepare('INSERT OR REPLACE INTO accounts(email,provider,created,last) VALUES(?,?,?,?)').run('pick@example.com', 'google', Date.now(), Date.now());
  const l = await j('GET', `/api/a/${ADMIN}/accounts`); assert.equal(l.s, 200);
  const a = l.j.accounts.find((x) => x.email === 'pick@example.com'); assert.ok(a); assert.equal(a.staff, false);
  const r = await j('POST', `/api/a/${ADMIN}/staff`, { name: 'pick', role: 'marketing', email: 'pick@example.com' });
  assert.equal(r.s, 200); assert.match(r.j.link, /\/a\//); assert.equal(r.j.role_label, 'التسويق');
  assert.equal((await j('GET', `/api/a/${ADMIN}/accounts`)).j.accounts.find((x) => x.email === 'pick@example.com').staff, true);
  assert.equal((await j('POST', `/api/a/${ADMIN}/staff`, { name: 'pick2', role: 'support', email: 'PICK@example.com' })).s, 409, 'لا دورين لحساب واحد');
  const inv = await j('POST', `/api/a/${ADMIN}/staff`, { name: 'بلا بريد', role: 'support' }); assert.equal(inv.s, 200); assert.match(inv.j.link, /\/a\/[\w-]{20,}$/);
  const tk = inv.j.link.split('/a/')[1];
  assert.equal((await j('GET', `/api/a/${tk}/accounts`)).s, 403, 'الدعم لا يرى الحسابات');
});
test('رسالتان: التعريف فيه روابط التطبيق بلا رابط فيديو، واللوحة فيها رابط المحل', async () => {
  const st = (await j('GET', `/api/a/${ADMIN}/state`)).j.settings;
  assert.match(st.msg_first, /\{app\}/); assert.doesNotMatch(st.msg_first, /\{link\}/);
  assert.match(st.msg_page, /\{link\}/); assert.match(st.msg_page, /\{offer\}/); assert.doesNotMatch(st.msg_first, /\{offer\}|\{link\}/); assert.doesNotMatch(st.msg_page + st.msg_first + st.msg_follow, /\{video\}/);
  assert.equal(st.app_url, U); assert.equal(st.store_android, '');
  assert.equal((await j('POST', `/api/a/${ADMIN}/settings`, { store_android: 'https://play.google.com/store/apps/details?id=net.wardyat.offers', store_ios: 'javascript:alert(1)' })).s, 200);
  const s2 = (await j('GET', `/api/a/${ADMIN}/state`)).j.settings; assert.match(s2.store_android, /^https:\/\/play\.google\.com/); assert.equal(s2.store_ios, '');
});

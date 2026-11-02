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
  proc = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'server.js')], { env: { ...process.env, DATA_DIR: DATA, ADMIN_TOKEN: ADMIN, PORT: String(PORT), BASE_URL: U, CORE_API_KEY: '' }, stdio: 'ignore' });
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

test('الطلب المسبق: مسودة ثم أُرسل، ولا يراه المحل قبل ذلك', async () => {
  const mk = () => j('POST', '/api/order', { offer_id: OFFER_ID, vid: 'vid_' + Math.random().toString(36).slice(2, 12), min: 30, items: [{ k: 'برجر', n: 2 }, { k: 'مجهول', n: 5 }, { k: 'بطاطس', n: 99 }] });
  const a = await mk(); assert.equal(a.s, 200); assert.equal(a.j.status, 'draft');
  assert.match(a.j.text, /الطلب: برجر ×2، بطاطس ×20/); assert.ok(!/مجهول/.test(a.j.text));
  const vid = db.prepare('SELECT vid FROM orders WHERE id=?').get(a.j.id).vid;
  assert.equal((await j('GET', '/api/shop/' + SHOP_TOKEN)).j.orders.length, 0);
  assert.equal(db.prepare("SELECT COUNT(*) c FROM events WHERE type='order'").get().c, 0);
  const s = await j('POST', `/api/order/${a.j.id}/sent`, { vid }); assert.equal(s.j.status, 'sent');
  assert.equal(db.prepare("SELECT COUNT(*) c FROM events WHERE type='order'").get().c, 1);
  assert.equal((await j('GET', '/api/shop/' + SHOP_TOKEN)).j.orders.length, 1);
  // معرّف غريب لا يؤكد طلب غيره
  assert.equal((await j('POST', `/api/order/${a.j.id}/sent`, { vid: 'other_vid_zzzz' })).s, 404);
});

test('إلغاء المسودة يحذفها، وفتح المحل للرابط يحوّلها إلى مُرسَلة', async () => {
  const mk = (v) => j('POST', '/api/order', { offer_id: OFFER_ID, vid: v, min: 15 });
  const c = await mk('vid_cancel_0001'); assert.equal((await j('POST', `/api/order/${c.j.id}/cancel`, { vid: 'vid_cancel_0001' })).j.cancelled, true);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM orders WHERE id=?').get(c.j.id).c, 0);
  const d = await mk('vid_open_000002'), token = db.prepare('SELECT token FROM orders WHERE id=?').get(d.j.id).token;
  assert.equal((await j('GET', '/api/o/' + token)).j.status, 'sent');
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

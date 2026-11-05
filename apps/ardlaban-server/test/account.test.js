'use strict';
// حسابات الدخول: الدخول بجوجل/آبل عبر نواة وهمية، الجلسات، حذف الحساب كاملاً، ودخول المراجعين. تُشغَّل على GitHub.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http'), crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

const PORT = 4100 + Math.floor(Math.random() * 400), ADMIN = 'A'.repeat(32), DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'acc-'));
const U = `http://127.0.0.1:${PORT}`, SALT = 'testsalt', PW = 'Rev-pass-123', OWNER = 'fffaafff@gmail.com';
let proc, core, db, CPORT;
const call = async (m, p, b, h = {}) => { const r = await fetch(U + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); let x = {}; try { x = await r.json(); } catch { /* */ } return { s: r.status, j: x }; };
const login = async (email, prov = 'google') => (await call('POST', '/api/auth/' + prov, { id_token: 'ok:' + email, vid: 'dev-' + email.replace(/\W/g, '').slice(0, 20).padEnd(8, 'x') })).j;
const B = (t) => ({ authorization: 'Bearer ' + t });

before(async () => {
  core = http.createServer((req, res) => { let d = ''; req.on('data', (c) => { d += c; }); req.on('end', () => { let t = ''; try { t = JSON.parse(d).id_token || ''; } catch { /* */ } if (t.startsWith('ok:')) { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ user: { email: t.slice(3) } })); } else { res.writeHead(401, { 'content-type': 'application/json' }); res.end('{}'); } }); });
  await new Promise((r) => core.listen(0, '127.0.0.1', r)); CPORT = core.address().port;
  const HASH = crypto.scryptSync(PW, SALT, 32).toString('hex');
  proc = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'server.js')], { env: { ...process.env, DATA_DIR: DATA, ADMIN_TOKEN: ADMIN, PORT: String(PORT), BASE_URL: U, CORE_API_KEY: 'k', CORE_URL: `http://127.0.0.1:${CPORT}`, REVIEWER_EMAIL: 'rev@test.com', REVIEWER_SALT: SALT, REVIEWER_HASH: HASH, OWNER_EMAIL: OWNER, TEST_NO_LIMIT: '1' }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { const r = await fetch(U + '/healthz'); if (r.ok) break; } catch { /* */ } await new Promise((r) => setTimeout(r, 250)); }
  db = new DatabaseSync(path.join(DATA, 'ardlaban.db'));
});
after(() => { proc && proc.kill(); core && core.close(); });

test('الدخول يرجع جلسة، و/api/me يعمل بها، ودور العميل فقط', async () => {
  const j = await login('a@x.com'); assert.ok(j.ok); assert.ok(j.sess && j.sess.length >= 20);
  const me = await call('GET', '/api/me', null, B(j.sess)); assert.equal(me.s, 200); assert.deepEqual(me.j.roles.map((r) => r.kind), ['customer']);
  assert.equal((await call('GET', '/api/me', null, B('x'.repeat(30)))).s, 401);
  assert.equal((await call('POST', '/api/auth/google', { id_token: 'bad' })).s, 401);
});

test('حذف حساب عميل بالجلسة: يمحو الحساب والجلسات والمتابعات والطلبات', async () => {
  const em = 'cust@x.com', j = await login(em), t0 = Date.now();
  db.prepare("INSERT INTO shops(name,cat,token,created,updated) VALUES('م','rest','tk-del-1',?,?)").run(t0, t0);
  const sid = db.prepare("SELECT id FROM shops WHERE token='tk-del-1'").get().id;
  db.prepare('INSERT OR IGNORE INTO follows(vid,shop_id,ts) VALUES(?,?,?)').run('acct:' + em, sid, t0);
  db.prepare('INSERT INTO role_requests(email,kind,note,created) VALUES(?,?,?,?)').run(em, 'marketer', '', t0);
  const s2 = await login(em); // جلسة ثانية (جهاز آخر)
  const d = await call('POST', '/api/account/delete', {}, B(j.sess)); assert.equal(d.s, 200); assert.equal(d.j.removed.account, 1); assert.ok(d.j.removed.sessions >= 2);
  for (const [tbl, col, v] of [['accounts', 'email', em], ['sessions', 'email', em], ['follows', 'vid', 'acct:' + em], ['role_requests', 'email', em]]) assert.equal(db.prepare(`SELECT COUNT(*) c FROM ${tbl} WHERE ${col}=?`).get(v).c, 0, tbl);
  assert.equal((await call('GET', '/api/me', null, B(j.sess))).s, 401); assert.equal((await call('GET', '/api/me', null, B(s2.sess))).s, 401, 'الجلسة الأخرى أيضاً');
  assert.equal((await call('POST', '/api/account/delete', {}, B(j.sess))).s, 401, 'جلسة ميتة بلا هوية = رفض');
});

test('حذف صاحب محل: يفك الربط ويبقى المحل', async () => {
  const em = 'owner@x.com', j = await login(em), t0 = Date.now();
  db.prepare("INSERT INTO shops(name,cat,token,owner_email,created,updated) VALUES('محل ص','cafe','tk-own-1',?,?,?)").run(em, t0, t0);
  assert.ok((await call('GET', '/api/me', null, B(j.sess))).j.roles.some((r) => r.kind === 'shop'));
  const d = await call('POST', '/api/account/delete', {}, B(j.sess)); assert.equal(d.j.removed.shops, 1);
  const sh = db.prepare("SELECT owner_email FROM shops WHERE token='tk-own-1'").get(); assert.ok(sh); assert.equal(sh.owner_email, null);
});

test('حذف عضو فريق: يُفك بريده ويبقى الصف', async () => {
  const em = 'team@x.com', j = await login(em);
  await call('POST', `/api/a/${ADMIN}/staff`, { name: 'فريق', role: 'support', email: em });
  assert.ok((await call('GET', '/api/me', null, B(j.sess))).j.roles.some((r) => r.kind === 'staff'));
  assert.equal((await call('POST', '/api/account/delete', {}, B(j.sess))).s, 200);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM staff WHERE email=?').get(em).c, 0); assert.equal(db.prepare("SELECT COUNT(*) c FROM staff WHERE name='فريق' AND active=1").get().c, 1);
});

test('الحذف بإعادة تسجيل الدخول (من صفحة الحذف) بجوجل وآبل', async () => {
  for (const prov of ['google', 'apple']) {
    const em = `re-${prov}@x.com`; await login(em, prov);
    assert.equal((await call('POST', '/api/account/delete', { provider: prov, id_token: 'bad' })).s, 401);
    assert.equal((await call('POST', '/api/account/delete', { provider: prov, id_token: 'ok:' + em })).s, 200);
    assert.equal(db.prepare('SELECT COUNT(*) c FROM accounts WHERE email=?').get(em).c, 0);
  }
});

test('حساب المدير لا يُحذف من هنا', async () => {
  const j = await login(OWNER); assert.deepEqual(j.roles.map((r) => r.kind).slice(0, 1), ['admin']);
  assert.equal((await call('POST', '/api/account/delete', {}, B(j.sess))).s, 403);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM accounts WHERE email=?').get(OWNER).c, 1);
});

test('دخول المراجعين: كلمة صحيحة تفتح لوحة محل مخفي، الخاطئة ترفض، والحذف يعمل ثم يعود الدخول', async () => {
  assert.equal((await call('POST', '/api/auth/reviewer', { email: 'rev@test.com', password: 'bad' })).s, 403);
  assert.equal((await call('POST', '/api/auth/reviewer', { email: 'other@test.com', password: PW })).s, 403);
  const r = await call('POST', '/api/auth/reviewer', { email: 'REV@test.com ', password: PW }); assert.equal(r.s, 200); assert.match(r.j.link, /\/s\/[\w-]+$/); assert.ok(r.j.sess);
  const me = await call('GET', '/api/me', null, B(r.j.sess)); assert.ok(me.j.roles.some((x) => x.kind === 'shop' && /مراجع/.test(x.label)), 'دور المحل يبقى بعد التحديث');
  const shop = await call('GET', '/api/shop/' + r.j.link.split('/s/')[1]); assert.equal(shop.s, 200);
  assert.equal(db.prepare("SELECT COUNT(*) c FROM shops WHERE status='review'").get().c, 1);
  const pub = (await call('GET', '/api/public')).j; assert.ok(!JSON.stringify(pub).includes('محل تجريبي للمراجعة'), 'المحل المخفي لا يظهر للعامة');
  assert.equal((await call('POST', '/api/account/delete', {}, B(r.j.sess))).s, 200);
  assert.equal((await call('GET', '/api/me', null, B(r.j.sess))).s, 401);
  const again = await call('POST', '/api/auth/reviewer', { email: 'rev@test.com', password: PW }); assert.equal(again.s, 200); assert.equal(db.prepare("SELECT COUNT(*) c FROM shops WHERE status='review'").get().c, 1, 'لا تتكرر المحلات المخفية');
});

test('طلب «سجّل كمحل» والحذف: الطلبات تُمحى مع الحساب', async () => {
  const em = 'req@x.com', j = await login(em);
  const rq = await call('POST', '/api/role/request', { kind: 'shop', name: 'مخبز', cat: 'rest', phone: '0551112223', lat: 24.6154, lng: 46.5232 }, B(j.sess)); assert.equal(rq.j.pending, true);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM role_requests WHERE email=?').get(em).c, 1);
  await call('POST', '/api/account/delete', {}, B(j.sess)); assert.equal(db.prepare('SELECT COUNT(*) c FROM role_requests WHERE email=?').get(em).c, 0);
});

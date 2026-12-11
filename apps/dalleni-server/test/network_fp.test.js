const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
process.env.DB_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fp-')), 'db.json');
process.env.ADMIN_KEY = 'k';
const store = require('../lib/store'); const network = require('../lib/network'); const netpages = require('../lib/netpages');

const mkInv = (id) => ({ id, token: id.padEnd(32, 'a'), type: 'supervisor', name: 'مشرف ' + id, phone: '9665500' + id.length + '000', by: { type: 'owner', id: 'owner', name: 'إدارة معلم' }, createdAt: Date.now(), sentAt: Date.now(), expiresAt: Date.now() + 1e9 });
const FP = { plat: 'android', model: 'SM-S928B', os: '14', scr: '412x915@2.6', lang: 'ar-SA', tz: 'Asia/Riyadh' };
const ident = () => null;

test('ربط مؤجّل: الصفحة تترك بصمة، والتطبيق يطابقها ويؤكد، والرمز يُسلَّم مرة واحدة', () => {
  const d = store.data(); d.users = {}; d.invites = { a1: mkInv('a1') }; d.staff = {};
  assert.ok(network.hint(d.invites.a1.token, FP, '1.1.1.1').ok);
  const m = network.match({ ...FP, model: 'sm-s928b' }, '2.2.2.2');
  assert.equal(m.matches.length, 1); assert.equal(m.matches[0].name, 'مشرف a1'); assert.ok(!('token' in m.matches[0]));   // الاسم فقط، لا الرمز
  const c = network.claim(m.matches[0].mid, '2.2.2.2'); assert.equal(c.token, d.invites.a1.token);
  assert.equal(network.claim(m.matches[0].mid, '2.2.2.2').error, 'انتهت المطابقة');                                          // مرة واحدة
});

test('بصمة كروم المخفية (الطراز K والإصدار 10) لا تُفشل المطابقة، وجهاز آخر لا يطابق', () => {
  const d = store.data(); d.users = {}; d.invites = { b1: mkInv('b1') }; d.staff = {};
  assert.ok(network.hint(d.invites.b1.token, { ...FP, model: 'K', os: '10' }, '3.3.3.3').ok);
  assert.equal(network.match(FP, '4.4.4.4').matches.length, 1);
  assert.equal(network.match({ ...FP, scr: '360x800@3' }, '4.4.4.4').matches.length, 0);          // شاشة أخرى
  assert.equal(network.match({ ...FP, tz: 'Europe/London' }, '4.4.4.4').matches.length, 0);
  assert.equal(network.match({ ...FP, plat: '' }, '4.4.4.4').matches.length, 0);
});

test('دعوة مربوطة أو منتهية لا تُترك لها بصمة، وسقف المحاولات', () => {
  const d = store.data(); d.users = {}; d.invites = { c1: mkInv('c1'), c2: { ...mkInv('c2'), boundAt: Date.now() } }; d.staff = {};
  assert.ok(network.hint(d.invites.c2.token, FP, '5.5.5.5').error);
  assert.ok(network.hint('0'.repeat(32), FP, '5.5.5.5').error);
  let blocked = 0; for (let i = 0; i < 40; i++) if (network.hint(d.invites.c1.token, FP, '6.6.6.6').error === 'محاولات كثيرة') blocked++;
  assert.ok(blocked > 0);
});

test('المدير: مرشحون جدد ويربط يدوياً، والمشرف لا يرى المرشحين', () => {
  const d = store.data(); d.users = {}; d.invites = { e1: mkInv('e1') }; d.staff = {};
  d.users.u1 = { id: 'u1', role: 'customer', name: 'قديم', email: 'a@x.com', emailVerified: true, createdAt: Date.now() + 1 };
  d.users.u2 = { id: 'u2', role: 'customer', name: 'جديد', email: 'b@x.com', emailVerified: true, createdAt: Date.now() + 9 };
  const row = network.followList({ type: 'owner', id: 'owner', name: 'إدارة معلم' }).items.find((x) => x.id === 'e1');
  assert.deepEqual(row.candidates.map((c) => c.id), ['u2', 'u1']);
  assert.ok(network.linkUser('e1', 'nope', ident).error);
  const r = network.linkUser('e1', 'u2', ident); assert.ok(r.ok && r.inv.userId === 'u2' && r.inv.doneAt);
  assert.ok(Object.values(d.staff).some((s) => s.email === 'b@x.com' && s.role === 'area'));
  assert.ok(network.followList({ type: 'supervisor', id: 'x', name: 'م' }).items.every((x) => x.candidates.length === 0));
});

test('سحب الصلاحية أو حذف الحساب يُرجع الدعوة قابلة لإعادة التجربة بالرابط نفسه', () => {
  const d = store.data(); d.users = {}; d.invites = { r1: mkInv('r1') }; d.staff = {};
  d.users.u1 = { id: 'u1', role: 'customer', name: 'مرشح', email: 'r@x.com', emailVerified: true, createdAt: Date.now() + 1 };
  assert.ok(network.linkUser('r1', 'u1', ident).ok);
  const inv = d.invites.r1; assert.ok(inv.doneAt && inv.userId === 'u1');
  const key = Object.keys(d.staff)[0]; assert.ok(key);
  // سحب صلاحية فريق (كما في /staff/:id/delete)
  delete d.staff[key];
  assert.equal(network.release((x) => x.staffId === key.slice(0, 10)), 1);
  assert.ok(!inv.doneAt && !inv.boundAt && !inv.userId && inv.sentAt && inv.expiresAt > Date.now());
  assert.ok(network.hint(inv.token, FP, '9.9.9.9').ok);                                     // الرابط يعمل من جديد
  assert.ok(network.linkUser('r1', 'u1', ident).ok);                                        // ويُربط الحساب نفسه ثانية
  assert.equal(network.release((x) => x.userId === 'u1'), 1);                               // حذف الحساب
  assert.equal(network.release((x) => x.userId === 'u1'), 0);
});

test('سحب صلاحية مشرف: محلاته تبقى بلا مشرف دون أعطال، ويعود ارتباطها إن رُبط البريد نفسه', () => {
  const notify = require('../lib/shopnotify'); const areas = require('../lib/areas');
  const d = store.data(); d.users = {}; d.invites = { s1: mkInv('s1') }; d.staff = {}; d.shops = {}; d.partners = {};
  d.users.u1 = { id: 'u1', role: 'customer', name: 'مشرف', email: 's@x.com', emailVerified: true, createdAt: Date.now() + 1 };
  assert.ok(network.linkUser('s1', 'u1', ident).ok);
  const key = Object.keys(d.staff)[0];
  d.shops.sh1 = { id: 'sh1', name: 'محل', supervisorId: key.slice(0, 10) };
  assert.equal(notify.supervisorName(d.shops.sh1), 'مشرف s1');
  delete d.staff[key]; network.release((x) => x.staffId === key.slice(0, 10));
  assert.equal(notify.supervisorName(d.shops.sh1), null);                       // لا مشرف الآن ولا عطل
  assert.doesNotThrow(() => areas.bareDistricts());
  assert.ok(network.linkUser('s1', 'u1', ident).ok);                            // نفس البريد ← نفس مفتاح الفريق
  assert.equal(Object.keys(d.staff)[0], key);
  assert.equal(notify.supervisorName(d.shops.sh1), 'مشرف s1');                  // المحل عاد إلى مشرفه
});

test('أندرويد بعد التثبيت من رابط الدعوة: يدخل التطبيق بلا دخول ثانٍ، مرة واحدة خلال 30 دقيقة، ولا لغير أندرويد (2026-12-11)', async () => {
  const d = store.data(); d.users = { yu: { id: 'yu', name: 'ياسين' } }; d.sessions = {}; d.staff = {};
  d.invites = { y1: { ...mkInv('b9'), boundAt: Date.now() - 5 * 60e3, userId: 'yu' } };
  const call = (ua, token) => new Promise((resolve) => {
    const res = { s: 0, j: null };
    netpages.api({ headers: { 'user-agent': ua }, socket: { remoteAddress: '9.9.9.' + Math.random() } }, res, '/api/link/auto', 'POST', { token },
      { send: (_r, s, j) => resolve({ s, j }), fail: (_r, s, e) => resolve({ s, e }), normPhone: (x) => x, ping: () => {} });
  });
  const AND = 'Mozilla/5.0 (Linux; Android 14; RMX3710) DalleniApp/1';
  assert.equal((await call('Mozilla/5.0 (iPhone) DalleniApp/1', d.invites.y1.token)).s, 404, 'آيفون: لا دخول تلقائي');
  const ok = await call(AND, d.invites.y1.token);
  assert.equal(ok.s, 200); assert.equal(d.sessions[ok.j.token], 'yu'); assert.equal(ok.j.type, 'supervisor');
  assert.equal((await call(AND, d.invites.y1.token)).s, 404, 'مرة واحدة فقط');
  d.invites.y2 = { ...mkInv('c9'), boundAt: Date.now() - 31 * 60e3, userId: 'yu' };
  assert.equal((await call(AND, d.invites.y2.token)).s, 404, 'بعد 30 دقيقة لا');
  d.invites.y3 = { ...mkInv('d9') };
  assert.equal((await call(AND, d.invites.y3.token)).s, 404, 'غير مربوطة: لا');
});

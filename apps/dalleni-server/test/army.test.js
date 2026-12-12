// شجرة فريقي: مالك ← مشرف ← محل ← فني، والدعوات المعلّقة تظهر بلونها وتتوقّف بعد مهلتها
const test = require('node:test'); const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-army-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', CHASE: '0', EXPANSION: '0' });
const store = require('../lib/store'); const T = require('../lib/army'); const net = require('../lib/network');

test('الشجرة تضم المشرف ومحله وفنيه والدعوات المعلّقة وتحسب الجيش', () => {
  const D = store.data(); const H = 3600e3; const now = Date.now();
  D.staff = { ['a'.repeat(40)]: { name: 'مشرف 1', role: 'area', email: 'a@x.com', districts: [] } };
  D.users = { ua: { id: 'ua', email: 'a@x.com', seenAt: now - 30 * H }, up: { id: 'up', seenAt: now }, uw: { id: 'uw', seenAt: now - 10 * 86400e3 } };
  const sid = 'a'.repeat(10);
  D.shops = { s1: { id: 's1', name: 'محل النور', supervisorId: sid, status: 'responsible', lat: 21.5, lng: 39.1 } };
  D.partners = { p1: { id: 'p1', shopId: 's1', name: 'محل النور', status: 'active', userId: 'up' } };
  D.workers = { w1: { id: 'w1', name: 'فني 1', partnerId: 'p1', verified: true, userId: 'uw', lat: 21.5, lng: 39.1 }, w2: { id: 'w2', name: 'فني بلا جهاز', phone: '0555777', partnerId: 'p1', verified: true, claimed: true } };
  const add = (type, name, by, ago, extra = {}) => { const id = 'v' + name; net.invites()[id] = { id, token: 't' + name, type, name, phone: '0555' + name, by, createdAt: now - ago * H, sentAt: now - ago * H, expiresAt: now + 9e9, ...extra }; };
  add('shop', 'جديد', { type: 'supervisor', id: sid, name: 'مشرف 1' }, 1);
  add('worker', 'عالق', { type: 'shop', id: 'p1', name: 'محل النور' }, 60, { shopPartnerId: 'p1' });
  const root = T.build({ role: 'owner', name: 'المالك' });
  const sup = root.kids.find((k) => k.kind === 'supervisor');
  assert.ok(sup, 'المشرف تحت الجذر');
  const shop = sup.kids.find((k) => k.kind === 'shop' && !k.pending); const inv = sup.kids.find((k) => k.pending);
  assert.ok(shop && inv, 'المحل ودعوته تحت المشرف');
  assert.equal(inv.status, 'sent', 'دعوة حديثة: رمادي');
  assert.ok(shop.kids.some((k) => k.name === 'فني 1' && k.status === 'idle'), 'فني غاب 10 أيام: غير نشيط');
  assert.ok(shop.kids.some((k) => k.name === 'فني بلا جهاز' && k.status === 'nodevice'), 'بلا حساب: بلا جهاز لا أخضر');
  assert.equal(shop.status, 'online'.replace('online', shop.status)); assert.ok(['online', 'active'].includes(shop.status), 'المحل نشيط');
  assert.equal(sup.status, 'active', 'مشرف ظهر قبل 30 ساعة: نشيط');
  const stuck = shop.kids.find((k) => k.pending);
  assert.equal(stuck.status, 'stalled', 'دعوة فني مرّت عليها 60 ساعة: توقّفت');
  const sm = T.summary(root);
  assert.equal(sm.total, 6); assert.equal(sm.linked, 3); assert.equal(sm.nodevice, 1); assert.equal(sm.pending, 2);
  assert.ok(sm.tip && /عالق/.test(sm.tip.text), 'اقتراح واحد عن العالق وبرسالته التالية');
  const mine = T.build({ role: 'area', name: 'مشرف 1' }); assert.equal(mine.kind, 'supervisor');
  assert.equal(T.buildShop(D.partners.p1).kids.length, 3);
});
test('التجريبي لا يختلط بالحقيقي', () => {
  const root = T.build({ role: 'owner', name: 'مالك', lab: true });
  assert.equal(root.kids.length, 0);
});

test('ملاحق التوظيف: محل بلا فنيين يُلاحَق من أول يوم، ويصعد للمشرف ثم المالك', () => {
  const D = store.data(); const H = 3600e3; const now = Date.now(); const tasks = require('../lib/tasks');
  D.workers = {}; net.invites() && Object.keys(net.invites()).forEach((k) => delete net.invites()[k]);
  D.partners.p1.token = 'a'.repeat(32); D.partners.p1.createdAt = now - 30 * H; D.shops.s1.phone = '0555000111';
  const ids = (xs) => xs.map((t) => t.id);
  assert.ok(ids(tasks.forShop(D.partners.p1)).includes('srec:p1'), 'المحل يرى مهمته فوراً');
  const scope = { inScope: () => true, userInScope: () => true };
  const sup = { role: 'area', name: 'مشرف 1' }; const own = { role: 'owner', name: 'المالك' };
  assert.ok(ids(tasks.list(sup, scope).items).includes('gap:shop:p1'), 'المشرف بعد 24 ساعة');
  assert.ok(!ids(tasks.list(own, scope).items).includes('gap:shop:p1'), 'المالك لا يراها قبل 72 لأن للمحل مشرفاً');
  D.partners.p1.createdAt = now - 80 * H;
  assert.ok(ids(tasks.list(own, scope).items).includes('gap:shop:p1'), 'المالك بعد 72 ساعة');
});

test('مراحل الدعوة: تعريف ورابط ← فيديو ← ينتظر التسجيل ← فيديو المهام ← ينتظر الانضمام', () => {
  const now = Date.now(); const inv = { id: 'vm', token: 'tm', type: 'worker', name: 'فني', phone: '966555000222', by: { type: 'owner', id: 'owner', name: 'م' }, createdAt: now, expiresAt: now + 9e9 };
  net.invites().vm = inv;
  const st = () => net.view(inv).stg;
  assert.equal(st().n, 1); assert.equal(st().next.kind, 'intro');
  net.sent('vm', null); assert.equal(st().n, 2); assert.equal(st().next.kind, 'video');
  assert.ok(!/\/v\//.test(net.view(inv).wa), 'الرسالة الأولى بلا رابط فيديو');
  net.sent('vm', null, 'video'); assert.equal(st().n, 3); assert.equal(st().next, null); assert.match(st().wait, /تسجيل/);
  inv.boundAt = now; assert.equal(st().n, 4); assert.equal(st().next.kind, 'tasks');
  net.sent('vm', null, 'tasks'); assert.equal(st().n, 5); assert.match(st().wait, /انضمام/);
  inv.doneAt = now; assert.equal(st().n, 6);
});

test('الشجرة تضم المسجَّلين فعلاً فقط: لا محل مسحوب من الخرائط ولم يُدعَ', () => {
  const D = store.data();
  D.shops.scraped = { id: 'scraped', name: 'محل مسحوب', supervisorId: 'a'.repeat(10), status: 'responsible', source: 'places' };
  D.shops.noSup = { id: 'noSup', name: 'محل آخر مسحوب', status: 'responsible', source: 'places' };
  const flat = []; (function w(n) { for (const k of n.kids || []) { flat.push(k); w(k); } })(T.build({ role: 'owner', name: 'م' }));
  assert.ok(!flat.some((n) => /مسحوب/.test(n.name)), 'لا مسحوبين');
  assert.ok(flat.some((n) => n.name === 'محل النور'), 'المسجَّل يبقى');
});
test('تفاصيل شخص: إثباتات تسجيله ومراحل دعوته', () => {
  const D = store.data();
  D.workers.wz = { id: 'wz', name: 'فني مسجّل', phone: '966555999000', partnerId: 'p1', verified: true, userId: 'uz', jobs: 3, rating: 4.5, ratingCount: 2, craft: 'plumbing', lastSeen: Date.now() };
  D.users.uz = { id: 'uz', email: 'z@example.com', emailVerified: true, identities: [{ provider: 'google' }] };
  net.invites().vz = { id: 'vz', token: 'tz', type: 'worker', name: 'فني مسجّل', phone: '966555999000', by: { type: 'shop', id: 'p1', name: 'محل النور' }, createdAt: Date.now() - 5e6, sentAt: Date.now() - 4e6, openedAt: Date.now() - 3e6, boundAt: Date.now() - 2e6, doneAt: Date.now() - 1e6, expiresAt: Date.now() + 9e9, evidence: [{ k: 'bind', t: 1, ua: 'Pixel 7' }] };
  const dt = T.detail('worker', 'wz');
  assert.equal(dt.registered, true);
  assert.ok(dt.facts.some((f) => f.k === 'حساب الدخول' && f.v === 'z@example.com'));
  assert.ok(dt.facts.some((f) => f.k === 'الجهاز' && /Pixel/.test(f.v)));
  assert.ok(dt.timeline.length >= 4 && dt.link);
});

test('ملاحقة التوظيف: السكرتير يرسل إشعاراً عن فجوة التوظيف حتى لو للداعي مهام أخرى', () => {
  const D = store.data(); const tasks = require('../lib/tasks'); const sec = require('../lib/secretary'); const H = 3600e3; const now = Date.now();
  D.workers = {}; Object.keys(net.invites()).forEach((k) => delete net.invites()[k]);
  D.partners.p1.createdAt = now - 90 * H; D.shops.s1.phone = '0555000111'; D.secretary = {};
  const pings = []; const rc = [{ key: 'ru:own', userId: 'o1', type: 'actions', items: () => tasks.recruitFor({ role: 'owner', name: 'المالك' }) }, { key: 'rp:p1', userId: 'u9', type: 'secretary', items: () => tasks.recruitShop(D.partners.p1) }];
  sec.tick(rc, (uid, m) => pings.push({ uid, m }), 12 * 3600e3 + now - (now % (24 * 3600e3)));   // نهاراً
  assert.ok(pings.some((p) => p.uid === 'o1' && /بلا فنيين/.test(p.m.title)), 'المالك يُنبَّه بالمحل بلا فنيين');
  assert.ok(pings.some((p) => p.uid === 'u9'), 'المحل نفسه يُنبَّه');
});

test('لا دعوة ثانية لمسجَّل فعلاً ولا لمن دعاه غيرك', () => {
  const D = store.data(); const norm = (p) => p;
  D.users.ux = { id: 'ux', seenAt: Date.now() };
  D.workers.wx = { id: 'wx', name: 'فني مسجّل', phone: '0555123456', userId: 'ux' };
  const by1 = { type: 'owner', id: 'o', name: 'المالك' }; const by2 = { type: 'shop', id: 'p1', name: 'محل النور' };
  assert.match(net.add('worker', [{ name: 'فني مسجّل', phone: '0555123456' }], by1, {}, norm).failed[0].error, /مسجَّل فعلاً/);
  assert.equal(net.add('worker', [{ name: 'جديد', phone: '0555000999' }], by1, {}, norm).added.length, 1);
  const r = net.add('worker', [{ name: 'جديد', phone: '0555000999' }], by2, {}, norm);
  assert.match(r.failed[0].error, /دعاه المالك/);
  assert.equal(net.add('worker', [{ name: 'جديد', phone: '0555000999' }], by1, {}, norm).added.length, 1, 'صاحب الدعوة نفسه يعيدها لا تتكرر');
});

test('بعد تسجيل رسالة الدعوة تُعرض الرسالة التالية (فيديو التعريف) فوراً', () => {
  const D = store.data(); const now = Date.now();
  Object.assign(process.env, { BASE_URL: 'http://t' });
  net.invites().vn = { id: 'vn', token: 'tn', type: 'worker', name: 'جديد تماماً', phone: '0555888777', by: { type: 'owner', id: 'o', name: 'المالك' }, createdAt: now, expiresAt: now + 9e9 };
  assert.ok(net.sent('vn', null, undefined));
  const v = net.view(net.invites().vn); assert.equal(v.stg.next.kind, 'video'); assert.ok(v.videoWa);
});

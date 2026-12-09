const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
process.env.DB_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cv-')), 'db.json');
process.env.ADMIN_KEY = 'k';
const store = require('../lib/store'); const network = require('../lib/network'); const cv = require('../lib/convert');
const norm = (v) => String(v || '').replace(/\D/g, '') || null;
const reset = () => { const d = store.data(); Object.assign(d, { users: {}, invites: {}, staff: {}, partners: {}, shops: {}, workers: {}, establishments: {}, ledger: [], audit: [] }); return d; };

test('مشرف → فني: يُسحب من الفريق، محلاته تنتقل، ودعوة فني جديدة من الصفر', () => {
  const d = reset();
  d.staff.aaaaaaaaaa11 = { name: 'سعد', role: 'area', email: 's@x.com', phone: '966500000001', districts: [], at: 1 };
  d.staff.bbbbbbbbbb22 = { name: 'ناصر', role: 'area', email: 'n@x.com', districts: [], at: 1 };
  d.shops.s1 = { id: 's1', name: 'محل', supervisorId: 'aaaaaaaaaa' };
  assert.equal(cv.plan('supervisor', 'aaaaaaaaaa').shops, 1);
  assert.throws(() => cv.run('supervisor', 'aaaaaaaaaa', 'worker', {}, norm), /محلات/);   // بلا وجهة لا تبديل
  assert.ok(d.staff.aaaaaaaaaa11);                                                          // لم يُمسّ
  const r = cv.run('supervisor', 'aaaaaaaaaa', 'worker', { transferTo: 'bbbbbbbbbb' }, norm, 'المالك');
  assert.equal(d.staff.aaaaaaaaaa11, undefined); assert.equal(d.shops.s1.supervisorId, 'bbbbbbbbbb');
  assert.equal(r.invite.type, 'worker'); assert.equal(r.invite.status, 'new'); assert.match(r.invite.link, /\/l\/[a-f0-9]{32}$/);
  assert.equal(d.audit.slice(-1)[0].what, 'convertRole');
});

test('فني → مشرف وفني → مؤسسة، ثم الرجوع: كل مرة رابط جديد بحالة «لم تُرسل»', () => {
  const d = reset();
  d.workers.w1 = { id: 'w1', name: 'ياسين', phone: '966500000002', claimed: true, verified: true, online: true, userId: 'u1' };
  d.users.u1 = { id: 'u1', role: 'worker' };
  const r1 = cv.run('worker', 'w1', 'supervisor', {}, norm);
  assert.equal(d.workers.w1.verified, false); assert.ok(d.workers.w1.suspendedAt); assert.equal(d.users.u1.role, 'customer');
  assert.equal(r1.invite.type, 'supervisor'); assert.equal(r1.invite.status, 'new');
  const r2 = cv.run('worker', 'w1', 'est', {}, norm);
  assert.equal(r2.invite.type, 'est'); assert.equal(Object.values(d.establishments).length, 1);
  assert.throws(() => cv.run('worker', 'w1', 'worker', {}, norm), /الحالي/);
});

test('محل → فني: المحل يُجمَّد وفنيوه يصيرون بلا محل، وفني بلا محل يكمل التسجيل', () => {
  const d = reset();
  d.partners.p1 = { id: 'p1', name: 'علي', phone: '966500000003', status: 'active', userId: 'u2', shopId: 's9' };
  d.workers.w2 = { id: 'w2', name: 'فني', phone: '966500000004', claimed: true, verified: true, partnerId: 'p1' };
  const r = cv.run('shop', 'p1', 'worker', {}, norm);
  assert.equal(d.partners.p1.status, 'suspended'); assert.equal(d.partners.p1.userId, undefined);
  assert.equal(d.workers.w2.partnerId, null); assert.equal(r.workersFreed, 1);
  // الفني بلا محل: يكمل التسجيل بدعوة المالك
  d.users.u2 = { id: 'u2', name: 'علي', role: 'customer' };
  const inv = network.invites()[r.invite.id]; assert.equal(inv.shopPartnerId, undefined);
  const b = network.bind(inv.token, d.users.u2, {}, { identityFor: () => null, ua: 't' }); assert.ok(b.ok);
  const s = network.setup(inv.token, { key: inv.setupKey, craft: require('../lib/config').crafts.find((c) => c.id !== 'other').id }, norm);
  assert.ok(s.done, JSON.stringify(s)); assert.match(s.waiting, /ربطك بمحل/);
  const w = Object.values(d.workers).find((x) => x.userId === 'u2'); assert.equal(w.verified, false); assert.ok(w.heldForShop);
});

test('بلا رقم جوال محفوظ: يُرفض ولا يُجمَّد دوره', () => {
  const d = reset();
  d.staff.cccccccccc33 = { name: 'بلا رقم', role: 'area', at: 1 };
  assert.throws(() => cv.run('supervisor', 'cccccccccc', 'shop', {}, norm), /رقم/);
  assert.ok(d.staff.cccccccccc33);
});

test('الشجرة: المشرف ← محلاته ← فنيّوها، والفني يرى من فوقه', () => {
  const d = reset(); const tree = require('../lib/tree');
  d.staff.dddddddddd44 = { name: 'ماكس', role: 'area', districts: [], at: 1 };
  d.shops.s1 = { id: 's1', name: 'محل س', supervisorId: 'dddddddddd' }; d.shops.s2 = { id: 's2', name: 'خريطة', supervisorId: 'dddddddddd' };
  d.partners.p1 = { id: 'p1', name: 'محل علي', phone: '966500000009', status: 'active', shopId: 's1' };
  d.workers.w1 = { id: 'w1', name: 'ياسين', phone: '966500000010', claimed: true, verified: true, partnerId: 'p1' };
  const t = tree.build('supervisor', 'dddddddddd');
  assert.equal(t.root.name, 'ماكس'); assert.equal(t.root.children.length, 1); assert.equal(t.root.children[0].children[0].name, 'ياسين');
  assert.match(t.root.extra, /1 محلات/);
  const w = tree.build('worker', 'w1'); assert.deepEqual(w.up.map((x) => x.role), ['supervisor', 'shop']);
  assert.equal(tree.build('shop', 'nope'), null);
});

test('«جاءتني دعوة»: الرقم يضع صاحبه أول المرشحين ولو سجّل قبل الدعوة، ولا يربطه بنفسه', () => {
  const d = reset(); const T = Date.now();
  d.users.u9 = { id: 'u9', role: 'customer', name: 'مشرف', email: 'a@x.com', emailVerified: true, createdAt: T - 50 * 86400e3 };
  const inv = { id: 'v1', token: 'a'.repeat(32), type: 'supervisor', name: 'مشرف', phone: '966500000077', by: { type: 'owner', id: 'owner', name: 'x' }, createdAt: T - 86400e3, expiresAt: T + 86400e3 };
  d.invites.v1 = inv;
  assert.equal(network.candidates(inv).length, 0);                       // قبل الطلب: لم يسجّل بعد الدعوة
  assert.ok(network.claimByPhone(d.users.u9, '966500000077').ok);
  const c = network.candidates(inv); assert.equal(c.length, 1); assert.equal(c[0].claimed, true);
  assert.ok(!inv.boundAt);                                              // لم يُربط: موافقة المالك مطلوبة
  assert.ok(network.claimByPhone(d.users.u9, '966599999999').ok);        // رقم بلا دعوة: الرد نفسه
  for (let i = 0; i < 6; i++) network.claimByPhone(d.users.u9, '96650000000' + i);
  assert.ok(network.claimByPhone(d.users.u9, '966500000077').error);     // سقف المحاولات
});

test('تبديل الدور ينقل الحساب فوراً: مشرف → محل ينقصه إكمال، ومحل → مشرف يبدأ حالاً', () => {
  const d = reset();
  d.users.u9 = { id: 'u9', name: 'ريم', role: 'customer', email: 'r@x.com', emailVerified: true };
  d.staff.dddddddddd44 = { name: 'ريم', role: 'area', email: 'r@x.com', phone: '966500000009', districts: [], at: 1 };
  const a = cv.run('supervisor', 'dddddddddd', 'shop', {}, norm);
  assert.deepEqual(a.moved, { done: false });
  assert.equal(network.pendingFor('u9'), `/l/${network.invites()[a.invite.id].token}`);
  d.partners.p9 = { id: 'p9', name: 'ريم', phone: '966500000008', status: 'active', userId: 'u9' };
  const b = cv.run('shop', 'p9', 'supervisor', {}, norm);
  assert.deepEqual(b.moved, { done: true });
  assert.ok(Object.values(d.staff).some((s) => s.email === 'r@x.com' && s.role === 'area'));
});

test('تعدد الدعوات: البرنامج يقرر وحده، الأعلى صلاحية تغلب والأدنى تُلغى', () => {
  const d = reset();
  const OWN = { type: 'owner', id: 'owner', name: 'إدارة معلم' }; const SH = { type: 'shop', id: 'p1', name: 'محل' };
  const a = network.add('shop', [{ name: 'س', phone: '966511111111' }], SH, null, norm).added[0];
  const b = network.add('supervisor', [{ name: 'س', phone: '966511111111' }], OWN, null, norm).added[0];
  assert.equal(network.invites()[a.id].expiresAt, 0); assert.equal(network.invites()[a.id].supersededBy, b.id);
  const c = network.add('worker', [{ name: 'س', phone: '966511111111' }], SH, null, norm).added[0];
  assert.equal(network.invites()[c.id].expiresAt, 0);                // الأدنى تُلغى مباشرة
  assert.ok(network.invites()[b.id].expiresAt > Date.now());
});

test('مشرف يملك محلاً: لا يُرشَّح لمحله', () => {
  const d = reset(); const sv = require('../lib/supervise');
  d.staff.eeeeeeeeee55 = { name: 'غالية', role: 'area', phone: '966522222222', districts: [], at: 1 };
  d.staff.ffffffffff66 = { name: 'آخر', role: 'area', phone: '966533333333', districts: [], at: 1 };
  const ids = sv.suggestFor({ phone: '966522222222' }).map((s) => s.id); assert.deepEqual(ids, ['ffffffffff']);
});

test('بعد التبديل الرابط القديم يموت، والإصلاح يزيل مشرفاً عاد بعد تبديله لمحل', () => {
  const d = reset();
  d.staff.gggggggggg77 = { name: 'ريموش', role: 'area', phone: '966544444444', email: 'a@x.com', districts: [], at: 1 };
  d.partners.p7 = { id: 'p7', name: 'ريموش', phone: '966544444444', status: 'active', userId: 'u7' };
  d.audit = [{ at: 1, what: 'convertRole', name: 'ريموش', from: 'supervisor', to: 'shop' }];
  d.shops.s7 = { id: 's7', name: 'ريموش', phone: '966544444444', supervisorId: 'gggggggggg' };   // محلها يُشرف عليه نفسها
  assert.equal(cv.repair(), 1); assert.equal(d.staff.gggggggggg77, undefined); assert.equal(d.shops.s7.supervisorId, undefined);
  assert.equal(cv.repair(), 0);
});

test('الشجرة الكاملة: مشرف ← محل ← فني ودعوات معلّقة وألوان التفاعل', () => {
  const d = reset(); const tree = require('../lib/tree');
  d.staff.hhhhhhhhhh88 = { name: 'مشرف', role: 'area', email: 'h@x.com', phone: '966555000001', districts: [], at: 1 };
  d.shops.s8 = { id: 's8', name: 'م', supervisorId: 'hhhhhhhhhh', phone: '966555000002' };
  d.partners.p8 = { id: 'p8', name: 'محل', phone: '966555000002', status: 'active', shopId: 's8', userId: 'u8' };
  d.users.u8 = { id: 'u8', seenAt: Date.now() - 3600e3 };
  d.workers.w8 = { id: 'w8', name: 'فني', partnerId: 'p8', claimed: true, verified: true, userId: 'u9', jobs: 2 };
  network.add('worker', [{ name: 'جديد', phone: '966555000003' }], { type: 'shop', id: 'p8', name: 'محل' }, null, norm);
  const t = tree.full();
  const sup = t.root.children[0]; assert.equal(sup.role, 'supervisor');
  const shop = sup.children[0]; assert.equal(shop.level, 'hot');
  assert.ok(shop.children.some((c) => c.role === 'worker' && !c.invite)); assert.ok(shop.children.some((c) => c.invite && c.level === 'idle'));
  assert.equal(t.invites.total, 1); assert.equal(shop.inv.total, 1);
});

test('اليوم: حي له مشرف بلا فني موثّق قريب يظهر مهمة للمالك', () => {
  const d = reset(); const actions = require('../lib/actions');
  d.districts = { d1: { id: 'd1', name: 'المنتزهات', lat: 21.6, lng: 39.2 } }; d.requests = {}; d.workers = {}; d.tickets = {}; d.support = {};
  d.staff.iiiiiiiiii99 = { name: 'سعد', role: 'area', phone: '966555000009', districts: ['d1'], at: 1 };
  const sc = { inScope: () => true, userInScope: () => true };
  const c = actions.compute({ role: 'owner', name: '' }, sc).cards.find((x) => x.key === 'need_tech');
  assert.ok(c && c.tops.includes('المنتزهات'));
  d.workers.w1 = { id: 'w1', name: 'ف', verified: true, lat: 21.61, lng: 39.2 };
  assert.equal(actions.compute({ role: 'owner', name: '' }, sc).cards.find((x) => x.key === 'need_tech'), undefined);
});

test('المشرف بلا محل: ربطه يُجمّد محله، ولا يُربط محلاً، والإقلاع يصلح القديم', () => {
  const d = reset();
  d.staff.jjjjjjjjjj10 = { name: 'غالية', role: 'area', phone: '966566000001', email: 'g@x.com', districts: [], at: 1 };
  d.partners.p10 = { id: 'p10', name: 'كيك', phone: '966566000001', status: 'active', userId: 'u10' };
  assert.equal(cv.isSupervisor({ phone: '0566000001'.replace(/^0/, '966') }), true);
  assert.equal(cv.repairShops(), 1); assert.equal(d.partners.p10.status, 'suspended'); assert.equal(d.partners.p10.userId, undefined);
  assert.equal(cv.repairShops(), 0);
  // محل جديد برقم مشرف يُرفض في الربط
  const inv = network.invites; d.users.u11 = { id: 'u11', role: 'customer', email: 'g@x.com', emailVerified: true };
  const a = network.add('shop', [{ name: 'غالية', phone: '966566000001' }], { type: 'owner', id: 'owner', name: 'م' }, null, norm).added[0];
  const b = network.bind(inv()[a.id].token, d.users.u11, { email: 'g@x.com', email_verified: true }, { identityFor: () => null, ua: 't' });
  assert.match(b.error || '', /مشرف/);
});

test('المشرف بلا محل: ربطه يُجمّد محله، ولا يُربط محلاً، والإقلاع يصلح القديم', () => {
  const d = reset();
  d.staff.jjjjjjjjjj10 = { name: 'غالية', role: 'area', phone: '966566000001', email: 'g@x.com', districts: [], at: 1 };
  d.partners.p10 = { id: 'p10', name: 'كيك', phone: '966566000001', status: 'active', userId: 'u10' };
  assert.equal(cv.isSupervisor({ phone: '966566000001' }), true);
  assert.equal(cv.repairShops(), 1); assert.equal(d.partners.p10.status, 'suspended'); assert.equal(d.partners.p10.userId, undefined);
  assert.equal(cv.repairShops(), 0);
  d.users.u11 = { id: 'u11', role: 'customer', email: 'g@x.com', emailVerified: true };
  const a = network.add('shop', [{ name: 'غالية', phone: '966566000001' }], { type: 'owner', id: 'owner', name: 'م' }, null, norm).added[0];
  const b = network.bind(network.invites()[a.id].token, d.users.u11, { email: 'g@x.com', email_verified: true }, { identityFor: () => null, ua: 't' });
  assert.match(b.error || '', /مشرف/);
});

test('بعد اعتماد الدور تُسحب كل الدعوات المعلّقة، ومن لم يرتبط تبقى له أحدث دعوة من كل نوع', () => {
  const d = reset();
  d.staff.kkkkkkkkkk11 = { name: 'سعد', role: 'area', phone: '966566000011', email: 's@x.com', districts: [], at: 1 };
  const by = { type: 'owner', id: 'owner', name: 'م' };
  network.add('shop', [{ name: 'محل سعد', phone: '966566000011' }], by, null, norm);
  network.add('worker', [{ name: 'سعد', phone: '966566000011' }], by, null, norm);
  network.add('shop', [{ name: 'أ', phone: '966566000012' }], by, null, norm);
  const second = network.add('shop', [{ name: 'ب', phone: '966566000012' }], by, null, norm);
  assert.ok(cv.tidyInvites() >= 2);
  const live = Object.values(network.invites()).filter((i) => i.expiresAt !== 0 && !i.doneAt);
  assert.equal(live.filter((i) => i.phone === '966566000011').length, 0, 'المشرف بلا دعوات أخرى');
  assert.equal(live.filter((i) => i.phone === '966566000012').length <= 1, true, 'دعوة واحدة لغير المرتبط');
  assert.equal(cv.tidyInvites(), 0);
});

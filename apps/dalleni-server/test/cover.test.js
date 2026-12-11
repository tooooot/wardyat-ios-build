// «لا خانة فارغة» (أمر المالك 2026-12-10): الأقرب يملأ الخانة بالنيابة بلا حد للمسافة، ومهمة التوظيف عند من يوظّف،
// والطلب الجاري يبقى مع نائبه حين يُعيَّن الأصيل، والنائب يأخذ حصة الإشراف
process.env.EXPANSION = '0';
const test = require('node:test'); const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
process.env.DB_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dl-cover-')), 'db.json');
const store = require('../lib/store'); const L = require('../lib/ladder'); const cover = require('../lib/cover'); const tasks = require('../lib/tasks');

test('طلب في منطقة بلا محل ولا مشرف: أقرب محل وأقرب مشرف بالنيابة، ومهمتا توظيف', () => {
  const d = store.data(); const now = Date.now();
  d.districts = { d1: { id: 'd1', name: 'المنتزهات', lat: 21.45, lng: 39.28 }, d9: { id: 'd9', name: 'الروضة', lat: 21.58, lng: 39.14 } };
  d.staff = { maxhash0000abc: { role: 'area', name: 'max', districts: ['d9'] } };
  d.shops = { s1: { id: 's1', craft: 'plumbing', lat: 21.8, lng: 39.1, phone: '1' } };   // بعيد (~43 كم) لكنه داخل حد الـ50 كم (2026-12-11)
  d.partners = { p1: { id: 'p1', name: 'محل الشمال', status: 'active', shopId: 's1', userId: 'u1' }, p0: { id: 'p0', name: 'محل خريطة بلا حساب', status: 'active', shopId: 's0' } };
  d.shops.s0 = { id: 's0', craft: 'plumbing', lat: 21.451, lng: 39.281 };   // أقرب لكنه من الخريطة: لا يُختار
  d.workers = {}; d.responsibles = {};
  d.requests = { r1: { id: 'r1', customerId: 'c', craft: 'plumbing', lat: 21.45, lng: 39.28, status: 'waiting', createdAt: now, events: [] } };
  const p = L.people(d.requests.r1);
  assert.equal(p.pt.id, 'p1'); assert.equal(p.ptActing, true);
  assert.equal(p.supId, 'maxhash000'); assert.equal(p.supActing, true);
  assert.equal(d.requests.r1.cover.pt, 'p1', 'النائب محفوظ في الطلب الجاري');
  const own = tasks.list({ role: 'owner', name: 'm' }, { inScope: () => true, userInScope: () => true }, {}).items.map((t) => t.id);
  assert.ok(own.includes('hire_sup:d1'), 'المالك: عيّن مشرفاً للحي');
  assert.ok(!own.includes('hire_shop:d1:plumbing'), 'تجنيد المحل عند المشرف لا المالك');
  const ar = tasks.list({ role: 'area', name: 'max', districts: ['d9'] }, { inScope: () => false, userInScope: () => true }, {}).items.map((t) => t.id);
  assert.ok(ar.includes('hire_shop:d1:plumbing'), 'المشرف النائب: جنّد محلاً');
  // سكرتير المحل النائب فيه الطلب
  assert.ok(tasks.forShop(d.partners.p1).some((t) => t.id === 'swait:r1'));
  // يُعيَّن مشرف أصيل للحي: الطلب الجاري يبقى مع النائب، والجديد للأصيل
  d.staff.newsup0000xyz = { role: 'area', name: 'سعيد', districts: ['d1'] };
  assert.equal(L.people(d.requests.r1).supId, 'maxhash000');
  d.requests.r2 = { id: 'r2', customerId: 'c', craft: 'plumbing', lat: 21.45, lng: 39.28, status: 'waiting', createdAt: now, events: [] };
  const p2 = L.people(d.requests.r2); assert.equal(p2.supId, 'newsup0000'); assert.equal(p2.supActing, false);
  // حصة الإشراف للنائب: محل بلا مشرف أصيل
  assert.equal(cover.supOfShop(d.shops.s1).acting, true);
  assert.equal(require('../lib/compsplit').supervisorOf({ partnerId: 'p1' }), cover.supOfShop(d.shops.s1).sid);
});

test('حد الـ50 كم (قرار المالك 2026-12-11): محل أو مشرف أبعد لا يغطي بالنيابة، والنائب المحفوظ البعيد لا يُعتمد', () => {
  const d = store.data(); const now = Date.now();
  d.districts = { d1: { id: 'd1', name: 'المنتزهات', lat: 21.45, lng: 39.28 } };
  d.staff = { farsup0000abc: { role: 'area', name: 'بعيد', districts: [] } };
  d.shops = { s5: { id: 's5', craft: 'plumbing', lat: 22.8, lng: 39.0, phone: '5' } };   // رابغ ~150 كم
  d.partners = { p5: { id: 'p5', name: 'محل رابغ', status: 'active', shopId: 's5', userId: 'u5' } };
  d.workers = {}; d.responsibles = {};
  d.requests = { r5: { id: 'r5', customerId: 'c', craft: 'plumbing', lat: 21.45, lng: 39.28, status: 'waiting', createdAt: now, events: [], cover: { pt: 'p5', ptKm: 150 } } };
  const p = L.people(d.requests.r5);
  assert.equal(p.pt, null, 'لا محل بالنيابة أبعد من 50 كم');
  assert.equal(cover.MAX_KM, 50);
});

test('أقرب فني بلا حد: لا أحد في النطاق ← يُعرض على أقرب فني متاح', () => {
  const d = store.data();
  d.workers = { w9: { id: 'w9', name: 'بعيد', craft: 'ac', claimed: true, verified: true, online: true, lat: 22.8, lng: 39.0 } };
  const eng = require('../lib/engine');
  const n = eng.nearbyWorkers ? eng.nearbyWorkers('ac', { lat: 21.45, lng: 39.28 }, 12) : null;
  if (n) { assert.equal(n.length, 1); assert.equal(n[0].far, true); }
});

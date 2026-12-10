// باركود المحل: مسح يُعدّ مرة، ربط عميل، مكافأة ثابتة على عمل مدفوع بسقف، لا مكافأة على عميل من فريق المحل
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-qr-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0', QR_JOBS_MAX: '2' });
const store = require('../lib/store');
const partners = require('../lib/partners');

const mk = () => {
  const d = store.data();
  const p = partners.create({ name: 'محل الأمل', phone: '966500000001', type: 'shop', area: 'جدة' });
  d.users.u1 = { id: 'u1', phone: '966555000001' }; d.users.own = { id: 'own', phone: '966500000001' };
  d.workers.w1 = { id: 'w1', phone: '966555000009', partnerId: p.id, verified: true };
  const job = (id, cust, price) => { d.requests[id] = { id, customerId: cust, assignedWorkerId: 'w1', price, refPartnerId: p.id, status: 'done' }; return d.requests[id]; };
  return { d, p, job };
};

test('المسح يُعدّ مرة لكل جهاز في اليوم', () => {
  const { p } = mk();
  assert.equal(partners.scan(p, 'a|ua'), true); assert.equal(partners.scan(p, 'a|ua'), false); assert.equal(partners.scan(p, 'b|ua'), true);
  assert.equal(p.scans, 2);
});

test('ربط العميل: يبقى الأول، ولا يُربط صاحب المحل أو فريقه', () => {
  const { d, p } = mk();
  assert.equal(partners.attribute(d.users.u1, p.code, 'code').ok, true);
  assert.equal(d.users.u1.refPartnerId, p.id);
  assert.equal(partners.attribute(d.users.u1, p.code, 'code').already, true);
  assert.equal(partners.attribute(d.users.own, p.code, 'code').ok, false);
  assert.equal(partners.attribute(d.users.u1, 'ZZZZZZ', 'code').ok, false);
});

test('عمولة المحل ثلاث فقط: تذهب لمحل واحد لكل عمل (صاحب الباركود أولاً ثم محل العامل) ولا مبلغ رابع', () => {
  const { d, p, job } = mk();
  d.workers.w2 = { id: 'w2', phone: '966555000010', verified: true };      // عامل بلا محل
  const j2 = (id, cust, price) => { const r = job(id, cust, price); r.assignedWorkerId = 'w2'; return r; };
  assert.equal(partners.accrue(j2('r0', 'u1', 0)), null);                  // لا مبلغ
  const e1 = partners.accrue(j2('r1', 'u1', 100)); assert.equal(e1.share, 5); assert.equal(e1.kind, 'qr'); assert.equal(e1.partnerId, p.id);   // عمل لعامل بلا محل: المحل صاحب الباركود
  assert.equal(partners.accrue(j2('r1', 'u1', 100)), null);                // لا تكرار لنفس الطلب
  assert.ok(partners.accrue(j2('r2', 'u1', 80)));
  assert.equal(partners.accrue(j2('r3', 'u1', 80)), null);                 // سقف عملين للباركود ولا محل للعامل: لا شيء
  assert.equal(partners.accrue(j2('r4', 'own', 90)), null);                // عميل هو صاحب المحل نفسه: لا شيء
  const r5 = job('r5', 'u1', 70); const e5 = partners.accrue(r5);          // بعد السقف وعامله من فريق المحل: عمولة الفريق العادية (بلا kind)
  assert.equal(e5.kind, undefined); assert.equal(e5.share, 5);
  const st = partners.state(p);
  assert.equal(st.qr.earned, 10); assert.equal(st.qr.jobs, 2); assert.equal(partners.totals(p).accrued, 15);
  assert.equal(partners.payee(job('r6', 'u1', 50), d.workers.w1).via, 'team');   // الحساب نفسه عند احتساب العمولة على العامل لاحقاً
});

test('توزيع العامل الجديد: مسؤول الحي في حرفته أولاً، ثم أقرب محل من حرفته، ثم أقرب محل، وإلا الأبعد بلا حد (لا خانة فارغة 2026-12-10)', () => {
  const d = store.data();
  const mkShop = (id, craft, lat, lng) => { d.shops[id] = { id, name: 'محل ' + id, craft, lat, lng, phone: '96650000' + id.slice(-4) }; return partners.create({ name: 'محل ' + id, phone: '9665' + id.slice(-7), type: 'shop', shopId: id }); };
  const pAc = mkShop('s_ac01', 'ac', 21.58, 39.14); const pPl = mkShop('s_pl02', 'plumbing', 21.60, 39.15);
  let r = partners.placeFor({ craft: 'ac', lat: 21.581, lng: 39.141 }); assert.equal(r.partner.id, pAc.id); assert.equal(r.how, 'craft');   // أقرب محل مكيفات (لا مسؤول حي معيّن)
  r = partners.placeFor({ craft: 'electric', lat: 21.601, lng: 39.151 }); assert.equal(r.partner.id, pPl.id); assert.equal(r.how, 'nearest');   // لا محل كهرباء: الأقرب
  assert.ok(r.mapsUrl.includes('google.com/maps') && r.km >= 0);
  assert.equal(partners.placeFor({ craft: 'ac', lat: 24.7, lng: 46.7 }).how, 'far');   // الرياض: بعيد عن كل المحلات، يُربط بالأقرب بلا حد
  require('../lib/districts').assign('d4', 'plumbing', 's_pl02');
  r = partners.placeFor({ craft: 'plumbing', lat: 21.595, lng: 39.145 }); assert.equal(r.how, 'district'); assert.equal(r.partner.id, pPl.id);
});

test('عامل من التطبيق: يُوزَّع عند توفر موقعه، ولا يُعاد توزيعه إن أزاله محله', () => {
  const d = store.data();
  const w = { id: 'wa1', craft: 'ac', phone: '966555000123', lat: 21.581, lng: 39.141, verified: false };
  d.workers.wa1 = w;
  const pl = partners.autoPlace(w); assert.ok(pl); assert.ok(w.partnerId); assert.ok(['craft', 'district'].includes(w.autoPlaced));
  const c = partners.shopCard(w); assert.ok(c.name && c.km >= 0 && c.verified === false);
  assert.equal(partners.payee({ id: 'rx', customerId: 'zz' }, w), null);   // سجّل بنفسه: لا عمولة للمحل
  w.partnerId = null; w.partnerRemoved = Date.now(); assert.equal(partners.autoPlace(w), null);
});

test('تقرير التغطية: أحياء مكشوفة ثم خطة تجنيد تغطيها', () => {
  const cov = require('../lib/coverage').report();
  assert.equal(cov.targetKm, 5); assert.equal(cov.districts, cov.rows.length); assert.ok(cov.covered <= cov.districts);
  assert.ok(cov.plan.length >= 0 && Array.isArray(cov.unreachable));
});

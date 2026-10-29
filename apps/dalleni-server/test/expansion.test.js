const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-exp-'));
process.env.DB_FILE = path.join(dir, 'db.json'); process.env.DEV_OTP = '1'; process.env.ADMIN_KEY = 'k'; process.env.BASE_URL = 'http://t';
const { server } = require('../server');
const store = require('../lib/store');
const engine = require('../lib/engine');
const expansion = require('../lib/expansion');

let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body, tok, extra = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const A = { 'x-admin-key': 'k', 'x-requested-with': 'dalleni' };
const login = async (phone) => { const o = await call('POST', '/api/auth/otp', { phone }); return (await call('POST', '/api/auth/verify', { phone, code: o.j.devCode, role: 'customer' })).j.token; };
const MAKKAH = { lat: 21.4225, lng: 39.8262 };
const shop = (id, o) => ({ id, name: `محل ${id}`, phone: '966500000001', ...MAKKAH, craft: 'plumbing', status: 'unreached', rating: 0, ratingCount: 0, ...o });

test('طلب خارج جدة بلا مشرف: يُحفظ كطلب توسع ولا يُراسَل أحد', async () => {
  const d = store.data(); d.shops.a = shop('a', { rating: 4.8, ratingCount: 300 });
  const t = await login('0503000001');
  const r = (await call('POST', '/api/requests', { craft: 'plumbing', ...MAKKAH, phone: '0503000001' }, t)).j;
  // العميل لا يرى شيئاً من الكواليس: لا علم «توسع» ولا مسار ولا نص عن مشرف أو محلات
  assert.equal(r.longWait, true); assert.equal(r.status, 'waiting'); assert.equal(r.path, 'waiting'); assert.ok(!('expansion' in r) && !('expansionUntil' in r));
  assert.ok(!/مشرف|توسع|محل/.test(JSON.stringify(r.events)));
  assert.equal(d.requests[r.id].expansion, true); assert.equal(d.requests[r.id].path, 'expansion');
  assert.equal(Object.values(d.referrals).filter((f) => f.requestId === r.id).length, 0);
  assert.equal(d.outbox.filter((o) => o.requestId === r.id).length, 0);
  assert.ok(d.requests[r.id].expansionUntil - Date.now() > 70 * 3600e3);
});

test('الترتيب: التقييم المصحَّح والنشاط أولاً، والمنخفض الراسخ يُستبعد، والأرضي يُستبعد', async () => {
  const d = store.data();
  d.shops.b = shop('b', { rating: 5, ratingCount: 3 });                          // تقييم مثالي لكن 3 مراجعين فقط
  d.shops.c = shop('c', { rating: 3.1, ratingCount: 200 });                        // مستبعد: راسخ ومنخفض
  d.shops.e = shop('e', { rating: 4.8, ratingCount: 300, phone: '966126000000' }); // أرضي
  d.shops.f = shop('f', { optedOut: true, rating: 5, ratingCount: 900 });          // طلب عدم المراسلة
  const g = (await call('GET', '/api/admin/expansion', null, null, A)).j;
  assert.equal(g.items.length, 1); assert.equal(g.items[0].count, 1);
  const ids = g.items[0].candidates.map((x) => x.shopId);
  assert.equal(ids[0], 'a');
  assert.ok(!ids.includes('c') && !ids.includes('f'));
  assert.ok(!ids.includes('e'));   // الأرضي لا واتساب له فلا يُرشَّح
  assert.ok(ids.indexOf('a') < ids.indexOf('b'));
  const inv = g.items[0].candidates[0].invite;
  assert.ok(inv.text.includes('محل a') && inv.text.includes('مشرفي منطقة') && inv.text.includes('5 ريال'));
  assert.ok(!/تجنيد|عقوب|إيقاف/.test(inv.text)); assert.ok(!inv.text.includes('0503000001') && !inv.text.includes('966503000001'));
  assert.ok(inv.app.startsWith('whatsapp://send?phone=966500000001'));
});

test('تحليل المراجعات: إيجابي يرفع الدرجة والسلبي يخفضها، ولا تُحفظ النصوص', () => {
  const good = expansion.reviewScoreOf([{ rating: 5, text: { text: 'ممتاز ومحترف وأنصح به' } }, { rating: 5, text: { text: 'سريع وأمين' } }]);
  const bad = expansion.reviewScoreOf([{ rating: 1, text: { text: 'نصاب وتأخر ولا أنصح' } }, { rating: 2, text: { text: 'سيء' } }]);
  assert.ok(good.score > 0.8 && bad.score < 0.4); assert.equal(expansion.reviewScoreOf([]), null);
  assert.ok(!('text' in good));
});

test('تعيين المشرف ينشئ الحي والشراكة ويحرر الطلب نحو المحل', async () => {
  const d = store.data();
  const no = await call('POST', '/api/admin/expansion/appoint', { key: (await call('GET', '/api/admin/expansion', null, null, A)).j.items[0].key, shopId: 'a' }, null, A);
  assert.equal(no.s, 400);                                                       // حي غير معرَّف بلا اسم
  const key = (await call('GET', '/api/admin/expansion', null, null, A)).j.items[0].key;
  const ok = await call('POST', '/api/admin/expansion/appoint', { key, shopId: 'a', areaName: 'العزيزية مكة' }, null, A);
  assert.equal(ok.s, 200); assert.equal(ok.j.released, 1); assert.ok(ok.j.panel.includes('/p/'));
  const q = Object.values(d.requests).find((x) => x.craft === 'plumbing');
  assert.equal(q.expansion, false);
  const refs = Object.values(d.referrals).filter((f) => f.requestId === q.id);
  assert.equal(refs.length, 1); assert.equal(refs[0].shopId, 'a');
  assert.equal(d.shops.a.status, 'responsible');
  // الطلب حُرِّر للمحل لكن متاحي المنطقة (مشرف واحد) أقل من 5: يبقى في غرفة التوسع للتجنيد
  assert.equal((await call('GET', '/api/admin/expansion', null, null, A)).j.items.length, 1);
});

test('انتهاء المهلة: اعتذار صادق وتسجيل في قائمة الاهتمام', async () => {
  const d = store.data(); const t = await login('0503000002');
  d.shops.z = shop('z', { lat: 24.7, lng: 46.7, craft: 'electric' });
  const r = (await call('POST', '/api/requests', { craft: 'electric', lat: 25.5, lng: 49.6, phone: '0503000002' }, t)).j;
  assert.equal(r.longWait, true);
  d.requests[r.id].expansionUntil = Date.now() - 1000;
  const ex = await engine.sweep();
  assert.equal(ex.length, 1); assert.equal(d.requests[r.id].status, 'cancelled');
  assert.ok(Object.values(d.waitlist).some((x) => x.craft === 'electric' && x.fromExpansion));
});

test('الطلب داخل جدة وقرب فني متصل لا يصير طلب توسع', async () => {
  const d = store.data(); const t = await login('0503000003');
  d.workers.w1 = { id: 'w1', name: 'فني', phone: '966511111111', craft: 'ac', claimed: true, verified: true, online: true, lat: 21.54, lng: 39.17, userId: 'u1' };
  const r = (await call('POST', '/api/requests', { craft: 'ac', lat: 21.541, lng: 39.171, phone: '0503000003' }, t)).j;
  assert.equal(r.longWait, false); assert.equal(r.path, 'direct');
});

test('حساب الإدارة التجريبي: يفتح لوحة الإدارة ويُحذف بالتنظيف', async () => {
  const s = (await call('POST', '/api/admin/livetest/setup', {}, null, A)).j;
  assert.ok(s.staffToken);
  const me = (await call('GET', '/api/me', null, s.staffToken)).j;
  assert.equal(me.user.staff.role, 'owner');
  await call('POST', '/api/admin/livetest/cleanup', {}, null, A);
  const after = (await call('GET', '/api/me', null, s.staffToken)).j;
  assert.ok(!after.user || !after.user.staff);
});

test('نص المهلة للعميل في حدث التوسع', () => {
  const old = process.env.EXPANSION_HOURS;
  process.env.EXPANSION_HOURS = '72'; assert.equal(expansion.waitText(), '3 أيام');
  process.env.EXPANSION_HOURS = '48'; assert.equal(expansion.waitText(), 'يومين');
  process.env.EXPANSION_HOURS = '10'; assert.equal(expansion.waitText(), '10 ساعة');
  if (old === undefined) delete process.env.EXPANSION_HOURS; else process.env.EXPANSION_HOURS = old;
  const r = { events: [] }; process.env.EXPANSION_HOURS = '72'; engine.event(r, 'expansion', `نبحث لك عن أفضل فني قريب منك؛ قد يستغرق الأمر حتى ${expansion.waitText()}، وسنخبرك فور توفره`);
  assert.match(r.events[0].text, /حتى 3 أيام/); delete process.env.EXPANSION_HOURS;
});

test('بيئة التجربة: المالك يبدّل لعميل/فني/موظف/مشرف بضغطة، وغيره ممنوع', async () => {
  const c = (await call('POST', '/api/admin/try', { as: 'customer' }, null, A)).j;
  assert.ok(c.token); assert.equal((await call('GET', '/api/me', null, c.token)).j.user.role, 'customer');
  const w = (await call('POST', '/api/admin/try', { as: 'worker' }, null, A)).j;
  assert.ok((await call('GET', '/api/me', null, w.token)).j.worker);
  const f = (await call('POST', '/api/admin/try', { as: 'finance' }, null, A)).j;
  assert.equal((await call('GET', '/api/me', null, f.token)).j.user.staff.role, 'finance');
  const s = (await call('POST', '/api/admin/try', { as: 'supervisor' }, null, A)).j;
  assert.match(s.panel, /\/p\/[a-f0-9]+/);
  const ps = (await call('GET', '/api/partner/' + s.panel.split('/p/')[1] + '/state')).j; assert.equal(ps.workers.length, 5);
  assert.deepEqual(ps.workers.map((w) => w.journey.done).sort(), [1, 2, 3, 4, 5]);
  assert.equal((await call('POST', '/api/admin/try', { as: 'supervisor' }, null, A)).j.panel, s.panel);      // لا يتكرر الفريق
  assert.equal((await call('GET', '/api/partner/' + s.panel.split('/p/')[1] + '/state')).j.workers.length, 5);
  const iv = (await call('POST', '/api/admin/try', { as: 'investor' }, null, A)).j; assert.match(iv.panel, /\/inv\/[a-f0-9]+/);
  assert.equal((await call('POST', '/api/admin/try', { as: 'x' }, null, A)).s, 400);
  // موظف ليس مالكاً لا يستطيع
  assert.equal((await call('POST', '/api/admin/try', { as: 'customer' }, f.token)).s, 403);
});

test('اليوم: عدّادات الإجراءات تُحسب من الحالة وبحسب الدور، ولا تزول إلا بتنفيذ الإجراء', async () => {
  const d = store.data(); d.support = d.support || {};
  d.support.uA = { userId: 'uA', name: 'عميل أ', unread: 2, at: Date.now() - 3 * 3600e3, messages: [{ from: 'user', text: 'مرحبا', at: 1 }] };
  d.workers.wid1 = { id: 'wid1', name: 'فني الهوية', phone: '966500000777', craft: 'ac', idStatus: 'pending', idAt: Date.now() };
  const o = (await call('GET', '/api/admin/actions', null, null, A)).j;
  const by = (j, k) => j.cards.find((c) => c.key === k);
  assert.equal(by(o, 'support').count, 1); assert.equal(by(o, 'identities').count, 1); assert.ok(o.total >= 2);
  // الفتح لا يطفئ العدّاد: نفس العدّ بعد قراءة ثانية
  assert.equal(by((await call('GET', '/api/admin/actions', null, null, A)).j, 'support').count, 1);
  // مشرف منطقة بلا أحياء: لا يرى رسائل خارج نطاقه ولا هويات
  const ar = (await call('POST', '/api/admin/staff', { name: 'منطقة', role: 'area', districts: [Object.keys(d.districts || {})[0]].filter(Boolean) }, null, A));
  if (ar.j.key) { const a = (await call('GET', '/api/admin/actions', null, null, { 'x-admin-key': ar.j.key, 'x-requested-with': 'dalleni' })).j; assert.ok(!by(a, 'support') && !by(a, 'identities')); }
  // المالية: بطاقاتها المالية فقط
  const fin = (await call('POST', '/api/admin/staff', { name: 'مال', role: 'finance' }, null, A)).j.key;
  const f = (await call('GET', '/api/admin/actions', null, null, { 'x-admin-key': fin, 'x-requested-with': 'dalleni' })).j; assert.ok(!by(f, 'support') && !by(f, 'identities'));
  // تنفيذ الإجراء (الرد/المراجعة) يزيل البطاقة
  d.support.uA.unread = 0; delete d.workers.wid1.idStatus;
  const after = (await call('GET', '/api/admin/actions', null, null, A)).j; assert.ok(!by(after, 'support') && !by(after, 'identities'));
});

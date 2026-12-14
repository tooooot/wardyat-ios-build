// «مهمة مهمة»: كل بند من «اليوم» يُفكّ إلى مهام مفردة، لكل واحدة ماذا حدث والمطلوب وزر الحل الأفضل
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-tasks-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_EMAILS: 'boss@example.com' });
const store = require('../lib/store'); const tasks = require('../lib/tasks');
const admin = { role: 'owner', id: 'o1', name: 'المدير' }; const scope = { inScope: () => true, userInScope: () => true };
const list = () => tasks.list(admin, scope).items;

test('العميل المنتظر: بلا محل عنده فني يكون الفعل «جنّد محلاً للحي»، والإغلاق والتوسيع بدائل (2026-12-10)، وكل طلب مهمة مستقلة', () => {
  const d = store.data(); const now = Date.now();
  d.users.c1 = { id: 'c1', name: 'أم سارة', phone: '966555000001', role: 'customer' };
  d.users.c2 = { id: 'c2', name: 'أبو فهد', phone: '966555000002', role: 'customer' };
  d.requests.q1 = { id: 'q1', customerId: 'c1', craft: 'plumbing', status: 'searching', createdAt: now - 3 * 864e5, lat: 21.6, lng: 39.1, events: [] };
  d.requests.q2 = { id: 'q2', customerId: 'c2', craft: 'ac', status: 'searching', createdAt: now - 4 * 3600e3, lat: 21.6, lng: 39.1, events: [] };
  const it = list();
  const a = it.find((x) => x.id === 'req:q1'); const b = it.find((x) => x.id === 'req:q2');
  assert.ok(a && b);
  assert.match(a.what, /أم سارة ينتظر سباكة/); assert.match(a.why, /منذ 3 أيام/);
  assert.equal(a.fix.go, 'areas', 'صعد للمالك والخانة فارغة: وظّف مشرفاً ليجنّد محلاً (أمر المالك 2026-12-11)');
  assert.ok(a.alts.some((x) => /q1\/expand$/.test(x.path || '')), 'الحل السريع للعميل بديل بضغطة');
  assert.ok(a.alts.some((x) => /q1\/close$/.test(x.path || '') && x.confirm), 'الإغلاق بديل للقديم');
  assert.ok(b.alts.some((x) => /q2\/expand$/.test(x.path || '')));
  d.requests.q1.expandedAt = Date.now();
  assert.ok(list().find((x) => x.id === 'req:q1').alts.some((x) => /q1\/close$/.test(x.path || '')), 'وُسّع حديثاً والقديم: الإغلاق باعتذار بديل');
  delete d.requests.q1.expandedAt;
  const sup = tasks.list({ role: 'area', name: 'س', districts: [] }, scope).items.find((x) => x.id === 'req:q1');
  if (sup) assert.equal(sup.fix.go, 'addshop', 'المشرف يجنّد المحل');
  assert.ok(b.alts.some((x) => x.op === 'wa' && /wa\.me\/966555000002/.test(x.url)));
  assert.ok(it.indexOf(a) < 2 && it.indexOf(b) < 2, 'المنتظرون أولاً');
  assert.ok(!it.some((x) => x.id.startsWith('al:') && /q1|q2/.test(JSON.stringify(x.fix))), 'لا يتكرر الطلب نفسه كتنبيه');
});

test('رسالة للإدارة: ردّ في المكان بنص الرسالة الأخيرة', () => {
  const d = store.data();
  d.support = { c2: { userId: 'c2', name: 'أبو فهد', unread: 1, at: Date.now() - 3 * 3600e3, messages: [{ from: 'user', text: 'متى يجي الفني؟', at: Date.now() - 3 * 3600e3 }] } };
  const t = list().find((x) => x.id === 'support:c2');
  assert.equal(t.fix.op, 'reply'); assert.equal(t.fix.path, '/api/admin/support/c2');
  assert.match(t.why, /متى يجي الفني/); assert.match(t.why, /منذ 3 ساعات/);
});

test('دعوة مشرف متأخرة: تذكير بالواتساب، وبعد التسجيل تغيب يومين', () => {
  const d = store.data(); const old = Date.now() - 3 * 864e5;
  d.invites = { v1: { id: 'v1', token: 't'.repeat(32), type: 'supervisor', name: 'أبو خالد', phone: '966555000009', districtName: 'الربوة', by: { type: 'owner', id: 'o1', name: 'المدير' }, createdAt: old, sentAt: old } };
  const t = list().find((x) => x.id === 'sup:v1');
  assert.ok(t); assert.equal(t.fix.op, 'wa'); assert.match(t.fix.url, /^https:\/\/wa\.me\/966555000009/);
  assert.deepEqual(t.fix.mark.body, { invite: 'v1', how: 'wa' });
  assert.ok(tasks.mark({ invite: 'v1', how: 'wa' }).ok);
  assert.ok(!list().some((x) => x.id === 'sup:v1'));
  assert.equal(d.invites.v1.follow.log.slice(-1)[0].text, 'تذكير بالواتساب');
  d.invites.v1.follow.next = Date.now() - 1;   // حلّ موعده ولم يرتبط
  assert.ok(list().some((x) => x.id === 'sup:v1'));
});

test('دعوة أُرسلت اليوم ليست مهمة بعد', () => {
  const d = store.data();
  d.invites.v2 = { id: 'v2', token: 'u'.repeat(32), type: 'supervisor', name: 'جديد', phone: '966555000010', by: { type: 'owner', id: 'o1', name: 'المدير' }, createdAt: Date.now(), sentAt: Date.now() };
  assert.ok(!list().some((x) => x.id === 'sup:v2'));
});

test('كل مهمة فيها ماذا حدث والمطلوب وزر حل واحد', () => {
  for (const t of list()) {
    assert.ok(t.id && t.what && t.todo, t.id);
    assert.ok(t.fix && t.fix.label && ['post', 'call', 'wa', 'open', 'reply'].includes(t.fix.op), t.id);
    assert.ok(Array.isArray(t.alts));
  }
});

test('لكل دور ما يملكه: المشرف لا يُعرض له إغلاق الطلب', () => {
  const area = { role: 'area', name: 'مشرف' };
  const can = (m, p) => !/\/requests\//.test(p);   // كصلاحيات مشرف المنطقة: لا إغلاق ولا توسيع
  const t = tasks.list(area, scope, { can }).items.find((x) => x.id === 'req:q1');
  if (t) { assert.notEqual(t.fix.op, 'post'); assert.ok(!t.alts.some((a) => a.op === 'post' && /requests/.test(a.path))); }
});

test('حوالة وهوية: الصورة في البطاقة والقرار بزر', () => {
  const d = store.data();
  d.workers.w9 = { id: 'w9', name: 'وليد', craft: 'plumbing', phone: '966555000011', idStatus: 'pending', verified: false };
  d.payments = [{ id: 'y1', workerId: 'w9', amount: 50, status: 'pending', at: Date.now(), receipt: 'r.jpg' }];
  const it = list();
  const p = it.find((x) => x.id === 'pay:y1'); const i = it.find((x) => x.id === 'id:w9');
  assert.ok(p && i);
  assert.equal(p.imageJson, '/api/admin/payments/y1/receipt'); assert.match(p.fix.path, /y1\/confirm$/); assert.match(p.alts[0].path, /y1\/reject$/);
  assert.equal(i.image, '/api/admin/identities/w9/image'); assert.match(i.fix.path, /w9\/approve$/);
});

test('تسجيل التذكير: المشرف لا يسجّل على دعوة غيره', () => {
  assert.ok(tasks.mark({ invite: 'v2', how: 'wa' }, { role: 'area', name: 'غيره' }).error);
  assert.ok(tasks.mark({ invite: 'v2', how: 'wa' }, { role: 'owner' }).ok);
});

test('رضا العميل: الإلغاء لتأخرنا يُسأل آلياً ولا بطاقة؛ إن قال «غير راضٍ» فالفعل «أعد طلبه بأولوية»، ونجمتان تُتابَع', () => {
  const d = store.data(); const now = Date.now();
  d.users.c3 = { id: 'c3', name: 'أبو سعد', phone: '966555000003' };
  d.requests.q3 = { id: 'q3', customerId: 'c3', craft: 'ac', status: 'cancelled', cancelReason: 'too_slow', cancelledAt: now - 30 * 3600e3, createdAt: now - 31 * 3600e3, events: [] };
  d.requests.q4 = { id: 'q4', customerId: 'c3', craft: 'ac', status: 'done', doneAt: now - 864e5, review: { workerRating: 2, shopRating: null, at: now - 30 * 3600e3 }, createdAt: now - 2 * 864e5, events: [] };
  const it = list();
  const sad = it.find((x) => x.id === 'sad:q4');
  assert.ok(!it.some((x) => /^(lost|sad):q3$/.test(x.id)), 'لم يجب بعد: لا بطاقة'); assert.ok(sad); assert.equal(sad.sev, 'critical');
  assert.ok(sad.alts.some((a) => a.go === 'request:q4'), 'ملف الإجراء للتعويض');
  d.requests.q3.satisfaction = { ok: false, at: now };
  const s3 = list().find((x) => x.id === 'sad:q3'); assert.ok(s3); assert.match(s3.fix.path, /q3\/revive$/); assert.ok(s3.alts.some((a) => a.op === 'wa'), 'الواتساب بديل');
  assert.ok(tasks.followed({ request: 'q3', kind: 'unhappy' }, admin).ok);
  assert.ok(!list().some((x) => x.id === 'sad:q3'));
});

test('البديل: محل لم يقبل فنيه يوماً يظهر للمالك', () => {
  const d = store.data(); d.partners = d.partners || {};
  d.partners.p1 = { id: 'p1', name: 'محل النور', phone: '966555000020', status: 'active', token: 'a'.repeat(32), shopId: 's1' };
  d.workers.w5 = { id: 'w5', name: 'سامي', craft: 'ac', phone: '966555000021', claimed: true, verified: false, partnerId: 'p1', partnerSince: Date.now() - 2 * 864e5 };
  const t = list().find((x) => x.id === 'shopig:w5');
  assert.ok(t); assert.match(t.what, /محل النور.*سامي/);
});

test('سكرتير المحل: الفني المنتظر قبوله بزر القبول، وتجنيد فني إن كان بلا فريق', () => {
  const d = store.data(); const it = tasks.forShop(d.partners.p1);
  const w = it.find((x) => x.id === 'sw:w5');
  assert.equal(w.fix.path, `/api/partner/${'a'.repeat(32)}/workers/w5/approve`);
  assert.ok(it.some((x) => x.id === 'srec:p1' && x.fix.go === 'addworker'));
});

test('سكرتير الفني: محله لم يقبله بعد', () => {
  const it = tasks.forWorker(store.data().workers.w5);
  assert.ok(it.some((x) => x.id === 'wshop:w5' && x.fix.op === 'call'));
});

test('المالية والمسوّق أُلغيا: لا مهام لهما', () => {
  assert.equal(tasks.list({ role: 'finance', name: 'x' }, scope).items.length, 0);
  assert.equal(tasks.list({ role: 'marketer', name: 'x' }, scope).items.length, 0);
});

test('السلّم: لا مهمة للمالك قبل المشرف، ولا للمشرف قبل المحل', () => {
  const d = store.data(); const now = Date.now(); const H = 3600e3;
  const dd = require('../lib/districts').nearest({ lat: 21.61, lng: 39.11 });
  d.staff = d.staff || {}; d.staff['supLad0000xyz'] = { name: 'سالم', role: 'area', districts: [dd.id] };
  d.shops = d.shops || {}; d.shops.shL = { id: 'shL', name: 'محل الوفاء', supervisorId: 'supLad0000' };
  d.partners = d.partners || {}; d.partners.ptL = { id: 'ptL', token: 'f'.repeat(32), name: 'محل الوفاء', shopId: 'shL', status: 'active' };
  d.workers.wL = { id: 'wL', name: 'ماجد', phone: '966500000777', craft: 'ac', partnerId: 'ptL', verified: true };
  d.users.cL = { id: 'cL', name: 'أبو نايف', phone: '966555000077', role: 'customer' };
  d.requests.rL = { id: 'rL', customerId: 'cL', craft: 'ac', status: 'done', assignedWorkerId: 'wL', lat: 21.61, lng: 39.11, doneAt: now - 2 * H, review: { workerRating: 1, at: now - 2 * H }, events: [] };
  const sup = { role: 'area', id: 's1', name: 'سالم' };
  const supScope = { inScope: () => true, userInScope: () => true };
  const has = (items) => items.some((x) => x.id === 'sad:rL');
  // ساعتان: عند المحل وحده
  assert.ok(tasks.forShop(d.partners.ptL).some((x) => x.id === 'sad:rL'), 'المحل أول من يتابع');
  assert.match(tasks.forShop(d.partners.ptL).find((x) => x.id === 'sad:rL').why, /تنتقل إلى المشرف/);
  assert.ok(!has(tasks.list(sup, supScope).items), 'المشرف لا يراها قبل مهلة المحل');
  assert.ok(!has(list()), 'المالك لا يراها');
  // 10 ساعات: صعدت للمشرف
  d.requests.rL.review.at = now - 10 * H;
  const s = tasks.list(sup, supScope).items.find((x) => x.id === 'sad:rL');
  assert.ok(s, 'المشرف بعد مهلة المحل'); assert.match(s.why, /المحل \(محل الوفاء\) لم يحلّها/);
  assert.ok(!has(list()), 'المالك ما زال لا يراها');
  // 30 ساعة: صعدت للمالك، ويرى من سبقه
  d.requests.rL.review.at = now - 30 * H;
  const o = list().find((x) => x.id === 'sad:rL');
  assert.ok(o); assert.match(o.why, /المحل .* ثم المشرف \(سالم\)/);
  // المحل يسجّل المتابعة فتختفي من الجميع
  d.requests.rL.followed = { kind: 'unhappy', at: now };
  assert.ok(!has(list()) && !has(tasks.forShop(d.partners.ptL)));
});

test('السلّم: عميل منتظر حديث لا يصل المالك؛ المستوى الغائب يُتخطّى', () => {
  const d = store.data(); const now = Date.now();
  d.users.cW = { id: 'cW', name: 'أم علي', phone: '966555000088', role: 'customer' };
  d.requests.rW = { id: 'rW', customerId: 'cW', craft: 'plumbing', status: 'searching', createdAt: now - 20 * 60000, lat: 30.5, lng: 47.5, events: [] };
  assert.ok(!list().some((x) => x.id === 'req:rW'), 'المحلات تُعرض عليها أولاً');
  d.requests.rW.createdAt = now - 90 * 60000;   // بلا مشرف للحي: يبقى عند المحلات حتى مهلة المالك كاملة
  assert.ok(!list().some((x) => x.id === 'req:rW'), 'غياب المشرف لا يقدّم المالك');
  d.requests.rW.createdAt = now - 4 * 3600e3;
  assert.ok(list().some((x) => x.id === 'req:rW'));
});

test('السلّم: حي بلا محل ولا مشرف لا يقدّم المالك؛ تنتظر مهلته', () => {
  const d = store.data(); const now = Date.now();
  d.users.cN = { id: 'cN', name: 'أبو خالد', phone: '966555000099', role: 'customer' };
  d.requests.rN = { id: 'rN', customerId: 'cN', craft: 'paint', status: 'cancelled', cancelReason: 'too_slow', cancelledAt: now - 2 * 3600e3, createdAt: now - 3 * 3600e3, lat: 30.5, lng: 47.5, events: [] };
  d.requests.rN.satisfaction = { ok: false, at: now };
  assert.ok(!list().some((x) => x.id === 'sad:rN'));
  d.requests.rN.cancelledAt = now - 25 * 3600e3;
  assert.ok(list().some((x) => x.id === 'sad:rN'));
});

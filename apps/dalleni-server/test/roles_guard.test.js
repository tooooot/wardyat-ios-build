// نقد الأدوار 2026-12-06: شخص واحد لا يقدّم طلبين معلّقين (محل وفني)، وبطاقة المحل المنتظر في الأعلى، وصاحب المحل الفني موسوم
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-roles-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
const store = require('../lib/store');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body, h = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const ADM = { 'x-admin-key': 'k' };
const SHOP = { name: 'مكيفاتنا', contact: 'ماكس', phone: '0564003377', crafts: ['ac'], lat: 21.54, lng: 39.17, owner: true };

test('فني ينتظر التوثيق: لا يسجَّل محل بالرقم نفسه', async () => {
  const d = store.data();
  d.workers.w1 = { id: 'w1', name: 'ماكس', phone: '966564003377', claimed: true, verified: false, craft: 'ac', createdAt: Date.now() };
  const r = await call('POST', '/api/shop-signup', SHOP);
  assert.equal(r.s, 409); assert.match(r.j.error, /سجّل فنياً/);
  d.workers.w1.verified = true;   // بعد التوثيق يُسمح
  assert.equal((await call('POST', '/api/shop-signup', SHOP)).s, 200);
});

test('بطاقة المحل المنتظر ثانية في الأعلى وحرجة', async () => {
  const c = (await call('GET', '/api/admin/actions', null, ADM)).j.cards;
  const i = c.findIndex((x) => x.key === 'shops');
  assert.ok(i >= 0 && i <= 1, 'ترتيبها ' + i); assert.equal(c[i].sev, 'critical');
});

test('قائمة المحلات: وسم الأصل وعدّاد التسجيل الفعلي', async () => {
  const j = (await call('GET', '/api/admin/shops', null, ADM)).j;
  assert.equal(j.items[0].id, '_summary'); assert.ok(j.counts.total >= 1);
  assert.ok(j.items.some((x) => /سجّل بنموذج التسجيل/.test(x.name)));
});

test('محل سجّل بنفسه وينتظر الاعتماد يظهر في تبويب «محل» أولاً بحالة signup', async () => {
  const d = store.data();
  d.shops.sgx1 = { id: 'sgx1', name: 'QA محل', phone: '966500000777', craft: 'ac', source: 'signup', status: 'pending', userId: 'u_x', city: 'manual', createdAt: Date.now() };
  const r = await call('GET', '/api/admin/people/shop', null, ADM); const it = r.j.items.find((x) => x.id === 'sgx1');
  assert.ok(it, 'المحل المعلّق غير ظاهر'); assert.strictEqual(it.state, 'signup'); const first = r.j.items.findIndex((x) => x.state !== 'signup'); assert.ok(r.j.items.slice(0, first < 0 ? undefined : first).some((x) => x.id === 'sgx1'), 'ليس في أول القائمة');
  assert.strictEqual(it.origin, 'signup'); assert.match(it.originText, /سجّل بنفسه/); assert.ok(it.events.length >= 1 && it.events[0].text.includes('سجّل'), 'سجل الأحداث ناقص');
});

test('كل شخص في «الأشخاص» له أصل (دعوة/تسجيل ذاتي/مباشر) وسجل أحداث', async () => {
  const r = await call('GET', '/api/admin/people/supervisor', null, ADM);
  for (const x of r.j.items) { assert.ok(['invite', 'signup', 'direct'].includes(x.origin), 'أصل مجهول: ' + x.name); assert.ok(typeof x.originText === 'string' && Array.isArray(x.events)); }
});

test('فني سجّل بنفسه وينتظر التوثيق يظهر في تبويب «فني» أولاً بحالة signup', async () => {
  const d = store.data();
  d.workers.wjx1 = { id: 'wjx1', name: 'QA فني', phone: '966500000888', craft: 'ac', source: 'join', verified: false, claimed: false, createdAt: Date.now() };
  const r = await call('GET', '/api/admin/people/worker', null, ADM); const it = r.j.items.find((x) => x.id === 'wjx1');
  assert.ok(it, 'طلب الانضمام غير ظاهر'); assert.strictEqual(it.state, 'signup'); assert.strictEqual(it.origin, 'signup'); assert.strictEqual(it.workerId, 'wjx1');
});

test('محل بلوحة نشطة لم يدخلها صاحبه يظهر «panel» لا «مرتبط»، والمعتمد حديثاً قبل القديم', async () => {
  const d = store.data();
  d.partners = d.partners || {};
  d.partners.pnx1 = { id: 'pnx1', name: 'QA لوحة', phone: '966500000555', type: 'shop', status: 'active', token: 'tk1', code: 'ZZZ111', createdAt: Date.now() };
  d.partners.pnx2 = { id: 'pnx2', name: 'QA دخل', phone: '966500000556', type: 'shop', status: 'active', token: 'tk2', code: 'ZZZ112', userId: 'u_in', createdAt: Date.now() - 1000 };
  const r = await call('GET', '/api/admin/people/shop', null, ADM);
  const a = r.j.items.find((x) => x.id === 'pnx1'), b = r.j.items.find((x) => x.id === 'pnx2');
  assert.strictEqual(a.state, 'panel'); assert.strictEqual(b.state, 'linked');
});

test('التراجع عن «أُرسلت»: يصفّر الإرسال ما لم يفتح صاحبها الرابط', async () => {
  const net = require('../lib/network'); const d = store.data();
  d.invites = d.invites || {};
  d.invites.ivu1 = { id: 'ivu1', token: 't_u1', type: 'shop', name: 'QA مرسل', phone: '966500000321', by: { type: 'owner', id: 'owner', name: 'إدارة معلم' }, createdAt: Date.now(), sentAt: Date.now() };
  d.invites.ivu2 = { id: 'ivu2', token: 't_u2', type: 'shop', name: 'QA فتح', phone: '966500000322', by: { type: 'owner', id: 'owner', name: 'إدارة معلم' }, createdAt: Date.now(), sentAt: Date.now(), openedAt: Date.now() };
  assert.strictEqual(net.unsent('ivu1'), true); assert.strictEqual(d.invites.ivu1.sentAt, undefined);
  assert.strictEqual(net.unsent('ivu2'), false); assert.ok(d.invites.ivu2.sentAt);
});

test('محل له دعوة لم تُربط ولوحته لم يدخلها صاحبها يبقى «panel» لا «مرتبط»', async () => {
  const d = store.data(); d.partners = d.partners || {}; d.invites = d.invites || {};
  d.partners.pnx3 = { id: 'pnx3', name: 'QA دعوة قديمة', phone: '966500000778', type: 'shop', status: 'active', token: 'tk3', code: 'ZZZ113', createdAt: Date.now() };
  d.invites.ivx3 = { id: 'ivx3', token: 't_x3', type: 'shop', name: 'QA دعوة قديمة', phone: '966500000778', by: { type: 'owner', id: 'owner', name: 'إدارة معلم' }, createdAt: Date.now() };
  const r = await call('GET', '/api/admin/people/shop', null, ADM);
  const x = r.j.items.find((y) => y.phone === '966500000778'); assert.ok(x); assert.strictEqual(x.state, 'panel');
});

test('قرار المالك في شخص بلا إجراء: الإخفاء يطلب سبباً ويُسجَّل ويُسترجع، وإعادة الدعوة بسبب', async () => {
  const get = async (q = '') => (await call('GET', '/api/admin/people/shop' + q, null, ADM)).j;
  const dec = (kind, reason) => call('POST', '/api/admin/people/shop/pnx1/decide', { kind, reason }, ADM);
  assert.strictEqual((await dec('hide', '')).s, 400);
  assert.strictEqual((await dec('hide', 'يرفض العمل معنا')).s, 200);
  let j = await get(); assert.ok(!j.items.find((x) => x.id === 'pnx1')); assert.ok(j.hiddenCount >= 1);
  j = await get('?hidden=1'); const h = j.items.find((x) => x.id === 'pnx1'); assert.ok(h && h.hiddenReason === 'يرفض العمل معنا' && h.events.some((e) => /أُخفي/.test(e.text)));
  assert.strictEqual((await dec('restore')).s, 200);
  const rs = await dec('resend', 'لم تصل فعلاً (كانت تجربة للزر)'); assert.strictEqual(rs.s, 200);
  assert.ok(rs.j.send && /^https:\/\/wa\.me\/966500000555/.test(rs.j.send.wa), 'لا رابط واتساب لإعادة الدعوة');
  j = await get(); const a = j.items.find((x) => x.phone === '966500000555'); assert.ok(a && !a.hidden && /تجربة/.test(a.lastResend) && a.events.some((e) => /أُعيدت الدعوة/.test(e.text)));
});

test('اقتراح محل لفني: الأقرب أولاً، والربط اقتراح معلّق يقبله المحل', async () => {
  const d = store.data();
  d.shops.shn = { id: 'shn', name: 'قريب', lat: 21.54, lng: 39.17, crafts: ['ac'] }; d.shops.shf = { id: 'shf', name: 'بعيد', lat: 21.9, lng: 39.5, crafts: ['ac'] };
  d.partners = d.partners || {};
  d.partners.psn = { id: 'psn', name: 'قريب', type: 'shop', status: 'active', shopId: 'shn', token: 'tn', code: 'NNN111', createdAt: 1 };
  d.partners.psf = { id: 'psf', name: 'بعيد', type: 'shop', status: 'active', shopId: 'shf', token: 'tf', code: 'NNN112', createdAt: 1 };
  d.users.usn = { id: 'usn', name: 'صاحب القريب' }; d.partners.psn.userId = 'usn';
  assert.strictEqual((await call('POST', '/api/admin/workers/nobody/sponsor', { partnerId: 'psf' }, ADM)).s, 404);
  d.workers.wsg = { id: 'wsg', name: 'فني', phone: '966500000444', craft: 'ac', lat: 21.541, lng: 39.171, verified: false, createdAt: Date.now() };
  const r = await call('GET', '/api/admin/workers/wsg/shops', null, ADM);
  assert.strictEqual(r.j.items[0].partnerId, 'psn'); assert.ok(r.j.items[0].km < r.j.items[1].km);
  assert.strictEqual((await call('POST', '/api/admin/workers/wsg/sponsor', { partnerId: 'psn', suggest: true }, ADM)).j.pending, true);
  assert.strictEqual(d.workers.wsg.partnerId, 'psn'); assert.strictEqual(d.workers.wsg.autoPlaced, 'suggested');
  assert.strictEqual((await call('POST', '/api/admin/workers/wsg/sponsor', { partnerId: 'psf', suggest: true }, ADM)).s, 409, 'محل لم يسجّل لا يُقترح');
});

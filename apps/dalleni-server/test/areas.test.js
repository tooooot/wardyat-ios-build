// «المناطق»: المرشحون الأكبر أولاً، ودعوة المشرف تربطه بحيّه، وتجديد رابط لم يكتمل
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-areas-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', ADMIN_EMAILS: 'boss@example.com', BASE_URL: 'http://t', EXPANSION: '0' });
const { server } = require('../server');
const store = require('../lib/store'); const network = require('../lib/network'); const districts = require('../lib/districts');
let base; let dd;
test.before(() => new Promise((r) => server.listen(0, () => {
  base = `http://127.0.0.1:${server.address().port}`;
  dd = districts.list()[0];
  const add = (id, name, extra) => { store.data().shops[id] = { id, name, craft: 'ac', lat: dd.lat, lng: dd.lng, status: 'unreached', ...extra }; };
  add('s_small', 'محل صغير للتكييف', { phone: '966555000001', rating: 4.9, ratingCount: 5 });
  add('s_big', 'مؤسسة التبريد', { phone: '966555000002', rating: 4.4, ratingCount: 200 });
  add('s_nophone', 'محل بلا جوال', { ratingCount: 900 });
  add('s_stub', 'محل مرشح (مؤرشف)', { stub: true, phone: '966555000003' });
  r();
})));
test.after(() => server.close());
const call = async (m, p, body, key = 'k') => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-admin-key': key }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { s: r.status, j: await r.json() }; };

test('المدير: الأحياء بلا مشرف وأفضلها، والمرشحون: من له جوال ثم الأكبر، بلا المؤرشف', async () => {
  const o = (await call('GET', '/api/admin/areas')).j;
  assert.equal(o.covered, 0); assert.ok(o.total > 5); assert.equal(o.best.id, dd.id); assert.equal(o.best.reachable, 2);
  const c = (await call('GET', `/api/admin/areas/${dd.id}`)).j;
  assert.equal(c.type, 'supervisor'); assert.deepEqual(c.items.map((x) => x.shopId), ['s_big', 's_small', 's_nophone']);
  assert.equal((await call('GET', '/api/admin/areas/nope')).s, 404);
});

test('دعوة المرشح مشرفاً: رسالة باسم الحي، وبعد ربطه يصير الحي مغطى', async () => {
  assert.equal((await call('POST', `/api/admin/areas/${dd.id}/invite`, { shopId: 's_nophone' })).s, 400);
  const r = await call('POST', `/api/admin/areas/${dd.id}/invite`, { shopId: 's_big' }); assert.equal(r.s, 200);
  assert.ok(decodeURIComponent(r.j.invite.wa).includes(`محلكم من محلات ${dd.name}`));
  assert.equal((await call('GET', '/api/admin/areas')).j.items.find((x) => x.id === dd.id).invited, 1);
  const user = (store.data().users.u1 = { id: 'u1', email: 'big@example.com', emailVerified: true, role: 'customer', createdAt: 1 });
  const b = network.bind(r.j.invite.link.split('/l/')[1], user, { email: 'big@example.com', email_verified: true }, { identityFor: () => null, ua: 't' });
  assert.equal(b.ok, true);
  const o = (await call('GET', '/api/admin/areas')).j;
  assert.equal(o.covered, 1); assert.equal(o.items.find((x) => x.id === dd.id).supervisor, 'مؤسسة التبريد'); assert.notEqual((o.best || {}).id, dd.id);
});

test('المشرف يرى أحياءه وحدها ويدعو محلاتها', async () => {
  const other = districts.list()[5];
  const mk = await call('POST', '/api/admin/staff', { name: 'ريم', role: 'area', districts: [dd.id] }); const key = mk.j.key;
  const o = (await call('GET', '/api/admin/areas', null, key)).j; assert.deepEqual(o.items.map((x) => x.id), [dd.id]);
  assert.equal((await call('GET', `/api/admin/areas/${other.id}`, null, key)).s, 404);
  const c = (await call('GET', `/api/admin/areas/${dd.id}`, null, key)).j; assert.equal(c.type, 'shop');
  const r = await call('POST', `/api/admin/areas/${dd.id}/invite`, { shopId: 's_small' }, key); assert.equal(r.s, 200); assert.equal(r.j.invite.type, 'shop');
});

test('رابط جديد: للمدير وحده، يبطل القديم، ولا يمس من ارتبط', async () => {
  const r = await call('POST', '/api/admin/invites', { type: 'supervisor', items: [{ name: 'سعد', phone: '0555100009' }] });
  const inv = r.j.added[0]; const old = inv.link.split('/l/')[1];
  const mk = await call('POST', '/api/admin/staff', { name: 'نوف', role: 'area', districts: [dd.id] });
  assert.equal((await call('POST', `/api/admin/invites/${inv.id}/renew`, {}, mk.j.key)).s, 403);
  const n = await call('POST', `/api/admin/invites/${inv.id}/renew`, {}); assert.equal(n.s, 200);
  assert.notEqual(n.j.invite.link.split('/l/')[1], old); assert.equal(network.byToken(old), null);
  const done = Object.values(network.invites()).find((x) => x.doneAt);
  assert.equal((await call('POST', `/api/admin/invites/${done.id}/renew`, {})).s, 400);
});

test('أضف مشرف منطقة: الحي يرافق الدعوة، والمجهول يُرفض', async () => {
  assert.equal((await call('POST', '/api/admin/invites', { type: 'supervisor', items: [{ name: 'خالد', phone: '0555333111' }], district: 'nope' })).s, 400);
  const r = await call('POST', '/api/admin/invites', { type: 'supervisor', items: [{ name: 'خالد', phone: '0555333111' }], district: dd.id });
  assert.equal(r.s, 200);
  const inv = Object.values(network.invites()).find((x) => x.phone === '966555333111');
  assert.equal(inv.district, dd.id); assert.equal(inv.districtName, dd.name);
});

test('قائمة المشرف: عشرة لكل مهنة، ومن لم يردّ خلال 48 ساعة يحلّ محلّه البديل', async () => {
  const D = store.data(); const other = districts.list()[9];
  for (let i = 0; i < 14; i++) D.shops['pl' + i] = { id: 'pl' + i, name: 'سباكة ' + i, craft: 'plumbing', lat: other.lat, lng: other.lng, status: 'unreached', phone: '96655600' + String(1000 + i), ratingCount: 100 - i };
  const g1 = (await call('GET', `/api/admin/areas/${other.id}`)).j.groups.find((x) => x.craft === 'plumbing');
  assert.equal(g1.items.length, 10); assert.equal(g1.reserve, 4); assert.equal(g1.items[0].shopId, 'pl0');
  const r = await call('POST', `/api/admin/areas/${other.id}/invite`, { shopId: 'pl0' }); assert.equal(r.s, 200);
  Object.values(network.invites()).find((x) => x.id === r.j.invite.id).sentAt = Date.now() - 49 * 3600 * 1000;
  const g2 = (await call('GET', `/api/admin/areas/${other.id}`)).j.groups.find((x) => x.craft === 'plumbing');
  assert.equal(g2.lost, 1); assert.equal(g2.reserve, 3);
  assert.ok(!g2.items.slice(0, 10).some((x) => x.shopId === 'pl0' && !x.lost)); assert.ok(g2.items.some((x) => x.shopId === 'pl10'));
  assert.equal(g2.items.filter((x) => !x.lost).length, 10);
});

test('السكرتير يقود افتتاح الحي: المالك يعيّن مشرفاً ثم يتابع، والمشرف يرى المحل التالي لكل مهنة، ولا اتصال في أي مهمة', async () => {
  const lv = districts.list()[9]; process.env.LAUNCH_DISTRICTS = lv.id;
  const ot = (await call('GET', '/api/admin/tasks')).j; const l = (ot.items || []).find((x) => x.id === `launch:${lv.id}`);
  assert.ok(l, 'مهمة ابدأ الحي'); assert.equal(l.fix.go, `area:${lv.id}`);
  const mk = await call('POST', '/api/admin/staff', { name: 'مشرف المنتزهات', role: 'area', districts: [lv.id] }); assert.equal(mk.s, 200);
  const o2 = (await call('GET', '/api/admin/tasks')).j.items; assert.ok(o2.find((x) => x.id === `launchplan:${lv.id}`)); assert.ok(!o2.find((x) => x.id === `launch:${lv.id}`));
  const st = (await call('GET', '/api/admin/tasks', null, mk.j.key)).j.items; const nx = st.find((x) => x.id === `launchnext:${lv.id}:plumbing`);
  assert.ok(nx, 'المحل التالي للسباكة'); assert.equal(nx.fix.op, 'post'); assert.equal(nx.fix.thenWa, true);
  for (const it of [...o2, ...st]) for (const f of [it.fix, ...(it.alts || [])]) assert.notEqual(f && f.op, 'call');
});

test('بعد إرسال دعوة المشرف يظهر في سكرتيره فوراً زر الفيديو التعريفي', async () => {
  const d9 = districts.list()[12];
  store.data().shops.vid1 = { id: 'vid1', name: 'محل الفيديو', craft: 'paint', lat: d9.lat, lng: d9.lng, status: 'unreached', phone: '966555009001', ratingCount: 9 };
  const mk = await call('POST', '/api/admin/staff', { name: 'مشرف الفيديو', role: 'area', districts: [d9.id] }); const key = mk.j.key;
  const r = await call('POST', `/api/admin/areas/${d9.id}/invite`, { shopId: 'vid1' }, key); assert.equal(r.s, 200);
  assert.ok(!(await call('GET', '/api/admin/tasks', null, key)).j.items.some((x) => x.id.startsWith('nm:')), 'قبل الإرسال لا فيديو');
  assert.equal((await call('POST', `/api/admin/invites/${r.j.invite.id}/sent`, {}, key)).s, 200);
  const t = (await call('GET', '/api/admin/tasks', null, key)).j.items.find((x) => x.id.startsWith('nm:'));
  assert.ok(t, 'مهمة الفيديو'); assert.equal(t.fix.op, 'wa'); assert.match(t.what, /الفيديو التعريفي/);
});

test('زر «احذفه» العام على مشرف يحذفه فعلاً (لا رسالة «احذف الصلاحيات»)', async () => {
  const mk = await call('POST', '/api/admin/staff', { name: 'زياد للحذف', role: 'area', districts: [districts.list()[14].id] }); assert.equal(mk.s, 200);
  const sid = Object.keys(store.data().staff).find((h) => store.data().staff[h].name === 'زياد للحذف').slice(0, 10);
  const r = await call('POST', `/api/admin/control/supervisor/${sid}`, { action: 'delete', reason: 'سجل تجريبي' });
  assert.equal(r.s, 200); assert.equal(r.j.gone, true);
  assert.ok(!Object.values(store.data().staff).some((x) => x.name === 'زياد للحذف'));
});

test('محل راسله المالك بيده: لا يظهر للمشرف ضمن الدعوة ولا يستطيع مراسلته', async () => {
  const d3 = districts.list()[16]; const D = store.data();
  for (let i = 0; i < 3; i++) D.shops['ow' + i] = { id: 'ow' + i, name: 'محل مالك ' + i, craft: 'electric', lat: d3.lat, lng: d3.lng, status: 'unreached', phone: '96655700' + (1000 + i), ratingCount: 50 - i, ...(i === 0 ? { ownerContactedAt: 1 } : {}) };
  const mk = await call('POST', '/api/admin/staff', { name: 'ناصر الاختبار', role: 'area', districts: [d3.id] }); const key = mk.j.key;
  const g = (await call('GET', `/api/admin/areas/${d3.id}`, null, key)).j.groups.find((x) => x.craft === 'electric');
  const live = g.items.filter((x) => !x.byOwner).map((x) => x.shopId); assert.ok(!live.includes('ow0')); assert.ok(live.includes('ow1'));
  assert.equal(g.items.find((x) => x.shopId === 'ow0').byOwner, true);
  assert.equal((await call('POST', `/api/admin/areas/${d3.id}/invite`, { shopId: 'ow0' }, key)).s, 400);
});

test('محل دعاه مشرف آخر لا يظهر لغيره ولا يُراسَل مرتين', async () => {
  const d4 = districts.list()[18]; const D = store.data();
  for (let i = 0; i < 3; i++) D.shops['ot' + i] = { id: 'ot' + i, name: 'محل مشترك ' + i, craft: 'plumbing', lat: d4.lat, lng: d4.lng, status: 'unreached', phone: '96655800' + (1000 + i), ratingCount: 30 - i };
  const a = (await call('POST', '/api/admin/staff', { name: 'مشرف أ', role: 'area', districts: [d4.id] })).j.key;
  const b = (await call('POST', '/api/admin/staff', { name: 'مشرف ب', role: 'area', districts: [d4.id] })).j.key;
  assert.equal((await call('POST', `/api/admin/areas/${d4.id}/invite`, { shopId: 'ot0' }, a)).s, 200);
  const gb = (await call('GET', `/api/admin/areas/${d4.id}`, null, b)).j.groups.find((x) => x.craft === 'plumbing');
  const it = gb.items.find((x) => x.shopId === 'ot0'); assert.ok(it.byOther, 'يظهر مغلقاً'); assert.equal(it.invite, null);
  assert.ok(!gb.items.filter((x) => !x.byOther && !x.byOwner).some((x) => x.shopId === 'ot0'));
  assert.equal((await call('POST', `/api/admin/areas/${d4.id}/invite`, { shopId: 'ot0' }, b)).s, 400);
  const ga = (await call('GET', `/api/admin/areas/${d4.id}`, null, a)).j.groups.find((x) => x.craft === 'plumbing');
  assert.ok(ga.items.find((x) => x.shopId === 'ot0').invite, 'صاحبه يراه');
});

// دور «مسوّق» المنفصل: يرى كل المرشحين والأهداف الآلية، ومشرف المنطقة يرى مرشحيه فقط، والمالك يعمل بدل المسوّق عند تأخره
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path');
process.env.DB_FILE = path.join(os.tmpdir(), `dalleni-test-mkr-${Date.now()}.json`);
process.env.DEV_OTP = '1'; process.env.ADMIN_KEY = 'k'; process.env.BASE_URL = 'http://t'; process.env.EXPANSION = '0';
const { server } = require('../server');
const j = require('../lib/journeys');
const actions = require('../lib/actions');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.close(); });
const call = async (m, p, body, key = 'k') => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-admin-key': key }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const staff = async (name, role, extra = {}) => { const r = await call('POST', '/api/admin/staff', { name, role, ...extra }); assert.equal(r.s, 200); return r.j.key; };

test('المسوّق دور منفصل: يرى كل المرشحين، ولا يعتمد، ولا يرى الطلبات والمال', async () => {
  const did = (await call('GET', '/api/admin/districts')).j.districts[0].id;
  const mk = await staff('منى المسوّقة', 'marketer'); const ar = await staff('مشرف أ', 'area', { districts: [did] });
  assert.equal((await call('GET', '/api/admin/me', null, mk)).j.roleName, 'مسوّق');
  assert.equal((await call('GET', '/api/admin/me', null, mk)).j.role, 'marketer');
  // مشرف المنطقة يضيف فنياً من جهاته؛ المسوّق يضيف محلاً؛ كلاهما يظهر للمسوّق، والمشرف يرى مرشحه فقط
  assert.equal((await call('POST', '/api/admin/journeys', { name: 'فني المشرف', phone: '0500000701', role: 'tech' }, ar)).s, 200);
  assert.equal((await call('POST', '/api/admin/journeys', { name: 'محل المسوّق', phone: '0500000702', role: 'area' }, mk)).s, 200);
  assert.deepEqual((await call('GET', '/api/admin/journeys', null, mk)).j.items.map((c) => c.name).sort(), ['فني المشرف', 'محل المسوّق']);
  assert.deepEqual((await call('GET', '/api/admin/journeys', null, ar)).j.items.map((c) => c.name), ['فني المشرف']);
  const id = (await call('GET', '/api/admin/journeys', null, mk)).j.items.find((c) => c.name === 'فني المشرف').id;
  assert.equal((await call('POST', `/api/admin/journeys/${id}/next`, {}, mk)).s, 200);          // يتابع مرشح غيره
  assert.equal((await call('POST', `/api/admin/journeys/${id}/approve`, {}, mk)).s, 403);        // الاعتماد للمالك
  for (const p of ['/api/admin/requests', '/api/admin/workers', '/api/admin/customers', '/api/admin/finance', '/api/admin/dispatch-queue']) assert.equal((await call('GET', p, null, mk)).s, 403, p);
  for (const p of ['/api/admin/field', '/api/admin/coverage', '/api/admin/marketing', '/api/admin/stage']) assert.equal((await call('GET', p, null, mk)).s, 200, p);
});

test('المالك يرى المرشحين المتأخرين ليتصرف بدل المسوّق، والمسوّق يتلقى بطاقة التقدّم لكل المرشحين', async () => {
  const sc = { inScope: () => true, userInScope: () => true };
  const c = j.add({ name: 'متأخر', phone: '0500000703', role: 'tech' }, (x) => '966' + String(x).replace(/^0/, ''), { role: 'marketer', name: 'منى المسوّقة' }).contact;
  c.createdAt = Date.now() - 3 * 86400e3;
  const o = actions.compute({ role: 'owner', name: '' }, sc).cards.find((x) => x.key === 'stale'); assert.ok(o && o.tops.includes('متأخر'));
  const other = j.add({ name: 'مرشح مشرف', phone: '0500000704', role: 'tech' }, (x) => '966' + String(x).replace(/^0/, ''), { role: 'area', name: 'مشرف أ' }).contact;
  j.bind(other.token, { id: 'u-x' });
  const m = actions.compute({ role: 'marketer', name: 'منى المسوّقة' }, sc).cards.find((x) => x.key === 'progress');
  assert.ok(m && m.tops.some((t) => t.includes('مرشح مشرف')), 'المسوّق يرى تقدّم مرشح لم يضفه');
  const a = actions.compute({ role: 'area', name: 'غيره' }, sc).cards.find((x) => x.key === 'progress'); assert.equal(a, undefined);
});

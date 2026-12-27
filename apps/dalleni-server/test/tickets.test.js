process.env.EXPANSION = '0';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-tk-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), DEV_OTP: '1', ADMIN_KEY: 'k', BASE_URL: 'http://t' });
const { server } = require('../server'); const store = require('../lib/store'); const partners = require('../lib/partners'); const control = require('../lib/control'); const tickets = require('../lib/tickets');
const engine = require('../lib/engine');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const call = async (m, p, body, tok, key) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...(key ? { 'x-admin-key': key } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const login = async (phone, role = 'customer') => { const o = await call('POST', '/api/auth/otp', { phone }); return (await call('POST', '/api/auth/verify', { phone, code: o.j.devCode, role })).j.token; };
const J = { lat: 21.54, lng: 39.17 };
const d = store.data();

async function worker(phone, name, sp) {
  const wt = await login(phone, 'worker');
  await call('POST', '/api/worker/profile', { name, craft: 'plumbing', sponsorName: sp.name, sponsorPhone: '0' + sp.phone.slice(3), ...J }, wt);
  const w = Object.values(d.workers).find((x) => x.phone === '966' + phone.slice(1)); w.verified = true; w.partnerId = sp.id; store.save();
  await call('POST', '/api/worker/online', { online: true, ...J }, wt); return { wt, w };
}
async function doneJob(w1, cphone) {
  for (const c of d.commissions || []) if (c.workerId === w1.w.id && c.status === 'due') c.status = 'paid';   // عمولة اختبار سابق متأخرة توقف استقبال الفني (قرار الإيقاف بالعمر)
  const ct = await login(cphone);
  const rq = (await call('POST', '/api/requests', { craft: 'plumbing', ...J, phone: cphone, services: ['pl_check'] }, ct)).j;
  await call('POST', `/api/worker/requests/${rq.id}/offer`, { etaMin: 10, price: 60 }, w1.wt);
  await call('POST', `/api/requests/${rq.id}/accept`, { offerId: (await call('GET', `/api/requests/${rq.id}`, null, ct)).j.offers[0].id }, ct);
  for (const s of ['enroute', 'arrived', 'inspecting']) await call('POST', `/api/worker/requests/${rq.id}/status`, { status: s, ...J }, w1.wt);
  await require('./job_helper').finishJob(call, rq.id, w1.wt);
  return { ct, rq };
}

let sp, w1, w2, ct, rq, tkId;
test('بلاغ العميل على عمل مدفوع: يصل المشرف أولاً، ويجمّد حصته، والعميل لا يرى ذكر المشرف', async () => {
  sp = partners.create({ name: 'محل البلاغات', phone: '966500888001', type: 'shop', area: 'جدة' });
  w1 = await worker('0501980001', 'فني أول', sp); w2 = await worker('0501980002', 'فني ثانٍ', sp);
  await call('POST', '/api/worker/online', { online: false }, w2.wt); await call('POST', '/api/worker/online', { online: true, ...J }, w2.wt);
  ({ ct, rq } = await doneJob(w1, '0501980010'));
  assert.equal(partners.totals(sp).accrued, 5);
  const c = await call('POST', `/api/requests/${rq.id}/complain`, { category: 'quality', text: 'التسريب رجع' }, ct); assert.equal(c.s, 200);
  tkId = c.j.ticketId; const t = d.tickets[tkId];
  assert.equal(t.status, 'open_supervisor'); assert.equal(t.kind, 'warranty'); assert.ok(t.dueAt - Date.now() > 3.9 * 3600e3);
  assert.equal(partners.totals(sp).held > 0 || partners.totals(sp).accrued === 0, true);
  const v = (await call('GET', `/api/requests/${rq.id}`, null, ct)).j;
  assert.equal(v.ticket.status, 'open_supervisor'); assert.ok(!/مشرف|محل/.test(v.ticket.label + JSON.stringify(v.events)));
  assert.equal((await call('POST', `/api/requests/${rq.id}/complain`, { text: 'ثانية' }, ct)).s, 400);                // بلاغ واحد مفتوح
});

test('المشرف: يرى البلاغ وفريقه، لا يُرسل غير فريقه ولا صاحب العمل، والبديل يُنشئ عمل ضمان مجانياً ويتحمل كلفته', async () => {
  const lst = (await call('GET', `/api/partner/${sp.token}/tickets`)).j;
  assert.equal(lst.items.length, 1); assert.equal(lst.items[0].canResolve, true); assert.deepEqual(lst.team.map((x) => x.name).sort(), ['فني أول', 'فني ثانٍ']);
  const other = partners.create({ name: 'محل آخر', phone: '966500888002', type: 'shop', area: 'جدة' });
  assert.equal((await call('POST', `/api/partner/${other.token}/tickets/${tkId}/resolve`, { action: 'redo_same' })).s, 400);   // ليس بلاغه
  assert.equal((await call('POST', `/api/partner/${sp.token}/tickets/${tkId}/resolve`, { action: 'replacement', workerId: w1.w.id })).s, 400); // صاحب العمل نفسه
  const ok = await call('POST', `/api/partner/${sp.token}/tickets/${tkId}/resolve`, { action: 'replacement', workerId: w2.w.id, note: 'نرسل فنياً آخر' });
  assert.equal(ok.s, 200); const job = d.requests[ok.j.jobId];
  assert.equal(job.warrantyJob, true); assert.equal(job.status, 'assigned'); assert.equal(job.assignedWorkerId, w2.w.id); assert.equal(job.price, 0); assert.equal(job.warrantyOf, rq.id);
  assert.equal(partners.totals(sp).accrued, 0);                                                                       // سقطت حصة المشرف عن الطلب الأصلي
  assert.equal(d.tickets[tkId].status, 'resolved'); assert.equal(control.fund().claims.find((c) => c.requestId === rq.id).status, 'rejected');
  // فني البديل ينجز بلا فاتورة ولا عمولة
  const before = (d.commissions || []).length;
  for (const s of ['enroute', 'arrived', 'inspecting']) assert.equal((await call('POST', `/api/worker/requests/${job.id}/status`, { status: s, ...J }, w2.wt)).s, 200);
  const bill = await call('POST', `/api/worker/requests/${job.id}/bill`, { bill: [{ id: require('../lib/catalog').plumbing[0].id, qty: 3 }] }, w2.wt);
  assert.equal(bill.s, 200); assert.equal(d.requests[job.id].status, 'done'); assert.equal(d.requests[job.id].price, 0); assert.equal((d.commissions || []).length, before);
});

test('العميل لم يرضَ: يصعّد خلال المهلة، والإدارة تثبت البلاغ وتعوّض بالتقسيم لا من الصندوق، ولا تعد بأكثر من السقف', async () => {
  const v = (await call('GET', `/api/requests/${rq.id}`, null, ct)).j; assert.equal(v.ticket.canEscalate, true);
  const e = await call('POST', `/api/requests/${rq.id}/ticket`, { text: 'ما انحلت' }, ct); assert.equal(e.s, 200); assert.equal(d.tickets[tkId].status, 'open_admin');
  control.fund().in = 100;
  const lst = (await call('GET', '/api/admin/tickets', null, null, 'k')).j; assert.equal(lst.items.length, 1); assert.equal(lst.items[0].reopenText, 'ما انحلت'); assert.equal(lst.cap, 200);
  const bad = await call('POST', `/api/admin/tickets/${tkId}/resolve`, { outcome: 'nope' }, null, 'k'); assert.equal(bad.s, 400);
  const before = partners.strikes(sp);
  const over = await call('POST', `/api/admin/tickets/${tkId}/resolve`, { outcome: 'upheld', amount: 999, note: 'تعويض' }, null, 'k');
  assert.equal(over.s, 400); assert.match(over.j.error, /سقف/);   // لا قصّ صامت
  const cap = Math.min(200, d.requests[rq.id].price); const fundOut = control.fund().out;
  const r = await call('POST', `/api/admin/tickets/${tkId}/resolve`, { outcome: 'upheld', amount: cap, note: 'تعويض' }, null, 'k'); assert.equal(r.s, 200);
  assert.equal(r.j.paid, cap); assert.equal(d.tickets[tkId].status, 'upheld');
  assert.equal(control.fund().out, fundOut);   // الصندوق لم يُمس
  assert.equal(d.tickets[tkId].compensation.split.worker, Math.round(cap * 0.5));
  assert.equal(partners.strikes(sp), before + 1);
  assert.equal((await call('POST', `/api/admin/tickets/${tkId}/resolve`, { outcome: 'rejected' }, null, 'k')).s, 400);   // محسوم
  const v2 = (await call('GET', `/api/requests/${rq.id}`, null, ct)).j; assert.match(v2.ticket.label, /تعويض/);
});

test('مهلة المشرف: البلاغ المتأخر يصعَّد تلقائياً، وبلاغ الفني يذهب للإدارة مباشرة ويراه المشرف', async () => {
  const { ct: ct2, rq: rq2 } = await doneJob(w1, '0501980011');
  const c = await call('POST', `/api/requests/${rq2.id}/complain`, { category: 'no_show', text: 'تأخر' }, ct2); const id = c.j.ticketId;
  d.tickets[id].dueAt = Date.now() - 1000; await engine.sweep();
  assert.equal(d.tickets[id].status, 'open_admin'); assert.equal(d.tickets[id].escalatedBy, 'system');
  // لا تُسقط الإدارة بلا قرار: القرار «رفض» يفك التجميد
  assert.equal((await call('POST', `/api/admin/tickets/${id}/resolve`, { outcome: 'rejected', note: 'غير ثابت' }, null, 'k')).s, 200);
  assert.equal(control.fund().claims.find((x) => x.requestId === rq2.id).status, 'rejected');
  // بلاغ من الفني
  const wr = await call('POST', `/api/worker/requests/${rq2.id}/report`, { category: 'unpaid', text: 'لم يدفع' }, w1.wt); assert.equal(wr.s, 200);
  assert.ok(['open_supervisor', 'open_admin'].includes(d.tickets[wr.j.ticketId].status), 'المحل يتحقق أولاً إن كان له حساب');
  const lst = (await call('GET', `/api/partner/${sp.token}/tickets`)).j; const mine = lst.items.find((x) => x.id === wr.j.ticketId); assert.ok(mine); assert.equal(mine.canResolve, false);
  assert.equal((await call('POST', `/api/worker/requests/${rq2.id}/report`, { category: 'x' }, w2.wt)).s, 403);       // غير فني الطلب
  assert.equal((await call('POST', `/api/partner/${sp.token}/tickets/${wr.j.ticketId}/resolve`, { action: 'redo_same' })).s, 400);
});

test('الضمان ينتهي: لا بلاغ بعد المدة', async () => {
  const { ct: ct3, rq: rq3 } = await doneJob(w1, '0501980012'); d.requests[rq3.id].warrantyUntil = Date.now() - 1000;
  assert.equal((await call('POST', `/api/requests/${rq3.id}/complain`, { text: 'x' }, ct3)).s, 400);
  assert.equal((await call('POST', `/api/requests/${rq3.id}/ticket`, {}, ct3)).s, 404);
});

test('التعويض المالي من حصة المشرف: يُخصم من دفتره، يظهر للإدارة مستحقاً للعميل، ثم يُصرف', async () => {
  const j = await doneJob(w1, '0501980030');
  const c = await call('POST', `/api/requests/${j.rq.id}/complain`, { category: 'quality', text: 'عطل متكرر' }, j.ct); const id = c.j.ticketId;
  const before = partners.totals(sp).accrued;
  const r = (b) => call('POST', `/api/partner/${sp.token}/tickets/${id}/resolve`, b);
  assert.equal((await r({ action: 'compensate', amount: 0 })).s, 400);
  assert.equal((await r({ action: 'compensate', amount: 999 })).s, 400);                    // فوق سعر العمل
  const ok = await r({ action: 'compensate', amount: 20 }); assert.equal(ok.s, 200);
  assert.equal(d.tickets[id].status, 'resolved'); assert.equal(d.tickets[id].compensation.status, 'owed'); assert.equal(d.tickets[id].resolution.amount, 20);
  assert.equal(partners.totals(sp).accrued, before + 5, 'لا خصم عند القرار: يُخصم عند تأكيد المالك');   // تحرّرت حصة العمل المجمّدة (5)
  const sp0 = d.tickets[id].compensation.split; assert.equal(sp0.amount, 20); assert.equal(sp0.worker, 10); assert.equal(sp0.worker + sp0.shop + sp0.supervisor + sp0.platform, 20);
  const owed = (await call('GET', '/api/admin/compensations', null, null, 'k')).j.items.filter((x) => x.ticketId === id);
  assert.equal(owed.length, 1); assert.equal(owed[0].amount, 20); assert.equal(owed[0].partner, 'محل البلاغات');
  const dueBefore = (d.commissions || []).filter((x) => x.kind === 'compensation' && x.ticketId === id).length; assert.equal(dueBefore, 0);
  const pd = await call('POST', `/api/admin/compensations/${id}/paid`, {}, null, 'k'); assert.equal(pd.s, 200); assert.equal(pd.j.split.worker, 10);
  const wc = d.commissions.filter((x) => x.kind === 'compensation' && x.ticketId === id); assert.equal(wc.length, 1); assert.equal(wc[0].amount, 10); assert.equal(wc[0].status, 'due');
  assert.equal(partners.totals(sp).accrued, before + 5 - sp0.shop, 'حصة المحل خُصمت عند الصرف');
  assert.equal((await call('GET', '/api/admin/compensations', null, null, 'k')).j.items.filter((x) => x.ticketId === id).length, 0);
  assert.equal((await call('POST', `/api/admin/compensations/${id}/paid`, {}, null, 'k')).s, 404);   // لا صرف مرتين
});

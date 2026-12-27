// ملف المشكلة بسيناريو المالك: أربعة فنيين على طلب واحد، وما يراه كل دور
process.env.EXPANSION = '0';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-case-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', ADMIN_EMAILS: 'boss@x.com' });
const { server } = require('../server'); const store = require('../lib/store'); const casefile = require('../lib/casefile'); const tickets = require('../lib/tickets');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const call = async (tok, m, p, body) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); const type = r.headers.get('content-type') || ''; return { s: r.status, type, j: type.includes('json') ? await r.json() : null }; };

const img = 'data:image/jpeg;base64,' + Buffer.from('\xff\xd8\xff jpeg photo').toString('base64');
const voice = 'data:audio/mp4;base64,' + Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypM4A '), Buffer.alloc(200)]).toString('base64');
const now = Date.now();
const job = (id, worker, extra) => ({ id, customerId: 'cust', craft: 'ac', lat: 21.5, lng: 39.2, desc: 'المكيف يطلع هواء حار', photos: [], services: [], status: 'done', createdAt: now - 4e5, assignedAt: now - 3e5, doneAt: now - 1000, assignedWorkerId: worker, offers: [], referrals: [], events: [], price: 0, ...extra });

test('أربعة فنيين: ملف واحد، وكل دور يرى ما يخصه', async () => {
  const d = store.data();
  d.users = { cust: { id: 'cust', name: 'نورة', phone: '966500000000' }, boss: { id: 'boss', email: 'boss@x.com', emailVerified: true }, own: { id: 'own', name: 'صاحب' }, sup: { id: 'sup', name: 'مشرف' }, u1: { id: 'u1' }, u4: { id: 'u4' }, other: { id: 'other' } };
  d.sessions = { c: 'cust', m: 'boss', s: 'own', a: 'sup', t1: 'u1', t4: 'u4', x: 'other' };
  d.partners = { p1: { id: 'p1', userId: 'own', status: 'active', name: 'محل البرودة', phone: '966511111111', token: 'a'.repeat(32), supervisorUserId: 'sup' } };
  const w = (id, userId, name) => ({ id, userId, name, partnerId: 'p1', craft: 'ac', verified: true, claimed: true, lat: 21.5, lng: 39.2 });
  d.workers = { w1: w('w1', 'u1', 'سعيد'), w2: w('w2', null, 'فهد'), w3: w('w3', null, 'ماجد'), w4: w('w4', 'u4', 'خالد') };
  d.requests = {
    r1: job('r1', 'w1', { price: 400, paidAt: now - 2e5, paymentMethod: 'cash', warrantyUntil: now + 1e8 }),
    r2: job('r2', 'w2', { warrantyOf: 'r1', createdAt: now - 3e5 }),
    r3: job('r3', 'w3', { warrantyOf: 'r2', createdAt: now - 2e5 }),
    r4: job('r4', 'w4', { warrantyOf: 'r3', createdAt: now - 1e5, status: 'inspecting', doneAt: undefined }),
  };
  require('../lib/shopnotify').supervisorsOf = () => [d.users.own, d.users.sup];

  const of = async (tok, id = 'r4') => (await call(tok, 'GET', `/api/me/case/${id}`)).j;
  assert.equal((await call('x', 'GET', '/api/me/case/r1')).s, 404);
  const c = await of('c');
  assert.equal(c.id, 'r1'); assert.equal(c.role, 'c'); assert.equal(c.header.techs, 4); assert.equal(c.header.visits, 4);
  assert.deepEqual([(await of('s')).role, (await of('a')).role, (await of('m')).role, (await of('t4')).role], ['s', 'a', 'm', 't']);

  // الرسائل: العميل بصوت، والمحل بملاحظة داخلية لا يراها العميل ولا الفني
  assert.equal((await call('c', 'POST', '/api/me/case/r4/msg', { voice, sec: 18, text: 'ثلاثة دخلوا ولا أحد حلها' })).s, 200);
  assert.equal((await call('s', 'POST', '/api/me/case/r4/msg', { note: true, text: 'أخصم من سعيد' })).s, 200);
  assert.equal((await call('a', 'POST', '/api/me/case/r4/msg', { text: 'اتصلت بالمحل' })).s, 200);   // المشرف: ملاحظة دائماً
  const has = async (tok, t) => (await of(tok)).items.some((x) => x.text === t);
  for (const tok of ['s', 'a', 'm']) assert.equal(await has(tok, 'أخصم من سعيد'), true);
  for (const tok of ['c', 't4']) { assert.equal(await has(tok, 'أخصم من سعيد'), true, 'قانون ١١: الكل يرى كل شيء في قروب الطلب'); assert.equal(await has(tok, 'اتصلت بالمحل'), true); }
  assert.equal((await call('t1', 'POST', '/api/me/case/r4/msg', { text: 'أنا فني سابق' })).s, 400);

  // الصوت يُشغَّل لمن يرى الرسالة فقط
  const name = (await of('t4')).items.find((x) => x.voice).voice;
  const f = await call('t4', 'GET', `/api/me/case/r4/file/${name}`); assert.equal(f.s, 200); assert.equal(f.type, 'audio/mp4');
  assert.equal((await call('x', 'GET', `/api/me/case/r4/file/${name}`)).s, 404);
  assert.equal((await call('c', 'POST', '/api/me/case/r4/msg', { voice: 'data:audio/mp4;base64,' + Buffer.alloc(300).toString('base64') })).s, 400);

  // المال: دفع العميل ظاهر، ومطالبة الفني لا يراها العميل، والرد يؤكده من استلمه
  assert.equal((await of('t4')).money.length, 1, 'قانون ١١: الفني يرى دفع العميل أيضاً');
  assert.equal((await call('t4', 'POST', '/api/me/case/r4/money', { kind: 'worker_claim', amount: 150 })).s, 200);
  assert.equal((await call('t4', 'POST', '/api/me/case/r4/money', { kind: 'refund', amount: 1 })).s, 400);
  assert.deepEqual((await of('c')).money.map((x) => x.kind), ['paid', 'worker_claim'], 'قانون ١١: العميل يرى مطالبة الفني أيضاً');
  assert.equal((await call('s', 'POST', '/api/me/case/r4/money', { kind: 'paid_worker', amount: 150, workerId: 'w4' })).s, 200);
  const mine = (await of('t4')).money.find((x) => x.kind === 'paid_worker'); assert.equal(mine.needsMe, true);
  assert.equal((await call('s', 'POST', `/api/me/case/r4/money/${mine.id}`, {})).s, 400);
  assert.equal((await call('t4', 'POST', `/api/me/case/r4/money/${mine.id}`, {})).s, 200);
  assert.equal((await of('m')).money.find((x) => x.id === mine.id).confirmed, true);
  assert.equal((await of('t1')).money.some((x) => x.kind === 'worker_claim'), true, 'قانون ١١: كل أعضاء القروب يرون الحركة المالية');

  // تقرير الفني: الصورة والشرح مطلوبان
  assert.equal((await call('t4', 'POST', '/api/worker/requests/r4/closing', { result: 'half', text: 'بدلت القطعة' })).s, 400);
  assert.equal((await call('t4', 'POST', '/api/worker/requests/r4/closing', { result: 'half', photo: img })).s, 400);
  assert.equal((await call('t4', 'POST', '/api/worker/requests/r4/closing', { result: 'half', photo: img, voice, sec: 30, fault: 'تسريب' })).s, 200);
  assert.equal((await of('c')).visits[3].result, 'نصف الحل');

  // «ما انحلت» تفتح شكوى في الملف نفسه
  d.requests.r4.status = 'done'; d.requests.r4.doneAt = Date.now();
  const rv = (await call('c', 'GET', '/api/requests/r4')).j;
  assert.equal(rv.askSolved, true); assert.equal(rv.caseId, 'r1'); assert.equal(rv.report.resultName, 'نصف الحل');
  assert.ok((await call('c', 'GET', '/api/me/notices')).j.items.some((x) => x.kind === 'confirm'));
  assert.equal((await call('c', 'POST', '/api/requests/r4/solved', { solved: false })).s, 200);
  assert.equal((await call('c', 'POST', '/api/requests/r4/solved', { solved: true })).s, 400);
  const s = await of('s'); assert.equal(s.header.complaint, 'شكوى مفتوحة'); assert.equal(s.header.with, 'المحل'); assert.equal(s.canSendTech, true); assert.ok(s.ticketId);
  assert.equal((await of('c')).header.with, null); assert.equal((await of('c')).ticketId, null);
  tickets.escalate(s.ticketId, 'customer');
  assert.equal((await of('m')).header.with, 'مشرف الحي');
  tickets.all()[s.ticketId].dueAt = Date.now() - 1; tickets.sweep();   // مضت مهلة المشرف
  const m = await of('m'); assert.equal(m.canDecide, true); assert.equal(m.header.complaint, 'شكوى مصعّدة'); assert.equal(m.header.with, 'الإدارة');
  // حُلّ البلاغ ولم تنفع: «ما انحلت» تعيد فتح البلاغ نفسه لا تُرفض
  Object.assign(tickets.all()[s.ticketId], { status: 'resolved', resolvedAt: Date.now() });
  delete d.requests.r4.confirm;
  assert.equal((await call('c', 'POST', '/api/requests/r4/solved', { solved: false })).s, 200);
  assert.ok(tickets.OPEN.includes(tickets.all()[s.ticketId].status));
});

test('تذكير واحد بعد يوم لمن لم يؤكد', () => {
  const d = store.data(); const t = Date.now();
  d.requests.r9 = job('r9', 'w1', { report: { workerId: 'w1', result: 'done', at: t }, doneAt: t - 25 * 3600e3 });
  assert.deepEqual(casefile.due(t).map((r) => r.id), ['r9']); assert.equal(casefile.due(t).length, 0);
});

test('الترتيب: المدير مال ثم شكوى ثم مشرف متوقف، ومتابعة الدعوة بسبب وموعد', async () => {
  const d = store.data(); const t = Date.now();
  d.invites = { v1: { id: 'v1', token: 'b'.repeat(32), type: 'supervisor', name: 'محل النور', phone: '966522222222', by: { type: 'owner', id: 'owner', name: 'إدارة معلم' }, createdAt: t - 5 * 864e5, sentAt: t - 3 * 864e5, expiresAt: t + 1e9 } };
  const actions = require('../lib/actions');
  const keys = () => actions.compute({ role: 'owner', name: 'المالك' }, { inScope: () => true, userInScope: () => true }).cards.map((c) => c.key);
  d.payments = [{ id: 'pay1', workerId: 'w1', amount: 10, status: 'pending', at: t }];
  const k = keys();
  assert.equal(k[0], 'payments');
  assert.ok(k.indexOf('tickets') < k.indexOf('sup_stalled'));

  let list = (await call('m', 'GET', '/api/admin/invites/follow')).j;
  assert.equal(list.items.length, 1); assert.equal(list.items[0].stage, 'sent');
  assert.equal((await call('m', 'POST', '/api/admin/invites/v1/follow', { reason: 'x' })).s, 400);
  list = (await call('m', 'POST', '/api/admin/invites/v1/follow', { reason: 'يبغى شرح', nextDays: 3 })).j;
  assert.equal(list.items[0].reason, 'يبغى شرح'); assert.ok(list.items[0].next - t > 2.9 * 864e5); assert.equal(list.items[0].log.length, 1);
  assert.ok(!keys().includes('sup_stalled'));   // له موعد متابعة: لا يلحّ قبله
});

test('الطلب محادثة بأسماء الجميع: العروض باسم صاحبها وسعره، ومن عليه الدور، والإدارة ترى ما فعله النظام', async () => {
  const d = store.data(); const t0 = Date.now();
  d.requests.ro = { id: 'ro', customerId: 'cust', craft: 'plumbing', lat: 21.5, lng: 39.2, desc: 'سخان خربان', photos: [], services: [], status: 'open', createdAt: t0 - 40 * 60000, round: 1,
    offers: [{ workerId: 'w1', price: '50', at: t0 - 20 * 60000 }], referrals: [],
    events: [{ at: t0 - 40 * 60000, type: 'created', text: 'استُلم الطلب' }, { at: t0 - 40 * 60000 + 3000, type: 'discover', text: 'اكتُشف 42 محلاً قريباً' }, { at: t0 - 20 * 60000, type: 'offer', text: 'وصل عرض جديد' }] };
  const owner = (await call('m', 'GET', '/api/me/case/ro')).j;
  const of = owner.items.find((x) => x.type === 'offer');
  assert.ok(of, JSON.stringify(owner.items.map((x) => x.type))); assert.equal(of.price, 50); assert.match(of.name, /سعيد/); assert.equal(of.shopName, 'محل البرودة');
  assert.ok(owner.items.some((x) => /اكتُشف 42/.test(x.text)), 'الإدارة ترى الاكتشاف');
  assert.equal(owner.turn.who, 'العميل'); assert.equal(owner.turn.hot, true); assert.equal(owner.canOps, true);
  const cust = (await call('c', 'GET', '/api/me/case/ro')).j;
  assert.ok(cust.items.some((x) => x.type === 'offer'), 'العميل يرى العروض'); assert.ok(cust.items.some((x) => /اكتُشف 42/.test(x.text)), 'قانون ١١: العميل يرى ما فعله النظام'); assert.equal(cust.canOps, false);
});

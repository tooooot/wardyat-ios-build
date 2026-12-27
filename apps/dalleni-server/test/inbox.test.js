// صندوق الرسائل الموحّد: «راسلنا» مثبّتة، محادثة لكل طلب بغير المقروء، والشكوى شارة «عليك الدور» على طلبها
process.env.EXPANSION = '0';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-inbox-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', ADMIN_EMAILS: 'boss@x.com' });
const { server } = require('../server'); const store = require('../lib/store'); const tickets = require('../lib/tickets');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const call = async (tok, p, body) => { const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json() }; };
const now = Date.now();

test('القائمة الموحّدة لكل دور: مثبّتة، غير مقروء، وعليك الدور أولاً', async () => {
  const d = store.data();
  d.users = { cust: { id: 'cust', name: 'هند', phone: '966500000001' }, boss: { id: 'boss', email: 'boss@x.com', emailVerified: true }, own: { id: 'own', name: 'صاحب' }, u1: { id: 'u1', name: 'سالم' } };
  d.sessions = { c: 'cust', m: 'boss', s: 'own', t1: 'u1' };
  d.partners = { p1: { id: 'p1', userId: 'own', status: 'active', name: 'محل البرد', phone: '966511111111', token: 'b'.repeat(32), type: 'shop' } };
  d.workers = { w1: { id: 'w1', userId: 'u1', name: 'سالم', partnerId: 'p1', craft: 'ac', verified: true, claimed: true } };
  const job = (id, at, extra = {}) => ({ id, customerId: 'cust', craft: 'ac', lat: 21.5, lng: 39.2, desc: 'المكيف ما برد', photos: [], services: [], status: 'done', createdAt: at, assignedWorkerId: 'w1', price: 120, paidAt: at + 1, paymentMethod: 'cash', warrantyUntil: now + 1e8, events: [], offers: [], referrals: [], ...extra });
  d.requests = { r1: job('r1', now - 9e5, { chat: [{ id: 'm1', from: 'worker', text: 'أبشري، أمر عليك العصر', at: now - 1000 }] }), r2: job('r2', now - 5e5) };
  d.support = { cust: { userId: 'cust', name: 'هند', messages: [{ id: 's1', from: 'user', text: 'سؤال', at: now - 5000 }, { id: 's2', from: 'admin', text: 'تفضلي', at: now - 4000 }], unread: 0, at: now - 4000 } };

  const c = (await call('c', '/api/me/inbox')).j;
  assert.equal(c.items[0].key, 'support'); assert.equal(c.items[0].pinned, true); assert.equal(c.items[0].unread, 1, 'رد الإدارة غير مقروء');
  const r1 = c.items.find((x) => x.requestId === 'r1'); assert.equal(r1.unread, 1); assert.match(r1.sub, /أبشري/); assert.match(r1.title, /سالم/); assert.equal(r1.readOnly, false);
  assert.equal((await call('c', '/api/me/inbox/seen', { key: 'r:r1' })).s, 200);
  assert.equal((await call('c', '/api/me/inbox')).j.items.find((x) => x.requestId === 'r1').unread, 0);
  assert.equal((await call('c', '/api/me/inbox/seen', { key: '../x' })).s, 400);

  const w = (await call('t1', '/api/me/inbox')).j; const wr = w.items.find((x) => x.requestId === 'r1');
  assert.equal(wr.unread, 0, 'رسالته هو ليست غير مقروءة له'); assert.match(wr.sub, /^أنت:/); assert.match(wr.title, /هند/);

  const o = tickets.open({ requestId: 'r2', reporter: 'customer', category: 'quality', text: 'رجع', force: true }); assert.ok(o.ok);
  o.ticket.status = 'open_supervisor';
  const s = (await call('s', '/api/me/inbox')).j; const sr = s.items.filter((x) => !x.pinned);
  assert.equal(sr[0].requestId, 'r2', 'عليك الدور أولاً'); assert.equal(sr[0].complaint.mine, true); assert.equal(sr[0].complaint.text, 'عليك الدور'); assert.equal(sr[0].readOnly, true);
  assert.equal(s.counts.turn, 1);
  const cc = (await call('c', '/api/me/inbox')).j.items.find((x) => x.requestId === 'r2'); assert.equal(cc.complaint.text, 'الدور على المحل');

  const m = (await call('m', '/api/me/inbox')).j; const sc = m.items.find((x) => x.key === 's:cust'); assert.ok(sc, 'كل عميل راسلنا سطر مستقل'); assert.equal(sc.title, 'هند'); assert.equal(sc.tag, 'راسلنا'); assert.ok(!m.items.some((x) => x.key === 'support-admin'));
  assert.ok(m.items.some((x) => x.requestId === 'r1'));
});

test('إجراءات الدور بضغطة في محادثة الطلب: الخطوة التالية فقط لمن عليه الدور', async () => {
  const d = store.data();
  d.requests.r3 = { id: 'r3', customerId: 'cust', craft: 'ac', lat: 21.5, lng: 39.2, desc: 'x', photos: [], services: [], status: 'working', createdAt: now - 1000, assignedWorkerId: 'w1', price: 0, events: [], offers: [], referrals: [] };
  let w = (await call('t1', '/api/me/case/r3')).j.acts; assert.deepEqual(w.map((x) => x.key), ['closing', 'wreport'], 'بلا صورة بعد: التقرير أولاً، والبلاغ آخراً');
  assert.equal(w[0].then.body.status, 'awaiting_payment');
  d.requests.r3.status = 'awaiting_payment'; d.requests.r3.bill = { total: 120 };
  w = (await call('t1', '/api/me/case/r3')).j.acts; assert.equal(w[0].key, 'cash'); assert.equal(w[0].body.cashReceived, true); assert.match(w[0].label, /120/); assert.equal(w[0].confirm, undefined, 'بلا نافذة تأكيد: الزر يذكر المبلغ');
  d.requests.r3.status = 'quoted'; d.requests.r3.bill = { total: 120, status: 'pending' };
  const c = (await call('c', '/api/me/case/r3')).j;
  assert.deepEqual(c.acts.map((x) => x.key), ['bill_ok', 'bill_no']); assert.equal(c.acts[0].endpoint, '/api/requests/r3/bill');
  assert.equal((await call('t1', '/api/me/case/r3')).j.acts[0].disabled, true, 'الفني ينتظر');
  const s = (await call('s', '/api/me/case/r2')).j.acts; assert.ok(s.some((x) => x.open === 'af'), 'المحل: ملف الشكوى');
  assert.ok(s.some((x) => x.kind === 'primary') || s.some((x) => x.key === 'af'), 'زر الحل ظاهر للمحل');
  const m = (await call('m', '/api/me/case/r2')).j.acts; assert.ok(m.length >= 1);
  const cust2 = (await call('c', '/api/me/case/r2')).j.acts; assert.ok(cust2.some((x) => x.key === 'af'), 'العميل يتابع شكواه');
});

test('المراسلة الخاصة داخل الطلب: بين طرفين، دليل للمقرر في الشكوى، المالك يظهر للعميل عند وصول شكواه، وتُقفل بعد 7 أيام', async () => {
  const d = store.data();
  d.requests.r1.status = 'done'; d.requests.r1.doneAt = Date.now() - 3600e3;
  const ppl = (await call('c', '/api/me/case/r1/dm')).j.people.map((x) => x.party);
  assert.ok(ppl.includes('t.w1') && ppl.includes('s')); assert.ok(!ppl.includes('m'), 'المالك لا يظهر للعميل بلا شكوى عنده');
  assert.equal((await call('c', '/api/me/case/r1/dm/m', { text: 'مرحبا' })).s, 400);
  const sent = await call('c', '/api/me/case/r1/dm/t.w1', { text: 'الباب الخلفي لو سمحت' }); assert.equal(sent.s, 200); assert.equal(sent.j.msgs[0].mine, true); assert.equal(sent.j.msgs[0].read, false);
  const wi = (await call('t1', '/api/me/inbox')).j.items.find((x) => x.requestId === 'r1'); const dmr = wi.dms.find((x) => x.party === 'c'); if (!dmr) console.log('DBG wi', JSON.stringify({ k: wi.key, role: wi.role, kind: wi.kind }), JSON.stringify((await call('t1', '/api/me/inbox')).j.items.map((x) => [x.key, x.kind, x.requestId, (x.dms || []).length])), JSON.stringify(Object.entries(d.dms || {}).map(([k, v]) => [k, v.pair, v.msgs.length])), JSON.stringify((await call('t1', '/api/me/case/r1/dm')).j.people));
  assert.equal(dmr.unread, 1); assert.equal(dmr.tag, 'خاص · العميل');
  const wv = (await call('t1', '/api/me/case/r1/dm/c')).j; assert.equal(wv.msgs[0].mine, false); assert.equal(wv.msgs[0].text, 'الباب الخلفي لو سمحت');
  assert.equal((await call('c', '/api/me/case/r1/dm/t.w1')).j.msgs[0].read, true, 'علامتا القراءة بعد فتح الفني');
  assert.equal((await call('s', '/api/me/case/r1/dm/c~t.w1')).s, 403, 'المحل لا يقرأ الخاصة بلا شكوى');
  assert.deepEqual((await call('s', '/api/me/case/r1/dm')).j.evidence, []);
  // r2 عليها شكوى عند المحل: يقرأ الخاصة دليلاً، قراءة فقط
  assert.equal((await call('c', '/api/me/case/r2/dm/t.w1', { text: 'رجع التسريب' })).s, 200);
  const ev = (await call('s', '/api/me/case/r2/dm')).j.evidence; assert.equal(ev.length, 1); assert.equal(ev[0].key, 'c~t.w1');
  const evv = await call('s', '/api/me/case/r2/dm/c~t.w1'); assert.equal(evv.s, 200); assert.equal(evv.j.readOnly, true);
  assert.equal((await call('s', '/api/me/case/r2/dm/c~t.w1', { text: 'x' })).s, 400);
  // وصلت الشكوى للمالك: يظهر للعميل
  d.tickets[Object.keys(d.tickets).find((k) => d.tickets[k].requestId === 'r2')].status = 'open_admin';
  assert.ok((await call('c', '/api/me/case/r2/dm')).j.people.some((x) => x.party === 'm'));
  // بعد 7 أيام من الإغلاق: قراءة فقط
  d.requests.r1.doneAt = Date.now() - 8 * 86400e3;
  assert.equal((await call('c', '/api/me/case/r1/dm')).j.readOnly, true);
  assert.equal((await call('c', '/api/me/case/r1/dm/t.w1', { text: 'متأخر' })).s, 400);
  // من فعل الإجراء يظهر في محادثة الطلب
  d.requests.r1.events = [{ type: 'enroute', text: 'الفني في الطريق', at: Date.now() - 5000 }];
  const it = (await call('c', '/api/me/case/r1')).j.items.find((x) => x.ev === 'enroute'); assert.equal(it.actor.side, 't'); assert.equal(it.actor.name, 'سالم');
});

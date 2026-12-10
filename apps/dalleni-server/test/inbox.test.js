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

  const m = (await call('m', '/api/me/inbox')).j; assert.equal(m.items[0].key, 'support-admin'); assert.match(m.items[0].title, /رسائل العملاء/);
  assert.ok(m.items.some((x) => x.requestId === 'r1'));
});

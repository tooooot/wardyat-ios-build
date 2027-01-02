// «ملف الإجراء»: القائمة (عليّ الدور / بانتظار غيري) والملف وبطاقة «المطلوب الآن» لكل دور
process.env.EXPANSION = '0';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-af-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', ADMIN_EMAILS: 'boss@x.com' });
const { server } = require('../server'); const store = require('../lib/store'); const tickets = require('../lib/tickets');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const call = async (tok, p) => { const r = await fetch(base + p, { headers: tok ? { authorization: `Bearer ${tok}` } : {} }); return { s: r.status, j: await r.json() }; };
const now = Date.now();

test('الشكوى عند المحل: عليه الدور بخيارات، والمشرف والمالك «بانتظار غيري»، والحل المقترح مؤشَّر', async () => {
  const d = store.data();
  d.users = { cust: { id: 'cust', name: 'نورة', phone: '966500000000' }, boss: { id: 'boss', email: 'boss@x.com', emailVerified: true }, own: { id: 'own', name: 'صاحب' }, u1: { id: 'u1', name: 'سعيد' } };
  d.sessions = { c: 'cust', m: 'boss', s: 'own', t1: 'u1' };
  d.partners = { p1: { id: 'p1', userId: 'own', status: 'active', name: 'محل البرودة', phone: '966511111111', token: 'a'.repeat(32), type: 'shop' } };
  d.workers = { w1: { id: 'w1', userId: 'u1', name: 'سعيد', partnerId: 'p1', craft: 'ac', verified: true, claimed: true, rating: 3.2, ratingCount: 5 }, w2: { id: 'w2', name: 'فهد', partnerId: 'p1', craft: 'ac', verified: true, claimed: true } };
  d.requests = { r1: { id: 'r1', customerId: 'cust', craft: 'ac', lat: 21.5, lng: 39.2, desc: 'المكيف ما برد', photos: [], services: [], status: 'done', createdAt: now - 9e5, assignedWorkerId: 'w1', price: 150, paidAt: now - 8e5, paymentMethod: 'cash', warrantyUntil: now + 1e8, events: [], offers: [], referrals: [] } };
  const o = tickets.open({ requestId: 'r1', reporter: 'customer', category: 'quality', text: 'ما برد بعد الإصلاح', force: true });
  assert.ok(o.ok, JSON.stringify(o)); const t = o.ticket || tickets.all()[Object.keys(tickets.all())[0]];
  t.status = 'open_supervisor'; t.dueAt = now + 30 * 60000;
  const s = (await call('s', '/api/me/af')).j;
  assert.equal(s.mine.length, 1, JSON.stringify(s)); assert.equal(s.mine[0].turn, 'المحل'); assert.match(s.mine[0].left, /باقي/);
  const m = (await call('m', '/api/me/af')).j; assert.equal(m.mine.length, 0); assert.equal(m.others.length, 1); assert.equal(m.others[0].turn, 'المحل');
  const f = (await call('s', '/api/me/af/r1')).j;
  assert.equal(f.status, 'open'); assert.equal(f.step, 1); assert.equal(f.turn.mine, true); { const ks = f.now.options.map((o) => o.key); ['redo_same', 'revisit_multi', 'replacement', 'compensate'].forEach((k) => assert.ok(ks.includes(k), k + ' في ' + ks.join(','))); }   // صار فيها «مواعيد الزيارة» و«اطلب صوراً» (2027-01-02)
  assert.equal(f.now.options[0].key, 'replacement', 'مرتّبة بالأفضل أولاً'); assert.ok(f.now.options.find((x) => x.key === 'compensate').suggestAmount > 0); assert.ok(f.now.options.every((x) => 'rank' in x));
  const rep = f.now.options.find((x) => x.key === 'replacement'); assert.equal(rep.star, true, 'تقييم الفني منخفض: البديل أولاً'); assert.deepEqual(rep.workers.map((x) => x.id), ['w2']);
  assert.match(rep.endpoint, /\/api\/partner\/a{32}\/tickets\/.+\/resolve/);
  const mf = (await call('m', '/api/me/af/r1')).j; assert.ok(mf.now, 'المالك يملك التدخل دائماً'); assert.equal(mf.now.options.length, 2); assert.equal(mf.turn.mine, false);
  t.status = 'open_admin'; t.proposal = { action: 'refund', label: 'استرداد مبلغ 50 ريال', amount: 50, by: 'سعد', at: now };
  const mo = (await call('m', '/api/me/af/r1')).j; assert.equal(mo.now.options[0].body.amount, 50); assert.equal(mo.now.options[0].star, true); assert.match(mo.now.options[0].endpoint, /\/api\/admin\/tickets\/.+\/resolve/);
  const cv = (await call('c', '/api/me/case/r1')).j; assert.equal(cv.hasFile, true); assert.equal(cv.canComplain, false, 'شكوى مفتوحة: لا زر جديد');
  const rq = store.data().requests.r1; rq.photos = ['data:image/jpeg;base64,AAAA']; rq.report = { workerId: 'w1', photo: 'cp-r1-x.jpg', at: now, result: 'done', text: 'تم', geo: { lat: 21.5, lng: 39.2 } };
  const ev = (await call('s', '/api/me/af/r1')).j.evidence; assert.equal(ev.before.n, 1); assert.equal(ev.before.path, '/api/requests/r1/photo/0'); assert.equal(ev.after.name, 'cp-r1-x.jpg'); assert.equal(ev.after.by, 'سعيد'); assert.equal(ev.after.geo.lat, 21.5); assert.equal(ev.photos, 2);
  assert.equal((await call('x', '/api/me/af/r1')).s === 401 || (await call('x', '/api/me/af/r1')).s === 404, true);
});

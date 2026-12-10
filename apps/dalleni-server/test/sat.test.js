// رضا العميل في كل طلب (2026-12-10): الإغلاق باسم من أغلق بطاقةً في الطلب، وسؤال العميل «هل أنت راضٍ؟»،
// ولون الطلب في قائمة المالك، و«غير راضٍ» مهمة في سكرتير المالك تفتح الطلب
process.env.EXPANSION = '0';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-sat-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', ADMIN_EMAILS: 'boss@x.com' });
const { server } = require('../server'); const store = require('../lib/store'); const sat = require('../lib/sat');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const call = async (tok, p, body) => { const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json() }; };
const now = Date.now();

test('إغلاق المالك: بطاقة باسمه، سؤال الرضا، لون أحمر ومهمة في السكرتير', async () => {
  const d = store.data();
  d.users = { cust: { id: 'cust', name: 'هند', phone: '966500000001' }, boss: { id: 'boss', name: 'محمد', email: 'boss@x.com', emailVerified: true }, c2: { id: 'c2', name: 'سعاد' } };
  d.sessions = { c: 'cust', m: 'boss', c2: 'c2' };
  const job = (id, extra = {}) => ({ id, customerId: 'cust', craft: 'ac', lat: 21.5, lng: 39.2, desc: 'المكيف', photos: [], services: [], status: 'waiting', createdAt: now - 3 * 86400e3, deadline: now, offers: [], referrals: [], events: [], round: 1, ...extra });
  d.requests = { r1: job('r1'), r2: job('r2', { customerId: 'c2', status: 'done', review: { workerRating: 5, shopRating: null, comment: 'ممتاز', at: now - 1000 } }), r3: job('r3', { status: 'done', review: { workerRating: 3, at: now - 1000 } }) };

  assert.equal(sat.of(d.requests.r2).level, 'green');
  assert.equal(sat.of(d.requests.r3).level, 'amber');
  assert.equal(sat.of(d.requests.r1).level, 'grey', 'جارٍ = لم يُعرف');

  assert.equal((await call('m', '/api/admin/requests/r1/close', { reason: 'لا فني متاح في الحي' })).s, 200);
  const r1 = d.requests.r1;
  assert.equal(r1.closedBy.name, 'محمد'); assert.equal(r1.closedBy.role, 'المالك');
  assert.equal(sat.of(r1).level, 'red', 'أُغلق لتأخرنا ولم يقل راضٍ = أحمر');

  // المالك يرى في محادثة الطلب بطاقة الإغلاق باسمه، ورضا العميل أعلى الطلب
  const mv = (await call('m', '/api/me/case/r1')).j;
  const card = mv.items.find((x) => x.ev === 'cancelled');
  assert.ok(card, 'بطاقة الإغلاق في المحادثة'); assert.equal(card.actor.name, 'محمد'); assert.match(card.text, /لا فني متاح/);
  assert.equal(mv.sat.level, 'red');

  // العميل: نص الإغلاق مكتوب له، وزرا «راضٍ/غير راضٍ» تحت البطاقة، وشاشة طلبه تسأله
  const cv = (await call('c', '/api/me/case/r1')).j;
  assert.equal(cv.sat, null, 'العميل لا يرى لون الإدارة');
  assert.match(cv.items.find((x) => x.ev === 'cancelled').text, /أُغلق طلبك/);
  assert.deepEqual(cv.acts.map((a) => a.key), ['sat_yes', 'sat_no']);
  const rv = (await call('c', '/api/requests/r1')).j; assert.equal(rv.satAsk, true); assert.match(rv.closeNote, /لا فني متاح/);

  assert.equal((await call('c', '/api/requests/r1/satisfaction', { ok: false, note: 'انتظرت يومين' })).s, 200);
  assert.equal((await call('c', '/api/requests/r1/satisfaction', { ok: true })).s, 400, 'جواب واحد');
  assert.equal((await call('c2', '/api/requests/r1/satisfaction', { ok: true })).s >= 400, true, 'ليس طلبه');
  assert.equal(sat.of(r1).level, 'red'); assert.match(sat.of(r1).why.join(), /انتظرت يومين/);
  assert.equal((await call('c', '/api/me/case/r1')).j.acts.length, 0, 'لا يُسأل مرتين');
  assert.ok((await call('m', '/api/me/case/r1')).j.items.some((x) => x.ev === 'sat' && x.actor.name === 'هند'), 'رأيه بطاقة باسمه');

  // قائمة المالك: كل طلب بلونه، ومن أغلقه
  const list = (await call('m', '/api/admin/requests')).j.items;
  const l1 = list.find((x) => x.id === 'r1');
  assert.equal(l1.sat.level, 'red'); assert.equal(l1.closedBy.name, 'محمد');
  assert.equal(list.find((x) => x.id === 'r2').sat.level, 'green');

  // سكرتير المالك: مهمة «غير راضٍ» تفتح الطلب بإجراءاته. سلّم المسؤولية: تصل المالك بعد 24 ساعة (لا محل ولا مشرف هنا)
  r1.cancelledAt = now - 25 * 3600e3; r1.satisfaction.at = now - 25 * 3600e3;
  const tasks = (await call('m', '/api/admin/tasks')).j.items;
  const t = tasks.find((x) => x.id === 'sad:r1');
  assert.ok(t, 'مهمة غير راضٍ'); assert.match(t.what, /غير راضٍ/); assert.match(t.why, /أغلقه محمد/);
  assert.ok(t.alts.some((a) => a.go === 'case:r1'));
  assert.ok(!tasks.some((x) => x.id === 'lost:r1'), 'لا مهمتان للطلب نفسه');
});

test('«راضٍ» بعد الإغلاق: أخضر ولا مهمة «خسرناه»', async () => {
  const d = store.data();
  d.requests.r4 = { ...d.requests.r1, id: 'r4', status: 'waiting', events: [], satisfaction: undefined, closedBy: undefined, closeNote: undefined };
  delete d.requests.r4.satisfaction;
  assert.equal((await call('m', '/api/admin/requests/r4/close', {})).s, 200);
  assert.equal((await call('c', '/api/requests/r4/satisfaction', { ok: true })).s, 200);
  d.requests.r4.cancelledAt = Date.now() - 25 * 3600e3;
  assert.equal(sat.of(d.requests.r4).level, 'green');
  const tasks = (await call('m', '/api/admin/tasks')).j.items;
  assert.ok(!tasks.some((x) => x.id === 'lost:r4' || x.id === 'sad:r4'));
});

test('إلغاء العميل والإلغاء الآلي والإلغاءات القديمة: بطاقة باسم من ألغى', async () => {
  const d = store.data();
  d.users.cust = { id: 'cust', name: 'هند', phone: '966500000001' };
  const job = (id, extra = {}) => ({ id, customerId: 'cust', craft: 'ac', lat: 21.5, lng: 39.2, desc: 'x', photos: [], services: [], status: 'waiting', createdAt: now - 3600e3, deadline: now + 1e6, round: 1, referrals: [], offers: [], notified: [], events: [], ...extra });
  d.requests.k1 = job('k1');
  assert.equal((await call('c', '/api/requests/k1/cancel', { reason: 'too_slow' })).s, 200);
  let it = (await call('m', '/api/me/case/k1')).j.items.find((x) => x.ev === 'cancelled');
  assert.equal(it.actor.name, 'هند'); assert.equal(it.actor.role, 'العميل'); assert.match(it.text, /تأخرتم/);
  // طلب قديم أُلغي قبل كتابة الفاعل: يُستنتج من السبب
  d.requests.k2 = job('k2', { status: 'cancelled', cancelReason: 'timeout', events: [{ type: 'expansion-expired', text: 'لم نصل', at: now }] });
  it = (await call('m', '/api/me/case/k2')).j.items.find((x) => x.ev === 'expansion-expired');
  assert.equal(it.actor.name, 'النظام');
  d.requests.k3 = job('k3', { status: 'cancelled', cancelReason: 'found_other', events: [{ type: 'cancelled', text: 'أُلغي الطلب', at: now }] });
  it = (await call('m', '/api/me/case/k3')).j.items.find((x) => x.ev === 'cancelled');
  assert.equal(it.actor.name, 'هند');
});

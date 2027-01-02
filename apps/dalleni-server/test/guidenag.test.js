// «مرشدك» يلحّ (أمر المالك 2027-01-02): المحل والمشرف حتى يتصل واحد من فريقهما، وكل الأدوار يوم التحصيل
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-gnag-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0', ADMIN_EMAILS: 'boss@x.com' });
const { server } = require('../server');
const store = require('../lib/store');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.closeAllConnections && server.closeAllConnections(); server.close(); });
const DAY = 24 * 3600e3;
const nag = async (tok) => { const r = await fetch(base + '/api/me/guide-nag', { headers: { authorization: `Bearer ${tok}` } }); assert.equal(r.status, 200); return r.json(); };

function seed() {
  const d = store.data(); const now = Date.now();
  d.shops = { s1: { id: 's1', supervisorId: 'aaaaaaaaaa' } };
  d.staff = { aaaaaaaaaa11: { name: 'مشرف', role: 'area', email: 'a@x.com', districts: [] } };
  d.users = { boss: { id: 'boss', email: 'boss@x.com', emailVerified: true }, sup: { id: 'sup', email: 'a@x.com', emailVerified: true, name: 'مشرف' }, own: { id: 'own', name: 'صاحب' }, tec: { id: 'tec', name: 'سعيد' }, cus: { id: 'cus' } };
  d.sessions = { b: 'boss', s: 'sup', o: 'own', t: 'tec', c: 'cus' };
  d.partners = { p1: { id: 'p1', userId: 'own', status: 'active', shopId: 's1', name: 'محل', type: 'shop' } };
  d.workers = { w1: { id: 'w1', userId: 'tec', partnerId: 'p1', name: 'سعيد', phone: '966500000001', verified: true, claimed: true, online: false } };
  d.commissions = [];
  d.settings = { collectionSince: now - 30 * DAY };
  store.save(); return d;
}

test('المحل والمشرف: يلحّ ما دام لا أحد متصل، ويهدأ حين يتصل واحد', async () => {
  const d = seed();
  let s = await nag('o'); assert.equal(s.team.role, 'shop'); assert.equal(s.team.total, 1); assert.equal(s.team.online, 0); assert.equal(s.team.need, true); assert.equal(s.team.task, 'v2_tree');
  let a = await nag('s'); assert.equal(a.team.role, 'sup'); assert.equal(a.team.need, true, JSON.stringify(a));
  d.workers.w1.online = true; store.save();
  s = await nag('o'); assert.equal(s.team.online, 1); assert.equal(s.team.need, false);
  a = await nag('s'); assert.equal(a.team.need, false, 'محله صار متصلاً بفنيه');
  // المحل بلا فريق: يدعو أول فني
  delete d.workers.w1; store.save();
  s = await nag('o'); assert.equal(s.team.total, 0); assert.equal(s.team.need, true); assert.equal(s.team.task, 'v2_invite'); assert.match(s.team.say, /ادعُ/);
  // الفني والعميل لا يُلحّ عليهما بالفريق
  assert.equal((await nag('c')).team, null);
});

test('يوم التحصيل: الفني ثم المحل والمشرف والمالك، ولا شيء قبل الموعد', async () => {
  const d = seed(); const now = Date.now();
  d.commissions = [{ id: 'c1', requestId: 'r1', workerId: 'w1', amount: 10, status: 'due', at: now - 40 * DAY, dueAt: now + 5 * DAY }]; store.save();
  assert.equal((await nag('t')).collect.due, false, 'قبل الموعد لا إلحاح');
  d.commissions[0].dueAt = now - 6 * DAY; store.save();   // فات الموعد بستة أيام: وصل للمالك
  const t = await nag('t'); assert.equal(t.collect.due, true); assert.equal(t.collect.task, 'v2_collect_t'); assert.match(t.collect.say, /10/);
  assert.equal((await nag('o')).collect.due, true, 'المحل: عليه متابعة فنيه');
  assert.equal((await nag('b')).collect.due, true, 'المالك');
  d.commissions[0].dueAt = now - 4 * DAY; store.save();   // عند المشرف
  assert.equal((await nag('s')).collect.due, true, 'المشرف');
  d.commissions[0].status = 'paid'; store.save();
  assert.equal((await nag('t')).collect.due, false, 'سدّد: يهدأ');
  assert.equal((await nag('s')).collect.due, false);
});

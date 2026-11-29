// «انشر اليوم»: خطة المحتوى للمالك، والبطاقة لا تزول إلا بتعليم «تم النشر»، ولا تظهر لمنشور مادته غير جاهزة
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-mkt-'));
const ads = path.join(dir, 'ads'); fs.mkdirSync(ads);
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'owner-k', BASE_URL: 'http://t', EXPANSION: '0', ADS_DIR: ads });
const { server } = require('../server');
const store = require('../lib/store');
const marketing = require('../lib/marketing');
store.data().staff = { mk1: { name: 'مسوّق', role: 'marketer', at: Date.now() } };
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body, tok) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-requested-with': 'dalleni', ...(tok ? { authorization: `Bearer ${tok}` } : { 'x-admin-key': 'owner-k' }) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const card = async () => (await call('GET', '/api/admin/actions')).j.cards.find((c) => c.key === 'post');
const put = (f, ms) => { const p = path.join(ads, f); fs.writeFileSync(p, 'x'); if (ms) fs.utimesSync(p, ms / 1000, ms / 1000); };

test('بلا مواد جاهزة لا بطاقة، ومع مادة جاهزة تظهر «ابدأ الخطة» مرة واحدة', async () => {
  assert.equal(await card(), undefined);
  put('dalleni_vid_shop.mp4');                                        // يوم 2 (فيديو تجنيد المحلات)
  const c = await card(); assert.equal(c.count, 1); assert.match(c.title, /ابدأها/); assert.equal(c.go, 'posts');
});

test('بعد البدء: يُحسب المنشور المستحق الجاهز فقط، ولا تزول البطاقة إلا بـ«تم النشر»', async () => {
  const v0 = (await call('POST', '/api/admin/marketing/start')).j; assert.equal(v0.started, true); assert.equal(v0.day, 1);
  assert.equal(await card(), undefined);                              // يوم 1 فيديو غير جاهز: لا شيء ينتظر
  assert.ok(v0.waitingMedia >= 1);                                    // وتُذكر مادة ناقصة لا بطاقة
  store.data().marketing.startedAt = Date.now() - 2.6 * 86400e3;      // نحن الآن في يوم 3 أو 4
  const v = (await call('GET', '/api/admin/marketing')).j; assert.ok(v.day >= 3);
  const due = v.items.filter((i) => i.due && i.ready && !i.done); assert.deepEqual(due.map((i) => i.key), ['2:tt', '2:ig', '2:x']);
  assert.equal((await card()).count, 3); assert.match((await card()).tops[0], /يوم 2 · تيك توك/);
  assert.equal(due[0].media, 'http://t/api/ads/vid/dalleni_vid_shop.mp4');
  for (const i of due) await call('POST', '/api/admin/marketing/done', { key: i.key });
  assert.equal(await card(), undefined);                              // نُفِّذ فزالت
  await call('POST', '/api/admin/marketing/done', { key: '2:ig', undo: true });
  assert.equal((await card()).count, 1);                              // التراجع يعيدها
  assert.equal((await call('POST', '/api/admin/marketing/done', { key: '99:ig' })).s, 400);
  assert.equal((await call('POST', '/api/admin/marketing/done', { key: '1:snap' })).s, 400);
});

test('اسم المدينة يُبدَّل في نصوص العملاء، وتُنبَّه الخانة الفارغة', async () => {
  const get = async () => (await call('GET', '/api/admin/marketing')).j.items.find((i) => i.key === '5:ig');
  const before = await get(); assert.equal(before.needsCity, true); assert.match(before.text, /\{المدينة\}/);
  await call('POST', '/api/admin/marketing/city', { city: 'رابغ' });
  const after = await get(); assert.equal(after.needsCity, false); assert.match(after.text, /#رابغ/); assert.doesNotMatch(after.text, /\{المدينة\}/);
});

test('تنبيه المدير بتوليد فيديوهات الأسبوع القادم حين تقترب مواد الخطة من نهايتها', () => {
  const actions = require('../lib/actions'); const sc = { inScope: () => true, userInScope: () => true };
  const at = (days) => { store.data().marketing.startedAt = Date.now() - days * 86400e3; return actions.compute({ role: 'owner', name: 'المدير' }, sc).cards.find((c) => c.key === 'weekvideos'); };
  assert.equal(at(1.5), undefined);                                   // اليوم 2: المواد تكفي أياماً
  const w = at(4.6); assert.ok(w); assert.match(w.title, /الأسبوع القادم/);   // اليوم 5: بقي يومان
  assert.ok(at(9));                                                   // انتهت المواد
  const view = marketing.view({ adsDir: ads, baseUrl: 'http://t' }); assert.equal(view.total, 7);
});

test('المسوّق يرى الخطة ويعلّم «تم النشر» ولا يبدأها', async () => {
  const t = (await call('POST', '/api/admin/try', { as: 'marketer' })).j.token;
  assert.equal((await call('GET', '/api/admin/marketing', null, t)).s, 200);
  assert.equal((await call('POST', '/api/admin/marketing/done', { key: '1:tt' }, t)).s, 200);
  assert.equal((await call('POST', '/api/admin/marketing/start', {}, t)).s, 403);
  assert.equal((await call('GET', '/api/admin/actions', null, t)).j.cards.some((c) => c.key === 'post'), true);   // بطاقة المسوّق «منشورات تنتظر نشرك»
});

test('المسوّق يُنبَّه بالمنشور المستحق، والمدير يُصعَّد له المتأخر ويُسجَّل من نشر', async () => {
  const actions = require('../lib/actions');
  const area = { role: 'marketer', name: 'سعد' }; const owner = { role: 'owner', name: 'المدير' };
  const sc = { inScope: () => true, userInScope: () => true };
  store.data().marketing.startedAt = Date.now() - 2.6 * 86400e3;            // اليوم 3 أو 4: منشورات مستحقة
  const noon = new Date(); noon.setUTCHours(9, 0, 0, 0);                    // 12 ظهراً بتوقيت السعودية: قبل ساعة التصعيد
  const v1 = marketing.view({ adsDir: ads, baseUrl: 'http://t', now: noon.getTime() });
  const ac = actions.compute(area, sc).cards.find((c) => c.key === 'post'); assert.ok(ac && ac.count >= 1);        // بطاقة المسوّق
  const od = actions.compute(owner, sc).cards.find((c) => c.key === 'postlate');
  assert.equal(v1.late, v1.items.filter((i) => i.due && i.ready && !i.done && i.day < v1.day).length);
  const night = new Date(); night.setUTCHours(18, 0, 0, 0);                  // 9 مساءً بتوقيت السعودية
  const v2 = marketing.view({ adsDir: ads, baseUrl: 'http://t', now: night.getTime() });
  assert.equal(v2.late, v2.pending); assert.ok(v2.late >= 1);               // بعد ساعة التصعيد كل ما لم يُنشر متأخر
  marketing.mark('3:ig', false, Date.now(), 'سعد');
  const it = marketing.view({ adsDir: ads, baseUrl: 'http://t' }).items.find((i) => i.key === '3:ig'); assert.equal(it.doneBy, 'سعد');
  marketing.mark('3:ig', true); assert.equal(marketing.view({ adsDir: ads, baseUrl: 'http://t' }).items.find((i) => i.key === '3:ig').doneBy, null);
  void od;
});

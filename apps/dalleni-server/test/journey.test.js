const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
process.env.DB_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'jr-')), 'db.json');
const store = require('../lib/store'); const journey = require('../lib/journey');

const inv = (id, extra) => ({ id, token: id.padEnd(32, 'a'), type: 'shop', name: 'محل ' + id, phone: '96655' + id, by: { type: 'supervisor', id: 'sup0000001', name: 'منى' }, createdAt: Date.now(), expiresAt: Date.now() + 1e9, ...extra });

test('رحلة المشرف: تُحسب من دعواته، وتنتهي عند ثلاثة محلات أُرسلت، ولا يضيع تقدمها', () => {
  const d = store.data(); d.invites = {};
  let j = journey.supervisor('sup0000001');
  assert.deepEqual([j.goal, j.added, j.sent, j.done], [3, 0, 0, false]);
  d.invites.a = inv('a', { sentAt: Date.now() }); d.invites.b = inv('b');                // محل أُرسل وآخر أُضيف ولم يُرسل
  d.invites.z = { ...inv('z', { sentAt: Date.now() }), by: { type: 'supervisor', id: 'other00001', name: 'آخر' } };   // دعوة غيره لا تُحسب
  j = journey.supervisor('sup0000001');
  assert.deepEqual([j.added, j.sent, j.done], [2, 1, false]);
  assert.equal(j.unsent.length, 1); assert.equal(j.unsent[0].name, 'محل b');         // يعود إلى إرسال ما لم يُرسل
  d.invites.b.sentAt = Date.now(); d.invites.c = inv('c', { sentAt: Date.now() });
  assert.equal(journey.supervisor('sup0000001').done, true);
});

test('بطاقة «أكمل رحلتك» تظهر لمشرف المنطقة حتى تنتهي رحلته', () => {
  const actions = require('../lib/actions');
  const d = store.data(); d.staff = { ['k'.repeat(64)]: { name: 'منى', role: 'area', email: 'm@x.com', at: Date.now() - 3 * 864e5, districts: [] } };
  const sid = 'k'.repeat(10);
  d.invites = { a: inv('a', { by: { type: 'supervisor', id: sid, name: 'منى' }, sentAt: Date.now() }) };
  const cards = () => actions.compute({ role: 'area', name: 'منى', cap: 2 }, { inScope: () => true, userInScope: () => true }).cards;
  const c = cards().find((x) => x.key === 'journey');
  assert.equal(c.go, 'journey'); assert.equal(c.count, 2);
  assert.equal(cards()[0].key, 'journey');
  for (const id of ['b', 'c']) d.invites[id] = inv(id, { by: { type: 'supervisor', id: sid, name: 'منى' }, sentAt: Date.now() });
  assert.ok(!cards().some((x) => x.key === 'journey'));
  // المالك يتذكر من لم يكمل
  const owner = actions.compute({ role: 'owner', name: 'المالك' }, { inScope: () => true, userInScope: () => true }).cards;
  assert.ok(!owner.some((x) => x.key === 'sup_shops'));
});

test('نسخة التطبيق الأقدم (بلا cap) لا تُرسل لها بطاقات لا تفهمها: بلا «أكمل رحلتك»، و«أضف محلاً» تفتح المناطق', () => {
  const actions = require('../lib/actions');
  const d = store.data(); d.staff = { ['k'.repeat(64)]: { name: 'منى', role: 'area', email: 'm@x.com', at: Date.now() - 3 * 864e5, districts: [] } };
  d.invites = {};
  const old = actions.compute({ role: 'area', name: 'منى' }, { inScope: () => true, userInScope: () => true }).cards;
  assert.ok(!old.some((x) => x.key === 'journey'));
  assert.equal(old.find((x) => x.key === 'newshop').go, 'areas');
  const neu = actions.compute({ role: 'area', name: 'منى', cap: 2 }, { inScope: () => true, userInScope: () => true }).cards;
  assert.equal(neu.find((x) => x.key === 'newshop').go, 'addshop');
  assert.ok(neu.some((x) => x.key === 'journey'));
});

test('الرحلة تقترح محلات من حيّ المشرف (لها جوال ولم تُدعَ)، وتختفي المدعوّة منها', () => {
  const districts = require('../lib/districts'); const dd = districts.list()[0];
  const d = store.data(); d.invites = {}; d.partners = {};
  d.staff = { ['q'.repeat(64)]: { name: 'سلمى', role: 'area', email: 's@x.com', at: Date.now() - 864e5, districts: [dd.id] } };
  d.shops = {
    s1: { id: 's1', name: 'محل النور للتبريد', phone: '966566000001', craft: 'ac', lat: dd.lat, lng: dd.lng, ratingCount: 20, rating: 4.5 },
    s2: { id: 's2', name: 'بلا جوال', craft: 'ac', lat: dd.lat, lng: dd.lng },
  };
  const sid = 'q'.repeat(10);
  let j = journey.supervisor(sid);
  assert.deepEqual(j.suggest.map((x) => x.name), ['محل النور للتبريد']);       // من له جوال فقط
  assert.equal(j.suggest[0].district, dd.id);
  d.invites.i1 = inv('x', { phone: '966566000001', by: { type: 'supervisor', id: sid, name: 'سلمى' } });   // دُعي فيخرج من المقترحات
  assert.equal(journey.supervisor(sid).suggest.length, 0);
});

test('الرحلة ترتّب المرشحين بنسبة ترشيح من التقييم وعدد المقيّمين والقرب، وتذكر العدد الكلي ورابط الخريطة', () => {
  const districts = require('../lib/districts'); const dd = districts.list()[0];
  const d = store.data(); d.invites = {}; d.partners = {};
  d.staff = { ['w'.repeat(64)]: { name: 'هند', role: 'area', email: 'h@x.com', at: Date.now() - 864e5, districts: [dd.id] } };
  d.shops = {
    low: { id: 'low', name: 'محل صغير', phone: '966566000010', craft: 'ac', lat: dd.lat, lng: dd.lng, rating: 3.0, ratingCount: 2 },
    top: { id: 'top', name: 'مركز كبير', phone: '966566000011', craft: 'ac', lat: dd.lat, lng: dd.lng, rating: 4.8, ratingCount: 300 },
    mid: { id: 'mid', name: 'محل وسط', phone: '966566000012', craft: 'ac', lat: dd.lat, lng: dd.lng, rating: 4.0, ratingCount: 30 },
  };
  const j = journey.supervisor('w'.repeat(10));
  assert.deepEqual(j.suggest.map((x) => x.shopId), ['top', 'mid', 'low']);           // الأعلى ترشيحاً أولاً
  assert.equal(j.candidates, 3);
  assert.ok(j.suggest[0].score > j.suggest[1].score && j.suggest[1].score > j.suggest[2].score);
  assert.ok(j.suggest[0].score <= 100 && j.suggest[2].score >= 0);
  assert.match(j.suggest[0].mapUrl, /^https:\/\/www\.google\.com\/maps/);             // ليتحقق من المحل بنفسه قبل الدعوة
  assert.equal(j.suggest[0].reviews, 300);
});

test('بطاقة مؤسسة الفني: تُنشأ دعوتها بمرحلتها وزر رابطها، ولا تُحذف بعد ارتباطها', () => {
  const network = require('../lib/network');
  const d = store.data(); d.invites = {}; d.ests = {};
  const e = network.findOrCreateEst('مؤسسة الأمل', '966500000077');
  const w = { id: 'w1', name: 'فني', phone: '966555000001', estId: e.id };
  const c = network.estCard(w);
  assert.equal(c.name, 'مؤسسة الأمل'); assert.equal(c.state, 'new'); assert.ok(c.wa.startsWith('https://wa.me/966500000077')); assert.ok(!c.stage);
  const inv = network.invites()[c.inviteId]; inv.sentAt = Date.now();
  assert.equal(network.estCard(w).stage, 'sent');
  assert.equal(network.followUp(inv.id, inv.by, { reason: 'لم يرد', nextDays: 1 }).error, undefined);
  assert.equal(network.estCard(w).reason, 'لم يرد');
  e.confirmedAt = Date.now();
  assert.equal(network.estCard(w).state, 'linked');
});

test('رسائل الدعوة بلغة المدعو: قرينة من رمز الدولة، واختيار المُرسِل يغلب، والعربية أصل وبقية اللغات حاضرة', () => {
  const network = require('../lib/network'); const M = require('../lib/msgs');
  assert.equal(M.inferLang('966555000111'), 'ar'); assert.equal(M.inferLang('923001234567'), 'ur');
  assert.equal(M.inferLang('8801712345678'), 'bn'); assert.equal(M.inferLang('919876543210'), 'hi'); assert.equal(M.inferLang('639171234567'), 'fil');
  const d = store.data(); d.invites = {};
  const inv = { id: 'm1', token: 'm'.repeat(32), type: 'worker', name: 'أحمد', phone: '923001234567', by: { type: 'shop', id: 'p', name: 'محل النور' }, createdAt: Date.now(), expiresAt: Date.now() + 1e9 };
  d.invites.m1 = inv;
  let t = network.view(inv); assert.equal(t.lang, 'ur');
  assert.match(decodeURIComponent(t.wa), /السلام علیکم أحمد/); assert.match(decodeURIComponent(t.wa), /\/l\/m{32}/);
  assert.equal(network.setLang('m1', { type: 'shop', id: 'x' }, 'en').error, 'غير موجود');             // دعوة غيره لا تُمسّ
  assert.equal(network.setLang('m1', { type: 'shop', id: 'p' }, 'xx').error, 'لغة غير معروفة');
  const r = network.setLang('m1', { type: 'shop', id: 'p' }, 'en');
  assert.equal(r.lang, 'en'); assert.match(decodeURIComponent(r.wa), /Peace be upon you أحمد/); assert.match(decodeURIComponent(r.wa), /private link/);
  for (const l of M.LANGS) { inv.lang = l; for (const type of ['supervisor', 'shop', 'worker', 'est']) { inv.type = type; assert.ok(network.view(inv).wa.length > 50, l + type); } }
  const people = require('../lib/people'); assert.match(people.tasksText('worker', 'علي', 'bn'), /ছোট ভিডিও/);
});

test('فيديو المهام على البطاقة: يُختار بلغة صاحبه، والعربي أصل حين لا يوجد ملفها', () => {
  const people = require('../lib/people'); const fs = require('fs'); const path = require('path');
  const d = store.data(); d.invites = { g1: { id: 'g1', token: 'g'.repeat(32), type: 'worker', name: 'ساجد', phone: '923001234567', by: { type: 'owner', id: 'owner', name: 'x' }, createdAt: Date.now(), expiresAt: Date.now() + 1e9, sentAt: Date.now() } };
  const f = path.join(__dirname, '..', 'public', 'v', 'guide-tech-ur.mp4');
  fs.mkdirSync(path.dirname(f), { recursive: true }); if (!fs.existsSync(f)) fs.writeFileSync(f, 'x');
  let row = people.list('worker', { type: 'owner', id: 'owner' }).items.find((x) => x.id === 'g1');
  assert.equal(row.guideVideo, 'v/guide-tech-ur.mp4');
  const keep = fs.readFileSync(f); fs.unlinkSync(f);
  try { row = people.list('worker', { type: 'owner', id: 'owner' }).items.find((x) => x.id === 'g1'); assert.equal(row.guideVideo, 'v/guide-tech.mp4'); }
  finally { fs.writeFileSync(f, keep); }
});

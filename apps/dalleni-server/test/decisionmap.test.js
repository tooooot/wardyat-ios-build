// خريطة القرارات: مطابقة للإعدادات والكود، ولكل احتمال مرجع في الكود، ولكل خطوة صعبة قرار صائب لأصحابها
process.env.EXPANSION = '0';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-dmap-'));
process.env.DB_FILE = path.join(dir, 'db.json');
const store = require('../lib/store'); const cfg = require('../lib/config'); const map = require('../lib/decisionmap'); const sat = require('../lib/sat');

test('الخريطة: خطوات كاملة، أرقام من الإعدادات، مراجع الكود، وقرار صائب لكل دور معني', () => {
  const s = map.steps();
  assert.equal(s.length, 13);
  const ids = new Set(s.map((x) => x.id));
  for (const st of s) {
    assert.ok(st.ways.length >= 2, `احتمالات ${st.id}`);
    for (const w of st.ways) { assert.ok(w.src, `مرجع الكود: ${st.id} / ${w.if}`); assert.ok(map.WHO[w.who], w.who); if (w.next) assert.ok(ids.has(w.next), `خطوة تالية موجودة: ${w.next}`); }
    assert.ok(st.best && Object.keys(st.best).length, `قرار صائب: ${st.id}`);
  }
  const shops = s.find((x) => x.id === 'shops');
  assert.match(shops.wait, new RegExp(String(cfg.referralMinutes))); assert.match(shops.wait, new RegExp(String(cfg.requestMinutes)));
  assert.ok(s.find((x) => x.id === 'direct').what.includes(String(cfg.directRadiusKm)));
  // مراجع src التي تسمي دالة في وحدة: الدالة موجودة فعلاً
  for (const [mod, fn] of [['engine', 'promote'], ['engine', 'expand'], ['engine', 'release'], ['tickets', 'adminResolve'], ['tickets', 'propose'], ['tickets', 'escalate'], ['sat', 'askable'], ['expansion', 'qualifies']]) {
    assert.equal(typeof require(`../lib/${mod}`)[fn], 'function', `${mod}.${fn}`);
  }
});

test('الأعداد الحية ومهلة التوسع المنتهية حمراء', () => {
  const d = store.data(); const now = Date.now();
  const r = (id, extra) => ({ id, customerId: 'c', craft: 'ac', status: 'waiting', createdAt: now, events: [], referrals: [], offers: [], ...extra });
  d.requests = { a: r('a'), b: r('b', { status: 'cancelled', cancelReason: 'timeout', cancelledAt: now }), c: r('c', { status: 'done', review: { workerRating: 5, at: now } }), t: r('t', { test: true }) };
  assert.equal(sat.of(d.requests.b).level, 'red', 'انتهت مهلة التوسع = خسرناه');
  const v = map.view();
  assert.equal(v.total, 3, 'بلا طلبات الاختبار');
  assert.equal(v.steps.find((x) => x.id === 'waiting').now, 1);
  assert.deepEqual(v.colors, { green: 1, amber: 0, red: 1, grey: 1 });
});

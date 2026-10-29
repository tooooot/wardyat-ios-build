const test = require('node:test');
const assert = require('node:assert');
const j = require('../lib/journeys');
const learn = require('../lib/learn');

test('كل دور له مسار، وكل دورة مذكورة في خطوة لها صفحة', () => {
  for (const [role, steps] of Object.entries(j.JOURNEYS)) {
    assert.ok(steps.length >= 3, role);
    for (const s of steps) if (s.course) assert.ok(j.COURSES[s.course], s.id);
  }
  for (const r of Object.keys(j.COURSES)) assert.match(learn.page(r, false), /<section class="sl"/);
});

test('نص الخطوة يستبدل المتغيرات ولا يترك أقواساً', () => {
  const v = j.view({ id: 'x', name: 'محل', phone: '9665', role: 'area', craft: 'دهان', area: 'رابغ', step: 0, history: [], createdAt: 1 });
  assert.ok(v.current.text.includes('دهان') && v.current.text.includes('رابغ'));
  assert.ok(!/\{[^}]+\}/.test(v.current.text));
});

test('إتمام الدورة من رابط الشخص ينقله خطوة، ولا يتكرر ولا يقبل رمزاً خاطئاً', () => {
  const store = require('../lib/store');
  const c = { id: 'jt1', name: 'اختبار', role: 'area', step: 6, token: 'a'.repeat(32), history: [], createdAt: 1 };
  j.contacts()[c.id] = c;
  const good = j.COURSES.area.quiz.map((q) => q.ok); const bad = good.map((x) => (x + 1) % 3);
  assert.deepStrictEqual(j.completeCourse('b'.repeat(32), 'area', good), { ok: false });
  assert.strictEqual(j.completeCourse(c.token, 'tech', good).moved, false);
  assert.strictEqual(j.completeCourse(c.token, 'area', bad).passed, false);
  assert.strictEqual(j.completeCourse(c.token, 'area').moved, false);
  assert.strictEqual(c.step, 6);
  assert.strictEqual(j.completeCourse(c.token, 'area', good).moved, true);
  assert.strictEqual(c.step, 7);
  assert.strictEqual(j.completeCourse(c.token, 'area', good).moved, false);
  delete j.contacts()[c.id]; void store;
});

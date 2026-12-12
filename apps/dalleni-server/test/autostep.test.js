const test = require('node:test'); const assert = require('node:assert');
const A = require('../lib/autostep');
const r0 = () => ({ status: 'assigned', lat: 21.5433, lng: 39.1728 });
test('بعيد ولم يتحرك: لا شيء، ثم يتحرك فيصير في الطريق', () => {
  const r = r0(); const w = { lat: 21.60, lng: 39.20 };
  assert.deepStrictEqual(A.decide(r, w), []); assert.ok(r.trk0);
  assert.deepStrictEqual(A.decide(r, { lat: 21.59, lng: 39.2 }).map((x) => x.to), ['enroute']);
});
test('عند العميل: في الطريق ثم وصل، وبعد «في الطريق» يكفي القرب', () => {
  assert.deepStrictEqual(A.decide(r0(), { lat: 21.5434, lng: 39.1729 }).map((x) => x.to), ['enroute', 'arrived']);
  const r = { ...r0(), status: 'enroute' };
  assert.deepStrictEqual(A.decide(r, { lat: 21.5434, lng: 39.1729 }).map((x) => x.to), ['arrived']);
  assert.deepStrictEqual(A.decide(r, { lat: 21.56, lng: 39.19 }), []);
});
test('لا يتدخل بعد الوصول ولا بلا موقع', () => {
  assert.deepStrictEqual(A.decide({ ...r0(), status: 'arrived' }, { lat: 21.5433, lng: 39.1728 }), []);
  assert.deepStrictEqual(A.decide(r0(), {}), []);
});

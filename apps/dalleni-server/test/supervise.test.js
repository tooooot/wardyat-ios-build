// ربط المحل بالمشرف: الأقرب أولاً، يقبل أو يعتذر، لا ربط بمحذوف
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-sup-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0' });
require('../server');
const store = require('../lib/store');
const sv = require('../lib/supervise');
const partners = require('../lib/partners');

test('الترشيح بالمسافة، والقبول والاعتذار، والتنظيف', () => {
  const d = store.data();
  d.districts = { a: { id: 'a', name: 'قريب', lat: 21.54, lng: 39.17 }, b: { id: 'b', name: 'أبعد', lat: 21.65, lng: 39.2 }, c: { id: 'c', name: 'بعيد', lat: 24.7, lng: 46.7 } };
  d.staff = { aaaaaaaaaaaa: { name: 'الأول', role: 'area', districts: ['a'] }, bbbbbbbbbbbb: { name: 'الثاني', role: 'area', districts: ['b'] }, cccccccccccc: { name: 'البعيد', role: 'area', districts: ['c'] } };
  d.shops.s1 = { id: 's1', name: 'محل', phone: '966500000001', lat: 21.541, lng: 39.171 };
  const p = partners.create({ name: 'محل', phone: '966500000001', type: 'shop', shopId: 's1' });
  const sh = d.shops.s1;
  assert.deepStrictEqual(sv.near(sh).map((x) => x.name), ['الأول', 'الثاني']);
  assert.strictEqual(sh.supPending.id, 'aaaaaaaaaa'); assert.ok(!sh.supervisorId, 'لا ربط قبل القبول');
  assert.ok(sv.respond(sh, 'bbbbbbbbbb', true).error);
  assert.ok(sv.respond(sh, 'aaaaaaaaaa', false).ok);
  assert.deepStrictEqual(sv.near(sh).map((x) => x.name), ['الثاني']);
  assert.ok(sv.request(sh, 'bbbbbbbbbb', 'المالك').ok);
  assert.strictEqual(sv.card(p).state, 'pending');
  assert.ok(sv.respond(sh, 'bbbbbbbbbb', true).ok);
  assert.strictEqual(sv.card(p).state, 'linked');
  delete d.staff.bbbbbbbbbbbb;
  assert.strictEqual(sv.clean(), 1); assert.strictEqual(sv.card(p).state, 'none');
});

const test = require('node:test'); const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eye-'));
const eye = require('../lib/eye');
const rages = []; eye.init(dir, (u, r) => rages.push([u && u.id, r.n]));
const U = { id: 'u1', role: 'worker', name: 'سعد' };
test('العين: تسجّل الشاشات والضغطات بخط زمني لمستخدم، وتنظّف النصوص', () => {
  const n = eye.ingest({ did: 'dev12345678', ver: '1.7.0', ev: [{ k: 'screen', n: 'حسابي' }, { k: 'tap', n: 'open_account', s: 'حسابي' }, { k: 'bogus', n: 'x' }, { k: 'tap', n: 'a<script>@x.com 0555' }] }, U);
  assert.equal(n, 3);   // الصنف الغريب مرفوض
  const t = eye.timeline('u1', [{ t: Date.now(), s: 'app', k: 'api_fail', m: 'GET /x 500' }]);
  assert.equal(t.summary.screens, 1); assert.equal(t.summary.taps, 2); assert.equal(t.summary.lastScreen, 'حسابي');
  assert.ok(t.events.some((e) => e.k === 'api_fail'));
  const txt = fs.readFileSync(path.join(dir, 'eye', fs.readdirSync(path.join(dir, 'eye'))[0]), 'utf8');
  assert.ok(!/[<>@]/.test(txt));   // لا رموز ولا بريد
});
test('العين: ثلاث ضغطات متكررة تعلَّم ضغطة ميتة وتُنبّه مرة', () => {
  const T = Date.now();
  eye.ingest({ did: 'dev87654321', ev: [{ k: 'tap', n: 'save', s: 'ملفي', t: T }, { k: 'tap', n: 'save', s: 'ملفي', t: T + 1000 }, { k: 'tap', n: 'save', s: 'ملفي', t: T + 2000 }] }, U);
  assert.deepEqual(rages, [['u1', 'save']]);
  assert.equal(eye.timeline('u1', []).summary.rage, 1);
});
test('العين: معرّف جهاز غير صالح يُرفض، وغير المسجّل يُحفظ بلا مستخدم', () => {
  assert.equal(eye.ingest({ did: 'x', ev: [{ k: 'tap', n: 'a' }] }, U), 0);
  assert.equal(eye.ingest({ did: 'dev11112222', ev: [{ k: 'screen', n: 'دخول' }] }, null), 1);
});

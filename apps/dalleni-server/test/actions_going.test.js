const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
process.env.DB_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'going-')), 'db.json');
process.env.ADMIN_KEY = 'k';
const store = require('../lib/store'); const actions = require('../lib/actions');

const cards = () => actions.compute({ role: 'owner', name: 'المالك' }, { inScope: () => true, userInScope: () => true }).cards;
const mk = (id, extra) => ({ id, token: id.padEnd(32, 'a'), type: 'supervisor', name: 'مشرف ' + id, phone: '96655500' + id.length, by: { type: 'owner', id: 'owner', name: 'إدارة معلم' }, createdAt: Date.now(), expiresAt: Date.now() + 1e9, ...extra });

test('بطاقة واحدة للمشرفين الذين لم يرتبطوا: المتأخر أولاً ثم من هو في الطريق بمرحلته', () => {
  const d = store.data(); const t = Date.now();
  d.invites = { g1: mk('g1', { sentAt: t - 60e3 }), g2: mk('g22', { sentAt: t - 5 * 864e5 }) };
  let c = cards().find((x) => x.key === 'sup_stalled');
  assert.equal(c.count, 2); assert.equal(c.go, 'follow'); assert.equal(c.sev, 'warn');
  assert.equal(c.tops.length, 1); assert.match(c.tops[0], /أُرسلت له الدعوة: مشرف g22، /);   // مجمّعون بحالتهم، المتأخر أولاً
  assert.ok(!cards().some((x) => x.key === 'sup_going'));
  d.invites.g1.openedAt = t;
  assert.match(cards().find((x) => x.key === 'sup_stalled').tops[1], /فتح الرابط/);
  d.invites.g1.doneAt = t; d.invites.g1.boundAt = t;
  assert.equal(cards().find((x) => x.key === 'sup_stalled').count, 1);
});

test('مشرف المنطقة: بطاقة «أضف محلاً» تفتح إضافة المحل مباشرة، وتسبق بقية المعلومات', () => {
  const r = actions.compute({ role: 'area', name: 'منى', cap: 2 }, { inScope: () => true, userInScope: () => true }).cards;
  const c = r.find((x) => x.key === 'newshop');
  assert.equal(c.go, 'addshop');
}
);

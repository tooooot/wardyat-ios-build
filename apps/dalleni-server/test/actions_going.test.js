const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
process.env.DB_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'going-')), 'db.json');
process.env.ADMIN_KEY = 'k';
const store = require('../lib/store'); const actions = require('../lib/actions');

const cards = () => actions.compute({ role: 'owner', name: 'المالك' }, { inScope: () => true, userInScope: () => true }).cards;
const mk = (id, extra) => ({ id, token: id.padEnd(32, 'a'), type: 'supervisor', name: 'مشرف ' + id, phone: '96655500' + id.length, by: { type: 'owner', id: 'owner', name: 'إدارة معلم' }, createdAt: Date.now(), expiresAt: Date.now() + 1e9, ...extra });

test('مشرف أُرسلت دعوته للتو يظهر في «مشرفون في الطريق» بمرحلته، والمتأخر في بطاقته', () => {
  const d = store.data(); const t = Date.now();
  d.invites = { g1: mk('g1', { sentAt: t - 60e3 }), g2: mk('g22', { sentAt: t - 5 * 864e5 }) };
  const k = cards();
  const going = k.find((c) => c.key === 'sup_going');
  assert.equal(going.count, 1); assert.equal(going.go, 'follow'); assert.match(going.tops[0], /أُرسلت له الدعوة/);
  assert.equal(k.find((c) => c.key === 'sup_stalled').count, 1);
  d.invites.g1.openedAt = t;
  assert.match(cards().find((c) => c.key === 'sup_going').tops[0], /فتح الرابط/);
  d.invites.g1.doneAt = t; d.invites.g1.boundAt = t;
  assert.ok(!cards().some((c) => c.key === 'sup_going'));
});

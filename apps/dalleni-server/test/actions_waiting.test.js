// «اليوم»: العميل المنتظر بلا فني أول بطاقة، باسمه وحيّه ودقائقه، فوق الحوالات والبلاغات.
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-actwait-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_EMAILS: 'boss@example.com' });
const store = require('../lib/store'); const actions = require('../lib/actions');
const admin = { role: 'owner' }; const scope = { inScope: () => true, userInScope: () => true };

test('العميل المنتظر أول بطاقة قبل الحوالة، والأقدم أولاً', () => {
  const d = store.data(); const now = Date.now();
  d.users.c1 = { id: 'c1', name: 'أم سارة', phone: '966555000001', role: 'customer' };
  d.users.c2 = { id: 'c2', name: 'أبو فهد', phone: '966555000002', role: 'customer' };
  d.requests.q1 = { id: 'q1', customerId: 'c1', craft: 'plumbing', status: 'searching', createdAt: now - 44 * 60000, lat: 21.6, lng: 39.1, events: [] };
  d.requests.q2 = { id: 'q2', customerId: 'c2', craft: 'ac', status: 'searching', createdAt: now - 5 * 60000, lat: 21.6, lng: 39.1, events: [] };
  d.requests.q3 = { id: 'q3', customerId: 'c2', craft: 'ac', status: 'searching', createdAt: now - 90 * 60000, test: true, events: [] };   // اختبار لا يُعدّ
  d.outbox = d.outbox || []; (d.payments = d.payments || []).push({ id: 'p1', amount: 20, status: 'pending', at: now, method: 'transfer', workerId: 'w' });
  const { cards } = actions.compute(admin, scope);
  assert.equal(cards[0].key, 'waiting');
  assert.equal(cards[0].count, 2);
  assert.match(cards[0].title, /أم سارة ينتظر سباكة/);
  assert.equal(cards[0].req.id, 'q1'); assert.equal(cards[0].req.phone, '966555000001');
  assert.ok(cards[0].req.minutes >= 44); assert.ok(cards[0].tops.some((t) => /منذ 4\d د/.test(t)));
  assert.equal(cards[0].go, 'expansion');
});

test('إن حُلّ الطلب (فني أو إلغاء) تزول البطاقة', () => {
  const d = store.data();
  d.requests.q1.assignedWorkerId = 'w1'; d.requests.q2.status = 'cancelled';
  assert.ok(!actions.compute(admin, scope).cards.some((c) => c.key === 'waiting'));
});

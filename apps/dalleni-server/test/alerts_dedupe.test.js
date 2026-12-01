// تنبيهات الطلب: طلب واحد = بطاقة واحدة، ونصوص التنبيه تحيل إلى أزرار موجودة
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-aldup-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_EMAILS: 'boss@example.com' });
const store = require('../lib/store'); const alerts = require('../lib/alerts');

test('طلب متأخر بلا ترشيح يظهر مرة واحدة، ولا نص يحيل إلى «الإرسال اليدوي»', () => {
  const d = store.data(); const now = Date.now();
  d.users.c1 = { id: 'c1', name: 'أم سارة', phone: '966555000001', role: 'customer' };
  d.requests.q1 = { id: 'q1', customerId: 'c1', craft: 'plumbing', status: 'searching', createdAt: now - 60 * 60000, lat: 21.6, lng: 39.1, events: [], path: 'waiting' };
  d.outbox = [{ id: 'o1', manual: true, manualSent: false, requestId: 'q1', at: now - 20 * 60000 }];
  const list = alerts.compute({ ignoreSnooze: true });
  assert.equal(list.filter((a) => a.requestId === 'q1' && ['stuck', 'recruit'].includes(a.kind)).length, 1);
  assert.ok(!list.some((a) => /الإرسال اليدوي/.test(a.detail || '')));
});

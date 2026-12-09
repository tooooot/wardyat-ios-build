// تنبيه التأخر 15 دقيقة: مرة واحدة لكل مرحلة، بلا نقل للدور
const test = require('node:test'); const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
Object.assign(process.env, { DB_FILE: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dl-nd-')), 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t' });
const store = require('../lib/store'); const nudge = require('../lib/nudge');

test('يُنبَّه بعد 15 دقيقة مرة واحدة، ويتكرر عند انتقال الدور، ولا يغيّر الحالة', () => {
  const d = store.data(); const t0 = Date.now() - 16 * 60000;
  d.tickets = { a: { id: 'a', status: 'open_supervisor', createdAt: t0, reporter: 'customer' }, b: { id: 'b', status: 'open_supervisor', createdAt: Date.now() - 5 * 60000, reporter: 'customer' }, c: { id: 'c', status: 'resolved', createdAt: t0, reporter: 'customer' } };
  const n1 = nudge.due(); assert.equal(n1.length, 1); assert.equal(n1[0].ticket.id, 'a'); assert.equal(n1[0].holder, 'shop'); assert.equal(n1[0].above, 'area');
  assert.equal(nudge.due().length, 0, 'لا تكرار في المرحلة نفسها'); assert.equal(d.tickets.a.status, 'open_supervisor');
  d.tickets.a.status = 'open_area'; d.tickets.a.escalatedAt = Date.now() - 20 * 60000;
  const n2 = nudge.due(); assert.equal(n2.length, 1); assert.equal(n2[0].holder, 'area'); assert.equal(n2[0].above, 'owner');
});

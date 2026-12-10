// الثغرة المثبتة بالبيانات (طلب حقيقي تكرر 66 مرة): لا يُعاد إشعار فنيين وصلهم الطلب ولم يقدّموا عرضاً
process.env.EXPANSION = '0';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-prom-'));
process.env.DB_FILE = path.join(dir, 'db.json');
const store = require('../lib/store'); const engine = require('../lib/engine');

test('promote: فني جديد فقط يعيد فتح الطلب، ومن وصله لا يُعاد إشعاره', async () => {
  const d = store.data(); const now = Date.now();
  const w = (id, lat) => ({ id, name: id, craft: 'ac', claimed: true, verified: true, online: true, lat, lng: 39.2 });
  d.workers = { w1: w('w1', 21.5) };
  d.requests = { r: { id: 'r', customerId: 'c', craft: 'ac', lat: 21.5, lng: 39.2, status: 'waiting', createdAt: now, deadline: now - 1, events: [], referrals: [], offers: [], notified: ['w1'] } };
  assert.equal((await engine.promote()).length, 0, 'الفني نفسه لا يُعاد إشعاره');
  assert.equal(d.requests.r.status, 'waiting');
  d.workers.w2 = w('w2', 21.51);
  const out = await engine.promote();
  assert.equal(out.length, 1, 'فني جديد يفتح الطلب'); assert.equal(d.requests.r.status, 'open');
  assert.deepEqual([...d.requests.r.notified].sort(), ['w1', 'w2']);
});

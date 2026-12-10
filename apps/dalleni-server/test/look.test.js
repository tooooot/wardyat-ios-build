// «اطّلع قبل القرار»: مهمة السكرتير تحمل روابط الطلب كاملاً وملف الفني والعميل والمحل
process.env.EXPANSION = '0';
const test = require('node:test'); const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
process.env.DB_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dl-look-')), 'db.json');
const store = require('../lib/store'); const tasks = require('../lib/tasks');

test('lookOf: الطلب، والفني (حتى بعد سحبه)، والعميل، والمحل', () => {
  const d = store.data();
  d.users = { c1: { id: 'c1', name: 'هند' } };
  d.partners = { p1: { id: 'p1', name: 'محل الشروق' } };
  d.workers = { w1: { id: 'w1', name: 'سالم', partnerId: 'p1' } };
  d.requests = { r1: { id: 'r1', customerId: 'c1', status: 'waiting', dropped: [{ workerId: 'w1', at: 1 }] } };
  const l = tasks.lookOf({ id: 'open:r1', fix: { op: 'call' } }, true);
  assert.deepEqual(l.map((x) => x.go), ['case:r1', 'person:worker:w1:سالم', 'person:customer:c1:هند', 'person:shop:p1:محل الشروق']);
  assert.equal(tasks.lookOf({ id: 'x', alts: [{ go: 'request:r1' }] }, false).length, 3, 'المشرف لا يرى ملف العميل');
  assert.deepEqual(tasks.lookOf({ id: 'sup:v1' }, true), [], 'مهمة بلا طلب');
});

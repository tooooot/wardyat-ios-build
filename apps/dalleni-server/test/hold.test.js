const test = require('node:test'); const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
process.env.DB_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hd-')), 'db.json'); process.env.ADMIN_KEY = 'k';
delete process.env.HOLD_UNREGISTERED;   // هذا الاختبار يفحص الوقف نفسه
const store = require('../lib/store'); const outbox = require('../lib/outbox');
test('محلات الخرائط موقوفة افتراضياً، والمسجّلة تعمل، والرفع بالإعداد', async () => {
  const d = store.data(); d.settings = {}; d.outbox = [];
  const maps = { id: 's1', name: 'محل', phone: '966500000001', status: 'unreached', craft: 'plumbing' };
  const reg = { id: 's2', name: 'مسجل', phone: '966500000002', status: 'responsible', craft: 'plumbing' };
  assert.equal(outbox.held(maps), true); assert.equal(outbox.held(reg), false);
  const e = await outbox.sendShopRequest({ shop: maps, referral: { token: 't' }, request: { id: 'r' }, craftName: 'سباكة' });
  assert.equal(e.held, true); assert.ok(!e.manual && !e.live);
  d.settings.holdUnregistered = false; assert.equal(outbox.held(maps), false);
});

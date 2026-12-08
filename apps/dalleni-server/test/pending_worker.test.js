// من حوّل حسابه إلى فني من داخل التطبيق يظهر في «اليوم» للمدير، ويختفي بالتوثيق أو الإيقاف
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
process.env.DB_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dl-pend-')), 'db.json');
const store = require('../lib/store'); const actions = require('../lib/actions');
const sc = { inScope: () => true, userInScope: () => true };
const card = () => actions.compute({ role: 'owner', name: '' }, sc).cards.find((c) => c.key === 'workers');

test('فني من التطبيق ينتظر التوثيق يظهر للمدير', () => {
  const d = store.data();
  d.workers.a = { id: 'a', name: 'من التطبيق', craft: 'ac', claimed: true, verified: false, createdAt: Date.now() - 3 * 864e5 };   // الجديد (يومان) له بطاقته «فني جديد»
  assert.equal(card().count, 1);
  d.workers.b = { id: 'b', name: 'اختبار', claimed: true, verified: false, test: true };
  d.workers.c = { id: 'c', name: 'أزاله محله', claimed: true, verified: false, partnerRemoved: 1 };
  d.workers.e = { id: 'e', name: 'موقوف', claimed: true, verified: false, suspendedAt: 1 };
  assert.equal(card().count, 1);
  d.workers.a.verified = true;
  assert.equal(card(), undefined);
});

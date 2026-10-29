// السلطات الثلاث: الكفيل والشيخ بعد اعتماد الإدارة يُدعَون عند وصول البلاغ للإدارة، يردّون برابط خاص بلا بيانات العميل، والردّ يُسجَّل في البلاغ
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-med-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', EXPANSION: '0' });
const store = require('../lib/store');
const tickets = require('../lib/tickets');
const mediation = require('../lib/mediation');
const norm = (x) => String(x || '').replace(/\D/g, '');

function setup() {
  const d = store.data();
  d.users.c1 = { id: 'c1', name: 'سرّي', phone: '966555111222' };
  d.workers.w1 = { id: 'w1', name: 'عبدالله', phone: '966555000009', verified: true, claimed: true };
  d.requests.q1 = { id: 'q1', customerId: 'c1', craft: 'ac', assignedWorkerId: 'w1', price: 150, status: 'done', warrantyUntil: Date.now() + 86400e3 };
  mediation.setAuthorities(d.workers.w1, { nationality: 'سوداني', elderName: 'الشيخ عمر', elderPhone: '0555333444', sponsorName: 'الكفيل سعد', sponsorPhone: '0555777888' }, (x) => '966' + norm(x).slice(-9));
  return d;
}

test('الشيخ والكفيل لا يُدعَيان قبل اعتماد الإدارة، ويُدعَيان بعده عند وصول البلاغ للإدارة', () => {
  const d = setup(); const w = d.workers.w1;
  const ch = mediation.chain(w); assert.deepEqual(ch.map((c) => c.role), ['shop', 'sponsor', 'elder']); assert.equal(ch[2].status, 'pending');
  const t0 = tickets.open({ requestId: 'q1', reporter: 'customer', category: 'quality', text: 'عاد الخلل، جوالي 0555111222' }).ticket;
  assert.equal(t0.status, 'open_admin'); assert.equal((t0.mediation || []).length, 0);       // لا محل: مباشرة للإدارة، لكن الوسطاء غير معتمدين
  mediation.approve(w.elderId); mediation.approve(w.sponsorMediatorId);
  tickets.escalate(t0.id, 'system'); mediation.begin(t0);
  assert.deepEqual(t0.mediation.map((x) => x.role).sort(), ['elder', 'sponsor']);
});

test('الوسيط يرى القضية بلا بيانات العميل ويردّ، فيُسجَّل في البلاغ وتُحصى رفضاته', () => {
  const d = store.data(); const w = d.workers.w1; const t = Object.values(tickets.all())[0];
  const m = mediation.byToken(d.mediators[w.elderId].token);
  const cs = mediation.casesFor(m); assert.equal(cs.length, 1);
  const dump = JSON.stringify(cs); assert.ok(!dump.includes('سرّي') && !dump.includes('555111222') && !dump.includes('جوالي'));
  assert.equal(mediation.answer(m, t.id, { outcome: 'xx' }).ok, false);
  assert.equal(mediation.answer(m, t.id, { outcome: 'refused', note: 'رفض' }).ok, true);
  assert.equal(w.mediationRefusals, 1); assert.match(t.log[t.log.length - 1].text, /شيخ الجالية/);
  const av = mediation.adminView(); assert.equal(av.cases[0].chain.find((c) => c.role === 'elder').answer.note, 'رفض');
  assert.ok(av.cases[0].chain.find((c) => c.role === 'sponsor').wa.startsWith('https://wa.me/'));
});

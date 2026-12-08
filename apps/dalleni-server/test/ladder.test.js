process.env.EXPANSION = '0';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-lad-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), DEV_OTP: '1', ADMIN_KEY: 'k', BASE_URL: 'http://t' });
const store = require('../lib/store'); const tickets = require('../lib/tickets'); const casefile = require('../lib/casefile');
const d = store.data();

Object.assign(d, {
  users: { c: { id: 'c', name: 'عميل' }, s: { id: 's', name: 'محل' }, e: { id: 'e', name: 'كفيل' }, a: { id: 'a', name: 'مشرف', email: 'a@t', emailVerified: true } },
  staff: { h: { name: 'مشرف', role: 'area', email: 'a@t', districts: [] } },
  shops: { sh: { id: 'sh', supervisorId: 'h' } },
  partners: { p: { id: 'p', userId: 's', name: 'محل', status: 'active', shopId: 'sh' } },
  establishments: { es: { id: 'es', userId: 'e', name: 'مؤسسة' } },
  workers: { w: { id: 'w', name: 'فني', partnerId: 'p', estId: 'es' } },
  requests: { r: { id: 'r', customerId: 'c', assignedWorkerId: 'w', craft: 'ac', status: 'working', createdAt: Date.now(), events: [] } },
});

test('السلّم: المحل ← بديل أو تعويض ← مشرف الحي يقترح ← المالك', () => {
  const t = tickets.open({ requestId: 'r', reporter: 'customer', category: 'quality', text: 'رجع الخلل' }).ticket;
  assert.equal(t.status, 'open_supervisor');
  const p = d.partners.p;
  assert.ok(tickets.supervisorResolve(p, t.id, { action: 'redo_same' }).ok);
  assert.ok(tickets.escalate(t.id, 'customer').ok);
  assert.equal(t.status, 'open_supervisor'); assert.equal(t.noSame, true);
  assert.equal(tickets.supervisorResolve(p, t.id, { action: 'redo_same' }).ok, false);   // لا يعود الفني نفسه
  t.dueAt = Date.now() - 1; tickets.sweep();
  assert.equal(t.status, 'open_area'); assert.ok(t.dueAt - Date.now() > 23 * 3600e3);
  assert.equal(tickets.propose(t.id, { action: 'refund', amount: 9999 }).ok, false);
  assert.ok(tickets.propose(t.id, { action: 'refund', amount: 50 }, 'مشرف').ok);
  assert.equal(t.status, 'open_admin'); assert.equal(t.proposal.amount, 50); assert.equal(t.resolution && t.resolution.by, 'supervisor');   // المشرف اقترح ولم يقرر
});

test('مهلة مشرف الحي تنتهي فيصل المالك', () => {
  const t = Object.values(tickets.all())[0]; t.status = 'open_area'; t.dueAt = Date.now() - 1; tickets.sweep();
  assert.equal(t.status, 'open_admin');
});

test('الكفيل يرى محادثة عامله وقائمتها، ولا يكتب إلا بإذن', () => {
  const c = casefile.open(d.users.e, 'r'); assert.equal(c.role, 'e');
  assert.equal(casefile.view(c).canNote, false); assert.equal(casefile.view(c).canSend, false);
  assert.equal(casefile.post(c, { text: 'ملاحظتي' }).ok, false);
  const list = casefile.threads(d.users.e); assert.equal(list.length, 1); assert.equal(list[0].tone, 'escalated');
  d.establishments.es.canWrite = true;
  const c2 = casefile.open(d.users.e, 'r'); assert.ok(casefile.post(c2, { text: 'ملاحظتي' }).ok);
  assert.equal(casefile.threads(d.users.c).length, 0);
});

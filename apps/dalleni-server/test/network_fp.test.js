const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
process.env.DB_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fp-')), 'db.json');
process.env.ADMIN_KEY = 'k';
const store = require('../lib/store'); const network = require('../lib/network');

const WV = 'Mozilla/5.0 (Linux; Android 14; SM-S928B Build/UP1A.231005.007; wv) AppleWebKit/537.36 Version/4.0 Chrome/120.0 Mobile Safari/537.36';
const WV2 = 'Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A; wv) AppleWebKit/537.36 Version/4.0 Chrome/120.0 Mobile Safari/537.36';
const CH = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36';
const mkInv = (id) => ({ id, token: id.padEnd(32, 'a'), type: 'supervisor', name: 'مشرف ' + id, phone: '9665500' + id.length + '000', by: { type: 'owner', id: 'owner', name: 'إدارة معلم' }, createdAt: Date.now(), sentAt: Date.now(), expiresAt: Date.now() + 1e9 });
const user = (id, email) => { const u = { id, role: 'customer', name: id, email, emailVerified: true, createdAt: Date.now() + 5 }; store.data().users[id] = u; return u; };
const claims = (u) => ({ email: u.email, email_verified: true });
const ident = () => null;

test('بصمة الجهاز: تطابق كامل ووحيد يربط تلقائياً مشرفاً بلا رابط', () => {
  const d = store.data(); d.users = {}; d.invites = { a1: mkInv('a1') }; d.staff = {};
  network.open(d.invites.a1.token, WV, '5.5.5.5');                    // ضغط الرابط من متصفح واتساب
  const u = user('u1', 'cand@example.com');
  network.noteLogin(u, '5.5.5.5', WV);                                  // فتح التطبيق على الجهاز نفسه
  assert.equal(network.fpMatch(u, d.invites.a1), 'strong');
  const inv = network.autoBind(u, claims(u), { identityFor: ident, ua: WV });
  assert.ok(inv && inv.doneAt && inv.userId === 'u1' && inv.autoLinked.how === 'device');
  assert.ok(Object.values(d.staff).some((s) => s.email === 'cand@example.com' && s.role === 'area'));
});

test('لا ربط تلقائي: شبكة مطابقة بلا جهاز، أو كروم مخفي الطراز، أو دعوتان مطابقتان', () => {
  const d = store.data(); d.users = {}; d.invites = { b1: mkInv('b1') }; d.staff = {};
  network.open(d.invites.b1.token, WV, '6.6.6.6');
  const other = user('u2', 'other@example.com'); network.noteLogin(other, '6.6.6.6', WV2);   // جهاز آخر على الشبكة نفسها
  assert.equal(network.fpMatch(other, d.invites.b1), 'weak'); assert.equal(network.autoBind(other, claims(other), { identityFor: ident }), null);
  const chrome = user('u3', 'c@example.com'); network.noteLogin(chrome, '6.6.6.6', CH);
  network.open(d.invites.b1.token, CH, '7.7.7.7'); const c2 = user('u4', 'c2@example.com'); network.noteLogin(c2, '7.7.7.7', CH);
  assert.notEqual(network.fpMatch(c2, d.invites.b1), 'strong');                                  // الطراز مخفي: ضعيف فقط
  d.invites.b2 = mkInv('b2'); network.open(d.invites.b2.token, WV, '6.6.6.6');
  const both = user('u5', 'd@example.com'); network.noteLogin(both, '6.6.6.6', WV);
  assert.equal(network.autoBind(both, claims(both), { identityFor: ident }), null);              // دعوتان تطابقانه: لا تخمين
});

test('المرشحون للمدير يُرتَّبون بالتطابق، والربط اليدوي يعمل', () => {
  const d = store.data(); d.users = {}; d.invites = { c1: mkInv('c1') }; d.staff = {};
  network.open(d.invites.c1.token, WV, '8.8.8.8');
  const weak = user('w1', 'w@example.com'); network.noteLogin(weak, '8.8.8.8', WV2);
  const none = user('n1', 'n@example.com');
  const list = network.followList({ type: 'owner', id: 'owner', name: 'إدارة معلم' }).items.find((x) => x.id === 'c1');
  assert.deepEqual(list.candidates.map((c) => c.match), ['weak', 'none']);
  assert.equal(network.linkUser('c1', 'nope', ident).error != null, true);
  const r = network.linkUser('c1', 'w1', ident); assert.ok(r.ok && r.inv.autoLinked.how === 'owner');
  assert.equal(network.followList({ type: 'supervisor', id: 'x', name: 'م' }).items.every((x) => x.candidates.length === 0), true);
});

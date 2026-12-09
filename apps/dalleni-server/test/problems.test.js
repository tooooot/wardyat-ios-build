const test = require('node:test'); const assert = require('assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const problems = require('../lib/problems'); const devdiag = require('../lib/devdiag');

test('التنبيه: ما يهم فقط، بلا تكرار', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-')); const sent = []; problems.init(dir, (m) => sent.push(m));
  const d = { did: 'dev12345', model: 'SM-X', os: 'Android 16', user: { name: 'سعد' } };
  const ev = (k, m, s = 'app') => problems.event(d, { t: Date.now(), s, k, m });
  for (let i = 0; i < 9; i++) ev('api_err', 'POST /api/stream/ticket network 20ms');   // الخلفية: صمت
  for (let i = 0; i < 5; i++) ev('api_err', 'GET /api/o network 28718488ms');   // جوال نائم: صمت
  ev('api_fail', 'GET /api/me 401 5ms سجّل الدخول أولاً');
  ev('api_fail', 'POST /api/x 409 5ms مرفوض');
  assert.strictEqual(sent.length, 0);
  ev('api_fail', 'POST /api/x 409 5ms مرفوض'); ev('api_fail', 'POST /api/x 409 5ms مرفوض');
  assert.strictEqual(sent.length, 1); assert.match(sent[0].title, /عالق/); assert.match(sent[0].body, /سعد · SM-X Android 16/);
  ev('api_fail', 'POST /api/y 502 9ms Bad gateway'); ev('api_fail', 'POST /api/y 502 9ms Bad gateway');
  assert.strictEqual(sent.length, 2);
  ev('slow', 'GET /api/a 6000ms'); ev('slow', 'GET /api/a 7000ms'); ev('api_err', 'GET /api/a network 20000ms');
  assert.strictEqual(sent.length, 3);
  assert.strictEqual(problems.crash('عطل', 'ok perm=whileInUse', 'x'), false);
  assert.strictEqual(problems.crash('عطل', 'Null check operator', 'x'), true);
  assert.strictEqual(problems.event(d, { t: Date.now() - 3600e3, s: 'app', k: 'js_err', m: 'قديم' }), false);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'problems.jsonl'), 'utf8').trim().split('\n').length, 4);
});

test('نوع الجهاز من متصفحه', () => {
  assert.deepStrictEqual(devdiag.fromUa('Mozilla/5.0 (Linux; Android 16; SM-S928B Build/X; wv)'), { os: 'Android 16', model: 'SM-S928B' });
  assert.deepStrictEqual(devdiag.fromUa('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)'), { model: 'iPhone', os: 'iOS 18.1' });
});

test('دعوة فُتحت ولم تصل: تنبيه واحد يقول أين توقف', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-')); const sent = []; problems.init(dir, (m) => sent.push(m));
  const now = Date.now(); const inv = { id: 'i1', name: 'منى', phone: '966500000000', openedAt: now - 11 * 60e3, expiresAt: now + 864e5,
    evidence: [{ k: 'web_open', ua: 'Mozilla/5.0 (iPhone)' }, { k: 'app_open', ua: 'Mozilla/5.0 (Linux; Android 17)' }] };
  assert.strictEqual(problems.stalled([{ ...inv, openedAt: now - 60e3 }], now), false);
  assert.strictEqual(problems.stalled([inv], now), true);
  assert.strictEqual(problems.stalled([inv], now + 60e3), false);
  assert.strictEqual(sent.length, 1); assert.match(sent[0].title, /منى/); assert.match(sent[0].body, /لم يصل للتطبيق \(آيفون\)/);
});

// «السكرتير» يلاحق صاحب الدور بإشعار: أول ظهور، ثم تذكير بحسب الأهمية، ويسكت حين تُحل، ولا غير عاجل ليلاً
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-sec-'));
process.env.DB_FILE = path.join(dir, 'db.json');
const sec = require('../lib/secretary');
const H = 3600e3; const noon = Date.UTC(2026, 11, 10, 9);   // 12 ظهراً بالسعودية
let items = [{ id: 't1', sev: 'warn', what: 'محل ينتظر', todo: 'اقبله' }];
const rc = [{ key: 'p:1', userId: 'u1', items: () => items }];

test('أول ظهور إشعار، ولا تكرار قبل المدة، ثم تذكير', () => {
  const sent = []; const ping = (u, m) => sent.push(m);
  sec.tick(rc, ping, noon); assert.equal(sent.length, 1); assert.match(sent[0].title, /السكرتير: محل ينتظر/); assert.equal(sent[0].body, 'اقبله');
  sec.tick(rc, ping, noon + H); assert.equal(sent.length, 1);
  sec.tick(rc, ping, noon + 4 * H + 1); assert.equal(sent.length, 2); assert.match(sent[1].title, /تذكير/);
});

test('غير العاجل لا يُرسل ليلاً، والعاجل يُرسل', () => {
  const sent = []; const ping = (u, m) => sent.push(m); const night = Date.UTC(2026, 11, 10, 22);   // 1 فجراً
  items = [{ id: 't2', sev: 'info', what: 'أ', todo: 'ب' }]; sec.tick(rc, ping, night); assert.equal(sent.length, 0);
  items = [{ id: 't3', sev: 'critical', what: 'عاجل', todo: 'ج' }]; sec.tick(rc, ping, night); assert.equal(sent.length, 1); assert.equal(sent[0].urgent, true);
});

test('الإدارة: أول ظهور صامت (يرسله actionsTick)، والتذكير من السكرتير', () => {
  const sent = []; const ping = (u, m) => sent.push(m);
  const st = [{ key: 'u:1', userId: 'u9', silentFirst: true, items: () => [{ id: 'x', sev: 'critical', what: 'و', todo: 'ز' }] }];
  sec.tick(st, ping, noon); assert.equal(sent.length, 0);
  sec.tick(st, ping, noon + H + 1); assert.equal(sent.length, 1);
});

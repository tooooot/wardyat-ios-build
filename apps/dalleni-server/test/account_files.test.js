// حذف الحساب يمسح ملفات الصوت والصور وتقرير الفني، لا السطر وحده
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-acc-'));
process.env.DB_FILE = path.join(dir, 'db.json');
const store = require('../lib/store'); const account = require('../lib/account');

const chat = path.join(dir, 'chat'); fs.mkdirSync(chat);
const put = (n) => { fs.writeFileSync(path.join(chat, n), 'x'); return n; };
const has = (n) => fs.existsSync(path.join(chat, n));

test('العميل: كل ملفات طلبه. الفني: تقريره ومحادثة طلبه', () => {
  store.load(); const d = store.data();
  d.users = { c: { id: 'c' }, t: { id: 't' } };
  d.workers = { w1: { id: 'w1', userId: 't' } };
  d.requests = {
    a: { id: 'a', customerId: 'c', status: 'done', lat: 21.5, lng: 39.1, chat: [{ voice: put('cv-a.m4a'), sec: 3 }], report: { workerId: 'w9', voice: put('cv-ar.m4a'), photo: put('cp-ar.jpg'), text: 'نص', result: 'done' }, notes: [{ voice: put('cv-an.m4a') }] },
    b: { id: 'b', customerId: 'z', status: 'done', assignedWorkerId: 'w1', lat: 21.5, lng: 39.1, chat: [{ photo: put('cp-b.jpg') }], report: { workerId: 'w1', voice: put('cv-br.m4a'), text: 'نص', result: 'half' }, notes: [{ voice: put('cv-bn.m4a') }] },
  };
  account.remove(d.users.c);
  for (const n of ['cv-a.m4a', 'cv-ar.m4a', 'cp-ar.jpg', 'cv-an.m4a']) assert.equal(has(n), false, n);
  assert.equal(d.requests.a.report.result, 'done'); assert.equal(d.requests.a.report.text, ''); assert.equal(d.requests.a.notes, undefined);
  assert.equal(has('cp-b.jpg'), true);
  account.remove(d.users.t);
  assert.equal(has('cp-b.jpg'), false); assert.equal(has('cv-br.m4a'), false);
  assert.equal(has('cv-bn.m4a'), true);   // ملاحظة المحل ليست للفني
});

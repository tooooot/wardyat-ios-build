'use strict';
// جلسات اختبار التلاوة (مؤقت): صفحة tl-test برابط فيه مفتاح سرّي تسجّل صوت صاحب الاختبار وسجلّ التظليل لتحليلهما. لا علاقة له بالمستخدمين.
const fs = require('fs'), path = require('path');
exports.mount = function (ctx) {
  const DIR = path.join(ctx.DATA_DIR, 'tltest'); try { fs.mkdirSync(DIR, { recursive: true }); } catch (_) {}
  const KEYF = path.join(ctx.DATA_DIR, 'tltest_key.txt'), MAX = 40 * 1024 * 1024, CAP = 600 * 1024 * 1024;
  const key = () => { try { return fs.readFileSync(KEYF, 'utf8').trim(); } catch (_) { return ''; } };
  const size = () => { let n = 0; try { for (const f of fs.readdirSync(DIR)) n += fs.statSync(path.join(DIR, f)).size; } catch (_) {} return n; };
  return async function (req, res, url, p) {
    if (p !== '/api/tltest/up') return false;
    const q = url.searchParams, K = key();
    const isLog = q.get('part') === 'log';   // السجل النصي (بلا صوت) مفتوح بلا مفتاح لسهولة الاختبار؛ الصوت يحتاج المفتاح
    if (req.method !== 'POST' || (!isLog && (!K || q.get('key') !== K))) { res.writeHead(403); return res.end('no'); }
    const sid = String(q.get('sid') || '').replace(/[^\w-]/g, '').slice(0, 40), part = q.get('part') === 'log' ? 'json' : 'webm';
    if (sid.length < 6 || size() > CAP) { res.writeHead(400); return res.end('bad'); }
    const chunks = []; let n = 0;
    for await (const c of req) { n += c.length; if (n > (isLog ? 2 * 1024 * 1024 : MAX)) { res.writeHead(413); return res.end('big'); } chunks.push(c); }
    fs.writeFileSync(path.join(DIR, sid + '.' + part), Buffer.concat(chunks));
    res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true,"bytes":' + n + '}');
  };
};

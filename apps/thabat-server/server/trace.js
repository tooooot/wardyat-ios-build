'use strict';
// مراقبة مؤقتة لتشخيص ربط الدعوة: تعمل فقط ما دام DATA_DIR/trace_until (وقت بالملّي ثانية) في المستقبل.
// لا تسجّل أسماء ولا بريداً ولا رموز دعوة/جلسة ولا أجسام الطلبات (فقط رسالة الخطأ وأنواع أحداث التشخيص).
const fs = require('fs'), path = require('path'), crypto = require('crypto');
exports.mount = function ({ DATA_DIR, db }) {
  const FLAG = path.join(DATA_DIR, 'trace_until'), LOG = path.join(DATA_DIR, 'diag', 'trace.log');
  const sha = v => crypto.createHash('sha256').update(String(v)).digest('hex');
  let until = 0, read = 0;
  const on = () => { const n = Date.now(); if (n - read > 5000) { read = n; try { until = +fs.readFileSync(FLAG, 'utf8').trim() || 0; } catch (_) { until = 0; } } return n < until; };
  return function trace(req, res) {
    try {
      if (!on()) return;
      const raw = String(req.url || ''), p = raw.split('?')[0];
      if (!/^\/(api\/|i\/|r\/|auth\/|\.well-known\/)/.test(p)) return;
      const ua = String(req.headers['user-agent'] || '');
      const dev = /iPad|Macintosh.*Mobile/.test(ua) ? 'ipad' : /iPhone/.test(ua) ? 'iphone' : /Android/.test(ua) ? 'android' : /Macintosh/.test(ua) ? 'mac/ipad' : 'other';
      const app = /; wv\)/.test(ua) || (/iPhone|iPad|Macintosh/.test(ua) && !/Safari\//.test(ua)) ? 'app' : 'browser';
      const net = sha(req.headers['cf-connecting-ip'] || req.socket.remoteAddress).slice(0, 5);
      const h = req.headers['x-session'], s = h && db.sessions.find(x => x.h === sha(h)), a = s && db.accounts.find(x => x.id === s.aid);
      const safe = p.replace(/^\/(i|r)\/[\w-]+/, '/$1/*').replace(/(\/(invites|join|joins)\/)[\w-]+/, '$1*').slice(0, 80);
      let err = '';
      const end = res.end;
      res.end = function (c, ...r) {
        try { if (res.statusCode >= 400 && c) err = String(JSON.parse(String(c)).error || '').slice(0, 80); } catch (_) {}
        try { fs.appendFile(LOG, JSON.stringify({ t: new Date().toISOString(), dev, app, net, who: a ? `${a.id}:${a.role || '-'}:${(a.profiles || []).length}` : h ? 'bad-session' : '-', m: req.method, p: safe, st: res.statusCode, ...(err ? { err } : {}) }) + '\n', () => {}); } catch (_) {}
        return end.call(this, c, ...r);
      };
    } catch (_) {}
  };
};

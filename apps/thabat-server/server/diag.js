'use strict';
// التشخيص: يستقبل تقارير مجهولة من أجهزة المستخدمين (بلا نص ولا صوت ولا بريد) ويلخّصها لتشخيص ما يخصّ أجهزة بعينها.
const fs = require('fs'), path = require('path');
exports.mount = function (ctx) {
  const DIR = path.join(ctx.DATA_DIR, 'diag'); try { fs.mkdirSync(DIR, { recursive: true }); } catch (_) {}
  const HITS = new Map(), RECH = new Map();
  const purge = () => { try { const keep = new Set([0, 1, 2].map(i => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - i); return d.toISOString().slice(0, 7) + '.jsonl'; })); for (const f of fs.readdirSync(DIR)) if (f.endsWith('.jsonl') && !keep.has(f)) fs.unlinkSync(path.join(DIR, f)); } catch (_) {} };   // تُحذف التقارير الأقدم من نحو 90 يوماً
  purge(); setInterval(purge, 864e5).unref();
  const cut = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').slice(0, n);
  const KINDS = new Set(['js_error', 'promise_error', 'api_fail', 'audio_error', 'audio_blocked', 'audio_route', 'mic_fail', 'signin_loop', 'auth_click', 'tap_storm', 'ping', 'rec_fail', 'sr_fail', 'note', 'n_stall', 'n_page']);
  const file = () => path.join(DIR, new Date().toISOString().slice(0, 7) + '.jsonl');
  function clean(b) {
    if (!b || typeof b !== 'object') return null;
    const did = cut(b.did, 40).replace(/[^\w-]/g, ''); if (did.length < 8) return null;
    const i = b.info && typeof b.info === 'object' ? b.info : {};
    const info = { ua: cut(i.ua, 220), model: cut(i.model, 60), os: cut(i.os, 30), native: !!i.native, app: cut(i.app, 24), scr: cut(i.scr, 20), lang: cut(i.lang, 12), net: cut(i.net, 12), mic: cut(i.mic, 12), page: cut(i.page, 24) };
    const evs = (Array.isArray(b.events) ? b.events : []).slice(0, 30).filter(e => e && KINDS.has(e.k)).map(e => ({ k: e.k, t: Number(e.t) || 0, msg: cut(e.msg, 200), d: cut(e.d, 200), at: cut(e.at, 40) }));
    const steps = (Array.isArray(b.steps) ? b.steps : []).slice(-40).map(s => ({ t: Number(s.t) || 0, a: cut(s.a, 14), x: cut(s.x, 40) }));
    return { did, info, events: evs, steps };
  }
  function read(days) {
    const out = [], from = Date.now() - days * 864e5;
    let files = []; try { files = fs.readdirSync(DIR).filter(f => f.endsWith('.jsonl')).sort().slice(-2); } catch (_) {}
    for (const f of files) for (const l of fs.readFileSync(path.join(DIR, f), 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); if (r.ts >= from) out.push(r); } catch (_) {} }
    return out;
  }
  function summarize(days) {
    const by = {};
    for (const r of read(days)) {
      const d = by[r.did] || (by[r.did] = { did: r.did, info: r.info, first: r.ts, last: r.ts, reports: 0, kinds: {}, samples: {}, lastSteps: [] });
      d.info = r.info; d.last = r.ts; d.reports++; if (r.steps.length) d.lastSteps = r.steps;
      for (const e of r.events) { d.kinds[e.k] = (d.kinds[e.k] || 0) + 1; (d.samples[e.k] = d.samples[e.k] || []).length < 3 && d.samples[e.k].push((e.msg || e.d || '') + (e.at ? ' @' + e.at : '')); }
    }
    const HARD = ['js_error', 'promise_error', 'api_fail', 'audio_error', 'audio_blocked', 'mic_fail', 'signin_loop', 'rec_fail', 'sr_fail'], SOFT = ['tap_storm', 'n_stall'];
    const devices = Object.values(by).map(d => {
      const hard = HARD.filter(k => d.kinds[k]), soft = SOFT.filter(k => d.kinds[k]);
      return { ...d, status: hard.length ? 'عطل مؤكد' : soft.length ? 'سلوك مريب' : Object.keys(d.kinds).filter(k => k !== 'ping').length ? 'ملاحظات' : 'سليم/بيانات قليلة', hard, soft };
    }).sort((a, b) => b.last - a.last);
    const groups = {};
    for (const d of devices) for (const k of d.hard.concat(d.soft)) { const g = groups[k] || (groups[k] = { kind: k, devices: [] }); g.devices.push(d.info.model || d.info.ua.slice(0, 40)); }
    const recurring = Object.values(groups).filter(g => new Set(g.devices).size >= 2).map(g => ({ kind: g.kind, devices: [...new Set(g.devices)] }));
    return { days, devices, recurring };
  }
  return async function handle(req, res, url, p) {
    if (p === '/api/diag' && req.method === 'POST') {
      const ip = String(req.headers['cf-connecting-ip'] || req.socket.remoteAddress), now = Date.now();
      const h = (HITS.get(ip) || []).filter(t => now - t < 600e3); h.push(now); HITS.set(ip, h); if (HITS.size > 4000) HITS.clear();
      if (h.length > 40) return ctx.send(res, 429, { ok: false });
      let b; try { b = await ctx.readBody(req); } catch (_) { return ctx.send(res, 400, { ok: false }); }
      const c = clean(b); if (!c || (!c.events.length && !c.steps.length)) return ctx.send(res, 200, { ok: true });
      fs.appendFile(file(), JSON.stringify({ ts: now, ...c }) + '\n', () => {});
      return ctx.send(res, 200, { ok: true });
    }
    // تسجيلات اختبار يرفعها المالك من وضع الاختبار (صوته هو): حدّ حجم وعدد، وقراءتها بالتوكن فقط
    if (p === '/api/diag/rec' && req.method === 'POST') {
      const ip = String(req.headers['cf-connecting-ip'] || req.socket.remoteAddress), now = Date.now();
      const h = (RECH.get(ip) || []).filter(t => now - t < 3600e3); h.push(now); RECH.set(ip, h); if (RECH.size > 500) RECH.clear();
      if (h.length > 15) return ctx.send(res, 429, { ok: false });
      const did = cut(url.searchParams.get('did'), 40).replace(/[^\w-]/g, ''), pg = String(+url.searchParams.get('page') || 0), note = cut(url.searchParams.get('note'), 30).replace(/[^\w\u0600-\u06ff-]/g, '');
      if (did.length < 8) return ctx.send(res, 400, { ok: false });
      const RD = path.join(DIR, 'rec'); try { fs.mkdirSync(RD, { recursive: true }); } catch (_) {}
      let tot = 0; try { for (const f of fs.readdirSync(RD)) tot += fs.statSync(path.join(RD, f)).size; } catch (_) {}
      if (tot > 600e6) return ctx.send(res, 507, { ok: false, error: 'مساحة التسجيلات ممتلئة' });
      const name = `${now}_${did}_p${pg}${note ? '_' + note : ''}.wav`, out = fs.createWriteStream(path.join(RD, name));
      let n = 0, bad = false;
      req.on('data', c => { n += c.length; if (n > 40e6) { bad = true; req.destroy(); out.destroy(); } else out.write(c); });
      req.on('end', () => { out.end(); if (bad) return; ctx.send(res, 200, { ok: true, name, bytes: n }); });
      req.on('error', () => { try { out.destroy(); } catch (_) {} });
      return;
    }
    if (p === '/api/diag/recs' && req.method === 'GET') {
      const tok = process.env.DIAG_TOKEN || '';
      if (!tok || req.headers['x-diag-token'] !== tok) return ctx.send(res, 401, { error: 'غير مصرّح' });
      let fl = []; try { fl = fs.readdirSync(path.join(DIR, 'rec')); } catch (_) {}
      return ctx.send(res, 200, { files: fl.sort() });
    }
    if (p === '/api/diag/summary' && req.method === 'GET') {
      const tok = process.env.DIAG_TOKEN || '';
      if (!tok || req.headers['x-diag-token'] !== tok) return ctx.send(res, 401, { error: 'غير مصرّح' });
      return ctx.send(res, 200, summarize(Math.max(1, Math.min(60, +url.searchParams.get('days') || 14))));
    }
    return false;
  };
};

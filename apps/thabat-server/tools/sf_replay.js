'use strict';
// يحوّل مخرجات متعرّف آبل (sf_*.jsonl) إلى سجل جلسة ويعيد تشغيله على منطق التتبع: node tools/sf_replay.js <ملف.jsonl> [--legacy]
const fs = require('fs'), path = require('path');
const { replay } = require('../tests/replay.js'), { norm } = require('../site/common.js');
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tests', 'fixtures', 'tl_session_p56.json'))).log[0];
const rows = fs.readFileSync(process.argv[2], 'utf8').split('\n').filter(l => l.startsWith('{')).map(l => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean);
const log = [fx, ...rows.filter(r => r.k === 'res').map(r => ({ k: 'res', t: r.t, w: norm(r.w), fin: r.fin ? 1 : 0 }))];
const res = rows.filter(r => r.k === 'res'), last = res[res.length - 1];
const out = replay(log, { legacy: process.argv.includes('--legacy') });
// أطول فجوة بين تغيّر النص (ث)
let gap = 0, prev = res[0] ? res[0].t : 0, pw = ''; for (const r of res) { if (r.w !== pw) { gap = Math.max(gap, r.t - prev); prev = r.t; pw = r.w; } }
console.log(JSON.stringify({ ...out, results: res.length, words_heard: last ? norm(last.w).split(' ').filter(Boolean).length : 0, max_gap_s: +(gap / 1000).toFixed(1), last_t_s: last ? +(last.t / 1000).toFixed(1) : 0 }));

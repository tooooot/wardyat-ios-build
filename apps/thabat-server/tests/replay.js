'use strict';
// إعادة تشغيل جلسة تلاوة مسجَّلة (سجلّ ما سمعه المتعرّف) على منطق التغذية نفسه محلياً: يقيس العلامات الحمراء والقفزات بلا جهاز.
// الاستعمال: node tests/replay.js <sid> [--policy=X]   (الجلسة من data/tltest/<sid>.json)
const fs = require('fs'), path = require('path');
const { liveAlign2, resync } = require('../site/tl2.js');
function replay(log, opt) {
  opt = opt || {};
  const E = (log[0].words || []).map((w, i) => ({ w, v: (log[0].vw || [])[i] ? 1 : 0 }));
  const st = { pos: 0, used: 0, bad: 0 }; let stall = 0, prevLen = 0, lastH = [];
  const red = new Set(), soft = new Set(), jumps = []; let kinds = { wrongArr: 0, wrongErr: 0, skipErr: 0 };
  const feed = (H, fin) => {
    lastH = H;
    for (let g = 0; g < 40; g++) {
      const r = liveAlign2(E, st, H, fin || st.pos >= E.length - 3, { tol: 1 });
      r.hits.forEach(i => { if (r.wrong.includes(i)) { red.add(i); kinds.wrongArr++; } else if (r.soft.includes(i)) soft.add(i); });
      if (r.hits.length) stall = 0; else stall += Math.max(0, H.length - prevLen); prevLen = H.length;
      if (r.err !== null || stall >= 2) {
        const rs = resync(E, st, H, { tol: 1 });
        if (rs) { for (let q = st.pos; q < rs.end; q++) if (!red.has(q)) soft.add(q); jumps.push([st.pos, rs.end]); st.pos = rs.end; st.used = H.length; st.bad = 0; stall = 0; break; }
      }
      if (r.err === null) break;
      const n = r.kind === 'wrong' ? 3 : 1;
      if (!opt.legacy) { for (let q = 0; q < n && r.err + q < E.length; q++) soft.add(r.err + q); }
      else for (let q = 0; q < n && r.err + q < E.length; q++) { red.add(r.err + q); if (r.kind === 'wrong') kinds.wrongErr++; else kinds.skipErr++; }
      st.pos = Math.min(E.length, r.err + n); st.bad = 0;
    }
  };
  for (const x of log) {
    if (x.k === 'res' && !x.__skip) { const H = x.w ? x.w.split(' ').filter(Boolean) : []; feed(H, !!x.fin); }
    if (x.k === 'sr_end' || (x.k === 'shim' && x.s === 'start_called')) { st.used = 0; st.bad = 0; lastH = []; prevLen = 0; stall = 0; }
  }
  return { redWords: [...red].sort((a, b) => a - b).map(i => i + ':' + E[i].w), n: E.length, reach: st.pos, red: red.size, soft: soft.size, jumps: jumps.length, kinds };
}
module.exports = { replay };
if (require.main === module) {
  const sid = process.argv[2], opt = { legacy: process.argv.includes('--legacy') };
  const log = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'tltest', sid + '.json'))).log;
  console.log(JSON.stringify(replay(log, opt)));
}

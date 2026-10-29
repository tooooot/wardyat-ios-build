// أرشفة الطلبات القديمة المنتهية خارج القاعدة الحيّة (تُبقي القاعدة صغيرة وسريعة): تُنقل إلى ملف شهري مضغوط
const fs = require('fs'); const path = require('path'); const zlib = require('zlib');
const store = require('./store');
const DAY = 24 * 3600 * 1000;
const dir = () => path.join(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', '..', 'data', 'db.json')), 'archive');
const ageDays = () => Number(process.env.ARCHIVE_AFTER_DAYS || 60);

function run(now = Date.now()) {
  const d = store.data(); const cut = now - ageDays() * DAY; const moved = {};
  for (const [id, r] of Object.entries(d.requests)) {
    if (r.test || !['done', 'cancelled'].includes(r.status)) continue;
    const at = r.doneAt || r.paidAt || r.createdAt; if (at > cut) continue;
    if ((d.fund && d.fund.claims || []).some((c) => c.requestId === id && c.status === 'open')) continue;
    if ((r.disputes || []).some((x) => !x.resolved)) continue;
    const key = new Date(at).toISOString().slice(0, 7); (moved[key] = moved[key] || {})[id] = r;
  }
  const n = Object.values(moved).reduce((a, m) => a + Object.keys(m).length, 0); if (!n) return 0;
  fs.mkdirSync(dir(), { recursive: true });
  for (const [key, reqs] of Object.entries(moved)) {
    const f = path.join(dir(), `requests-${key}.json.gz`); let cur = {};
    try { cur = JSON.parse(zlib.gunzipSync(fs.readFileSync(f)).toString()); } catch (e) {}
    Object.assign(cur, reqs); const tmp = f + '.tmp'; fs.writeFileSync(tmp, zlib.gzipSync(JSON.stringify(cur))); fs.renameSync(tmp, f);   // الكتابة أولاً ثم الحذف: لا ضياع عند عطل
  }
  for (const reqs of Object.values(moved)) for (const id of Object.keys(reqs)) { delete d.requests[id]; try { require('./server_hooks').forget(id); } catch (e) {} }
  store.save(); return n;
}
module.exports = { run, dir };

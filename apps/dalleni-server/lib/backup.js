// نسخ احتياطي من داخل الخادم نفسه (لا يعتمد على cron المضيف): ساعي (يُحتفظ بـ48) ويومي (30)، بعد التحقق من سلامة JSON
const fs = require('fs'); const path = require('path'); const zlib = require('zlib');
const dir = () => process.env.BACKUP_DIR || (fs.existsSync('/backups') ? '/backups' : path.join(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', '..', 'data', 'db.json')), 'backups'));
const src = () => process.env.DB_FILE || path.join(__dirname, '..', '..', 'data', 'db.json');
const stamp = (d = new Date()) => d.toISOString().slice(0, 16).replace(/[-:T]/g, '').replace(/^(\d{8})(\d{4})$/, '$1-$2');

function list(kind) { try { return fs.readdirSync(dir()).filter((f) => f.startsWith(`db-${kind}-`) && f.endsWith('.json.gz')).sort(); } catch (e) { return []; } }
function make(kind) {
  const raw = fs.readFileSync(src(), 'utf8'); JSON.parse(raw);                         // يُرفض الملف التالف فلا يحلّ محل نسخة سليمة
  fs.mkdirSync(dir(), { recursive: true });
  const name = `db-${kind}-${stamp()}.json.gz`; const tmp = path.join(dir(), `.${name}.tmp`);
  fs.writeFileSync(tmp, zlib.gzipSync(raw)); fs.renameSync(tmp, path.join(dir(), name));
  const keep = kind === 'hourly' ? 48 : 30; const all = list(kind); for (const f of all.slice(0, Math.max(0, all.length - keep))) { try { fs.unlinkSync(path.join(dir(), f)); } catch (e) {} }
  return name;
}
const ageMin = (f) => { try { return (Date.now() - fs.statSync(path.join(dir(), f)).mtimeMs) / 60000; } catch (e) { return Infinity; } };
function tick() {
  const out = [];
  const h = list('hourly').pop(); if (!h || ageMin(h) >= 60) out.push(make('hourly'));
  const d = list('daily').pop(); if (!d || ageMin(d) >= 24 * 60) out.push(make('daily'));
  return out;
}
function status() { const h = list('hourly').pop(); const d = list('daily').pop(); return { dir: dir(), hourly: list('hourly').length, daily: list('daily').length, lastHourly: h || null, lastDaily: d || null, lastAgeMin: h ? Math.round(ageMin(h)) : null }; }
module.exports = { tick, make, status, list, dir };

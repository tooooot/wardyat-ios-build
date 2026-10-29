// تخزين JSON بسيط وذري — كافٍ للمرحلة الأولى، ويُستبدل بقاعدة بيانات عند الحاجة
const fs = require('fs');
const path = require('path');

const FILE = process.env.DB_FILE || path.join(__dirname, '..', '..', 'data', 'db.json');
const EMPTY = () => ({
  users: {}, sessions: {}, workers: {}, shops: {}, requests: {}, referrals: {},
  otps: {}, outbox: [], seq: 0,
});

let db = EMPTY();
let timer = null;

function load() {
  try {
    db = Object.assign(EMPTY(), JSON.parse(fs.readFileSync(FILE, 'utf8')));
  } catch (_) {
    db = EMPTY();
  }
  return db;
}

let lastFlushMs = 0;
function flushNow() {
  const t0 = Date.now();
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, FILE);
  lastFlushMs = Date.now() - t0;
}

// التأخير يتكيّف مع كلفة الكتابة: قاعدة كبيرة = كتابات أقل (لا تحجب الحلقة أكثر من ~12% من الوقت)
function save() {
  if (timer) return;
  timer = setTimeout(() => { timer = null; flushNow(); }, Math.min(5000, Math.max(200, lastFlushMs * 8)));
}

const data = () => db;
const id = (p) => `${p}${(++db.seq).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const token = () => require('crypto').randomBytes(16).toString('hex');

module.exports = { load, save, flushNow, data, id, token, stats: () => ({ lastFlushMs }) };

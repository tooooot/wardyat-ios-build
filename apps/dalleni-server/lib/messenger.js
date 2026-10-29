// قناة واتساب عبر Green API (بلا قوالب). حماية الرقم من الحظر: سقف يومي، فاصل عشوائي بين الرسائل الباردة،
// ساعات هدوء، وردود بتأخير بشري. معطّل حتى يُضبط الحساب وWHATSAPP_LIVE=1، ويحترم مفتاح الإيقاف.
const cfg = require('./config');
const store = require('./store');

let fetchImpl = (...a) => fetch(...a);
const setFetchForTest = (f) => { fetchImpl = f; };
const env = () => ({
  base: process.env.GREEN_API_URL || 'https://api.green-api.com',
  id: process.env.DALLENI_GREEN_INSTANCE, token: process.env.DALLENI_GREEN_TOKEN,
  cap: Number(process.env.GREEN_DAILY_CAP || 40),            // ابدأ صغيراً لرقم جديد
  gapMin: Number(process.env.GREEN_GAP_MIN_S || 25), gapMax: Number(process.env.GREEN_GAP_MAX_S || 70),
});
const configured = () => { const e = env(); return !!(e.id && e.token); };
const paused = () => !!(store.data().settings || {}).messagingPaused;
const enabled = () => configured() && cfg.whatsappLive && !paused();

const DAY = 24 * 3600 * 1000;
function state() { const d = store.data(); d.msgState = d.msgState || { sentLog: [], nextColdAt: 0 }; d.sendQueue = d.sendQueue || []; return d.msgState; }
const sentToday = () => { const s = state(); const t = Date.now() - DAY; s.sentLog = s.sentLog.filter((x) => x > t); return s.sentLog.length; };
const riyadhHour = () => (new Date().getUTCHours() + 3) % 24;
const quiet = () => { if (process.env.GREEN_IGNORE_QUIET === '1') return false; const h = riyadhHour(); return h >= 23 || h < 7; };

// kind: 'cold' (أول تواصل — خاضع للسقف والهدوء) | 'reply' (رد على من راسلنا) | 'service' (إشعار عن طلبه هو)
function enqueue(to, text, kind = 'cold', meta = {}) {
  const q = store.data().sendQueue = store.data().sendQueue || [];
  const it = { id: store.id('m'), to, text: String(text).slice(0, 1500), kind, at: Date.now(), notBefore: Date.now() + (kind === 'cold' ? 0 : 3000 + Math.random() * 5000), tries: 0, meta };
  q.push(it); store.save(); return it;
}

async function sendNow(it) {
  const e = env();
  const r = await fetchImpl(`${e.base}/waInstance${e.id}/sendMessage/${e.token}`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chatId: `${it.to}@c.us`, message: it.text }), signal: AbortSignal.timeout(20000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.idMessage) throw new Error(`green ${r.status} ${JSON.stringify(j).slice(0, 120)}`);
  return j.idMessage;
}

// يُستدعى كل بضع ثوانٍ: يرسل رسالة واحدة مؤهلة كحد أقصى
async function tick() {
  const d = store.data(); const q = d.sendQueue || []; if (!q.length) return null;
  if (!enabled()) return null;
  const s = state(); const now = Date.now();
  const idx = q.findIndex((x) => x.notBefore <= now && (x.kind !== 'cold' || (now >= s.nextColdAt && !quiet() && sentToday() < env().cap)));
  if (idx < 0) return null;
  const it = q[idx];
  try {
    const id = await sendNow(it);
    q.splice(idx, 1); s.sentLog.push(now);
    if (it.kind === 'cold') s.nextColdAt = now + (env().gapMin + Math.random() * (env().gapMax - env().gapMin)) * 1000;
    d.outbox.push({ id: store.id('o'), at: now, to: it.to, template: 'green:' + it.kind, params: [], live: true, ok: true, waId: id, requestId: it.meta.requestId, shopId: it.meta.shopId });
    store.save(); return { sent: it.id };
  } catch (e) {
    it.tries++; it.notBefore = now + 60000 * it.tries;
    if (it.tries >= 3) { q.splice(idx, 1); d.outbox.push({ id: store.id('o'), at: now, to: it.to, template: 'green:' + it.kind, params: [], live: false, ok: false, error: String(e.message).slice(0, 160) }); }
    store.save(); return { error: e.message };
  }
}

const status = () => ({ configured: configured(), enabled: enabled(), queue: (store.data().sendQueue || []).length, sentToday: sentToday(), cap: env().cap, quiet: quiet() });

module.exports = { configured, enabled, enqueue, tick, status, setFetchForTest, quiet };

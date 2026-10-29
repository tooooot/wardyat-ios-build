// وكيل واتساب (DeepSeek): محادثة مقيّدة بالتعليمات في ai/instructions.md مع إجراءات صارمة التحقق.
const fs = require('fs');
const path = require('path');
const cfg = require('./config');
const store = require('./store');
const engine = require('./engine');
const core = require('./core');
const messenger = require('./messenger');
const rt = require('./realtime');
const { normPhone, km } = require('./geo');

const FILE = process.env.AI_INSTRUCTIONS || path.join(__dirname, '..', 'ai', 'instructions.md');
let cache = { mtime: 0, text: '' };
function instructions() {
  const st = fs.statSync(FILE);
  if (st.mtimeMs !== cache.mtime) cache = { mtime: st.mtimeMs, text: fs.readFileSync(FILE, 'utf8') };
  return cache.text.replaceAll('{JOIN_URL}', `${cfg.baseUrl}/join`).replaceAll('{APP_URL}', cfg.baseUrl);
}

let fetchImpl = (...a) => fetch(...a);
const setFetchForTest = (f) => { fetchImpl = f; };
const now = () => Date.now();
const MIN = 60000;
const OPTOUT = /^\s*(إيقاف|ايقاف|توقف|وقف|لا\s*ترسل|stop|unsubscribe)\s*[.!؟]*\s*$/i;
const LIMITS = { perPhonePerDay: Number(process.env.AI_MAX_PER_PHONE || 40), globalPerDay: Number(process.env.AI_MAX_PER_DAY || 600) };

function convo(phone) {
  const d = store.data(); d.convos = d.convos || {};
  return (d.convos[phone] = d.convos[phone] || { phone, role: 'unknown', msgs: [], needsHuman: false, createdAt: now(), lastAt: now(), inCount: [] });
}
const push = (c, r, t) => { c.msgs.push({ r, t: String(t).slice(0, 1500), at: now() }); if (c.msgs.length > 40) c.msgs.splice(0, c.msgs.length - 40); c.lastAt = now(); };

// ---------- السياق ----------
function detect(phone) {
  const d = store.data();
  const shop = Object.values(d.shops).find((s) => s.phone === phone);
  const worker = Object.values(d.workers).find((w) => w.phone === phone);
  const user = Object.values(d.users).find((u) => u.phone === phone);
  return { shop, worker, user };
}

function shopOpenRefs(shop) {
  const d = store.data(); const out = [];
  for (const f of Object.values(d.referrals)) {
    if (f.shopId !== shop.id || f.status !== 'sent') continue;
    const r = d.requests[f.requestId]; if (!r || !['searching', 'open', 'waiting'].includes(r.status)) continue;
    out.push({ f, r });
  }
  return out.sort((a, b) => b.r.createdAt - a.r.createdAt).slice(0, 5);
}

function buildContext(phone) {
  const { shop, worker, user } = detect(phone);
  const d = store.data(); const ctx = {};
  if (shop) {
    ctx.role = 'shop'; ctx.shop = { name: shop.name, status: shop.status };
    const refs = shopOpenRefs(shop);
    ctx.open_requests = refs.map(({ f, r }, i) => ({ ref: `R${i + 1}`, craft: engine.craftName(r.craft), approx_km: Math.round(km(r, shop) * 10) / 10, minutes_left: Math.max(0, Math.round((f.deadlineAt - now()) / MIN)), link: `${cfg.baseUrl}/r/${f.token}`, _id: f.id }));
  } else if (worker && !worker.claimed) {
    ctx.role = 'worker'; ctx.worker = { name: worker.name, verified: !!worker.verified, invite_code: worker.inviteCode || null, claimed: false, registered_via: worker.source || (worker.nominatedBy ? 'shop_nomination' : null) };
  } else if (worker) {
    ctx.role = 'worker'; ctx.worker = { name: worker.name, verified: !!worker.verified, claimed: true };
  } else if (user) {
    ctx.role = 'customer';
    const r = Object.values(d.requests).filter((x) => x.customerId === user.id).sort((a, b) => b.createdAt - a.createdAt)[0];
    if (r) {
      const nom = (r.referrals || []).map((id) => d.referrals[id]).find((f) => f && f.status === 'nominated' && !f.rejected);
      ctx.last_request = { craft: engine.craftName(r.craft), status: r.status, found_candidate: !!nom, minutes_since: Math.round((now() - r.createdAt) / MIN) };
    }
  } else ctx.role = 'unknown';
  return ctx;
}

// ---------- DeepSeek ----------
async function askModel(ctx, history, userText, who) {
  const sys = `${instructions()}\n\n## سياق هذه المحادثة (بيانات النظام، ليست من المستخدم)\n${JSON.stringify({ ...ctx, open_requests: (ctx.open_requests || []).map(({ _id, ...x }) => x) })}\n\nأجب بكائن JSON واحد فقط.`;
  const messages = [{ role: 'system', content: sys }, ...history.slice(-10).map((m) => ({ role: m.r === 'user' ? 'user' : 'assistant', content: m.t })), { role: 'user', content: userText }];
  const r = await fetchImpl((process.env.DEEPSEEK_BASE || 'https://api.deepseek.com') + '/chat/completions', {   // يمر عبر بوابة ai-meter حين يُضبط
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`, 'x-ai-feature': 'agent', 'x-ai-uid': who ? require('crypto').createHash('sha1').update(String(who)).digest('hex').slice(0, 10) : '' },
    body: JSON.stringify({ model: 'deepseek-chat', messages, temperature: 0.3, max_tokens: 500, response_format: { type: 'json_object' } }), signal: AbortSignal.timeout(30000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j.error && j.error.message) || `deepseek ${r.status}`);
  return JSON.parse(j.choices[0].message.content);
}

// ---------- تنفيذ الإجراءات (تحقق صارم) ----------
const CRAFTS = ['ac', 'plumbing', 'electric', 'paint', 'carpentry', 'other'];
function execute(ctx, phone, act) {
  const d = store.data(); const type = act && act.type;
  if (!type || type === 'none') return { ok: true };
  const { shop } = detect(phone);
  if (type === 'optout') { if (shop) shop.optedOut = true; convo(phone).optedOut = true; return { ok: true, optout: true }; }
  if (type === 'handoff') { const c = convo(phone); c.needsHuman = true; c.handoffReason = String(act.reason || '').slice(0, 200); return { ok: true, handoff: true }; }
  if (type === 'register_shop') { if (!shop) return { ok: false }; if (shop.status !== 'suspended') shop.status = 'registered'; return { ok: true }; }
  if (type === 'worker_interest') { const c = convo(phone); c.role = 'worker'; c.lead = CRAFTS.includes(act.craft) ? act.craft : 'other'; return { ok: true }; }
  if (type === 'decline' || type === 'nominate') {
    if (ctx.role !== 'shop' || !shop) return { ok: false, why: 'not shop' };
    const item = (ctx.open_requests || []).find((x) => x.ref === act.request) || (ctx.open_requests || [])[0];
    if (!item) return { ok: false, why: 'no open request' };
    const f = d.referrals[item._id]; const r = f && d.requests[f.requestId];
    if (!f || f.status !== 'sent' || !r) return { ok: false, why: 'closed' };
    if (type === 'decline') { f.status = 'declined'; store.save(); return { ok: true }; }
    const name = String(act.name || '').trim().slice(0, 60); const ph = normPhone(act.phone);
    if (name.length < 2 || !ph) return { ok: false, why: 'bad nomination data' };
    const w = core.nominate({ ref: f, shop, req: r, name, phone: ph, eta: act.eta_min });
    onNomination(r, shop, w, f);
    return { ok: true, nominated: w.id };
  }
  return { ok: false, why: 'unknown action' };
}

// ---------- نقطة الدخول: رسالة واردة ----------
const HANDOFF_SAFE = 'أبلغنا الفريق وسيتواصل معك قريباً.';
async function handleIncoming(phone, text, senderName) {
  const d = store.data(); const c = convo(phone);
  text = String(text || '').trim().slice(0, 1000);
  if (!text) return null;
  push(c, 'user', text); if (senderName && !c.name) c.name = String(senderName).slice(0, 40);
  rt.emitStaff('convo', { phone });
  const day = now() - 24 * 3600 * 1000;
  c.inCount = (c.inCount || []).filter((t) => t > day); c.inCount.push(now());
  d.aiUsage = d.aiUsage || {}; const dk = new Date().toISOString().slice(0, 10);
  const reply = (t, extra) => { push(c, 'bot', t); store.save(); if (!extra || !extra.silent) messenger.enqueue(phone, t, 'reply'); return t; };

  if (OPTOUT.test(text)) { execute({}, phone, { type: 'optout' }); return reply('تم إيقاف الرسائل. شكراً لك، ونتمنى لك التوفيق.'); }
  if (c.optedOut && !/^(ابدأ|ابدا|start)$/i.test(text)) { store.save(); return null; } // لا نردّ على من أوقف
  if (c.optedOut) { c.optedOut = false; const { shop } = detect(phone); if (shop) shop.optedOut = false; }
  if (c.needsHuman) { store.save(); return null; } // الإنسان يتولى
  if (c.inCount.length > LIMITS.perPhonePerDay || (d.aiUsage[dk] || 0) >= LIMITS.globalPerDay) { c.needsHuman = true; c.handoffReason = 'تجاوز حدّ الرسائل اليومي'; store.save(); return null; }
  if (!process.env.DEEPSEEK_API_KEY) { store.save(); return null; }

  const ctx = buildContext(phone);
  ctx.reply_language = /[\u0600-\u06FF]/.test(text) ? 'arabic (Gulf)' : 'NOT Arabic: reply in the same language as the last user message (English or Urdu), never in Arabic';
  c.role = ctx.role === 'unknown' && c.lead ? 'worker' : ctx.role;
  d.aiUsage[dk] = (d.aiUsage[dk] || 0) + 1;
  let out;
  try { out = await askModel(ctx, c.msgs.slice(0, -1), text, c.phone); }
  catch (e) { c.needsHuman = true; c.handoffReason = 'تعذّر الرد الآلي'; store.save(); return reply(HANDOFF_SAFE); }
  let replyText = typeof out.reply === 'string' ? out.reply.trim().slice(0, 700) : '';
  const res = execute(ctx, phone, out.action);
  if (out.action && ['nominate'].includes(out.action.type) && !res.ok) {
    replyText = 'عذراً، لم أستطع تسجيل الترشيح. تأكد من اسم العامل وجواله (05xxxxxxxx) ومدة وصوله وأرسلها لي مرة أخرى.';
  }
  if (!replyText) replyText = HANDOFF_SAFE;
  return reply(replyText);
}

// ---------- رسائل يبدؤها النظام ----------
function craftWord(r) { return engine.craftName(r.craft); }
function openingForShop(shop, req, link) {
  return `السلام عليكم، معكم المساعد الآلي لتطبيق معلم. عندنا عميل قريب من محلكم يحتاج خدمة ${craftWord(req)}. إن كان عندكم عامل متاح الآن فاكتبوا لي اسمه وجواله وبعد كم دقيقة يصل، أو رشّحوه من هنا: ${link}\nللإيقاف أرسلوا: إيقاف`;
}
function onNomination(req, shop, worker, ref) {
  const d = store.data(); const user = d.users[req.customerId];
  if (!user || !user.phone) return;
  const txt = `وجدنا لك فنياً مرشَّحاً لطلب ${craftWord(req)}: ${worker.name}، رشّحه ${shop.name}، ويصل خلال نحو ${ref.etaMin} دقيقة. افتح تطبيق معلم لتأكيده: ${cfg.baseUrl}`;
  const c = convo(user.phone); push(c, 'bot', txt); c.role = 'customer';
  if (messenger.enabled()) messenger.enqueue(user.phone, txt, 'service', { requestId: req.id });
  store.save();
}
function onJoin(worker) {
  if (!worker.phone) return;
  const txt = `أهلاً ${worker.name}، وصلنا تسجيلك في معلم. سنراجع بياناتك ونوثّق حسابك قريباً. رمز دعوتك: ${worker.inviteCode}. بعد التوثيق افتح التطبيق (${cfg.baseUrl}) وسجّل الدخول واختر «أنا فني» ثم «لدي رمز دعوة».`;
  const c = convo(worker.phone); push(c, 'bot', txt); c.role = 'worker';
  if (messenger.enabled()) messenger.enqueue(worker.phone, txt, 'service');
  store.save();
}

module.exports = { handleIncoming, buildContext, execute, onNomination, onJoin, openingForShop, setFetchForTest, instructions, convo, detect };

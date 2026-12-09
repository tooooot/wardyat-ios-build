// قناة الإرسال إلى المحلات. الوضع الافتراضي تجريبي: يسجّل ولا يرسل أي رسالة حقيقية.
// الإرسال الحقيقي يتطلب كل ما يلي معاً: WHATSAPP_LIVE=1 + META_PHONE_NUMBER_ID + META_WHATSAPP_TOKEN + قالب معتمد (WA_TEMPLATE_SHOP)،
// ولا يعمل إن أوقفه المدير من مفتاح الإيقاف.
const cfg = require('./config');
const store = require('./store');
const messenger = require('./messenger');

let fetchImpl = (...a) => fetch(...a);
const setFetchForTest = (f) => { fetchImpl = f; };

async function sendLive(entry) {
  const id = process.env.META_PHONE_NUMBER_ID; const token = process.env.META_WHATSAPP_TOKEN;
  if (!id || !token) throw new Error('Meta credentials missing');
  const r = await fetchImpl(`https://graph.facebook.com/${process.env.META_API_VERSION || 'v21.0'}/${id}/messages`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: entry.to, type: 'template',
      template: { name: cfg.waTemplate, language: { code: 'ar' },
        // القالب: متغيّر واحد في النص (الحرفة) + زر رابط ديناميكي لاحقته رمز الترشيح
        components: [
          { type: 'body', parameters: [{ type: 'text', text: String(entry.params[0]) }] },
          { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: String(entry.token) }] },
        ] } }),
    signal: AbortSignal.timeout(15000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j.error && j.error.message) || `meta ${r.status}`);
  return (j.messages && j.messages[0] && j.messages[0].id) || null;
}

// قرار المالك 2026-12-09: أثناء التجارب لا يُراسَل أي محل من الخرائط. يُرفع بـ settings.holdUnregistered=false
const regular = (s) => s && (s.status === 'registered' || s.status === 'responsible');
const held = (shop) => process.env.HOLD_UNREGISTERED !== '0' && (store.data().settings || {}).holdUnregistered !== false && !regular(shop);   // HOLD_UNREGISTERED=0 للاختبارات فقط

async function sendShopRequest({ shop, referral, request, craftName }) {
  const link = `${cfg.baseUrl}/r/${referral.token}`;
  const entry = {
    id: store.id('o'), at: Date.now(), to: shop.phone, shopId: shop.id,
    requestId: request.id, template: cfg.waTemplate,
    params: [craftName, link], token: referral.token, live: false, ok: true,
  };
  if (held(shop)) { entry.ok = false; entry.held = true; entry.error = 'محل من الخرائط: موقوف أثناء التجارب'; }
  else if ((store.data().settings || {}).messagingPaused) { entry.ok = false; entry.error = 'paused by admin'; }
  else if (messenger.enabled()) {
    // Green API (بلا قوالب): افتتاحية من الوكيل، تُرسَل بالطابور مع السقف والفاصل
    const agent = require('./agent');
    const text = agent.openingForShop(shop, request, link);
    messenger.enqueue(shop.phone, text, 'cold', { requestId: request.id, shopId: shop.id });
    const c = agent.convo(shop.phone); c.role = 'shop'; c.msgs.push({ r: 'bot', t: text, at: Date.now() }); c.lastAt = Date.now();
    entry.channel = 'green'; entry.queued = true; entry.template = 'green:cold';
  }
  else if (!cfg.whatsappLive) entry.manual = true; // يرسلها مدير التشغيل يدوياً من اللوحة (زر واتساب جاهز)
  else if (cfg.whatsappLive && !messenger.configured()) {
    try { entry.waId = await sendLive(entry); entry.live = true; }
    catch (e) { entry.ok = false; entry.error = String(e.message || e).slice(0, 200); }
  }
  store.data().outbox.push(entry);
  if (store.data().outbox.length > 2000) store.data().outbox.splice(0, 500);
  store.save();
  return entry;
}

/** يرفع من طابور الإرسال اليدوي ما كان لمحلات الخرائط قبل الإيقاف */
function clearHeld() { let n = 0; for (const o of store.data().outbox || []) { const s = (store.data().shops || {})[o.shopId]; if (o.manual && !o.manualSent && s && held(s)) { o.manual = false; o.held = true; n++; } } if (n) store.save(); return n; }

module.exports = { held, clearHeld, sendShopRequest, setFetchForTest };

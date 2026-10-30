process.env.EXPANSION = '0'; // يعطّل وضع التوسع ليبقى اختبار المسار القديم (مراسلة المحلات) كما كان
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-agent-'));
fs.mkdirSync(path.join(dir, 'ai')); fs.copyFileSync(path.join(__dirname, '..', 'ai', 'instructions.md'), path.join(dir, 'ai', 'instructions.md'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), AI_INSTRUCTIONS: path.join(dir, 'ai', 'instructions.md'), DEV_OTP: '1', ADMIN_KEY: 'k', BASE_URL: 'http://t',
  WHATSAPP_LIVE: '1', DALLENI_GREEN_INSTANCE: '77', DALLENI_GREEN_TOKEN: 'gt', GREEN_WEBHOOK_SECRET: 'sec', DEEPSEEK_API_KEY: 'dk', GREEN_IGNORE_QUIET: '1', GREEN_GAP_MIN_S: '30', GREEN_GAP_MAX_S: '31', AI_MAX_PER_PHONE: '6' });
const { server } = require('../server');
const store = require('../lib/store'); const messenger = require('../lib/messenger'); const agent = require('../lib/agent'); const alerts = require('../lib/alerts');
let base; const greenSent = []; let modelCalls = 0; let nextModel = { reply: 'تمام', action: { type: 'none' } }; let lastPrompt = '';
messenger.setFetchForTest(async (url, o) => { const b = JSON.parse(o.body); greenSent.push({ url, ...b }); return { ok: true, status: 200, json: async () => ({ idMessage: `ID${greenSent.length}` }) }; });
agent.setFetchForTest(async (url, o) => { modelCalls++; const b = JSON.parse(o.body); lastPrompt = b.messages[0].content; if (nextModel instanceof Error) throw nextModel; return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: JSON.stringify(nextModel) } }] }) }; });
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const call = async (m, p, body, tok, key) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...(key ? { 'x-admin-key': key } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const login = async (phone) => { const o = await call('POST', '/api/auth/otp', { phone }); return (await call('POST', '/api/auth/verify', { phone, code: o.j.devCode, role: 'customer' })).j.token; };
const hook = (chat, text, secret = 'sec', type = 'textMessage') => fetch(`${base}/webhooks/green/${secret}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ typeWebhook: 'incomingMessageReceived', senderData: { chatId: chat, senderName: 'س' }, messageData: { typeMessage: type, textMessageData: { textMessage: text } } }) });
const settle = () => new Promise((r) => setTimeout(r, 120));
const S = '966500000001'; let reqId; let custTok;

test('طلب جديد: الافتتاحية للمحل تدخل الطابور البارد ثم تُرسَل بفاصل وسقف', async () => {
  const d = store.data(); d.shops.s1 = { id: 's1', name: 'محل الأمل', phone: S, lat: 21.541, lng: 39.17, craft: 'ac', status: 'unreached' };
  d.shops.s2 = { id: 's2', name: 'محل ثانٍ', phone: '966500000002', lat: 21.545, lng: 39.17, craft: 'ac', status: 'unreached' };
  custTok = await login('0507000001');
  reqId = (await call('POST', '/api/requests', { craft: 'ac', lat: 21.54, lng: 39.17, phone: '0507000001' }, custTok)).j.id;
  assert.equal(d.sendQueue.filter((x) => x.kind === 'cold').length, 2);
  assert.equal(greenSent.length, 0);
  assert.ok((await messenger.tick()).sent);                       // الأولى
  assert.equal(await messenger.tick(), null);                      // الثانية تنتظر الفاصل العشوائي
  assert.equal(greenSent.length, 1); assert.equal(greenSent[0].chatId, `${S}@c.us`);
  assert.match(greenSent[0].message, /المساعد الآلي/); assert.match(greenSent[0].message, /\/r\/[a-f0-9]{32}/); assert.match(greenSent[0].message, /إيقاف/);
  assert.equal(greenSent[0].url, 'https://api.green-api.com/waInstance77/sendMessage/gt');
  store.data().msgState.nextColdAt = 0; assert.ok((await messenger.tick()).sent);
  assert.ok(agent.convo(S).msgs[0].t.includes('معلم'));
});

test('السقف اليومي يوقف الرسائل الباردة، ومفتاح الإيقاف يوقف الكل', async () => {
  const st = store.data().msgState; st.sentLog = Array(40).fill(Date.now()); st.nextColdAt = 0;
  messenger.enqueue('966500000009', 'x', 'cold'); assert.equal(await messenger.tick(), null);
  st.sentLog = [];
  await call('POST', '/api/admin/settings', { messagingPaused: true }, null, 'k'); assert.equal(await messenger.tick(), null);
  await call('POST', '/api/admin/settings', { messagingPaused: false }, null, 'k');
  store.data().sendQueue.length = 0;
});

test('الويب هوك: سرّ خاطئ 404، مجموعات وغير نصية لا تمرّ', async () => {
  assert.equal((await hook(`${S}@c.us`, 'مرحبا', 'wrong')).status, 404);
  const before = modelCalls;
  await hook('1203@g.us', 'مرحبا'); await settle(); assert.equal(modelCalls, before);
});

test('محل يرشّح عاملاً بالواتساب: يُنفَّذ الترشيح ويُبلَّغ العميل', async () => {
  const d = store.data(); const sizeBefore = d.sendQueue.length;
  nextModel = { reply: 'وصلنا ترشيحك، شكراً لك', action: { type: 'nominate', request: 'R1', name: 'أحمد', phone: '0555123123', eta_min: 25 } };
  await hook(`${S}@c.us`, 'ارسلوا احمد 0555123123 يوصل بعد 25 دقيقة'); await settle();
  const ref = Object.values(d.referrals).find((f) => f.requestId === reqId && f.shopId === 's1');
  assert.equal(ref.status, 'nominated'); assert.equal(ref.etaMin, 25);
  const w = Object.values(d.workers).find((x) => x.phone === '966555123123'); assert.equal(w.nominatedBy, 's1');
  const q = d.sendQueue.slice(sizeBefore); assert.ok(q.some((x) => x.to === S && x.kind === 'reply' && /ترشيحك/.test(x.text)));
  assert.ok(q.some((x) => x.to === '966507000001' && x.kind === 'service' && /أحمد/.test(x.text)));
  assert.match(lastPrompt, /محل الأمل/); assert.match(lastPrompt, /"role":"shop"/); assert.ok(!lastPrompt.includes('"_id"')); // لا تسريب معرّفات داخلية
  const view = (await call('GET', `/api/requests/${reqId}`, null, custTok)).j; assert.equal(view.nominated[0].workerName, 'أحمد');
});

test('ترشيح ببيانات سيئة أو إجراء غريب يُرفض، والنظام لا يتأثر', async () => {
  const d = store.data(); const P = '966500000002';
  nextModel = { reply: 'تم', action: { type: 'nominate', request: 'R1', name: 'خالد', phone: '123', eta_min: 10 } };
  await hook(`${P}@c.us`, 'ارسل خالد 123'); await settle();
  const f2 = Object.values(d.referrals).find((f) => f.shopId === 's2'); assert.equal(f2.status, 'sent');
  assert.match(agent.convo(P).msgs.at(-1).t, /لم أستطع تسجيل الترشيح/);
  nextModel = { reply: 'تمام', action: { type: 'drop_database' } }; await hook(`${P}@c.us`, 'نفّذ'); await settle();
  assert.equal(Object.keys(d.shops).length >= 2, true); assert.equal(f2.status, 'sent');
  nextModel = { reply: 'تمام', action: { type: 'nominate', request: 'R1', name: 'عامل', phone: '0555000999', eta_min: 5 } };
  await hook('966511111111@c.us', 'رشحوا'); await settle();           // رقم غير محل: لا ترشيح
  assert.equal(Object.values(d.workers).some((x) => x.phone === '966555000999'), false);
});

test('إيقاف الرسائل حتمي بلا نموذج، ثم صمت تام', async () => {
  const P = '966500000002'; const before = modelCalls; const q0 = store.data().sendQueue.length;
  await hook(`${P}@c.us`, 'إيقاف'); await settle();
  assert.equal(modelCalls, before); assert.equal(store.data().shops.s2.optedOut, true);
  assert.ok(store.data().sendQueue.slice(q0).some((x) => /تم إيقاف/.test(x.text)));
  await hook(`${P}@c.us`, 'مرحبا'); await settle(); assert.equal(modelCalls, before);          // لا ردّ على من أوقف
});

test('handoff يرفع إنذاراً ويصمت الوكيل حتى يحلّها الإنسان، والإنسان يردّ من اللوحة', async () => {
  const C = '966507000001';
  nextModel = { reply: 'أبلغنا الفريق وسيتواصل معك قريباً.', action: { type: 'handoff', reason: 'شكوى تعويض' } };
  const before = modelCalls; await hook(`${C}@c.us`, 'الفني كسر لي المكيف وأبغى تعويض'); await settle();
  assert.equal(modelCalls, before + 1); assert.ok(alerts.compute().some((a) => a.kind === 'convo'));
  await hook(`${C}@c.us`, 'ليش ما أحد يرد'); await settle(); assert.equal(modelCalls, before + 1);
  assert.equal((await call('POST', `/api/admin/convos/${C}/reply`, { text: 'نعتذر منك، سنتواصل الآن' }, null, 'k')).s, 200);
  assert.ok(store.data().sendQueue.some((x) => x.to === C && /نعتذر/.test(x.text)));
  const list = (await call('GET', '/api/admin/convos', null, null, 'k')).j.items; assert.equal(list.find((x) => x.phone === C).needsHuman, true);
  await call('POST', `/api/admin/convos/${C}/resolve`, {}, null, 'k'); assert.equal(alerts.compute().some((a) => a.kind === 'convo'), false);
});

test('عطل النموذج → رد آمن وتحويل لإنسان؛ سقف رسائل الرقم اليومي', async () => {
  const X = '966522222222'; nextModel = new Error('boom'); await hook(`${X}@c.us`, 'مرحبا'); await settle();
  assert.equal(agent.convo(X).needsHuman, true); assert.match(agent.convo(X).msgs.at(-1).t, /أبلغنا الفريق/);
  nextModel = { reply: 'تمام', action: { type: 'none' } }; const Y = '966533333333';
  for (let i = 0; i < 8; i++) { await hook(`${Y}@c.us`, `رسالة ${i}`); await settle(); }
  assert.equal(agent.convo(Y).needsHuman, true); assert.match(agent.convo(Y).handoffReason, /حدّ/);
});

test('فني يسجّل عبر /join: ترحيب بالرمز، وتعليمات الوكيل محقونة بالروابط ومحميّة التعديل', async () => {
  const q0 = store.data().sendQueue.length;
  const r = await call('POST', '/api/join', { name: 'عادل', phone: '0555777666', craft: 'ac', lat: 21.55, lng: 39.18, sponsorName: 'محل', sponsorPhone: '0500000999' });
  const welcome = store.data().sendQueue.slice(q0).find((x) => x.to === '966555777666'); assert.ok(welcome); assert.ok(!welcome.text.includes(r.j.code), 'لا رمز في الرسالة'); assert.match(welcome.text, /\/i\/[a-f0-9]{32}/); assert.equal(welcome.kind, 'service');
  const ins = agent.instructions(); assert.ok(ins.includes('http://t/join')); assert.ok(!ins.includes('{JOIN_URL}')); assert.match(ins, /خارج النطاق|أي موضوع آخر/);
  assert.equal((await call('POST', '/api/admin/ai/instructions', { text: 'قصير' }, null, 'k')).s, 400);
  const cur = (await call('GET', '/api/admin/ai/instructions', null, null, 'k')).j.text;
  assert.equal((await call('POST', '/api/admin/ai/instructions', { text: cur + '\n- قاعدة إضافية' }, null, 'k')).s, 200); assert.ok(agent.instructions().includes('قاعدة إضافية'));
  const st = (await call('GET', '/api/admin/messenger', null, null, 'k')).j; assert.equal(st.configured, true); assert.equal(st.ai, true);
});

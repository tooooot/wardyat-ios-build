// الفرز الذكي لمرشحي التوسع: يصنّف اسم المحل (شركة/مؤسسة أم فرد؟ أم ورشة سيارات؟ أم حرفة أخرى؟) عبر DeepSeek بمفتاح معلم المستقل.
// لا يُرسل للنموذج إلا الاسم والحرفة (بلا هاتف ولا موقع). النتيجة تُخزَّن على المحل فلا تُعاد. وبلا مفتاح أو رصيد لا يفعل شيئاً.
const store = require('./store');
const cfg = require('./config');
const V = 3;
const CLASSES = ['material_store', 'workshop', 'company', 'individual', 'auto', 'other_trade', 'irrelevant', 'unclear'];
const LABEL = { material_store: 'محل مواد وأدوات', workshop: 'ورشة', company: 'شركة/مؤسسة', individual: 'فرد', auto: 'سيارات', other_trade: 'حرفة منزلية أخرى', irrelevant: 'خارج الصيانة المنزلية', unclear: 'غير واضح' };
// المقبول مشرف منطقة: محل المواد (لبّ المشروع: الناس تتجمع عنده) والورشة والشركة. الفرد يُجنَّد فنياً، وغير الواضح يراجعه المدير. غير المصنَّف لا يُحجب
const SUPERVISOR = new Set(['material_store', 'workshop', 'company']);
const SUPERVISOR_CLS = SUPERVISOR;
const supervisorOk = (s) => !s.ai || SUPERVISOR.has(s.ai.cls);
let fetchImpl = (...a) => fetch(...a);
const setFetchForTest = (f) => { fetchImpl = f; };
const key = () => process.env.DEEPSEEK_SORT_KEY;
const craftName = (id) => (cfg.crafts.find((c) => c.id === id) || {}).name || id;
const dayCap = () => Number(process.env.AISORT_DAILY_CAP || 60);

const SYS = `أنت خبير سوق صيانة المنازل في جدة ورابغ. تصنّف أسماء أنشطة مسحوبة من خرائط جوجل لتكون «مراكز» (مشرفي مناطق) في منصة تربط العملاء بفنيي الصيانة المنزلية. فكرة المنصة: الناس تتجمع في محلات مواد البناء والأدوات فيشتري أغراضه ويجد من يركّبها، فهذه المحلات هي الأساس. لكل عنصر (id, name, craft المطلوبة) أعطِ:
cls واحداً من:
- material_store: محل يبيع مواد وأدوات منزلية للحرفة (دهانات وبويات، أدوات صحية وسباكة، أدوات كهرباء، مواد بناء، أخشاب وإكسسوارات نجارة، قطع تكييف) أو وكيل علامة. هذا الصنف أولوية عليا.
- workshop: ورشة حرفية منزلية: نجارة أو حدادة أبواب وحديد أو تبريد وتكييف المنازل أو سباكة أو كهرباء مباني.
- company: شركة أو مؤسسة أو مركز خدمات منزلية منظم باسم تجاري.
- individual: شخص أو فني فرد يعلن عن نفسه (اسم شخص أو لقب عام مثل «سباك جدة محمد»، «فني كهربائي منازل»، «معلم»، «مهندس فلان»).
- auto: يخص السيارات أو البطاريات أو الإطارات أو تكييف/كهرباء السيارات. تنبّه: ورش التبريد والتكييف للمنازل والمباني ليست auto أبداً؛ لا تصنّفها سيارات إلا إن ذكرت السيارات صراحة.
- other_trade: نشاط في حرفة منزلية أخرى غير المطلوبة (حدادة، ألمنيوم وزجاج، جبس، بلاط، عزل، مصاعد، ستائر...).
- irrelevant: لا علاقة له بالصيانة المنزلية (مطعم، ملابس، محول صناعي...).
- unclear: لا تستطيع الجزم.
fit: عدد صحيح 0-10: مدى صلاحية هذا النشاط ليكون مركزاً للحرفة المطلوبة تحديداً (10 = محل أو ورشة متخصص تماماً في حرفتها).
trade: مهنة النشاط الفعلية بصرف النظر عن الحرفة المطلوبة، كلمة إنجليزية صغيرة واحدة (ac, plumbing, electric, paint, carpentry, blacksmith, aluminum_glass, gypsum, tiles, insulation, curtains, building_materials, cleaning, appliances, auto, other...) ويجوز ابتكار كلمة مناسبة لمهنة غير مذكورة. tradeAr: اسم المهنة بالعربية.
why: سبب بالعربية في 6 كلمات أو أقل.
أجب بكائن JSON فقط: {"items":[{"id":"…","cls":"…","fit":0,"trade":"…","tradeAr":"…","why":"…"}]}.`;

async function classify(batch) {
  const r = await fetchImpl((process.env.DEEPSEEK_BASE || 'https://api.deepseek.com') + '/chat/completions', {   // يمر عبر بوابة ai-meter حين يُضبط
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key()}`, 'x-ai-feature': 'sort' },
    body: JSON.stringify({ model: 'deepseek-chat', temperature: 0, max_tokens: 4000, response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: SYS }, { role: 'user', content: JSON.stringify(batch.map((s) => ({ id: s.id, name: s.name, craft: craftName(s.craft) }))) }] }),
    signal: AbortSignal.timeout(60000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j.error && j.error.message) || `deepseek ${r.status}`);
  return (JSON.parse(j.choices[0].message.content).items || []);
}

// يصنّف المحلات التي لم تُصنَّف بعد (أو التي تغيّر اسمها). يعيد ملخصاً.
async function run(shops, { batchSize = 25 } = {}) {
  if (!key()) return { skipped: 'no key' };
  const d = store.data(); d.aiUsage = d.aiUsage || {}; const dk = new Date().toISOString().slice(0, 10);
  const todo = shops.filter((s) => s.name && !s.stub && (!s.ai || (!s.ai.manual && (s.ai.name !== s.name || s.ai.v !== V))));
  let done = 0;
  for (let i = 0; i < todo.length; i += batchSize) {
    if ((d.aiUsage[dk] || 0) >= dayCap()) return { done, left: todo.length - done, skipped: 'daily cap' };
    const batch = todo.slice(i, i + batchSize); d.aiUsage[dk] = (d.aiUsage[dk] || 0) + 1;
    let res; try { res = await classify(batch); } catch (e) { store.save(); return { done, left: todo.length - done, error: e.message }; }
    const by = Object.fromEntries(res.map((x) => [x.id, x]));
    for (const s of batch) { const x = by[s.id]; if (x && CLASSES.includes(x.cls)) { s.ai = { cls: x.cls, fit: Math.max(0, Math.min(10, Math.round(Number(x.fit) || 0))), why: String(x.why || '').slice(0, 60), trade: String(x.trade || '').toLowerCase().replace(/[^a-z_]/g, '').slice(0, 24) || null, tradeAr: String(x.tradeAr || '').slice(0, 30) || null, name: s.name, v: V, at: Date.now() }; done++; } }
    store.save();
  }
  return { done, left: 0 };
}
module.exports = { SUPERVISOR_CLS: SUPERVISOR, run, classify, supervisorOk, setFetchForTest, CLASSES, LABEL };

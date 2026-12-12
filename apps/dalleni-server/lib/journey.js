// رحلة المشرف: يضيف ثلاثة محلات ويرسل دعوتها. الحالة تُحسب من الدعوات نفسها، فلا يضيع التقدم إن انقطع.
const store = require('./store');
const network = require('./network');
const GOAL = 3;

/** نسبة ترشيح المحل (0 إلى 100) من ثلاث إشارات ظاهرة للمشرف: تقييم الخريطة، وعدد من قيّموه، وقربه من مركز الحي. تُعرض أسبابها معها. */
function score(x) {
  const rating = x.rating ? Math.min(x.rating, 5) / 5 : 0;
  const reviews = Math.min(Math.log10(1 + (x.reviews || 0)) / Math.log10(201), 1);
  const near = Math.max(0, 1 - (x.km || 0) / 5);
  return Math.round(100 * (0.45 * rating + 0.4 * reviews + 0.15 * near));
}

// من له محل (أو محل ينتظر قبوله) لا تُحبسه رحلة «أضف أول محل»
const hasShops = (sid) => Object.values(store.data().shops || {}).some((s) => s.supervisorId === sid || (s.supPending && s.supPending.id === sid));

function supervisor(sid) {
  if (sid === require('./lab5').labSupId()) return { goal: GOAL, added: GOAL, sent: GOAL, linked: GOAL, unsent: [], candidates: 0, suggest: [], done: true };   // مشرف التجربة لا يُطلب منه إعداد
  const mine = Object.values(network.invites()).filter((x) => x.type === 'shop' && x.by && x.by.type === 'supervisor' && x.by.id === sid);
  const sent = mine.filter((x) => x.sentAt).length;
  const unsent = mine.filter((x) => !x.sentAt && !x.doneAt).map((x) => ({ id: x.id, name: x.name, phone: x.phone, wa: network.view(x).wa }));
  // محلات مقترحة من خريطة حيّه (لها جوال ولم تُدعَ ولم ترتبط): يبدأ بأنشطها، فلا يبحث المشرف بنفسه
  let suggest = [];
  const entry = Object.entries(store.data().staff || {}).find(([h]) => h.startsWith(sid));
  const by = { type: 'supervisor', id: sid, name: entry ? entry[1].name : '' };
  for (const did of ((entry && entry[1].districts) || [])) {
    const c = require('./areas').candidates(did, by);
    if (c) suggest = suggest.concat(c.items.filter((x) => x.phone && !x.invite && !x.partner).map((x) => ({ shopId: x.shopId, name: x.name, craft: x.craft, district: did, districtName: c.district.name, rating: x.rating, reviews: x.reviews, km: x.km, mapUrl: x.mapUrl, score: score(x) })));
  }
  suggest.sort((a, b) => b.score - a.score);
  return { goal: GOAL, added: mine.length, sent, linked: mine.filter((x) => x.doneAt).length, unsent, candidates: suggest.length, suggest: suggest.slice(0, 10), done: sent >= GOAL || hasShops(sid) };
}

module.exports = { supervisor, GOAL, score };

// رحلة المشرف: يضيف ثلاثة محلات ويرسل دعوتها. الحالة تُحسب من الدعوات نفسها، فلا يضيع التقدم إن انقطع.
const store = require('./store');
const network = require('./network');
const GOAL = 3;

function supervisor(sid) {
  const mine = Object.values(network.invites()).filter((x) => x.type === 'shop' && x.by && x.by.type === 'supervisor' && x.by.id === sid);
  const sent = mine.filter((x) => x.sentAt).length;
  const unsent = mine.filter((x) => !x.sentAt && !x.doneAt).map((x) => ({ id: x.id, name: x.name, phone: x.phone, wa: network.view(x).wa }));
  // محلات مقترحة من خريطة حيّه (لها جوال ولم تُدعَ ولم ترتبط): يبدأ بأنشطها، فلا يبحث المشرف بنفسه
  let suggest = [];
  const entry = Object.entries(store.data().staff || {}).find(([h]) => h.startsWith(sid));
  const by = { type: 'supervisor', id: sid, name: entry ? entry[1].name : '' };
  for (const did of ((entry && entry[1].districts) || [])) {
    const c = require('./areas').candidates(did, by);
    if (c) suggest = suggest.concat(c.items.filter((x) => x.phone && !x.invite && !x.partner).map((x) => ({ shopId: x.shopId, name: x.name, craft: x.craft, district: did, districtName: c.district.name })));
  }
  return { goal: GOAL, added: mine.length, sent, linked: mine.filter((x) => x.doneAt).length, unsent, suggest: suggest.slice(0, 6), done: sent >= GOAL };
}

module.exports = { supervisor, GOAL };

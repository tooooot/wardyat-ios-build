// رحلة المشرف: يضيف ثلاثة محلات ويرسل دعوتها. الحالة تُحسب من الدعوات نفسها، فلا يضيع التقدم إن انقطع.
const network = require('./network');
const GOAL = 3;

function supervisor(sid) {
  const mine = Object.values(network.invites()).filter((x) => x.type === 'shop' && x.by && x.by.type === 'supervisor' && x.by.id === sid);
  const sent = mine.filter((x) => x.sentAt).length;
  const unsent = mine.filter((x) => !x.sentAt && !x.doneAt).map((x) => ({ id: x.id, name: x.name, phone: x.phone, wa: network.view(x).wa }));
  return { goal: GOAL, added: mine.length, sent, linked: mine.filter((x) => x.doneAt).length, unsent, done: sent >= GOAL };
}

module.exports = { supervisor, GOAL };

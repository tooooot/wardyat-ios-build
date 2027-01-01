// ملف المشكلة: الطلب الأصلي وكل زيارات الضمان المتفرعة منه في محادثة واحدة.
// الأدوار: c العميل، t الفني (من زار)، s المحل، a مشرف الحي، m المدير. كل عنصر يحمل من يراه.
// المال يُسجَّل ولا يُحوَّل: كل مبلغ يؤكده من استلمه.
const fs = require('fs'); const path = require('path');
const store = require('./store');
const engine = require('./engine');
const tickets = require('./tickets');

const d = () => store.data();
const now = () => Date.now();
const DAY = 24 * 3600 * 1000;
const ALL = 'ctsame'; const STAFF = 'same';   // e المؤسسة الكافلة
// أحداث البلاغ مكتوبة للعميل؛ غيره يقرؤها بصيغة الغائب
const OTHERS = [['تعويضك', 'تعويض العميل'], ['ستتواصل معك الإدارة', 'ستتواصل معه الإدارة'], ['في طريقه إليك', 'في طريقه إلى العميل'], ['وصل بلاغك', 'وصل بلاغ العميل'], ['قبول بلاغك', 'قبول بلاغ العميل'], ['درسنا بلاغك', 'درسنا بلاغ العميل']];
const aboutCustomer = (s) => OTHERS.reduce((x, [a, b]) => x.replace(a, b), String(s || ''));
const RESULT = { done: 'تم الإصلاح', half: 'نصف الحل', not: 'لم يُحل' };
const FAULTS = ['تسريب', 'قطعة تالفة', 'تنظيف وصيانة', 'خلل كهربائي', 'غير ذلك'];
const CHAT_EV = ['enroute', 'arrived', 'inspecting', 'quoted', 'working', 'awaiting_payment', 'done', 'bill-rejected', 'dispute', 'resolved', 'ticket', 'cancelled', 'reassigned', 'expired', 'expansion-expired', 'sat', 'chase', 'justified', 'frozen'];
const filesDir = () => { const x = path.join(path.dirname(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json')), 'chat'); fs.mkdirSync(x, { recursive: true }); return x; };
const money2 = (n) => Math.round(n * 100) / 100;

function rootOf(r) { let x = r; const seen = new Set(); while (x && x.warrantyOf && d().requests[x.warrantyOf] && !seen.has(x.id)) { seen.add(x.id); x = d().requests[x.warrantyOf]; } return x; }
function chainOf(root) {
  const all = Object.values(d().requests); const out = [root]; const ids = new Set([root.id]);
  for (let i = 0; i < out.length; i++) for (const r of all) if (r.warrantyOf === out[i].id && !ids.has(r.id)) { ids.add(r.id); out.push(r); }
  return out.sort((a, b) => a.createdAt - b.createdAt);
}
const workerOf = (r) => r && d().workers[r.assignedWorkerId];
const partnerOf = (w) => w && w.partnerId && (d().partners || {})[w.partnerId];
const latestVisit = (chain) => [...chain].reverse().find((r) => r.assignedWorkerId && r.status !== 'cancelled') || chain[0];
/** آخر بلاغ من الفني على هذا الطلب (لم يدفع، غير آمن، غير موجود، إساءة) */
function wticketOf(chain) {
  const ids = new Set(chain.map((r) => r.id));
  return Object.values(tickets.all()).filter((t) => ids.has(t.requestId) && t.reporter === 'worker').sort((a, b) => b.createdAt - a.createdAt)[0] || null;
}
function ticketOf(chain) {
  const ids = new Set(chain.map((r) => r.id));
  return Object.values(tickets.all()).filter((t) => ids.has(t.requestId) && t.reporter === 'customer').sort((a, b) => b.createdAt - a.createdAt)[0] || null;
}
// محل الملف: محل الشكوى، وإلا محل أول فني
function shopOf(chain) {
  const t = ticketOf(chain); if (t && t.partnerId && (d().partners || {})[t.partnerId]) return d().partners[t.partnerId];
  for (const r of chain) { const p = partnerOf(workerOf(r)); if (p) return p; }
  return null;
}
const estOf = (chain) => { for (const r of [...chain].reverse()) { const w = workerOf(r); const e = w && w.estId && (d().establishments || {})[w.estId]; if (e) return e; } return null; };
const areaUsers = (shop) => (shop ? require('./shopnotify').supervisorsOf(shop).filter((u) => u.id !== shop.userId) : []);

// من هذا المستخدم في هذا الملف؟ null = لا يراه
function open(user, requestId, ctx = {}) {
  const r = d().requests[requestId]; if (!r) return null;
  const root = rootOf(r); const chain = chainOf(root);
  // طلب بلا فني بعد: المحل المسؤول عن الحي عضو في قروبه من اللحظة الأولى (يراه وينتظر فنياً)
  let shop = shopOf(chain);
  if (!shop && ['searching', 'open', 'waiting'].includes(root.status) && !root.assignedWorkerId) { try { shop = require('./ladder').people(root).pt || null; } catch (_) { shop = null; } }
  const mine = Object.values(d().workers).filter((w) => w.userId === user.id).map((w) => w.id);
  const who = ctx.who || null; let role = null; let workerId = null;
  if (root.customerId === user.id) role = 'c';
  else if (chain.some((x) => mine.includes(x.assignedWorkerId))) { role = 't'; workerId = [...chain].reverse().find((x) => mine.includes(x.assignedWorkerId)).assignedWorkerId; }
  else if (who && who.role === 'owner') role = 'm';
  else if (shop && (shop.userId === user.id || ((() => { try { return (require('./partners').byShop(shop.id) || {}).userId; } catch (_) { return null; } })() === user.id))) role = 's';   // صاحب المحل: مالك سجل المحل أو شريكه المرتبط به
  else if (areaUsers(shop).some((u) => u.id === user.id) || (who && who.role === 'area' && ctx.inScope && ctx.inScope(who, root))) role = 'a';
  else if ((estOf(chain) || {}).userId === user.id) role = 'e';
  if (!role) return null;
  const sponsor = estOf(chain);
  return { sponsor, user, role, workerId, root, chain, shop, current: latestVisit(chain), ticket: ticketOf(chain), wticket: wticketOf(chain) };
}

// قاعدة المالك (2026-12-25): قروب الطلب واحد يرى فيه كل عضو كل شيء. الاستثناء الوحيد سجل بلاغ الفني، وهو قروب مشكلة الفني ولمديريه لا للعميل
const sees = (c, item) => (item.see === 'tsame' ? 'tsame'.includes(c.role) : true);

const nameOf = (c, from, x) => {
  if (from === 'customer') return c.role === 'c' ? 'أنا' : `${(d().users[c.root.customerId] || {}).name || 'العميل'} (العميل)`;
  if (from === 'worker') { const w = d().workers[x.workerId]; return `${w ? w.name : 'الفني'} · فني`; }
  if (from === 'admin') return 'إدارة معلم';
  if (from === 'shop') return c.shop ? c.shop.name : 'المحل';
  if (from === 'area') return `${x.by || 'مشرف الحي'} · مشرف`;
  if (from === 'est') return `${x.by || 'المؤسسة'} · كفيل`;
  return '';
};
const SIDE = { c: 'customer', t: 'worker', s: 'shop', a: 'area', m: 'admin', e: 'est' };

// من فعل الإجراء: يُكتب في محادثة الطلب باسمه ودوره (قرار المالك 2026-12-10)
const BY_WORKER = ['enroute', 'arrived', 'inspecting', 'quoted', 'awaiting_payment', 'done'];
function actorOf(e, r) {
  if (e.by && e.by.name) return { side: e.by.side || 'm', name: e.by.name, role: e.by.role || '' };   // من نفّذ مكتوب في الحدث نفسه
  if (e.type === 'cancelled' || e.type === 'expansion-expired') {   // إلغاءات قديمة بلا فاعل مكتوب: يُستنتج من سبب الإلغاء
    const cu = (d().users[r.customerId] || {}).name || 'العميل';
    if (e.type === 'expansion-expired' || r.cancelReason === 'timeout') return { side: 'sys', name: 'النظام', role: 'إغلاق آلي' };
    if (r.closedBy && r.closedBy.name) return { side: r.closedBy.side || 'm', name: r.closedBy.name, role: r.closedBy.role || 'الإدارة' };
    if (r.cancelReason === 'admin') return { side: 'm', name: 'الإدارة', role: 'الإدارة' };
    if (r.cancelReason === 'test') return { side: 'c', name: cu, role: 'العميل (تجربة)' };
    return { side: 'c', name: cu, role: 'العميل' };
  }
  const w = d().workers[r.assignedWorkerId];
  const tk = (k) => ({ c: { side: 'c', name: (d().users[r.customerId] || {}).name || 'العميل', role: 'العميل' }, t: { side: 't', name: w ? w.name : 'الفني', role: 'الفني' }, s: { side: 's', name: 'المحل', role: 'المحل' }, a: { side: 'a', name: 'مشرف الحي', role: 'مشرف الحي' }, m: { side: 'm', name: 'إدارة معلم', role: 'المالك' } })[k];
  if (BY_WORKER.includes(e.type)) return tk('t');
  if (e.type === 'working' || e.type === 'bill-rejected') return tk('c');
  const t = String(e.text || '');
  if (/العميل/.test(t) && /(قال|أعاد|فتح|صعّد|صعد)/.test(t)) return tk('c');
  if (/المحل/.test(t)) return tk('s');
  if (/مشرف/.test(t)) return tk('a');
  if (/(ثبت|رُفض|تم قبول|الإدارة|اعتمد)/.test(t)) return tk('m');
  return null;
}
/** صاحب سطر في سجل البلاغ: العميل/الفني/مشرف الحي/المحل/المالك باسمه */
function logActor(by, c) {
  if (by === 'customer') return { side: 'c', name: (d().users[c.root.customerId] || {}).name || 'العميل', role: 'العميل' };
  if (by === 'worker') { const w = workerOf(c.current || c.root); return { side: 't', name: w ? w.name : 'الفني', role: 'الفني' }; }
  if (by === 'area') return { side: 'a', name: 'مشرف الحي', role: 'المشرف' };
  if (by === 'supervisor') return { side: 's', name: c.shop ? c.shop.name : 'المحل', role: 'المحل' };
  if (c.shop && by === c.shop.name) return { side: 's', name: by, role: 'المحل' };
  return { side: 'm', name: String(by), role: 'الإدارة' };
}
function items(c) {
  const out = []; const push = (x) => out.push({ see: ALL, ...x });
  const root = c.root;
  push({ id: 'open', type: 'msg', from: 'customer', text: root.desc || '', at: root.createdAt, photos: (root.photos || []).length, video: !!root.video, requestId: root.id });
  // قبل التعيين: كل عرض باسم صاحبه وسعره وتقييمه، وما فعله النظام والمحلات (للإدارة والمشرف والمحل)
  for (const r of c.chain) {
    const offers = Array.isArray(r.offers) ? r.offers : Object.values(r.offers || {});
    for (const o of offers) {
      const w = d().workers[o.workerId]; if (!w) continue; const p = partnerOf(w);
      push({ id: `of${r.id}${w.id}`, type: 'offer', from: 'worker', workerId: w.id, price: Number(o.price) || 0, shopName: p ? p.name : null, rating: w.rating || null, ratingCount: w.ratingCount || 0, jobs: w.jobs || 0, chosen: r.assignedWorkerId === w.id, text: `عرض ${Number(o.price) || 0} ريال`, at: o.at || r.createdAt });
    }
    for (const e of r.events || []) if (['discover', 'referral', 'direct'].includes(e.type)) push({ id: `pe${r.id}${e.t || e.at}${e.type}`, type: 'sys', text: e.text, at: e.t || e.at || r.createdAt, see: 'sam' });
  }
  c.chain.forEach((r, i) => {
    const w = workerOf(r); const p = partnerOf(w);
    if (w) push({ id: 'v' + r.id, type: 'sys', text: `الزيارة ${i + 1} · ${w.name}${p ? ' · ' + p.name : ''}`, at: r.assignedAt || r.createdAt });
    for (const e of r.events || []) if ((CHAT_EV.includes(e.type) || (r.warrantyOf && ['scheduled', 'assigned'].includes(e.type))) && e.text !== 'قال العميل: ما انحلت' && !(e.type === 'ticket' && c.ticket && STAFF.includes(c.role))) push({ id: `e${r.id}${e.at}${e.type}`, type: 'sys', ev: e.type, rid: r.id, actor: actorOf(e, r), ...(e.type === 'quoted' && r.bill ? { amount: r.bill.total, bill: (r.bill.items || []).map((x) => ({ name: x.name, qty: x.qty, price: x.price })) } : {}), text: c.role === 'c' ? (e.type === 'cancelled' && e.by && e.by.side !== 'c' ? `أُغلق طلبك${r.closeNote ? `: ${r.closeNote}` : '. نعتذر منك، لم نجد فنياً متاحاً في وقته'}` : e.text) : aboutCustomer(e.text), at: e.at, ...(['enroute', 'arrived', 'inspecting'].includes(e.type) && (r.district || root.district) ? { place: r.district || root.district } : {}), flag: e.type === 'ticket' || e.type === 'dispute' });
    for (const m of r.chat || []) push({ id: m.id, type: 'msg', from: m.from, workerId: m.from === 'worker' ? (m.workerId || r.assignedWorkerId) : undefined, by: m.by, text: m.text, at: m.at, photo: m.photo, voice: m.voice, sec: m.sec });
    if (r.report) push({ id: 'rp' + r.id, type: 'report', from: 'worker', workerId: r.report.workerId, at: r.report.at, fault: r.report.fault, text: r.report.text, voice: r.report.voice, sec: r.report.sec, photo: r.report.photo, result: r.report.result, resultName: RESULT[r.report.result] });
    if (r.review) {   // التقييم بطاقة باسم العميل بعد الإنهاء
      const m = Math.min(Number(r.review.workerRating) || 5, r.review.shopRating != null ? Number(r.review.shopRating) : 5);
      push({ id: 'rv' + r.id, type: 'sys', ev: 'review', rid: r.id, stars: m, actor: { side: 'c', name: (d().users[r.customerId] || {}).name || 'العميل', role: 'العميل' }, text: `قيّم الفني ★${Number(r.review.workerRating) || 5}${r.review.shopRating != null ? ` والمحل ★${r.review.shopRating}` : ''}${r.review.comment ? `: «${r.review.comment}»` : ''}`, at: r.review.at });
    }
    if (r.status === 'done' && r.price > 0) {   // إيصال الدفع فقاعة في قروب الطلب: الرقم والمبلغ ومن استلمه
      const rw = workerOf(r);
      push({ id: 'rc' + r.id, type: 'money', rid: r.id, receipt: { no: String(r.id).toUpperCase(), amount: r.price, method: r.paymentMethod === 'cash' ? 'كاش' : (r.paymentMethod || 'مدفوع'), by: rw ? rw.name : 'الفني', at: r.paidAt || r.doneAt || r.createdAt, items: ((r.bill && r.bill.items) || []).map((x) => ({ name: x.name, qty: x.qty, price: x.price })) }, text: `🧾 إيصال ${String(r.id).toUpperCase()} · ${r.price} ريال · ${r.paymentMethod === 'cash' ? 'كاش' : (r.paymentMethod || 'مدفوع')} · استلمه ${rw ? rw.name : 'الفني'}`, at: r.paidAt || r.doneAt || r.createdAt });
    }
    if (r.status === 'done' && r.price > 0) {   // بطاقة «مالية الطلب» الموحّدة: الأرقام نفسها عند كل أطراف القروب (الفني والمحل والمشرف والمالك)، من قيود العمولة ذاتها
      const led = (d().ledger || []).filter((x) => x.requestId === r.id && x.status !== 'void' && x.kind !== 'compensation');
      const mn = led.find((x) => !x.kind); const sp = led.find((x) => x.kind === 'supervisor' && !x.comp); const rc = led.find((x) => x.kind === 'recruiter');
      if (mn) {
        const platform = Number(mn.commission) || 0; const shopGross = (Number(mn.share) || 0) + (Number(mn.recruitCut) || 0); const sup = sp ? Number(sp.share) || 0 : 0; const rec = rc ? Number(rc.share) || 0 : (Number(mn.recruitCut) || 0);
        push({ id: 'fs' + r.id, type: 'money', rid: r.id, see: 'tsame', at: (r.paidAt || r.doneAt || r.createdAt) + 1, split: { price: r.price, total: platform + shopGross, platform, platformNet: platform - sup, supervisor: sup, shop: shopGross - rec, recruiter: rec, shopGross, collected: mn.status === 'paid' } });
      }
    }
    if (r.confirm) push({ id: 'cf' + r.id, type: 'sys', text: r.confirm.solved ? 'أكد العميل: «انحلت»' : 'قال العميل: «ما انحلت»', at: r.confirm.at, flag: !r.confirm.solved, ok: r.confirm.solved });
  });
  { // انتهاء الضمان: بعد 7 أيام من إنجاز آخر زيارة تُقفل المراسلة ويظهر صندوق الختام في القروب
    const last = c.chain[c.chain.length - 1];
    if (last && last.status === 'done' && last.doneAt && now() - last.doneAt > 7 * DAY) push({ id: 'wend' + last.id, type: 'sys', ev: 'wend', rid: last.id, text: 'اكتملت مدة الضمان (7 أيام). أُقفلت المراسلة، والقروب سجلٌّ للرجوع.', at: last.doneAt + 7 * DAY, actor: { side: 'm', name: 'معلم', role: 'النظام' } });
  }
  for (const n of root.notes || []) push({ id: n.id, type: 'note', from: n.from, by: n.by, text: n.text, at: n.at, photo: n.photo, voice: n.voice, sec: n.sec, see: STAFF });
  // سجل بلاغ الفني: يراه الفني وأصحاب القرار لا العميل (قد يكون عن إساءة أو موقع غير آمن)
  if (c.wticket) for (const [i, l] of (c.wticket.log || []).entries()) if (i > 0) push({ id: `wl${c.wticket.id}${i}`, type: 'sys', text: l.text, at: l.at + 1, see: 'tsame', flag: true, ...(l.by && l.by !== 'system' ? { actor: logActor(l.by, c) } : {}) });
  // قرارات البلاغ: كل قرار له صاحب بطاقةٌ باسمه (system = آلي بلا اسم)
  if (c.ticket) for (const [i, l] of (c.ticket.log || []).entries()) push({ id: `tl${c.ticket.id}${i}`, type: 'sys', text: l.text, at: l.at + 1, see: STAFF, flag: true, ...(l.by && l.by !== 'system' ? { actor: logActor(l.by, c) } : {}) });
  // ما كُتب في قروب البلاغ: شكوى العميل بقلمه وطلب المحل للصور وجواب العميل، ليبقى سجل الطلب كاملاً من بدايته إلى نهايته
  if (c.ticket) {
    const pg = (d().pgroups || {})['pgt_' + c.ticket.id]; const FR = { customer: 'customer', shop: 'shop', worker: 'worker', area: 'area', owner: 'admin' };
    if (c.ticket.photoAsk) push({ id: `pa${c.ticket.id}`, type: 'msg', from: 'shop', text: '📷 اطلب منك المحل صوراً توضّح المشكلة: صوّرها من الزر أسفل', at: c.ticket.photoAsk.at, see: 'c' });
    for (const [i, m] of ((pg && pg.msgs) || []).entries()) if (!m.sys && m.by && FR[m.by.role]) push({ id: `pm${c.ticket.id}${i}`, type: 'msg', from: FR[m.by.role], text: m.text, at: m.at });
  }
  for (const m of moneyRows(c)) push({ id: 'mo' + m.id, type: 'money', text: m.text, at: m.at, see: m.see, onlyWorker: m.onlyWorker });
  return out.filter((x) => sees(c, x)).sort((a, b) => a.at - b.at).map((x) => {
    const { see, onlyWorker, ...rest } = x;
    return x.from ? { ...rest, name: nameOf(c, x.from, x), mine: x.from === SIDE[c.role] && (x.from !== 'worker' || x.workerId === c.workerId) } : rest;
  });
}

const MONEY = {
  customer_claim: (m) => `يطالب العميل باسترداد ${m.amount} ريال`,
  worker_claim: (m, n) => `${n} يطالب بأجرة ${m.amount} ريال`,
  refund: (m) => `سُجّل ردّ ${m.amount} ريال للعميل`,
  paid_worker: (m, n) => `سُجّل دفع ${m.amount} ريال إلى ${n}`,
};
function moneyRows(c) {
  const out = []; const root = c.root;
  if (root.paidAt && root.paymentMethod === 'cash' && root.price > 0) {
    const w = workerOf(root);
    out.push({ id: 'paid', kind: 'paid', amount: root.price, at: root.paidAt, text: `دفع العميل ${root.price} ريال كاش${w ? ' إلى ' + w.name : ''}`, see: 'csam', confirmed: true });
  }
  for (const m of root.money || []) {
    const w = m.workerId && d().workers[m.workerId]; const n = w ? w.name : 'الفني';
    const own = m.kind === 'worker_claim' || m.kind === 'paid_worker';
    out.push({ id: m.id, kind: m.kind, amount: m.amount, at: m.at, workerId: m.workerId, text: MONEY[m.kind](m, n), see: own ? 'tsam' : 'csam', onlyWorker: own ? m.workerId : undefined, confirmed: !!m.confirmedAt,
      needsMe: !m.confirmedAt && ((m.kind === 'refund' && c.role === 'c') || (m.kind === 'paid_worker' && c.role === 't' && m.workerId === c.workerId)) });
  }
  return out;
}
const moneyKinds = (c) => (c.role === 'c' ? ['customer_claim'] : c.role === 't' ? ['worker_claim'] : c.role === 's' || c.role === 'm' ? ['refund', 'paid_worker'] : []);

function visits(c) {
  return c.chain.filter((r) => r.assignedWorkerId).map((r, i) => {
    const w = workerOf(r); const msgs = (r.chat || []).filter((m) => m.from === 'worker');
    const sent = [(r.report && r.report.voice) || msgs.some((m) => m.voice) ? 'صوت' : null, (r.report && r.report.photo) || msgs.some((m) => m.photo) ? 'صورة' : null, r.report ? 'تقرير' : null].filter(Boolean).join(' و');
    const result = r.report ? RESULT[r.report.result] : r.status === 'cancelled' ? 'أُلغي' : r.status === 'done' ? 'أُنجز بلا تقرير' : 'جارٍ';
    return { n: i + 1, requestId: r.id, workerId: r.assignedWorkerId, name: w ? w.name : '', sent: sent || '—', result, good: !!(r.report && r.report.result === 'done'), bad: !!(r.report && r.report.result !== 'done'), at: r.assignedAt || r.createdAt };
  });
}

const stageName = (t) => (t && t.status === 'open_supervisor' ? 'المحل' : t && t.status === 'open_area' ? 'مشرف الحي' : t && t.status === 'open_admin' ? 'الإدارة' : null);

/** الدور على من الآن (شارة أعلى الطلب): جملة واحدة بلا غموض */
function turnOf(c) {
  const r = c.current || c.root; const t = c.ticket; const mins = Math.round((now() - c.root.createdAt) / 60000);
  const offers = (Array.isArray(r.offers) ? r.offers : Object.values(r.offers || {})).length;
  if (t && ['open_supervisor', 'open_area', 'open_admin'].includes(t.status)) return { who: t.status === 'open_admin' ? 'المالك' : t.status === 'open_area' ? 'المشرف' : 'المحل', text: 'شكوى مفتوحة تنتظر قرار صاحب الدور', hot: true };
  switch (r.status) {
    case 'searching': case 'waiting': return { who: mins > 15 ? 'المحل والمشرف' : 'النظام', text: mins > 15 ? `مرّ ${mins} دقيقة ولا فني: تدخّلوا` : 'نبحث عن فني قريب', hot: mins > 15 };
    case 'open': return offers ? { who: 'العميل', text: `اختر أحد العروض (${offers})`, hot: mins > 15 } : { who: mins > 15 ? 'المحل والمشرف' : 'الفنيون', text: mins > 15 ? `مرّ ${mins} دقيقة بلا عرض: تدخّلوا` : 'بانتظار عرض من فني', hot: mins > 15 };
    case 'assigned': case 'enroute': return { who: 'الفني', text: 'في طريقه إلى العميل' };
    case 'arrived': case 'inspecting': return { who: 'الفني', text: 'يعاين العطل ويرسل الفاتورة' };
    case 'quoted': return { who: 'العميل', text: 'يوافق على الفاتورة' };
    case 'working': return { who: 'الفني', text: 'يعمل الآن' };
    case 'awaiting_payment': return { who: 'العميل', text: 'يدفع للفني' };
    case 'cancelled': return { who: '', text: 'أُلغي الطلب' };
    case 'done': return { who: '', text: 'انتهى الطلب' };
    default: return { who: '', text: '' };
  }
}

function view(c, opts = {}) {
  const vs = visits(c); const t = c.ticket; const root = c.root;
  const cust = d().users[root.customerId] || {};
  const customerPhone = cust.phone || null;
  const shopPhone = c.shop ? c.shop.phone || ((d().users[c.shop.userId] || {}).phone) || null : null;
  const calls = [];
  if (['s', 'a', 'm'].includes(c.role) && customerPhone) calls.push({ label: 'اتصل بالعميل', phone: customerPhone });
  if (['a', 'm'].includes(c.role) && shopPhone) calls.push({ label: 'اتصل بالمحل', phone: shopPhone });
  const currentTech = c.role === 't' && c.current.assignedWorkerId === c.workerId;
  // أعضاء القروب ببياناتهم: يضغط أي عضو صورته فيرى ملفه ويتصل به (قرار المالك 2026-12-21)
  const people = (() => {
    const o = {}; const rt = c.current || c.root;
    o.c = { uid: root.customerId, bio: cust.bio || '', since: cust.createdAt || null, name: cust.name || 'العميل', phone: customerPhone, role: 'العميل', photo: cust.photo || null, jobs: Object.values(d().requests || {}).filter((x) => x.customerId === root.customerId && x.status === 'done').length };
    const w = workerOf(rt) || workerOf(c.root);
    if (w) { const pp = partnerOf(w); o.t = { uid: w.userId || null, bio: ((d().users[w.userId] || {}).bio) || '', since: w.createdAt || null, craftName: engine.craftName(w.craft || root.craft), name: w.name, phone: w.phone || null, role: `فني ${engine.craftName(w.craft || root.craft)}`, rating: w.ratingCount > 0 ? Math.round(w.rating * 10) / 10 : null, ratingCount: w.ratingCount || 0, jobs: w.jobs || 0, online: !!w.online, shop: pp ? pp.name : null, workerId: w.id, photo: w.photo || null, gallery: (w.gallery || []).slice(0, 6), vehicle: w.vehicle ? { type: w.vehicle.type, color: w.vehicle.color, plate: w.vehicle.plate, status: w.vehicle.status } : null, ...(c.role === 't' && c.workerId === w.id ? { idStatus: w.idFile ? (w.idStatus || 'pending') : null } : {}),
      badges: (w.badges || []).map((x) => x.label),
      reviews: Object.values(d().requests || {}).filter((x) => x.assignedWorkerId === w.id && x.review && !!x.test === !!w.test).sort((x, y) => y.review.at - x.review.at).slice(0, 5).map((x) => { const cu = (d().users || {})[x.customerId]; return { rating: x.review.workerRating, comment: x.review.comment || '', reply: x.review.reply || null, customer: String((cu && cu.name) || '').trim().split(/\s+/)[0] || 'عميل', at: x.review.at }; }) }; }
    if (c.shop) {
      const ws = (() => { try { return require('./partners').workersOf(c.shop); } catch (_) { return []; } })(); const wid = new Set(ws.map((x) => x.id));
      const rv = Object.values(d().requests || {}).filter((x) => wid.has(x.assignedWorkerId) && x.review && x.review.workerRating);
      o.s = { uid: c.shop.userId || ((() => { try { return (require('./partners').byShop(c.shop.id) || {}).userId; } catch (_) { return null; } })()) || null, workers: ws.length, name: c.shop.name, phone: shopPhone, role: 'المحل', jobs: Object.values(d().requests || {}).filter((x) => wid.has(x.assignedWorkerId) && x.status === 'done').length, rating: rv.length ? Math.round(rv.reduce((a2, x) => a2 + x.review.workerRating, 0) / rv.length * 10) / 10 : null, ratingCount: rv.length,
        reviews: rv.sort((x, y) => y.review.at - x.review.at).slice(0, 5).map((x) => { const cu = (d().users || {})[x.customerId]; return { rating: x.review.workerRating, comment: x.review.comment || '', reply: x.review.reply || null, customer: String((cu && cu.name) || '').trim().split(/\s+/)[0] || 'عميل', at: x.review.at }; }) };
    }
    try {
      const pe = require('./ladder').people(root); const st = pe.supId && (d().staff || {})[pe.supId];
      if (st) { const su = Object.values(d().users || {}).find((u) => u.emailVerified && u.email && String(u.email).toLowerCase() === String(st.email || '').toLowerCase()); o.a = { uid: su ? su.id : null, name: st.name || 'مشرف الحي', phone: su ? su.phone || null : null, role: 'مشرف الحي' }; }
    } catch (_) { /* لا مشرف */ }
    o.m = { name: 'إدارة معلم', phone: null, role: 'المالك' };
    return o;
  })();
  const out = {
    turn: turnOf(c),
    people,
    nav: (c.role === 't' && currentTech && ['assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working'].includes(c.current.status) && Number.isFinite(Number(c.current.lat)) && Number.isFinite(Number(c.current.lng))) ? { lat: Number(c.current.lat), lng: Number(c.current.lng) } : null,
    track: (() => {   // تتبّع بلا إحداثيات: الحالة والمسافة والوقت المتوقع فقط (الخريطة بالمسار للعميل والفني وحدهما)
      const cur = c.current || root, w = cur.assignedWorkerId ? d().workers[cur.assignedWorkerId] : null; if (!w) return { status: cur.status, tech: null };
      let km = null, min = null;
      if ([cur.lat, cur.lng, w.lat, w.lng].every((x) => Number.isFinite(Number(x)))) {
        const R = 6371, r = (x) => Number(x) * Math.PI / 180, dl = r(cur.lat) - r(w.lat), dg = r(cur.lng) - r(w.lng);
        const h = Math.sin(dl / 2) ** 2 + Math.cos(r(w.lat)) * Math.cos(r(cur.lat)) * Math.sin(dg / 2) ** 2;
        km = Math.round(2 * R * Math.asin(Math.sqrt(h)) * 1.3 * 10) / 10; min = Math.max(1, Math.round(km / 30 * 60));
      }
      return { status: cur.status, tech: w.name || 'الفني', km, min };
    })(),
    canOps: ['a', 'm'].includes(c.role) && ['searching', 'waiting', 'open'].includes((c.current || c.root).status),
    id: root.id, role: c.role, craft: engine.craftName(root.craft), title: `${c.role === 'c' ? 'طلبك' : ((d().users[root.customerId] || {}).name || 'العميل')} · ${engine.craftName(root.craft)}`,
    header: { visits: vs.length, techs: new Set(vs.map((v) => v.workerId)).size, days: Math.max(1, Math.ceil((now() - root.createdAt) / DAY)), complaint: t ? (t.status === 'open_supervisor' ? 'شكوى مفتوحة' : ['open_area', 'open_admin'].includes(t.status) ? 'شكوى مصعّدة' : 'شكوى مغلقة') : null, with: c.role === 'c' ? null : stageName(t), revisit: t && t.revisit ? { label: t.revisit.label, at: t.revisit.at } : null },
    items: items(c), visits: vs, money: moneyRows(c).filter((m) => sees(c, m)).map(({ see, onlyWorker, ...m }) => m), moneyKinds: moneyKinds(c),
    team: vs.map((v) => ({ id: v.workerId, name: v.name })),
    canSend: ['c', 's', 'm'].includes(c.role) || currentTech, canNote: ['s', 'a', 'm'].includes(c.role) || (c.role === 'e' && !!(c.sponsor || {}).canWrite), calls,
    sponsor: c.role === 'm' && c.sponsor ? { name: c.sponsor.name, canWrite: !!c.sponsor.canWrite } : null,
    canPropose: c.role === 'a' && !!t && t.status === 'open_area',
    proposal: t && t.proposal && ['s', 'a', 'm', 'e'].includes(c.role) ? t.proposal : null,
    ticketId: t && ['s', 'a', 'm'].includes(c.role) ? t.id : null, ticketStatus: t ? t.status : null,
    canSendTech: c.role === 's' && !!t && t.status === 'open_supervisor', canDecide: c.role === 'm' && !!t && ['open_area', 'open_admin'].includes(t.status),
    hasFile: !!t, canComplain: c.role === 'c' && !!(c.current || c.root).assignedWorkerId && !(t && tickets.OPEN.includes(t.status)), complainId: (c.current || c.root).id,
    shopToken: c.role === 's' && c.shop ? c.shop.token : null,
    workerReport: c.wticket && ['t', 's', 'a', 'm'].includes(c.role) ? { id: c.wticket.id, status: c.wticket.status, category: tickets.CATS.worker[c.wticket.category] || c.wticket.category, text: c.wticket.text, open: tickets.OPEN.includes(c.wticket.status) } : null,
    reportCats: c.role === 't' ? tickets.CATS.worker : null,
  };
  out.sat = ['s', 'a', 'm', 'e'].includes(c.role) ? require('./sat').of(c.root) : null;   // رضا العميل (لون الطلب عند الإدارة)
  out.acts = opts.noActs ? [] : require('./caseacts').acts(c, out);   // إجراءات الدور بضغطة
  return out;
}

// ---------- محادثات الطلبات: لكل من يتابع غيره (المحل، المؤسسة، المشرف، المالك) ----------
function toneOf(chain, t) {
  if (t && tickets.OPEN.includes(t.status)) return t.status === 'open_supervisor' ? 'complaint' : 'escalated';
  const rated = [...chain].reverse().find((r) => r.review);
  if (rated) return rated.review.workerRating >= 4 ? 'good' : 'low';
  if (t) return 'settled';
  if (chain.some((r) => r.confirm && !r.confirm.solved)) return 'low';
  return chain.every((r) => ['done', 'cancelled'].includes(r.status)) ? 'closed' : 'live';
}
function threads(user, ctx = {}) {
  const roots = Object.values(d().requests).filter((r) => !r.warrantyOf && r.assignedWorkerId && !r.internal).sort((a, b) => b.createdAt - a.createdAt).slice(0, 200);
  const out = [];
  for (const root of roots) {
    const c = open(user, root.id, ctx); if (!c || !['s', 'a', 'm', 'e'].includes(c.role)) continue;
    if (c.role === 'm' && root.test && !(user.lab || user.test || (ctx.who && ctx.who.lab))) continue;
    const list = items(c); const last = list[list.length - 1] || {};
    const w = workerOf(c.current); const rated = [...c.chain].reverse().find((r) => r.review);
    out.push({ requestId: root.id, title: `${(d().users[root.customerId] || {}).name || 'عميل'} ← ${w ? w.name : 'فني'}`, craft: engine.craftName(root.craft),
      last: String(last.text || (last.voice ? 'تسجيل صوتي' : last.photo ? 'صورة' : '')).slice(0, 80), at: last.at || root.createdAt,
      tone: toneOf(c.chain, c.ticket), with: stageName(c.ticket), rating: rated ? rated.review.workerRating : null });
  }
  const rank = { escalated: 0, complaint: 1 };
  return out.sort((a, b) => (rank[a.tone] ?? 2) - (rank[b.tone] ?? 2) || b.at - a.at).slice(0, 100);
}

// ---------- مرفقات ----------
const AUDIO = { 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'm4a', 'audio/webm': 'webm', 'audio/ogg': 'ogg' };
function saveVoice(prefix, data) {
  const mt = String(data || '').match(/^data:(audio\/[\w.+-]+)(?:;[^,;]*)*;base64,(.+)$/);
  if (!mt || !AUDIO[mt[1]]) return { error: 'تسجيل غير صالح' };
  const buf = Buffer.from(mt[2], 'base64');
  if (buf.length > 1500 * 1024) return { error: 'التسجيل طويل، اختصره' };
  const ok = buf.length > 100 && (buf.slice(4, 8).toString('latin1') === 'ftyp' || buf.slice(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) || buf.slice(0, 4).toString('latin1') === 'OggS');
  if (!ok) return { error: 'تسجيل غير صالح' };
  const name = `cv-${prefix}-${now().toString(36)}.${AUDIO[mt[1]]}`; fs.writeFileSync(path.join(filesDir(), name), buf); return { name };
}
function savePhoto(prefix, data) {
  const mt = String(data || '').match(/^data:image\/(jpeg|png);base64,(.+)$/); if (!mt) return { error: 'صورة غير صالحة' };
  const buf = Buffer.from(mt[2], 'base64'); if (buf.length > 900 * 1024) return { error: 'الصورة كبيرة' };
  const name = `cp-${prefix}-${now().toString(36)}.${mt[1] === 'png' ? 'png' : 'jpg'}`; fs.writeFileSync(path.join(filesDir(), name), buf); return { name };
}
// ملف مرفق: يُخدَّم فقط إن ظهر في عنصر يراه صاحب الدور
function file(c, name) {
  if (!items(c).some((x) => x.photo === name || x.voice === name)) return null;
  const f = path.join(filesDir(), path.basename(name)); if (!fs.existsSync(f)) return null;
  const ext = path.extname(f).slice(1);
  return { path: f, type: { png: 'image/png', jpg: 'image/jpeg', m4a: 'audio/mp4', webm: 'audio/webm', ogg: 'audio/ogg' }[ext] || 'application/octet-stream' };
}
function fileAny(name) {   // بعد التحقق من الصلاحية عند المستدعي
  const f = path.join(filesDir(), path.basename(name)); if (!fs.existsSync(f)) return null;
  const ext = path.extname(f).slice(1);
  return { path: f, type: { png: 'image/png', jpg: 'image/jpeg', m4a: 'audio/mp4', webm: 'audio/webm', ogg: 'audio/ogg' }[ext] || 'application/octet-stream' };
}
function attachments(prefix, body) {
  const out = {};
  if (body.photo) { const p = savePhoto(prefix, body.photo); if (p.error) return p; out.photo = p.name; }
  if (body.voice) { const v = saveVoice(prefix, body.voice); if (v.error) return v; out.voice = v.name; out.sec = Math.min(180, Math.max(1, Math.round(Number(body.sec) || 1))); }
  return out;
}

// رسالة في الملف. الملاحظة الداخلية لا تدخل محادثة العميل والفني
function post(c, body, who) {
  const note = body.note === true || c.role === 'a' || c.role === 'e';
  if (note && !view(c).canNote) return { ok: false, error: 'غير مسموح' };
  if (!note && !view(c).canSend) return { ok: false, error: 'القراءة فقط: لست الفني الحالي' };
  const text = String(body.text || '').trim().slice(0, 500);
  const att = attachments(c.root.id, body); if (att.error) return { ok: false, error: att.error };
  if (!text && !att.photo && !att.voice) return { ok: false, error: 'الرسالة فارغة' };
  const msg = { id: store.id('m'), from: SIDE[c.role], text, at: now(), ...att, ...(who ? { by: String(who).slice(0, 40) } : {}), ...(c.role === 't' ? { workerId: c.workerId } : {}) };
  if (note) { c.root.notes = c.root.notes || []; c.root.notes.push(msg); if (c.root.notes.length > 200) c.root.notes.shift(); }
  else { const r = c.current; r.chat = r.chat || []; r.chat.push(msg); if (r.chat.length > 300) r.chat.shift(); }
  store.save(); return { ok: true, msg, note, requestId: c.current.id };
}

function addMoney(c, body) {
  const kind = String(body.kind || ''); if (!moneyKinds(c).includes(kind)) return { ok: false, error: 'غير مسموح' };
  const amount = money2(Number(body.amount)); if (!(amount >= 1 && amount <= 5000)) return { ok: false, error: 'المبلغ من 1 إلى 5000' };
  let workerId = null;
  if (kind === 'worker_claim') workerId = c.workerId;
  if (kind === 'paid_worker') { workerId = String(body.workerId || ''); if (!c.chain.some((r) => r.assignedWorkerId === workerId)) return { ok: false, error: 'اختر الفني' }; }
  const list = (c.root.money = c.root.money || []);
  if (list.some((m) => m.kind === kind && m.workerId === workerId && m.amount === amount && !m.confirmedAt)) return { ok: false, error: 'مسجّل من قبل' };
  if (list.length >= 40) return { ok: false, error: 'سجل المال ممتلئ' };
  const m = { id: store.id('y'), kind, amount, workerId, by: c.user.id, at: now() }; list.push(m); store.save(); return { ok: true, money: m };
}
function confirmMoney(c, id) {
  const row = moneyRows(c).find((m) => m.id === id); if (!row || !row.needsMe) return { ok: false, error: 'لا يمكن تأكيده' };
  const m = c.root.money.find((x) => x.id === id); m.confirmedAt = now(); store.save(); return { ok: true };
}

// ---------- تقرير الفني وتأكيد العميل ----------
function closing(r, w, body) {
  if (r.assignedWorkerId !== w.id) return { ok: false, error: 'غير مسموح' };
  if (!['inspecting', 'quoted', 'working', 'awaiting_payment', 'done'].includes(r.status)) return { ok: false, error: 'التقرير بعد الكشف' };
  if (r.confirm) return { ok: false, error: 'أكّد العميل هذا العمل' };
  const result = String(body.result || ''); if (!RESULT[result]) return { ok: false, error: 'اختر النتيجة' };
  if (!body.photo && !(r.report && r.report.photo)) return { ok: false, error: 'صوّر بعد العمل' };
  const att = attachments(r.id, body); if (att.error) return { ok: false, error: att.error };
  const text = String(body.text || '').trim().slice(0, 500);
  if (!text && !att.voice && !(r.report && (r.report.voice || r.report.text))) return { ok: false, error: 'قل ماذا فعلت: سجّل أو اكتب' };
  const prev = r.report || {};
  const geo = Number.isFinite(Number(body.lat)) && Number.isFinite(Number(body.lng)) && body.lat !== null && body.lng !== null ? { lat: Math.round(Number(body.lat) * 1e5) / 1e5, lng: Math.round(Number(body.lng) * 1e5) / 1e5 } : prev.geo;
  r.report = { geo, workerId: w.id, fault: String(body.fault || '').slice(0, 40) || prev.fault || '', text: text || prev.text || '', result, at: now(), photo: att.photo || prev.photo, voice: att.voice || prev.voice, sec: att.sec || prev.sec };
  engine.event(r, 'report', `أرسل ${w.name} تقرير الزيارة: ${RESULT[result]}`); store.save(); return { ok: true, report: r.report };
}

// «انحلت / ما انحلت»: النفي يفتح شكوى في الملف نفسه، أو يصعّد شكوى حُلّت ولم تنفع
function solved(r, body) {
  if (r.status !== 'done') return { ok: false, error: 'لم ينته العمل بعد' };
  if (r.confirm) return { ok: false, error: 'سجّلنا جوابك' };
  const yes = body.solved === true;
  if (!yes && now() - (r.doneAt || 0) > 7 * DAY) return { ok: false, error: 'انتهت مدة الضمان' };
  let ticket = null; let escalated = false;
  if (!yes) {
    const chain = chainOf(rootOf(r)); const t = ticketOf(chain);
    if (t && tickets.OPEN.includes(t.status)) { ticket = t; t.log = t.log || []; t.log.push({ at: now(), by: 'customer', text: 'قال العميل: ما انحلت' }); }
    else if (t && t.status === 'resolved' && now() - (t.resolvedAt || 0) < 72 * 3600e3 && t.reporter === 'customer') {
      // قرّر المحل ولم تنفع: يُعاد فتح البلاغ نفسه ويُصعَّد (طلب واحد = مطالبة ضمان واحدة، فلا يُفتح ثانٍ)
      const e = tickets.escalate(t.id, 'customer', body.text); if (!e.ok) return e;
      ticket = e.ticket; escalated = true;
    } else {
      const o = tickets.open({ requestId: r.id, reporter: 'customer', category: 'quality', text: body.text, force: true, otherWorker: body.otherWorker === true });
      if (!o.ok) return o;
      ticket = o.ticket;
      if (t && t.status === 'resolved') { const e = tickets.escalate(ticket.id, 'customer', body.text); escalated = e.ok; }   // حُلّت مرة ولم تنفع: إلى الإدارة
    }
  }
  r.confirm = { solved: yes, at: now() }; store.save(); return { ok: true, ticket, escalated };
}

// ما يظهر في شاشة الطلب
function forRequest(r, cust) {
  const root = rootOf(r); const chain = chainOf(root);
  const rp = r.report;
  return {
    caseId: root.id, visits: chain.filter((x) => x.assignedWorkerId).length,
    report: rp ? { result: rp.result, resultName: RESULT[rp.result], text: rp.text, fault: rp.fault, photo: rp.photo || null, voice: rp.voice || null, sec: rp.sec || null } : null,
    askSolved: !!cust && r.status === 'done' && !r.confirm && !!rp && now() - (r.doneAt || 0) <= 7 * DAY,
    solved: r.confirm ? r.confirm.solved : null,
  };
}

// تذكير واحد بعد يوم لمن لم يؤكد
function due(t = now()) {
  const out = [];
  for (const r of Object.values(d().requests)) if (r.report && !r.confirm && !r.confirmReminded && r.status === 'done' && !r.test && t - (r.doneAt || 0) >= DAY && t - (r.doneAt || 0) < 3 * DAY) { r.confirmReminded = t; out.push(r); }
  if (out.length) store.save();
  return out;
}

module.exports = { threads, open, view, post, file, fileAny, attachments, addMoney, confirmMoney, closing, solved, forRequest, due, rootOf, chainOf, ticketOf, areaUsers, FAULTS, RESULT };

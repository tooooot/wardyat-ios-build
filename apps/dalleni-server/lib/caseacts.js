// إجراءات كل دور بضغطة داخل محادثة الطلب (قرار المالك 2026-12-10، البروتوتايب inbox-proto-t5m2q8):
// يعرض الخطوة التالية فقط لمن عليه الدور. التنفيذ عبر المسارات القائمة نفسها (لا منطق جديد هنا).
// الحقول: key, label, kind (primary|secondary|danger), endpoint+body (ضغطة واحدة) أو open (شاشة: closing|bill|complain|af|loc)، confirm (سؤال قبل التنفيذ)
const store = require('./store');
const tickets = require('./tickets');
const d = () => store.data(); const now = () => Date.now();
const DAY = 86400e3;

function forWorker(c) {
  const r = c.current; if (!r || r.assignedWorkerId !== c.workerId) return [];
  const st = `/api/worker/requests/${r.id}/status`; const out = [];
  if (r.status === 'assigned') out.push({ key: 'enroute', label: 'في الطريق', icon: 'car', kind: 'primary', endpoint: st, body: { status: 'enroute' } });
  if (r.status === 'enroute') out.push({ key: 'arrived', label: 'وصلت', icon: 'pin', kind: 'primary', endpoint: st, body: { status: 'arrived' }, open: 'loc' });
  if (r.status === 'arrived') out.push({ key: 'inspecting', label: 'بدأت الكشف', icon: 'search', kind: 'primary', endpoint: st, body: { status: 'inspecting' } });
  if (r.status === 'inspecting' && r.warrantyJob && r.warrantyKind) out.push({ key: 'wstart', label: 'بدأت الإصلاح (ضمان بلا فاتورة)', icon: 'tool', kind: 'primary', endpoint: st, body: { status: 'working' } });
  else if (r.status === 'inspecting') out.push({ key: 'bill', label: 'أرسل الفاتورة', icon: 'bill', kind: 'primary', open: 'bill', rid: r.id, craft: r.craft, services: r.services || [], endpoint: `/api/worker/requests/${r.id}/bill` });
  if (r.status === 'quoted') out.push({ key: 'wait_bill', label: 'بانتظار موافقة العميل', icon: 'wait', kind: 'secondary', disabled: true });
  if (r.status === 'working') out.push(r.report && r.report.photo
    ? { key: 'finish', label: 'أنجزت العمل', icon: 'done', kind: 'primary', endpoint: st, body: { status: r.warrantyKind ? 'done' : 'awaiting_payment' } }
    : { key: 'closing', label: 'أنجزت + صورة بعد', icon: 'camera', kind: 'primary', open: 'closing', rid: r.id, then: { endpoint: st, body: { status: r.warrantyKind ? 'done' : 'awaiting_payment' } } });
  if (r.status === 'awaiting_payment') { const amt = r.bill ? r.bill.total : r.price; out.push({ key: 'cash', label: `استلمت ${amt || ''} ريال كاش`.replace('  ', ' '), icon: 'cash', kind: 'primary', endpoint: st, body: { status: 'done', cashReceived: true } }); }
  // البلاغ من داخل الطلب: من القبول حتى 7 أيام بعد الإنهاء، ما لم يكن له بلاغ مفتوح على هذا الطلب
  const wt = c.wticket; const fresh = r.status !== 'done' || now() - (r.doneAt || 0) <= 7 * DAY;
  if (['assigned', 'enroute', 'arrived', 'inspecting', 'quoted', 'working', 'awaiting_payment', 'done'].includes(r.status) && fresh && !(wt && tickets.OPEN.includes(wt.status)))
    out.push({ key: 'wreport', label: 'بلّغ عن مشكلة', icon: 'flag', kind: 'secondary', open: 'wreport', rid: r.id, endpoint: `/api/worker/requests/${r.id}/report` });
  return out;
}

const OPENT = ['open_supervisor', 'open_area', 'open_admin'];
function forCustomer(c, v) {
  const r = c.current || c.root; const out = []; const t = c.ticket;
  if (t && t.photoAsk && !(t.photoSent || []).length && OPENT.includes(t.status)) out.push({ key: 'ph_send', label: '📷 صوّر المشكلة وأرسل', icon: 'camera', kind: 'primary', open: 'photo', endpoint: `/api/requests/${c.root.id}/problemphoto` });
  if (r.status === 'scheduled' && r.askWaiting) {   // حان الموعد: الفني ساكن حتى يؤكد العميل
    out.push({ key: 'rv_wait', label: 'نعم، أنا بالانتظار', icon: 'ok', kind: 'primary', endpoint: `/api/requests/${r.id}/revisit`, body: { waiting: true }, confirm: 'يتحرك الفني إليك الآن ويظهر لك في الطريق' });
  }
  if (r.status === 'scheduled' && r.awaitCustomer && r.slotOptions) {   // المحل اقترح عدة مواعيد بالتنسيق مع الفني: العميل يختار
    for (const o of r.slotOptions) out.push({ key: 'rv_pick_' + o.k, label: `أختار الموعد: ${o.label}`, icon: 'ok', kind: 'primary', endpoint: `/api/requests/${r.id}/revisit`, body: { approve: true, pick: o.k }, confirm: `الفني نفسه يعود ${o.label} بلا أي كلفة. هذا موعدك؟` });
    out.push({ key: 'rv_no', label: 'لا يناسبني أي موعد، اقترحوا غيرها', icon: 'no', kind: 'danger', endpoint: `/api/requests/${r.id}/revisit`, body: { approve: false }, confirm: 'يُعاد الأمر للمحل ليقترح مواعيد أخرى. متأكد؟' });
  } else if (r.status === 'scheduled' && r.awaitCustomer) {   // دورة الضمان: لا يتحرك الفني قبل موافقة العميل على الموعد
    out.push({ key: 'rv_ok', label: `أوافق على موعد الزيارة: ${r.scheduledLabel}`, icon: 'ok', kind: 'primary', endpoint: `/api/requests/${r.id}/revisit`, body: { approve: true }, confirm: `الفني نفسه يعود ${r.scheduledLabel} بلا أي كلفة. توافق؟` });
    out.push({ key: 'rv_no', label: 'لا يناسبني، اقترحوا موعداً آخر', icon: 'no', kind: 'danger', endpoint: `/api/requests/${r.id}/revisit`, body: { approve: false }, confirm: 'يُعاد الأمر للمحل ليقترح موعداً آخر. متأكد؟' });
  }
  if (['open', 'searching', 'waiting'].includes(r.status)) {   // اختيار الفني من العروض داخل الطلب نفسه
    const offs = Array.isArray(r.offers) ? r.offers : Object.values(r.offers || {});
    for (const o of offs) { const w = d().workers[o.workerId]; if (!w || !o.id) continue; out.push({ key: 'pick_' + o.id, label: `اختيار ${w.name || 'الفني'} · ${Number(o.price) || 0} ريال`, icon: 'ok', kind: 'primary', endpoint: `/api/requests/${r.id}/accept`, body: { offerId: o.id } }); }
  }
  if (r.status === 'quoted' && r.bill) {
    out.push({ key: 'bill_ok', label: `أوافق على الفاتورة ${r.bill.total} ريال`, icon: 'ok', kind: 'primary', endpoint: `/api/requests/${r.id}/bill`, body: { approve: true }, card: 'quoted' });
    out.push({ key: 'bill_no', label: 'أرفض', icon: 'no', kind: 'danger', endpoint: `/api/requests/${r.id}/bill`, body: { approve: false }, confirm: 'ترفض الفاتورة؟ يُبلَّغ الفني', card: 'quoted' });
  }
  if (r.status === 'done' && !r.confirm && r.report && now() - (r.doneAt || 0) <= 7 * DAY) {
    out.push({ key: 'solved_yes', label: 'انحلت', icon: 'ok', kind: 'primary', endpoint: `/api/requests/${r.id}/solved`, body: { solved: true }, confirm: 'توافق على العمل وتنحل المشكلة؟', card: 'report' });
    if (t && t.status === 'resolved') out.push({ key: 'solved_no', label: 'ما انحلت، المشكلة باقية', icon: 'warn', kind: 'danger', endpoint: `/api/requests/${r.id}/solved`, body: { solved: false }, confirm: 'المشكلة ما زالت؟ يعود الطلب للمحل ليرسل فنياً آخر أو يعوّضك', card: 'report' });
    else if (!(t && ['rejected', 'upheld'].includes(t.status))) out.push({ key: 'solved_no', label: 'عندي مشكلة', icon: 'warn', kind: 'danger', open: 'complain', card: 'report' });
  } else if (v.canComplain && !(t && ['rejected', 'upheld'].includes(t.status)) && ['working', 'awaiting_payment', 'done'].includes(r.status)) out.push({ key: 'complain', label: 'عندي مشكلة', icon: 'warn', kind: 'danger', open: 'complain' });
  if (r.status === 'done' && !r.review && (r.workerId || r.assignedWorkerId)) {   // التقييم داخل الطلب نفسه
    [[5, 'ممتاز'], [4, 'جيد'], [3, 'مقبول'], [2, 'ضعيف'], [1, 'سيئ']].forEach(([n, w]) => out.push({ key: 'rate_' + n, label: `قيّم الفني ${'★'.repeat(n)} ${w}`, icon: 'ok', kind: n >= 4 ? 'primary' : 'secondary', endpoint: `/api/requests/${r.id}/review`, body: { workerRating: n } }));
  }
  const sat = require('./sat');
  if (sat.askable(r)) {   // أُغلق طلبه دون تقييم: نسأله مباشرة تحت بطاقة الإغلاق
    out.push({ key: 'sat_yes', label: 'راضٍ', icon: 'ok', kind: 'primary', endpoint: `/api/requests/${r.id}/satisfaction`, body: { ok: true }, card: 'cancelled' });
    out.push({ key: 'sat_no', label: 'غير راضٍ', icon: 'no', kind: 'danger', endpoint: `/api/requests/${r.id}/satisfaction`, body: { ok: false }, confirm: 'غير راضٍ عن إنهاء طلبك؟ يصل للمالك ويتواصل معك', card: 'cancelled' });
  }
  if (t && tickets.OPEN.includes(t.status)) out.push({ key: 'af', label: 'متابعة شكواي', icon: 'flag', kind: 'secondary', open: 'af' });
  return out;
}

const TURN_ROLE = { open_supervisor: 's', open_area: 'a', open_admin: 'm' };
function forStaff(c) {
  const wt = c.wticket;
  if (c.role === 'm' && wt && tickets.OPEN.includes(wt.status)) {   // بلاغ الفني: المالك يحسمه من الطلب نفسه
    const unpaid = wt.category === 'unpaid'; const path = `/api/admin/tickets/${wt.id}/resolve`;
    return [
      { key: 'wt_up', label: unpaid ? 'ثبت: العميل لم يدفع' : 'ثبت بلاغ الفني', icon: 'ok', kind: 'primary', endpoint: path, body: { outcome: 'upheld', amount: 0 }, confirm: unpaid ? 'تثبيت أن العميل لم يدفع؟ تتوقف طلباته حتى يسدد، وتسقط عمولة الطلب عن الفني' : 'تثبيت بلاغ الفني؟' },
      { key: 'wt_no', label: 'ارفض البلاغ', icon: 'no', kind: 'danger', endpoint: path, body: { outcome: 'rejected' }, confirm: 'رفض بلاغ الفني؟ يُبلَّغ بالرد' },
    ];
  }
  const t = c.ticket; if (!t || !tickets.OPEN.includes(t.status)) return [];
  const mine = TURN_ROLE[t.status] === c.role || (c.role === 'm');
  if (!mine) return [{ key: 'af', label: 'ملف الشكوى', icon: 'flag', kind: 'secondary', open: 'af' }];
  // الخيار الأفضل بضغطة إن لم يحتج مدخلاً، وإلا يفتح ملف الإجراء على الخيارات
  let best = null;
  try { const f = require('./afile').fileView(c); const opts = (f.now && f.now.options) || []; best = opts.find((o) => o.star && !o.disabled) || null; } catch (_) { best = null; }
  const out = [];
  try {   // وظّف: يفتح «فريقي» جاهزاً على حي الطلب وتخصصه (المحل ← فني، المشرف والمالك ← محل)
    const root = c.root || c.current; const dd = require('./districts').forRequest(root); const eng = require('./engine');
    const kind = c.role === 's' ? 'worker' : c.role === 'm' ? 'supervisor' : 'shop';
    const joined = Object.values(require('./network').invites()).filter((i) => i.doneAt && String(i.hireFor || '') === String(root.id) && ((c.role === 'm' && i.type === 'supervisor' && i.by.type === 'owner') || (c.role === 'a' && i.type === 'shop' && i.by.type === 'supervisor')));
    for (const i of joined) out.push({ key: 'handover_' + i.id, label: c.role === 'm' ? `أحِل الطلب إلى المشرف ${i.name}` : `أحِل الطلب إلى المحل ${i.name}`, icon: 'ok', kind: 'primary', endpoint: `/api/admin/tickets/${t.id}/handover`, body: { inv: i.id }, confirm: c.role === 'm' ? `إحالة الطلب إلى المشرف ${i.name}؟ يتولى حلّه من الآن` : `إحالة الطلب إلى المحل ${i.name}؟ يتولى حلّه من الآن` });
    out.push({ key: 'hire', label: kind === 'worker' ? 'وظّف فنياً لهذا الطلب' : kind === 'supervisor' ? 'وظّف مشرفاً من محلات الحي' : 'وظّف محلاً لهذا الطلب', icon: 'team', kind: 'secondary', open: 'team',
      team: { kind, craft: root.craft, craftName: eng.craftName(root.craft), districtId: dd ? dd.district.id : null, district: dd ? dd.district.name : (root.district || null) } });
  } catch (_) { /* بلا زر وظّف */ }
  if (best && !best.needs) out.push({ key: 'best', label: best.label, icon: 'star', kind: 'primary', endpoint: best.endpoint, body: best.body, confirm: `${best.label}؟${best.effect ? ' ' + best.effect : ''}` });
  out.push({ key: 'af', label: best && !best.needs ? 'خيارات أخرى' : 'اختر الحل', icon: 'flag', kind: best && !best.needs ? 'secondary' : 'primary', open: 'af' });
  return out;
}

function acts(c, v) {
  if (c.role === 't') return forWorker(c);
  if (c.role === 'c') return forCustomer(c, v);
  if (['s', 'a', 'm'].includes(c.role)) return forStaff(c);
  return [];
}

module.exports = { acts };

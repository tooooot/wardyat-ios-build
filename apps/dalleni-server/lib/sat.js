// رضا العميل في كل طلب (قرار المالك 2026-12-10): لون واحد لكل طلب يراه المالك في قائمة الطلبات،
// وسبب مكتوب، وعند الأحمر مهمة في السكرتير. القاعدة مكتوبة في خريطة القرارات (الدستور c013).
//   أخضر  = العميل قال «راضٍ» أو قيّم 4-5 نجوم أو أكد «انحلت»، بلا شكوى ولا سبب أحمر
//   أصفر  = تقييم 3 نجوم، أو شكوى حُسمت لصالحه (ثبتت وعُوّض)
//   أحمر  = قال «غير راضٍ»، أو تقييم 1-2، أو «ما انحلت»، أو شكوى مفتوحة/مرفوضة، أو خسرناه (أُغلق لتأخرنا ولم يقل «راضٍ»)
//   رمادي = لم يُعرف بعد (جارٍ، أو انتهى ولم يقيّم، أو ألغاه العميل بنفسه، أو طلب تجريبي)
const store = require('./store');
const d = () => store.data();

const OPEN = ['open_supervisor', 'open_area', 'open_admin'];
const FINAL = ['done', 'cancelled', 'expired'];
const OUR_FAULT = ['too_slow', 'admin', 'chase', 'timeout', 'expired', 'nobody'];   // timeout: انتهت مهلة طلب التوسع بلا محل
const LABEL = { green: 'راضٍ', amber: 'متوسط', red: 'غير راضٍ', grey: 'لم يُعرف' };

function chainOf(r) {
  let root = r; const seen = new Set();
  while (root.warrantyOf && d().requests[root.warrantyOf] && !seen.has(root.id)) { seen.add(root.id); root = d().requests[root.warrantyOf]; }
  const all = Object.values(d().requests); const out = [root]; const ids = new Set([root.id]);
  for (let i = 0; i < out.length; i++) for (const x of all) if (x.warrantyOf === out[i].id && !ids.has(x.id)) { ids.add(x.id); out.push(x); }
  return out;
}

/** مستوى رضا العميل عن الطلب كله (الأصل وزيارات الضمان): { level, label, why: [..] } */
function of(r) {
  const chain = chainOf(r); const ids = new Set(chain.map((x) => x.id));
  const last = chain[chain.length - 1];
  const red = []; const amber = []; const green = [];
  const tks = Object.values(d().tickets || {}).filter((t) => ids.has(t.requestId) && t.reporter === 'customer');   // بلاغ الفني ليس رأي العميل
  for (const t of tks) {
    if (OPEN.includes(t.status)) red.push('شكوى مفتوحة لم تُحسم');
    else if (t.status === 'rejected') red.push('شكوى رُفضت');
    else if (t.status === 'upheld') amber.push('شكوى ثبتت وعولجت');
  }
  for (const x of chain) {
    const s = x.satisfaction;
    if (s) (s.ok ? green : red).push(s.ok ? 'قال العميل: راضٍ' : `قال العميل: غير راضٍ${s.note ? ` «${String(s.note).slice(0, 60)}»` : ''}`);
    if (x.review) {
      const m = Math.min(Number(x.review.workerRating) || 5, x.review.shopRating != null ? Number(x.review.shopRating) : 5);
      (m <= 2 ? red : m === 3 ? amber : green).push(`قيّم ★${m}${x.review.comment ? ` «${String(x.review.comment).slice(0, 60)}»` : ''}`);
    }
    if (x.confirm) (x.confirm.solved ? green : red).push(x.confirm.solved ? 'أكد: انحلت' : 'قال: ما انحلت');
  }
  const ourFault = last.status === 'cancelled' && OUR_FAULT.includes(last.cancelReason) || last.status === 'expired';
  if (ourFault && !(last.satisfaction && last.satisfaction.ok)) red.push(last.status === 'expired' ? 'خسرناه: انتهت مهلته بلا فني' : 'خسرناه: أُغلق لأننا تأخرنا');
  // آخر كلمة للعميل تغلب ما قبلها: «راضٍ» بعد شكوى حُسمت = أخضر
  const lastSat = [...chain].reverse().find((x) => x.satisfaction);
  let level;
  if (red.length && !(lastSat && lastSat.satisfaction.ok && !tks.some((t) => OPEN.includes(t.status)))) level = 'red';
  else if (amber.length && !(lastSat && lastSat.satisfaction.ok)) level = 'amber';
  else if (green.length) level = 'green';
  else level = 'grey';
  const why = level === 'red' ? red : level === 'amber' ? amber : level === 'green' ? green
    : [!FINAL.includes(last.status) ? 'الطلب جارٍ' : last.test || last.cancelReason === 'test' ? 'طلب تجريبي' : last.status === 'cancelled' && !OUR_FAULT.includes(last.cancelReason) ? 'ألغاه العميل بنفسه' : 'لم يقيّم بعد'];
  return { level, label: LABEL[level], why };
}

/** هل يُسأل العميل «هل أنت راضٍ؟» في محادثة الطلب: أُغلق بلا تقييم ولم يُجب بعد، خلال 14 يوماً */
function askable(r) {
  if (r.satisfaction || r.review || r.test) return false;
  const closed = r.status === 'expired' || (r.status === 'cancelled' && OUR_FAULT.includes(r.cancelReason));
  const t = r.cancelledAt || r.expiredAt || r.createdAt;
  return closed && Date.now() - t < 14 * 86400e3;
}

module.exports = { of, askable, LABEL, OUR_FAULT };

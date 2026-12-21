// لوحة المالك والمشرف بلا اتصال هاتفي (أمر المالك 2026-12-14): كل «اتصل» يصير رسالة واتساب جاهزة تُرسَل باليد.
const text = (label, item) => {
  const what = String((item && (item.what || item.title)) || '').trim(); const why = String((item && (item.why || item.todo)) || '').trim();
  const head = 'السلام عليكم ورحمة الله، معك فريق «معلم» 🌟\n';
  if (/بالفني/.test(label)) return `${head}نتابع معك${what ? ` (${what})` : ' طلبك الحالي'}. هل كل شيء تمام؟ أفدنا بالحالة لنساعدك 🙏`;
  if (/بالعميل/.test(label)) return `${head}نتابع طلبك للصيانة${what ? ` (${what})` : ''}. هل تحتاج شيئاً منا؟ يسعدنا خدمتك 🌹`;
  if (/ليرشّح/.test(label)) return `${head}${why || what || 'نحتاج مساعدتك في ترشيح محل لحيّك'}.\nنرجو ترشيح محل مناسب لحيّك، ويسعدنا نساعدك بأي شيء تحتاجه 🙏`;
  if (/بالمحل/.test(label)) return `${head}نتابع معكم${what ? ` بخصوص: ${what}` : ''}. هل من شيء تحتاجونه منا؟ 🙏`;
  return `${head}نتابع دعوتك للانضمام إلى تطبيق «معلم». هل واجهتك أي صعوبة؟ يسعدنا نساعدك 🙏`;
};
function one(f, item) {
  if (!f || f.op !== 'call' || !f.phone) return f;
  const label = String(f.label || ''); const out = { ...f, op: 'wa', url: `https://wa.me/${String(f.phone).replace(/\D/g, '')}?text=${encodeURIComponent(text(label, item))}`, label: /ليرشّح/.test(label) ? label.replace(/^اتصل بـ?/, 'راسل ') : /^اتصل به$/.test(label) ? 'راسله بالواتساب' : `${label.replace(/^اتصل ب/, 'راسل ')} بالواتساب` };
  delete out.phone;
  if (out.mark && out.mark.body && out.mark.body.how === 'call') out.mark = { ...out.mark, body: { ...out.mark.body, how: 'wa' } };
  return out;
}
const item = (t) => (t && typeof t === 'object' ? { ...t, ...(t.fix ? { fix: one(t.fix, t) } : {}), ...(Array.isArray(t.alts) ? { alts: t.alts.map((a) => one(a, t)) } : {}) } : t);
const list = (arr) => (Array.isArray(arr) ? arr.map(item) : arr);
module.exports = { one, item, list, text };

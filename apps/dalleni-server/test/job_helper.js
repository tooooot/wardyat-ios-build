// يُكمل دورة العمل كما في الواقع: فاتورة من الفني ← موافقة العميل ← أُنجز ← استلام كاش. يعيد إجمالي الفاتورة.
const store = require('../lib/store');
const catalog = require('../lib/catalog');
async function finishJob(call, rid, wt, svcQty = 1) {
  const r = store.data().requests[rid];
  const ct = Object.keys(store.data().sessions).find((t) => store.data().sessions[t] === r.customerId);
  const b = await call('POST', `/api/worker/requests/${rid}/bill`, { bill: [{ id: catalog[r.craft][0].id, qty: svcQty }] }, wt);
  if (b.s !== 200) throw new Error('bill ' + JSON.stringify(b.j));
  const a = await call('POST', `/api/requests/${rid}/bill`, { approve: true }, ct); if (a.s !== 200) throw new Error('approve ' + JSON.stringify(a.j));
  const cl = await call('POST', `/api/worker/requests/${rid}/closing`, { result: 'done', photo: 'data:image/jpeg;base64,' + Buffer.from('\xff\xd8\xff jpeg photo').toString('base64'), text: 'تم الإصلاح' }, wt); if (cl.s !== 200) throw new Error('closing ' + JSON.stringify(cl.j));
  const f = await call('POST', `/api/worker/requests/${rid}/status`, { status: 'awaiting_payment' }, wt); if (f.s !== 200) throw new Error('finish ' + JSON.stringify(f.j));
  const d = await call('POST', `/api/worker/requests/${rid}/status`, { status: 'done', cashReceived: true }, wt); if (d.s !== 200) throw new Error('done ' + JSON.stringify(d.j));
  return store.data().requests[rid].price;
}
module.exports = { finishJob };

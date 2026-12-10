// صور المشكلة: تصل لصاحب الطلب وللفني المقبول وللفنيين الموثّقين من نفس الحرفة ما دام مفتوحاً، ولا تصل لغيرهم
process.env.EXPANSION = '0';
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path');
process.env.DB_FILE = path.join(os.tmpdir(), `dalleni-photos-${Date.now()}.json`);
process.env.DEV_OTP = '1'; process.env.ADMIN_KEY = 'k'; process.env.BASE_URL = 'http://t';
const { server } = require('../server');
const store = require('../lib/store');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => { server.close(); });
const call = async (m, p, body, tok) => {
  const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, j: await r.json().catch(() => ({})) };
};
const login = async (phone, role) => { const o = await call('POST', '/api/auth/otp', { phone }); const v = await call('POST', '/api/auth/verify', { phone, code: o.j.devCode, role }); return v.j.token; };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const get = (id, i, tok) => fetch(`${base}/api/requests/${id}/photo/${i}`, { headers: { authorization: `Bearer ${tok}` } });

test('صورة المشكلة تصل للعميل والفني القريب الموثّق من نفس الحرفة فقط', async () => {
  const ct = await login('0500000301'); const other = await login('0500000302');
  const wt = await login('0555000301', 'worker'); const wt2 = await login('0555000302', 'worker'); const wt3 = await login('0555000303', 'worker');
  const d = store.data();
  const mk = (tok, craft, verified) => { const id = 'w' + tok.slice(0, 6); d.workers[id] = { id, userId: d.sessions[tok], name: 'ف' + id, phone: id, craft, verified, claimed: true, online: true, lat: 21.54, lng: 39.17 }; };
  mk(wt, 'plumbing', true); mk(wt2, 'plumbing', false); mk(wt3, 'electric', true);
  const r = await call('POST', '/api/requests', { craft: 'plumbing', lat: 21.54, lng: 39.17, desc: '', services: [], photos: [PNG] }, ct);
  assert.equal(r.s, 200); assert.equal(r.j.photos, 1);
  const rq = d.requests[r.j.id]; rq.status = 'open'; rq.path = 'direct'; store.save();
  const mine = await get(r.j.id, 0, ct); assert.equal(mine.status, 200); assert.equal(mine.headers.get('content-type'), 'image/png');
  assert.equal((await get(r.j.id, 0, wt)).status, 200);          // فني موثّق من نفس الحرفة
  assert.equal((await get(r.j.id, 0, wt2)).status, 404);         // غير موثّق
  assert.equal((await get(r.j.id, 0, wt3)).status, 404);         // حرفة أخرى
  assert.equal((await get(r.j.id, 0, other)).status, 404);       // عميل آخر
  assert.equal((await get(r.j.id, 1, ct)).status, 404);          // لا صورة ثانية
  const list = await call('GET', '/api/worker/requests', null, wt);
  assert.equal(list.j.open.find((x) => x.id === r.j.id).photos, 1);
});

test('فيديو المشكلة: رفع ثم ربط بالطلب ثم رابط موقّع يبثّ بالمدى للمخوّلين فقط', async () => {
  const ct = await login('0500000311'); const other = await login('0500000312'); const wt = await login('0555000311', 'worker'); const wt2 = await login('0555000312', 'worker');
  const d = store.data(); const mk = (tok, craft, verified) => { const id = 'v' + tok.slice(0, 6); d.workers[id] = { id, userId: d.sessions[tok], name: 'ف' + id, phone: id, craft, verified, claimed: true, online: true, lat: 21.54, lng: 39.17 }; };
  mk(wt, 'plumbing', true); mk(wt2, 'electric', true);
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(3000, 7)]);
  const up = (tok, buf) => fetch(`${base}/api/upload/video`, { method: 'POST', headers: { authorization: `Bearer ${tok}`, 'content-type': 'video/mp4' }, body: buf });
  assert.equal((await up(ct, Buffer.from('not a video'.repeat(200)))).status, 400);
  const u = await (await up(ct, mp4)).json(); assert.ok(u.token);
  const r = await call('POST', '/api/requests', { craft: 'plumbing', lat: 21.54, lng: 39.17, desc: '', services: [], videoToken: u.token }, ct);
  assert.equal(r.s, 200); assert.equal(r.j.video, true);
  const rq = d.requests[r.j.id]; rq.status = 'open'; rq.path = 'direct'; store.save();
  assert.equal((await call('POST', '/api/requests', { craft: 'plumbing', lat: 21.54, lng: 39.17, videoToken: u.token }, other)).j.video, false);   // رمز مستعمل/غير لصاحبه
  assert.equal((await call('GET', `/api/requests/${r.j.id}/video-url`, null, other)).s, 404);
  assert.equal((await call('GET', `/api/requests/${r.j.id}/video-url`, null, wt2)).s, 404);
  const link = (await call('GET', `/api/requests/${r.j.id}/video-url`, null, wt)).j.url; assert.ok(link);
  const u2 = link.replace('http://t', base);
  const full = await fetch(u2); assert.equal(full.status, 200); assert.equal(Buffer.from(await full.arrayBuffer()).length, mp4.length);
  const part = await fetch(u2, { headers: { range: 'bytes=100-199' } }); assert.equal(part.status, 206); assert.equal(part.headers.get('content-range'), `bytes 100-199/${mp4.length}`);
  assert.equal((await fetch(u2.replace(/s=\w+/, 's=' + '0'.repeat(32)))).status, 403);        // توقيع مزوَّر
  const list = await call('GET', '/api/worker/requests', null, wt); assert.equal(list.j.open.find((x) => x.id === r.j.id).video, true);
});

test('ملف الطلب كمحادثة: شرح العميل بوسائطه ثم الأحداث ثم رسائل العميل والفني والإدارة وصورها', async () => {
  const ct = await login('0500000321'); const other = await login('0500000322'); const wt = await login('0555000321', 'worker');
  const d = store.data(); const wid = 'c' + wt.slice(0, 6); d.workers[wid] = { id: wid, userId: d.sessions[wt], name: 'سالم', phone: wid, craft: 'plumbing', verified: true, claimed: true, online: true, lat: 21.54, lng: 39.17 };
  const r = await call('POST', '/api/requests', { craft: 'plumbing', lat: 21.54, lng: 39.17, desc: 'تسريب تحت المغسلة', services: [], photos: [PNG] }, ct);
  const rq = d.requests[r.j.id]; rq.status = 'open'; rq.path = 'direct'; store.save();
  assert.equal((await call('POST', `/api/requests/${r.j.id}/chat`, { text: 'مرحبا' }, ct)).s, 400);          // لا دردشة قبل القبول
  rq.assignedWorkerId = wid; rq.status = 'assigned'; require('../lib/engine').event(rq, 'assigned', 'قُبل سالم'); store.save();
  const m1 = await call('POST', `/api/requests/${r.j.id}/chat`, { text: 'أنا في البيت', photo: PNG }, ct); assert.equal(m1.s, 200); assert.ok(m1.j.msg.photo);
  assert.equal((await call('POST', `/api/worker/requests/${r.j.id}/chat`, { text: 'وصلت' }, wt)).s, 200);
  const adm = await fetch(`${base}/api/admin/requests/${r.j.id}/chat`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': 'k' }, body: JSON.stringify({ text: 'نتابع معكم' }) });
  assert.equal(adm.status, 200);
  const tl = (await call('GET', `/api/requests/${r.j.id}/chat`, null, ct)).j.messages;
  assert.equal(tl[0].kind, 'open'); assert.equal(tl[0].photos, 1); assert.equal(tl[0].text, 'تسريب تحت المغسلة');
  assert.ok(tl.some((x) => x.from === 'system' && /قُبل سالم/.test(x.text)));
  assert.deepEqual(tl.filter((x) => x.id !== 'open' && x.from !== 'system').map((x) => x.from), ['customer', 'worker', 'admin']);
  const img = (tok) => fetch(`${base}/api/requests/${r.j.id}/chat-photo/${m1.j.msg.photo}`, { headers: { authorization: `Bearer ${tok}` } });
  assert.equal((await img(wt)).status, 200); assert.equal((await img(ct)).status, 200); assert.equal((await img(other)).status, 404);
});

test('فيديو الفني بعد العمل: يُرفق بالتقرير ويبثّه رابط موقّع منفصل للعميل والفني فقط', async () => {
  const ct = await login('0500000331'); const other = await login('0500000332'); const wt = await login('0555000331', 'worker');
  const d = store.data(); const wid = 'k' + wt.slice(0, 6); d.workers[wid] = { id: wid, userId: d.sessions[wt], name: 'ماجد', phone: wid, craft: 'plumbing', verified: true, claimed: true, online: true, lat: 21.54, lng: 39.17 };
  const r = await call('POST', '/api/requests', { craft: 'plumbing', lat: 21.54, lng: 39.17, desc: 'تسريب', services: [], photos: [PNG] }, ct);
  const rq = d.requests[r.j.id]; rq.assignedWorkerId = wid; rq.status = 'working'; rq.path = 'direct'; store.save();
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(2000, 5)]);
  const up = await fetch(`${base}/api/upload/video`, { method: 'POST', headers: { authorization: `Bearer ${wt}`, 'content-type': 'video/mp4' }, body: mp4 });
  const tk = (await up.json()).token; assert.ok(tk);
  assert.equal((await call('GET', `/api/requests/${r.j.id}/video-url?k=w`, null, ct)).s, 404);        // لا فيديو بعد
  const c = await call('POST', `/api/worker/requests/${r.j.id}/closing`, { photo: PNG, text: 'بدّلت الوصلة', result: 'done', videoToken: tk }, wt);
  assert.equal(c.s, 200); assert.ok(rq.report.video && rq.report.video.size > 1000);
  assert.equal((await call('GET', `/api/requests/${r.j.id}/video-url?k=w`, null, other)).s, 404);
  const link = (await call('GET', `/api/requests/${r.j.id}/video-url?k=w`, null, ct)).j.url; assert.ok(/k=w/.test(link));
  const full = await fetch(link.replace('http://t', base)); assert.equal(full.status, 200); assert.equal(Buffer.from(await full.arrayBuffer()).length, mp4.length);
  assert.equal((await fetch(link.replace('http://t', base).replace('&k=w', ''))).status, 403);        // الرابط لا يفتح فيديو العميل
  const wl = (await call('GET', `/api/requests/${r.j.id}/video-url?k=w`, null, wt)).s; assert.equal(wl, 200);
});

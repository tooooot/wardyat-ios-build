process.env.EXPANSION = '0'; // يعطّل وضع التوسع ليبقى اختبار المسار القديم (مراسلة المحلات) كما كان
const test = require('node:test');
const assert = require('node:assert');
const os = require('os'); const path = require('path'); const fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-gate-'));
Object.assign(process.env, { DB_FILE: path.join(dir, 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t', APP_PREVIEW_KEY: 'pv-secret', PLAY_URL: 'https://play.google.com/store/apps/details?id=net.wardyat.dalleni' });
const { server } = require('../server');
let base;
test.before(() => new Promise((r) => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
test.after(() => server.close());
const get = (p, h = {}, o = {}) => fetch(base + p, { headers: h, redirect: 'manual', ...o });
const APP_UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 DalleniApp/1';

test('متصفح عادي: صفحة تعريفية بأزرار المتاجر، والأصول محجوبة', async () => {
  const r = await get('/', { 'user-agent': 'Mozilla/5.0 Chrome' }); assert.equal(r.status, 200);
  const t = await r.text(); assert.match(t, /حمّل التطبيق/); assert.match(t, /play\.google\.com/); assert.match(t, /noindex/); assert.match(t, /App Store — قريباً/); assert.doesNotMatch(t, /dalleni\.apk|href="\/join"/);
  assert.doesNotMatch(t, /flutter_bootstrap/);
  for (const p of ['/main.dart.js', '/flutter_bootstrap.js', '/canvaskit/canvaskit.wasm', '/assets/AssetManifest.bin.json', '/manifest.json']) assert.equal((await get(p, { 'user-agent': 'Mozilla/5.0 Chrome' })).status, 404, p);
  assert.match(await (await get('/?h=abc', { 'user-agent': 'Mozilla/5.0' })).text(), /ارجع الآن إلى تطبيق/);
});

test('داخل الغلاف (DalleniApp): التطبيق كاملاً', async () => {
  const r = await get('/', { 'user-agent': APP_UA }); assert.equal(r.status, 200);
  if (fs.existsSync(path.join(__dirname, '..', 'public', 'index.html'))) { assert.match(await r.text(), /flutter/i); assert.equal((await get('/main.dart.js', { 'user-agent': APP_UA })).status, 200); }
});

test('مفتاح المعاينة يضبط كوكي للمالك فقط، ومفتاح خاطئ لا أثر له', async () => {
  const bad = await get('/?preview=nope', { 'user-agent': 'Mozilla/5.0' }); assert.notEqual(bad.status, 302);
  const ok = await get('/?preview=pv-secret', { 'user-agent': 'Mozilla/5.0' }); assert.equal(ok.status, 302);
  const cookie = ok.headers.get('set-cookie').split(';')[0];
  if (fs.existsSync(path.join(__dirname, '..', 'public', 'index.html'))) assert.match(await (await get('/', { 'user-agent': 'Mozilla/5.0', cookie })).text(), /flutter/i);
  assert.match(await (await get('/', { 'user-agent': 'Mozilla/5.0', cookie: 'dl_preview=forged' })).text(), /حمّل التطبيق/);
});

test('الصفحات التي تُفتح من واتساب تبقى متاحة لأي متصفح', async () => {
  const B = { 'user-agent': 'Mozilla/5.0 Chrome' };
  for (const u of ['/join', '/shop']) assert.equal((await fetch(base + u, { headers: B, redirect: 'manual' })).status, 302); for (const u of ['/admin', '/m/' + '0'.repeat(32), '/inv/' + '0'.repeat(32)]) assert.equal((await get(u, B)).status, 302); assert.equal((await get('/healthz', B)).status, 200);
  assert.equal((await get('/p/' + '0'.repeat(32), B)).status, 404);          // رمز خاطئ → 404 من الصفحة نفسها لا من الحجب
  assert.match(await (await get('/p/' + '0'.repeat(32), B)).text(), /غير صالح/);
  assert.equal((await get('/r/' + '0'.repeat(32), B)).status, 404); assert.equal((await get('/w/nobody', B)).status, 404);
  assert.equal((await get('/api/config', B)).status, 200);
});

test('رفض الأصول للمتصفح لا يُخزَّن (يمنع تسميم ذاكرة Cloudflare للغلاف)', async () => {
  const r = await get('/main.dart.js', { 'user-agent': 'Mozilla/5.0 Chrome' }); assert.equal(r.status, 404);
  assert.match(r.headers.get('cache-control'), /no-store/);
});

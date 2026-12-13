const test = require('node:test'); const assert = require('assert'); const vm = require('vm');
const os = require('os'); const path = require('path'); const fs = require('fs');
Object.assign(process.env, { DB_FILE: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dl-link-')), 'db.json'), ADMIN_KEY: 'k', BASE_URL: 'http://t' });   // لا يلمس بيانات الإنتاج
const pages = require('../lib/netpages');

test('التطبيق مثبّت: يُفتح هو أولاً، وإن بقيت الصفحة يكمل الدخول', () => {
  const html = pages.linkPage({ installed: true, inv: { type: 'supervisor', name: 'منى', by: { name: 'الإدارة' } } }, 'a'.repeat(32));
  assert.match(html, /if\(ios&&true\)first='dalleni:\/\/l\//);
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new Function(m[1]));
});

delete process.env.GATEWAY; delete process.env.GATEWAY_IOS;
test('صفحة الدعوة: زر واحد، والربط من الصفحة (قرار المالك)', () => {
  const html = pages.linkPage({ inv: { type: 'supervisor', name: 'منى', by: { name: 'الإدارة' } } }, 'a'.repeat(32));
  const jsOf = () => [...pages.linkPage({ inv: { type: 'supervisor', name: 'منى', by: { name: 'الإدارة' } } }, 'a'.repeat(32)).matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((x) => x.includes('/api/link/hint'));
  let js = jsOf();
  assert.strictEqual((html.match(/class="btn"/g) || []).length, 1);
  const run = (ua, installed) => {
    const loc = { href: '', origin: 'https://x' }; const went = []; const done = () => ({ then: (a) => a() });
    vm.runInNewContext(js, { navigator: { userAgent: ua, language: 'ar' }, screen: { width: 390, height: 844 }, window: {}, Intl, location: loc, fetch: done, setTimeout: (f) => f(), sessionStorage: { getItem: () => null, setItem: () => {} }, document: { getElementById: () => ({}), createElement: () => ({ style: {} }), body: { appendChild: (f) => { loc.frame = f.src; } } } });
    return loc.href + (loc.frame ? ' [' + loc.frame + ']' : '');
  };
  // قرار 2026-12-12: بوابة بلا دخول من الويب. آيفون غير مثبّت: لا انتقال تلقائي (الحافظة تحتاج لمسة)، وأندرويد: intent بمرجع التثبيت
  // تلقائي: آيفون يبقى على الدخول من الصفحة حتى يُفعَّل GATEWAY_IOS=1 بعد تجربة جهاز حقيقي
  // 2026-12-13: آيفون يجرّب فتح التطبيق بإطار خفي، وإن بقيت الصفحة ظاهرة بعد ثانيتين ونصف يفتح المتجر
  assert.match(run('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)'), /apps\.apple\.com.*\[dalleni:\/\/l\//);
  process.env.GATEWAY_IOS = '1'; js = jsOf();
  assert.match(run('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)'), /apps\.apple\.com.*\[dalleni:\/\/l\//);
  js = jsOf(); assert.match(run('Mozilla/5.0 (Linux; Android 16; X)'), /(^intent:\/\/moallem\.wardyat\.net\/l\/|play\.google\.com.*referrer=moallem_l_)/);
  assert.ok(html.includes('moallem_l_') && html.includes('referrer='), 'الهوية تسافر مع التثبيت');
  assert.ok(html.includes('id="web"'), 'الدخول من المتصفح خيار ثانوي');
  delete process.env.GATEWAY_IOS;
});

test('GATEWAY=0 يغلق البوابة كلها: دخول من الصفحة', () => {
  process.env.GATEWAY = '0';
  const html = pages.linkPage({ inv: { type: 'supervisor', name: 'منى', by: { name: 'الإدارة' } } }, 'b'.repeat(32));
  const js = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((x) => x.includes('/api/link/hint'));
  assert.ok(js.includes('"and":false') && js.includes('"ios":false'));
  delete process.env.GATEWAY;
});

test('إحصاء المسارات: تتوقف البوابة تلقائياً إن ربط الويب أكثر منها بوضوح', () => {
  const store = require('../lib/store'); const net = require('../lib/network');
  const inv = net.invites(); Object.keys(inv).forEach((k) => delete inv[k]);
  const mk = (route, bound, i) => { inv['r' + route + i] = { id: 'r' + route + i, token: 't' + route + i, type: 'worker', route, routeSys: 'android', routeAt: Date.now(), ...(bound ? { boundAt: Date.now() } : {}) }; };
  assert.strictEqual(net.gatewayOk('android'), true, 'لا بيانات: تعمل');
  for (let i = 0; i < 10; i++) { mk('gateway', i < 2, i); mk('web', i < 8, i); }
  assert.strictEqual(net.gatewayOk('android'), false, 'البوابة 20% والويب 80%: تتوقف');
  for (let i = 0; i < 10; i++) inv['rgateway' + i].boundAt = Date.now();
  assert.strictEqual(net.gatewayOk('android'), true, 'تعافت: تعود');
});

test('رابط دعوة غُلبت بدعوة أعلى يفتح الفائزة بدل «انتهت الصلاحية»', () => {
  const network = require('../lib/network'); const store = require('../lib/store'); const D = store.data(); const t = Date.now();
  D.invites = D.invites || {};
  D.invites.w1 = { id: 'w1', token: 'a'.repeat(32), type: 'supervisor', name: 'ز', phone: '9665', by: { type: 'owner' }, createdAt: t - 5, expiresAt: t + 1e6 };
  D.invites.l1 = { id: 'l1', token: 'b'.repeat(32), type: 'shop', name: 'ز', phone: '9665', by: { type: 'supervisor' }, createdAt: t, expiresAt: 0, supersededBy: 'w1' };
  const r = network.open('b'.repeat(32), 'Mozilla/5.0 Android', { k: 'web_open' });
  assert.ok(!r.error, 'لا خطأ'); assert.equal(r.inv.id, 'w1');
});

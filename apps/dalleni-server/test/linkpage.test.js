const test = require('node:test'); const assert = require('assert'); const vm = require('vm');
const pages = require('../lib/netpages');

test('التطبيق مثبّت: يُفتح هو أولاً، وإن بقيت الصفحة يكمل الدخول', () => {
  const html = pages.linkPage({ installed: true, inv: { type: 'supervisor', name: 'منى', by: { name: 'الإدارة' } } }, 'a'.repeat(32));
  assert.match(html, /if\(ios&&true\)first='dalleni:\/\/l\//);
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new Function(m[1]));
});

process.env.GATEWAY = '1';
test('صفحة الدعوة: زر واحد، والربط من الصفحة (قرار المالك)', () => {
  const html = pages.linkPage({ inv: { type: 'supervisor', name: 'منى', by: { name: 'الإدارة' } } }, 'a'.repeat(32));
  const js = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((x) => x.includes('/api/link/hint'));
  assert.strictEqual((html.match(/class="btn"/g) || []).length, 1);
  const run = (ua, installed) => {
    const loc = { href: '', origin: 'https://x' }; const went = []; const done = () => ({ then: (a) => a() });
    vm.runInNewContext(js, { navigator: { userAgent: ua, language: 'ar' }, screen: { width: 390, height: 844 }, window: {}, Intl, location: loc, fetch: done, setTimeout: (f) => f(), sessionStorage: { getItem: () => null, setItem: () => {} }, document: { getElementById: () => ({}) } });
    return loc.href;
  };
  // قرار 2026-12-12: بوابة بلا دخول من الويب. آيفون غير مثبّت: لا انتقال تلقائي (الحافظة تحتاج لمسة)، وأندرويد: intent بمرجع التثبيت
  assert.strictEqual(run('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)'), '');
  assert.match(run('Mozilla/5.0 (Linux; Android 16; X)'), /(^intent:\/\/moallem\.wardyat\.net\/l\/|play\.google\.com.*referrer=moallem_l_)/);
  assert.ok(html.includes('moallem_l_') && html.includes('referrer='), 'الهوية تسافر مع التثبيت');
  assert.ok(html.includes('id="web"'), 'الدخول من المتصفح خيار ثانوي');
});

test('بدون GATEWAY تبقى الصفحة كما كانت: دخول من الصفحة', () => {
  delete process.env.GATEWAY;
  const html = pages.linkPage({ inv: { type: 'supervisor', name: 'منى', by: { name: 'الإدارة' } } }, 'b'.repeat(32));
  assert.ok(html.includes('/go/apple') && !html.includes('id="web"'));
  process.env.GATEWAY = '1';
});

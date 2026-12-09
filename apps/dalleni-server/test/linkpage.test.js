const test = require('node:test'); const assert = require('assert'); const vm = require('vm');
const pages = require('../lib/netpages');

test('صفحة الدعوة: كلٌّ يذهب لمتجره، وزر واحد', () => {
  const html = pages.linkPage({ inv: { type: 'supervisor', name: 'منى', by: { name: 'الإدارة' } } }, 'a'.repeat(32));
  const js = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((x) => x.includes('/api/link/hint'));
  assert.strictEqual((html.match(/class="btn"/g) || []).length, 1);
  const run = (ua) => {
    const loc = { href: '' }; const done = () => ({ then: (a) => a() });
    vm.runInNewContext(js, { navigator: { userAgent: ua, language: 'ar' }, screen: { width: 390, height: 844 }, window: {}, Intl, location: loc, fetch: done, setTimeout: (f) => f(), sessionStorage: { getItem: () => null, setItem: () => {} }, document: { getElementById: () => ({ addEventListener: () => {} }) } });
    return loc.href;
  };
  assert.match(run('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)'), /apps\.apple\.com/);
  assert.match(run('Mozilla/5.0 (Linux; Android 16; X)'), /play\.google\.com.*moallem_l_/);
});

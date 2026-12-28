// الدخول الأصلي (Google أندرويد) عبر جسر native_bridge.js: كان يفشل بصمت لأن دالة التشخيص dg خارج النطاق (ReferenceError)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const first = (c) => c.find((p) => fs.existsSync(p));
const P1 = first([path.join(__dirname, '../../dalleni-web/web/native_bridge.js'), path.join(__dirname, '../../../fanni/web/native_bridge.js')]);
const P2 = first([path.join(__dirname, '../public/native_bridge.js')]);
const SRC = fs.readFileSync(P1, 'utf8');
const SRC2 = P2 ? fs.readFileSync(P2, 'utf8') : SRC;

function load(src, plugin) {
  const ev = [];
  const noop = () => {};
  const win = {
    addEventListener: noop, removeEventListener: noop, dispatchEvent: noop, location: { hostname: 'localhost', href: 'https://localhost/', search: '', pathname: '/' },
    Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', isPluginAvailable: () => true, Plugins: { GoogleSignIn: plugin, App: { addListener: noop, getInfo: () => Promise.resolve({}), getLaunchUrl: () => Promise.resolve({}) } }, registerPlugin: (n) => ({ GoogleSignIn: plugin }[n]) },
  };
  const doc = { addEventListener: noop, createElement: () => ({ setAttribute: noop, style: {} }), head: { appendChild: noop }, body: { appendChild: noop }, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, hidden: false, readyState: 'complete' };
  const store = {};
  const ctx = {
    window: win, document: doc, navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 10; SM-G981B Build/QP1A) wv' }, screen: { width: 360, height: 800 },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    fetch: (u, o) => { try { const b = JSON.parse((o && o.body) || '{}'); (Array.isArray(b) ? b : b.ev || []).forEach((e) => ev.push(e)); } catch (e) {} return Promise.resolve({ ok: true, status: 200, clone() { return this; }, text: () => Promise.resolve('') }); },
    XMLHttpRequest: function () { return { open: noop, send: noop, setRequestHeader: noop, addEventListener: noop }; },
    setTimeout: () => 0, setInterval: () => 0, clearInterval: noop, clearTimeout: noop, console: { log: noop, error: noop, warn: noop }, Date, JSON, Math, Object, Array, String, Number, Promise, RegExp, Error, URL, encodeURIComponent, decodeURIComponent, parseInt, parseFloat, isNaN,
  };
  ctx.location = win.location; ctx.self = win; ctx.globalThis = ctx; ctx.innerWidth = 360; ctx.innerHeight = 800; ctx.requestAnimationFrame = noop;
  Object.assign(win, ctx, { window: win });
  vm.createContext(ctx); win.Capacitor = win.Capacitor; ctx.Capacitor = win.Capacitor;
  vm.runInContext(src, ctx);
  return { win: ctx.window, ev };
}

for (const [name, src] of [['المصدر', SRC], ['نسخة الخادم', SRC2]]) {
  test(`جسر الدخول الأصلي (${name}): Google يعيد الرمز لا null`, async () => {
    const { win } = load(src, { signIn: async (o) => { assert.equal(o.serverClientId, 'cid'); assert.equal(o.nonce, 'n'); return { id_token: 'tok123' }; } });
    const r = await win.dalleniNative.googleSignIn('cid', 'n');
    assert.deepEqual({ ...r }, { id_token: 'tok123' }, 'ReferenceError: dg is not defined يجعله null');
  });
  test(`جسر الدخول الأصلي (${name}): الإلغاء يعيد cancelled، والخطأ يعيد null بلا استثناء`, async () => {
    const a = load(src, { signIn: async () => ({ cancelled: true }) });
    assert.equal((await a.win.dalleniNative.googleSignIn('c', 'n')).cancelled, true);
    const b = load(src, { signIn: async () => { throw new Error('boom'); } });
    assert.equal(await b.win.dalleniNative.googleSignIn('c', 'n'), null);
  });
}

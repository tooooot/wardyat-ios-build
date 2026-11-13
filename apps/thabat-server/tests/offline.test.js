const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
function env() {
  const ls = {}, calls = { net: true, log: [] };
  const ctx = { localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); } }, window: { addEventListener() {} }, document: {}, console };
  ctx.fetch = async (u, o) => { calls.log.push([u, o && o.method]); if (!calls.net) throw new TypeError('network'); const post = o && o.method === 'POST'; return { ok: true, status: 200, json: async () => (post ? ctx.__st : ctx.__st) }; };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'site', 'common.js'), 'utf8') + ';this.api=api;this.OFL=OFL;', ctx);
  return { ctx, calls, ls };
}
const ST = { reading: { done: 1, target: 2, left: 1, complete: false }, readPage: 56 };
test('بلا إنترنت: الحالة من آخر نسخة، وتسجيل الصفحة يُؤجَّل ويُقدَّر محلياً', async () => {
  const { ctx, calls } = env(); ctx.__st = ST;
  await ctx.api('v2/kids/K/state');            // اتصال: يحفظ نسخة
  calls.net = false;
  const s = await ctx.api('v2/kids/K/state'); assert.equal(s.offline, true); assert.equal(s.reading.done, 1);
  const r = await ctx.api('v2/kids/K/read', 'POST', { page: 56 });
  assert.equal(r.reading.done, 2); assert.equal(r.reading.complete, true); assert.equal(r.readPage, 57); assert.equal(ctx.OFL.queued(), 1);
});
test('عند عودة الاتصال يُرسَل المؤجَّل مرة واحدة ويُفرَّغ', async () => {
  const { ctx, calls } = env(); ctx.__st = ST; await ctx.api('v2/kids/K/state'); calls.net = false;
  await ctx.api('v2/kids/K/read', 'POST', { page: 56 }); calls.net = true; calls.log.length = 0;
  await ctx.OFL.flush(); assert.equal(ctx.OFL.queued(), 0); assert.deepEqual(calls.log, [['/api/v2/kids/K/read', 'POST']]);
});
test('بلا نسخة محفوظة: الخطأ يظهر كما كان (لا اختلاق)', async () => {
  const { ctx, calls } = env(); calls.net = false;
  await assert.rejects(ctx.api('v2/kids/K/state'));
});

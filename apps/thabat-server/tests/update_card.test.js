const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const S = f => fs.readFileSync(path.join(__dirname, '..', 'site', f), 'utf8');
test('التحديث الحي: نتيجته تُسجَّل في التشخيص، يُعاد عند الفشل، ويُفحص عند العودة من الخلفية', () => {
  const b = S('bundle.js');
  assert.match(b, /window\.diag\('live_'/); assert.match(b, /r === 'failed' \|\| r === 'error'/); assert.match(b, /visibilitychange/);
});
test('الإعدادات: بطاقة نسخة الواجهة وزر «تحديث الآن» داخل التطبيق فقط', () => {
  const s = S('shell.js');
  assert.match(s, /function updateCard\(\)/); assert.match(s, /window\.NATIVE && [^\n]*\? updateCard\(\) : null/);
  assert.match(s, /liveCheck/); assert.match(s, /liveApply/); assert.match(s, /'تحديث الآن'/);
});

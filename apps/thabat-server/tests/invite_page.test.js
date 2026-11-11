const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const S = f => fs.readFileSync(path.join(__dirname, '..', 'site', f), 'utf8');
test('صفحة الدعوة توجّه تلقائياً: أندرويد intent مع بديل Play يحمل مرجع الدعوة، وآيفون thabat:// ثم TestFlight', () => {
  const h = S('invite.html');
  assert.match(h, /intent:\/\/'\+kind\+'\/'\+m\[1\]\+'#Intent;scheme=thabat;package=net\.wardyat\.thabat;S\.browser_fallback_url=/);
  assert.match(h, /referrer=.*thabat_/);
  assert.match(h, /thabat:\/\/'\+kind/);
  assert.match(h, /testflight\.apple\.com\/join/);
});
test('التطبيق يقرأ Install Referrer ويفهم رابط /r/ المفتوح بـthabat://', () => {
  assert.match(S('shell.js'), /registerPlugin\('InstallReferrer'\)/);
  assert.match(S('shell.js'), /thabat_\(\[ir\]\)_/);
  assert.match(S('native.js'), /hostname === 'r'/);
});

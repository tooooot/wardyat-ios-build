const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const team = require('../lib/team');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'team-'));

test('التسجيل لحسابات الفريق وحدها، ويتوقف بعد المدة', () => {
  fs.writeFileSync(path.join(dir, 'team.json'), JSON.stringify({ ids: { ali: { list: ['500000001', 'a@x.com'], at: Date.now() }, nasser: { list: ['500000002'], at: Date.now() - 15 * 864e5 } }, marks: {}, notes: [] }));
  team.init(dir);
  assert.equal(team.member({ phone: '966500000001' }), 'ali');
  assert.equal(team.member({ email: 'A@x.com' }), 'ali');
  assert.equal(team.member({ phone: '966500000002' }), null);
  assert.equal(team.member({ phone: '966500000003' }), null);
  assert.equal(team.member(null), null);
});

'use strict';
// عروض — خادم بلا اعتماديات (Node 22 + node:sqlite)
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const DATA = process.env.DATA_DIR || './data';
const SITE = path.join(__dirname, '..', 'site');
const ADMIN = process.env.ADMIN_TOKEN || '';
const INGEST_KEY = process.env.INGEST_KEY || '';
const BASE = process.env.BASE_URL || 'https://ardlaban.wardyat.net';
if (ADMIN.length < 20) { console.error('ADMIN_TOKEN مطلوب (20 حرفاً فأكثر)'); process.exit(1); }
fs.mkdirSync(DATA, { recursive: true });

const db = new DatabaseSync(path.join(DATA, 'ardlaban.db'));
db.exec(`
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS shops(
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, cat TEXT NOT NULL DEFAULT 'other', address TEXT DEFAULT '', phone TEXT DEFAULT '',
  lat REAL, lng REAL, token TEXT UNIQUE NOT NULL, status TEXT NOT NULL DEFAULT 'new', claimed INTEGER NOT NULL DEFAULT 0,
  source TEXT DEFAULT 'manual', osm_ref TEXT, note TEXT DEFAULT '', created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS offers(
  id INTEGER PRIMARY KEY, shop_id INTEGER NOT NULL, title TEXT NOT NULL, detail TEXT DEFAULT '', ends_at INTEGER NOT NULL,
  created INTEGER NOT NULL, ended INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS events(
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, type TEXT NOT NULL, shop_id INTEGER, offer_id INTEGER, vid TEXT, src TEXT DEFAULT '');
CREATE INDEX IF NOT EXISTS ev_type ON events(type, ts);
CREATE INDEX IF NOT EXISTS ev_shop ON events(shop_id, type);
CREATE INDEX IF NOT EXISTS offers_shop ON offers(shop_id, ends_at);
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);
`);
for (const col of ['batch INTEGER NOT NULL DEFAULT 0', 'proposal TEXT', 'color TEXT', 'logo TEXT', 'video INTEGER NOT NULL DEFAULT 0', 'card TEXT', 'touches TEXT', 'brand TEXT', 'card_title TEXT', 'kit TEXT', 'facade TEXT', 'opts TEXT', 'preorder INTEGER NOT NULL DEFAULT 0', 'order_phone TEXT']) { try { db.exec('ALTER TABLE shops ADD COLUMN ' + col); } catch { /* موجود */ } }
for (const col of ['confirmed INTEGER NOT NULL DEFAULT 0', 'confirmed_at INTEGER', 'ctx TEXT']) { try { db.exec('ALTER TABLE events ADD COLUMN ' + col); } catch { /* موجود */ } }
try { db.exec('ALTER TABLE offers ADD COLUMN card TEXT'); } catch { /* موجود */ }
for (const q of ['ALTER TABLE offers ADD COLUMN cardw TEXT', 'ALTER TABLE shops ADD COLUMN cardw TEXT', 'ALTER TABLE shops ADD COLUMN cardw_title TEXT']) { try { db.exec(q); } catch { /* موجود */ } }
try { db.exec('ALTER TABLE offers ADD COLUMN demo INTEGER NOT NULL DEFAULT 0'); } catch { /* موجود */ }
for (const col of ['win_from REAL', 'win_to REAL', 'win_days TEXT', 'thumb INTEGER NOT NULL DEFAULT 0']) { try { db.exec('ALTER TABLE offers ADD COLUMN ' + col); } catch { /* موجود */ } }
db.exec(`CREATE TABLE IF NOT EXISTS orders(
  id INTEGER PRIMARY KEY, token TEXT UNIQUE NOT NULL, ts INTEGER NOT NULL, shop_id INTEGER NOT NULL, offer_id INTEGER, vid TEXT, pickup_ts INTEGER NOT NULL,
  note TEXT DEFAULT '', name TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'sent', ready_at INTEGER, demo INTEGER NOT NULL DEFAULT 0, updated INTEGER);
CREATE INDEX IF NOT EXISTS orders_shop ON orders(shop_id, ts);`);
db.exec(`CREATE TABLE IF NOT EXISTS staff(id INTEGER PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, token TEXT UNIQUE NOT NULL, perms TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS subs(shop_id INTEGER PRIMARY KEY, plan TEXT NOT NULL DEFAULT 'trial', price REAL NOT NULL DEFAULT 0, trial_until INTEGER, paid_until INTEGER, note TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, shop_id INTEGER NOT NULL, amount REAL NOT NULL, method TEXT DEFAULT '', months INTEGER NOT NULL DEFAULT 1, note TEXT DEFAULT '', by TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS devices(id INTEGER PRIMARY KEY, token TEXT UNIQUE NOT NULL, platform TEXT NOT NULL, vid TEXT, shop_id INTEGER, created INTEGER NOT NULL, updated INTEGER NOT NULL, prefs TEXT DEFAULT '{}');
CREATE TABLE IF NOT EXISTS follows(vid TEXT NOT NULL, shop_id INTEGER NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY(vid, shop_id));`);
try { db.exec('ALTER TABLE shops ADD COLUMN out_zone INTEGER NOT NULL DEFAULT 0'); } catch { /* موجود */ }
try { db.exec('ALTER TABLE shops ADD COLUMN style INTEGER'); } catch { /* موجود */ }
const STYLE_FOR = { rest: [14, 6, 16, 9, 3, 4, 7], cafe: [7, 4, 12, 14, 1], barber: [13, 8, 6, 10, 19], clothes: [13, 18, 5, 1, 19], market: [12, 2, 17, 15, 11], veg: [12, 3, 14, 15], service: [8, 2, 17, 1], other: [1, 2, 17, 14] };
function ensureStyles() { // لكل محل طابع هوية يناسب فئته، الأقل استعمالاً أولاً حتى لا يتشابه الجيران
  const all = db.prepare('SELECT id, cat, style FROM shops ORDER BY id').all(), used = {};
  all.forEach((x) => { if (x.style) used[x.style] = (used[x.style] || 0) + 1; });
  for (const x of all) {
    if (x.style) continue;
    const opts = STYLE_FOR[x.cat] || STYLE_FOR.other;
    const pick = opts.map((n, i) => [n, i]).sort((a, b) => ((used[a[0]] || 0) - (used[b[0]] || 0)) || (a[1] - b[1]))[0][0];
    db.prepare('UPDATE shops SET style=? WHERE id=?').run(pick, x.id); used[pick] = (used[pick] || 0) + 1;
  }
}
ensureStyles();
for (const x of db.prepare("SELECT id, brand FROM shops WHERE brand IS NOT NULL").all()) { // مصدر الألوان: الأولى العشرة من لافتات حقيقية، البقية افتراضية حتى تُستخرج من صور المحل
  try { const b = JSON.parse(x.brand); if (!b.src) { b.src = [16, 17, 25, 26, 28, 32, 35, 41, 43, 45].includes(x.id) ? 'sign' : 'assumed'; db.prepare('UPDATE shops SET brand=? WHERE id=?').run(JSON.stringify(b), x.id); } } catch { /* */ }
}
try { db.exec('ALTER TABLE shops ADD COLUMN preorder_kw TEXT'); } catch { /* موجود */ }
try { db.exec('ALTER TABLE orders ADD COLUMN items TEXT'); } catch { /* موجود */ }
// كلمات مفتاحية لأشهر طلبات المحل (بلا أسعار ولا صور: ليست منيو). الافتراضي للتجربة فقط
const DEFAULT_KW = { rest: ['برجر', 'بروستد', 'شاورما', 'بيتزا', 'وجبة عائلية', 'بطاطس'], cafe: ['قهوة', 'لاتيه', 'شاهي', 'كيك', 'حلى', 'عصير'], market: ['خضار وفواكه', 'ألبان', 'لحوم ودجاج', 'مواد تموين', 'مياه', 'مخبوزات'], veg: ['خضار', 'فواكه', 'ورقيات', 'تمر', 'سلة موسمية'] };
const cleanKw = (a) => [...new Set((Array.isArray(a) ? a : String(a || '').split(/[,،\n]/)).map((x) => clip(String(x).trim(), 20)).filter(Boolean))].slice(0, 8);
const kwOf = (s, demo) => { let k = []; try { k = JSON.parse(s.preorder_kw || '[]'); } catch { /* */ } return k.length ? k : (demo ? (DEFAULT_KW[s.cat] || []) : []); };
const push = require('./push');
// إشعار متابعي المحل بعرض جديد (حقيقي فقط، بلا تجريبي). لا ينتظر ولا يُفشل النشر
function notifyOffer(oid) {
  setImmediate(async () => {
    try {
      if (db.prepare("SELECT 1 FROM offers o JOIN shops s ON s.id=o.shop_id WHERE o.id=? AND s.status='review'").get(oid)) return;
      const o = db.prepare('SELECT o.id, o.title, o.demo, o.shop_id, s.name FROM offers o JOIN shops s ON s.id=o.shop_id WHERE o.id=?').get(oid);
      if (!o || o.demo) return;
      const rows = db.prepare("SELECT DISTINCT d.token, d.prefs FROM devices d JOIN follows f ON f.vid=d.vid WHERE f.shop_id=? AND d.platform='android'").all(o.shop_id)
        .filter((r) => { try { return JSON.parse(r.prefs || '{}').offers !== false; } catch { return true; } });
      if (!rows.length) return;
      const dead = await push.sendAndroid(rows.map((r) => r.token), { title: o.name, body: o.title, url: '/' });
      for (const t of dead) db.prepare('DELETE FROM devices WHERE token=?').run(t);
    } catch { /* الإشعار اختياري */ }
  });
}
try { db.exec('ALTER TABLE orders ADD COLUMN ctx TEXT'); } catch { /* موجود */ }
try { db.exec('ALTER TABLE shops ADD COLUMN skip_logo INTEGER NOT NULL DEFAULT 0'); } catch { /* موجود */ }
try { db.exec('ALTER TABLE staff ADD COLUMN email TEXT'); } catch { /* موجود */ }
try { db.exec('ALTER TABLE shops ADD COLUMN owner_email TEXT'); } catch { /* موجود */ }
db.exec(`CREATE TABLE IF NOT EXISTS accounts(email TEXT PRIMARY KEY, provider TEXT, created INTEGER NOT NULL, last INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS role_requests(id INTEGER PRIMARY KEY, email TEXT NOT NULL, kind TEXT NOT NULL, shop_id INTEGER, note TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL, decided INTEGER);`);
db.exec('CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, actor TEXT NOT NULL, role TEXT, method TEXT, path TEXT, status INTEGER)');
const CORE_URL = (process.env.CORE_URL || 'https://core.wardyat.net').replace(/\/$/, '');
const OWNER_EMAIL = (process.env.OWNER_EMAIL || 'fffaafff@gmail.com').toLowerCase();
const CORE_KEY = process.env.CORE_API_KEY || '';
const logAct = (actor, role, req, p, code) => { try { db.prepare('INSERT INTO activity(ts,actor,role,method,path,status) VALUES(?,?,?,?,?,?)').run(now(), actor, role, req.method, p.slice(0, 120), code); } catch { /* */ } };
setInterval(() => { try { db.prepare("DELETE FROM orders WHERE status='draft' AND ts<?").run(now() - 86400e3); } catch { /* */ } }, 3600e3).unref();
const MODULES = ['marketing', 'support', 'finance', 'stats', 'settings'];
const ROLE_PRESETS = { marketing: ['marketing', 'settings', 'stats'], support: ['support'], finance: ['finance', 'stats'] };
const ROLE_LABEL = { marketing: 'التسويق', support: 'خدمة العملاء', finance: 'المالية' };
const NODEMO = " AND (offer_id IS NULL OR offer_id NOT IN (SELECT id FROM offers WHERE demo=1))";
const demoLive = () => !!db.prepare('SELECT 1 FROM offers WHERE demo=1 AND ended=0 AND ends_at>? LIMIT 1').get(Date.now());
fs.mkdirSync(path.join(DATA, 'up'), { recursive: true });

const CATS = ['rest', 'cafe', 'barber', 'clothes', 'market', 'veg', 'service', 'other'];
const STATUSES = ['new', 'contacted', 'interested', 'active'];
const DEFAULT_MSG = 'السلام عليكم {name}، معك {me} من «عروض»: منصة مجانية تجمع عروض محلات ظهرة لبن في مكان واحد، يفتحها أهل الحي من الجوال بلا تحميل. جهّزنا لمحلكم صفحة جاهزة، تستلمونها وتنشرون أول عرض بضغطة زر:\n{link}';
const DEFAULT_BATCH = 'السلام عليكم {name} 👋\nمعك {me} من «عروض»: منصة مجانية تجمع عروض محلات ظهرة لبن، يفتحها أهل الحي من الجوال بلا تحميل.\nجهّزنا لمحلكم صفحة جاهزة وعرضاً مقترحاً باسمكم:\n«{offer}»\nتعدّلونه أو تعتمدونه بضغطة واحدة من هنا: {link}\nوهذا فيديو قصير يشرح الفكرة: {video}\nبلا أي رسوم.';
const MSG_FIRST = 'السلام عليكم {name} 👋\nمعك {me} من أبناء ظهرة لبن. أعرّفكم بـ«عروض ظهرة لبن»: تطبيق مجاني ينشر عروض محلات الحي لأهل الحي، فيصلكم زبائن من جيرانكم بدل إعلانات المشاهير الغالية.\n\nالتطبيق:\n{app}\n\nمرفق فيديو قصير (15 ثانية) يشرح الفكرة.';
const MSG_PAGE = '{name}، جهّزنا لمحلكم صفحة خاصة في «عروض ظهرة لبن» وعليها عرض مقترح باسمكم:\n«{offer}»\n\nافتحوا الرابط: تعدّلون العرض أو تختارون غيره من ستة عروض جاهزة، ثم تضغطون «اعتمد» فينزل لأهل الحي:\n{link}\n\nسجّلوا دخولكم بحساب Google أو Apple مرة واحدة ليصير المحل محلكم، ومن الصفحة نفسها ترفعون الشعار وصورة الواجهة.\n(مجاني خلال فترة التجربة)';
const MSG_PACK = 'تفضلوا: بطاقة العرض المقترح باسمكم + فيديو قصير يشرح الفكرة.\nتعتمدونه أو تعدّلونه بضغطة من هنا: {link}\nمجاني خلال فترة التجربة، وبعدها نتفق على شيء بسيط إن رأيتم فائدة.';
const MSG_FOLLOW = 'السلام عليكم {name}، أذكّركم بعرضكم الجاهز في «عروض»: «{offer}». يكفي أن تضغطوا «اعتمد»: {link}\nوإن لم يناسبكم العرض أخبرونا ونغيّره.';
// عروض مرتّبة بالأكثر احتمالاً أن يقبلها صاحب المحل (الأولى = الموصى بها). المعيار: كلفة منخفضة عليه، محدود بوقت الركود، لا التزام بأسعار، سهل التنفيذ.
const OFFER_OPTS = {
  cafe: [
    ['حلى هدية مع كل مشروب ساخن', 'لأهل لبن من 4 إلى 7 مساءً. اعرض الشاشة عند الطلب.', 168, 'كلفته على المقهى قليلة ويملأ وقت الهدوء. أقرب العروض لموافقة صاحب المقهى.'],
    ['خصم 15% على المشروبات من 4 إلى 7 مساءً', 'في ساعات الهدوء طوال الأسبوع. اعرض الشاشة عند الطلب.', 168, 'خصم محدود بوقت الركود فلا يمسّ ذروة البيع.'],
    ['اشترِ مشروباً واحصل على الثاني بنصف السعر', 'من 4 إلى 7 مساءً. اعرض الشاشة عند الطلب.', 168, 'عرض مألوف في المقاهي، لكن كلفته أعلى قليلاً.'],
    ['حلى مجاني مع كل مشروبين', 'لأهل لبن. اعرض الشاشة عند الطلب.', 72, 'يرفع الفاتورة ويعرّف الزبون بالحلى.'],
    ['خصم 15% على المشروبات الساخنة صباحاً', 'من الصباح حتى 11 قبل الظهر. اعرض الشاشة عند الطلب.', 72, 'يجذب زبائن الصباح، وقد يتردد من يزدحم عندهم الصباح.'],
    ['المشروب السابع مجاناً لأهل لبن', 'بطاقة ولاء: عند المشروب السابع. اعرض الشاشة عند الطلب.', 720, 'يحتاج متابعة من المقهى فاحتمال قبوله أقل.']],
  rest: [
    ['مشروب مجاني مع كل وجبة', 'لأهل لبن. اعرض الشاشة عند الطلب.', 72, 'كلفة المشروب منخفضة وتزيد حجم الطلب.'],
    ['وجبة ثانية بنصف السعر من 3 إلى 6 مساءً', 'في ساعات الهدوء. اعرض الشاشة عند الطلب.', 168, 'يملأ وقت الركود دون المساس بالذروة.'],
    ['خصم 15% على الطلب المباشر من المطعم', 'لا يشمل تطبيقات التوصيل. اعرض الشاشة عند الطلب.', 72, 'يوفّر عليهم عمولة تطبيقات التوصيل، وهذا يغريهم.'],
    ['بطاطس أو سلطة هدية مع كل وجبة عائلية', 'للطلبات العائلية. اعرض الشاشة عند الطلب.', 72, 'إضافة رخيصة ترفع رضا العائلة.'],
    ['خصم 10% للطلبات فوق 100 ريال', 'لأهل لبن. اعرض الشاشة عند الطلب.', 72, 'مشروط بفاتورة كبيرة فهو آمن للمطعم.'],
    ['وجبة الأسبوع بسعر مخفّض', 'يختار المطعم الوجبة كل أسبوع. اعرض الشاشة عند الطلب.', 168, 'يحتاج تحديثاً أسبوعياً من المطعم.']],
  market: [
    ['خصم 20% على الخضار والفواكه بعد الساعة 9 مساءً', 'عرض آخر اليوم على الطازج. اعرض الشاشة عند الكاشير.', 12, 'يقلّل هدر الطازج آخر اليوم، فالمحل يستفيد قبل أن يعطي.'],
    ['خصم 10% على فاتورتك إذا زادت عن 100 ريال', 'لأهل لبن، على المشتريات اليومية. اعرض الشاشة عند الدفع.', 72, 'مشروط بفاتورة كبيرة فهو آمن لهامش المحل.'],
    ['سلعة اليوم بسعر مخفّض لأهل لبن', 'نختار سلعة كل يوم. اعرض الشاشة عند الكاشير.', 24, 'يختار المحل السلعة التي يريد تصريفها.'],
    ['منتجات قاربت الانتهاء بخصم 30%', 'في ركن خاص. اعرض الشاشة عند الكاشير.', 72, 'يصرّف ما قارب الانتهاء بدل إتلافه.'],
    ['كيس فواكه هدية مع مشترياتك فوق 50 ريالاً', 'لأهل لبن. اعرض الشاشة عند الدفع.', 72, 'هدية رخيصة تقنع الزبون بزيادة الفاتورة.'],
    ['خصم 5% صباح الجمعة لأهل الحي', 'اعرض الشاشة عند الكاشير.', 168, 'خصم صغير مقبول لكنه أضعف أثراً.']],
  veg: [
    ['خصم 20% على الخضار والفواكه بعد الساعة 9 مساءً', 'عرض آخر اليوم. اعرض الشاشة عند الكاشير.', 12, 'يقلّل هدر الطازج آخر اليوم.'],
    ['سلة الخضار اليومية بسعر مخفّض', 'عرض يومي. اعرض الشاشة عند الكاشير.', 24, 'يصرّف ما يريده المحل كل يوم.'],
    ['اشترِ بـ 50 ريالاً واحصل على كيس فواكه هدية', 'لأهل لبن. اعرض الشاشة عند الدفع.', 72, 'هدية رخيصة ترفع الفاتورة.'],
    ['خصم 10% على الفواكه الموسمية', 'اعرض الشاشة عند الكاشير.', 72, 'يصرّف الموسمي قبل أن يفسد.'],
    ['خصم 5% صباح الجمعة لأهل الحي', 'اعرض الشاشة عند الكاشير.', 168, 'خصم صغير مقبول.'],
    ['ورقيات مجانية مع كل 30 ريالاً', 'اعرض الشاشة عند الكاشير.', 72, 'كلفتها قليلة.']],
  barber: [
    ['خصم 20% على الحلاقة من 1 إلى 4 عصراً', 'في وقت الهدوء. اعرض الشاشة عند الدفع.', 168, 'يملأ الكراسي الفارغة دون المساس بالذروة.'],
    ['خصم 15% لأول زيارة لأهل لبن', 'اعرض الشاشة عند الدفع.', 168, 'يجلب زبوناً جديداً مقابل خصم لمرة واحدة.'],
    ['تنعيم أو ماسك مجاني مع الحلاقة', 'لأهل لبن. اعرض الشاشة عند الدفع.', 72, 'خدمة إضافية كلفتها قليلة.'],
    ['الحلاقة السادسة مجاناً', 'ولاء لأهل الحي. اعرض الشاشة عند الدفع.', 720, 'ولاء طويل المدى.'],
    ['خصم 10% للأب وابنه معاً', 'اعرض الشاشة عند الدفع.', 168, 'يضاعف عدد الزبائن في الزيارة.'],
    ['حجز مسبق عبر واتساب بخصم 10%', 'اعرض الشاشة عند الدفع.', 168, 'يحتاج تنظيماً من الصالون.']],
  clothes: [
    ['خصم 15% على القطعة الثانية', 'لأهل لبن. اعرض الشاشة عند الدفع.', 72, 'يرفع عدد القطع في الطلب الواحد.'],
    ['هدية صغيرة مع كل مشترى فوق 150 ريالاً', 'اعرض الشاشة عند الدفع.', 72, 'كلفتها قليلة وتزيد الفاتورة.'],
    ['عرض نهاية الأسبوع على القطع المختارة', 'الخميس والجمعة. اعرض الشاشة عند الدفع.', 72, 'يختار المحل ما يريد تصريفه.'],
    ['خصم 10% على مشترياتك هذا الأسبوع', 'اعرض الشاشة عند الدفع.', 168, 'عام وواضح.'],
    ['تصفية آخر المقاسات بخصم 30%', 'اعرض الشاشة عند الدفع.', 72, 'يصرّف المخزون الراكد.'],
    ['خصم أول مشترى لأهل لبن', 'اعرض الشاشة عند الدفع.', 168, 'يجلب زبائن جدداً.']],
  service: [
    ['خصم 15% على أول طلب لأهل لبن', 'اعرض الشاشة عند التسليم.', 168, 'يجذب زبوناً دائماً بخصم لمرة واحدة.'],
    ['التوصيل مجاني للطلبات داخل الحي', 'اعرض الشاشة عند الطلب.', 168, 'كلفته قليلة داخل الحي.'],
    ['خصم 20% في منتصف الأسبوع', 'الأحد إلى الأربعاء. اعرض الشاشة عند التسليم.', 168, 'يملأ أيام الركود.'],
    ['خصم 10% على الطلبات الكبيرة', 'اعرض الشاشة عند التسليم.', 168, 'مشروط بحجم الطلب.'],
    ['كوي مجاني مع كل 10 قطع', 'اعرض الشاشة عند التسليم.', 168, 'ولاء بكلفة قليلة.'],
    ['اشتراك شهري بسعر مخفّض', 'اسأل المحل عن التفاصيل.', 720, 'يحتاج اتفاقاً مع المحل.']],
  other: [
    ['خصم 10% على أول مشترياتك لأهل لبن', 'اعرض الشاشة عند الكاشير.', 72, 'عام وبسيط ويقبله أغلب المحلات.'],
    ['عرض نهاية الأسبوع لأهل لبن', 'الخميس والجمعة. اعرض الشاشة عند الكاشير.', 72, 'محدود بوقت فلا يُثقل المحل.'],
    ['هدية مع كل عملية شراء لأهل الحي', 'اعرض الشاشة عند الكاشير.', 72, 'تكلفتها يحددها المحل بنفسه.'],
    ['خصم 15% على القطعة الثانية', 'اعرض الشاشة عند الكاشير.', 72, 'يرفع حجم الطلب.'],
    ['خصم 20% في ساعات الهدوء', 'اسأل المحل عن ساعات الهدوء.', 168, 'يملأ وقت الركود.'],
    ['بطاقة ولاء لأهل لبن', 'اسأل المحل عن التفاصيل.', 720, 'يحتاج متابعة من المحل.']],
};
const EXTRA2 = {
  cafe: [['قهوة اليوم بسعر خاص مع أي حلى', 'اعرض الشاشة عند الطلب.', 72, 'يربط المشروب بالحلى.'], ['خصم 10% على المشروبات بعد الساعة 9 مساءً', 'للسهر. اعرض الشاشة عند الطلب.', 168, 'يملأ ساعات السهر.'], ['اشترِ حلى واحصل على مشروب ساخن بنصف السعر', 'اعرض الشاشة عند الطلب.', 72, 'يرفع مبيعات الحلى.']],
  rest: [['وجبة اليوم بسعر مخفّض', 'يختارها المطعم كل يوم. اعرض الشاشة عند الطلب.', 24, 'يصرّف وجبة بعينها.'], ['خصم 10% على وجبات العشاء من 8 إلى 10 مساءً', 'اعرض الشاشة عند الطلب.', 168, 'يملأ آخر ساعات العشاء.'], ['إضافة مجانية مع أي وجبة (طبق جانبي)', 'اعرض الشاشة عند الطلب.', 72, 'كلفتها قليلة.']],
};
const EXTRA = {
  cafe: [['فنجان قهوة مجاني عند شراء 5 فناجين', 'بطاقة ولاء لأهل لبن. اعرض الشاشة عند الطلب.', 720, 'ولاء بكلفة قليلة.'], ['خصم 10% للطلاب بإظهار البطاقة', 'اعرض الشاشة عند الطلب.', 168, 'يجذب فئة تتردد على المقاهي يومياً.'], ['مشروب بارد بسعر خاص مع أي حلى', 'اعرض الشاشة عند الطلب.', 72, 'يرفع مبيعات الحلى.']],
  rest: [['وجبة الطالب بسعر مخفّض', 'للطلاب بإظهار البطاقة. اعرض الشاشة عند الطلب.', 168, 'يملأ فترات الظهيرة.'], ['صوص إضافي مجاني مع كل وجبة', 'اعرض الشاشة عند الطلب.', 72, 'كلفته قليلة جداً.'], ['عرض الخميس للعائلات', 'وجبتان بسعر مخفّض. اعرض الشاشة عند الطلب.', 72, 'يجلب العائلات في أكثر الأيام ازدحاماً.']],
  market: [['خصم 15% على منتجات الألبان صباحاً', 'اعرض الشاشة عند الكاشير.', 72, 'يحرّك صنفاً سريع الدوران.'], ['اشترِ 3 واحصل على الرابع مجاناً في سلعة مختارة', 'اعرض الشاشة عند الكاشير.', 72, 'يختار المحل السلعة.'], ['هدية مع كل فاتورة فوق 150 ريالاً', 'اعرض الشاشة عند الدفع.', 72, 'كلفتها قليلة.']],
  veg: [['اشترِ 3 كيلو فواكه موسمية واحصل على الرابع هدية', 'اعرض الشاشة عند الدفع.', 72, 'يصرّف الموسمي.'], ['خصم 10% على فاتورتك فوق 80 ريالاً', 'اعرض الشاشة عند الدفع.', 72, 'مشروط بفاتورة.'], ['خصم 15% على الورقيات آخر اليوم', 'اعرض الشاشة عند الكاشير.', 12, 'يقلل الهدر.']],
  barber: [['خصم 15% على الحلاقة والذقن معاً', 'اعرض الشاشة عند الدفع.', 168, 'يرفع قيمة الزيارة.'], ['حلاقة الطفل بسعر مخفّض لأهل لبن', 'اعرض الشاشة عند الدفع.', 168, 'يجلب عائلات.'], ['خصم 10% صباح الجمعة', 'اعرض الشاشة عند الدفع.', 168, 'يملأ وقتاً محدداً.']],
  clothes: [['خصم 20% على المقاسات الأخيرة', 'اعرض الشاشة عند الدفع.', 72, 'يصرّف المخزون.'], ['اشترِ قطعتين واحصل على حزام أو منديل هدية', 'اعرض الشاشة عند الدفع.', 72, 'هدية رخيصة.'], ['عرض بداية الدوام: خصم 10% على الأطقم', 'اعرض الشاشة عند الدفع.', 168, 'موسمي.']],
  service: [['كوي مجاني لأول طلب', 'اعرض الشاشة عند التسليم.', 168, 'يجذب زبائن جدداً.'], ['خصم 10% على الستائر والمفروشات', 'اعرض الشاشة عند التسليم.', 168, 'يملأ فترات الركود.'], ['الاستلام من البيت مجاناً داخل الحي', 'اعرض الشاشة عند الطلب.', 168, 'ميزة تنافسية.']],
  other: [['خصم 10% على أول مشترى هذا الأسبوع', 'اعرض الشاشة عند الكاشير.', 168, 'بسيط وواضح.'], ['هدية مع كل مشترى فوق 100 ريال', 'اعرض الشاشة عند الكاشير.', 72, 'كلفتها قليلة.'], ['خصم 15% على الطلبات الكبيرة', 'اعرض الشاشة عند الكاشير.', 168, 'مشروط بحجم الطلب.']],
};
for (const k of Object.keys(EXTRA)) OFFER_OPTS[k].push(...EXTRA[k]);
for (const k of Object.keys(EXTRA2)) OFFER_OPTS[k].push(...EXTRA2[k]);
const optsFor = (cat) => (OFFER_OPTS[cat] || OFFER_OPTS.other).map(([title, detail, hours, why], i) => ({ title, detail, hours, why, rec: i === 0 }));
function optsForShop(s) { // ستة عروض لهذا المحل: مكتوبة يدوياً له إن وُجدت، وإلا اختيار موزّع بالبذرة من مجمّع النوع (الأول من الثلاثة الأرجح)
  let c = null; try { c = s.opts ? JSON.parse(s.opts) : null; } catch { /* */ }
  if (Array.isArray(c) && c.length >= 6) return c.slice(0, 6).map((o, i) => ({ title: o.title, detail: o.detail, hours: o.hours, why: o.why || '', rec: i === 0 }));
  const pool = optsFor(s.cat), first = s.id % Math.min(5, pool.length), rest = pool.filter((_, i) => i !== first);
  let seed = (s.id * 2654435761) >>> 0; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  return [pool[first], ...rest.slice(0, 5)].map((o, i) => ({ ...o, rec: i === 0 }));
}
/* نافذة العرض الزمنية (بتوقيت الرياض) تُستخرج من نصه: من/إلى بالساعات + أيام الأسبوع (0=الأحد) */
function parseWindow(text) {
  const t = String(text || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  let from = null, to = null, days = null, m;
  if ((m = t.match(/من\s*(\d{1,2})\s*إلى\s*(\d{1,2})\s*(مساءً|مساء|عصراً|عصرا|ليلاً|صباحاً|صباحا)?/))) {
    let a = +m[1], b = +m[2]; const per = m[3] || '', pm = /مساء|عصر|ليل/.test(per);
    if (pm) { if (a < 12) a += 12; if (b < 12) b += 12; } else if (!/صباح/.test(per)) { if (a <= 6) a += 12; if (b <= 7) b += 12; }
    from = a; to = b;
  } else if ((m = t.match(/بعد الساعة\s*(\d{1,2})/))) { let a = +m[1]; if (a < 12) a += 12; from = a; to = 24; }
  else if (/حتى\s*\d{1,2}\s*قبل الظهر/.test(t)) { from = 5; to = +t.match(/حتى\s*(\d{1,2})/)[1]; }
  else if (/(صباحاً|صباحا)/.test(t) && !/صباح الجمعة/.test(t)) { from = 5; to = 11; }
  if (/الأحد إلى الأربعاء/.test(t) || /منتصف الأسبوع/.test(t)) days = [0, 1, 2, 3];
  else if (/الخميس والجمعة|نهاية الأسبوع/.test(t)) days = [4, 5];
  else if (/صباح الجمعة/.test(t)) { days = [5]; from = 5; to = 12; }
  else if (/ليلة الخميس|عرض الخميس|الخميس/.test(t)) days = [4];
  else if (/عرض الجمعة|الجمعة/.test(t)) days = [5];
  return { from, to, days };
}
function setWin(offerId, title, detail) { const w = parseWindow(title + ' ' + (detail || '')); db.prepare('UPDATE offers SET win_from=?, win_to=?, win_days=? WHERE id=?').run(w.from, w.to, w.days ? w.days.join(',') : null, offerId); }
const getSet = (k, d = '') => { const r = db.prepare('SELECT v FROM settings WHERE k=?').get(k); return r ? r.v : d; };
const setSet = (k, v) => db.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, String(v));

const now = () => Date.now();
const tok = () => crypto.randomBytes(18).toString('base64url');
const tEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const clip = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
const LAT = [24.55, 24.72], LNG = [46.40, 46.70]; // نطاق واسع حول ظهرة لبن
const geo = (lat, lng) => { lat = num(lat); lng = num(lng); return lat != null && lng != null && lat >= LAT[0] && lat <= LAT[1] && lng >= LNG[0] && lng <= LNG[1] ? [lat, lng] : [null, null]; };
function phoneNorm(p) {
  let d = String(p || '').replace(/[^\d]/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = '966' + d.slice(1);
  else if (d.length === 9 && d.startsWith('5')) d = '966' + d;
  return /^\d{9,15}$/.test(d) ? d : '';
}
const dayKey = (ts) => new Date(ts + 3 * 3600e3).toISOString().slice(0, 10); // توقيت الرياض

// ---------- تحديد المعدل ----------
const hits = new Map();
function limited(ip, key, max, winMs) {
  if (process.env.TEST_NO_LIMIT === '1') return false; // للاختبارات الآلية فقط
  const k = key + '|' + ip, t = now(), a = (hits.get(k) || []).filter((x) => t - x < winMs);
  a.push(t); hits.set(k, a);
  if (hits.size > 5000) for (const [kk, v] of hits) if (!v.length || t - v[v.length - 1] > 3600e3) hits.delete(kk);
  return a.length > max;
}

// ---------- مساعدات ----------
const pubShop = (s) => ({ kw: kwOf(s, !s.preorder), style: s.style || 0, id: s.id, name: s.name, cat: s.cat, address: s.address, lat: s.lat, lng: s.lng, logo: !!s.logo, video: !!s.video, facade: !!s.facade, preorder: !!(s.preorder && s.order_phone), color: s.color || null, brand: (() => { const b = parseBrand(s.brand); return b ? { palette: b.palette, layout: b.layout } : null; })(), lv: s.updated });
const LAYOUTS = ['poster', 'ribbon', 'badge', 'kraft', 'neon', 'magazine'];
function parseKit(j) { try { const a = j ? JSON.parse(j) : []; return Array.isArray(a) ? a : []; } catch { return []; } }
function parseBrand(j) { try { return j ? JSON.parse(j) : null; } catch { return null; } }
function cleanBrand(b) {
  const hex = (x) => (/^#[0-9a-f]{6}$/i.test(x || '') ? String(x).toLowerCase() : null);
  const palette = (Array.isArray(b.palette) ? b.palette : []).map(hex).filter(Boolean).slice(0, 4);
  return { palette, layout: LAYOUTS.includes(b.layout) ? b.layout : 'poster', moodAr: clip(b.moodAr, 70), moodEn: clip(b.moodEn, 100), subject: clip(b.subject, 260), texture: clip(b.texture, 120), src: ['image', 'sign', 'manual'].includes(b.src) ? b.src : 'assumed' };
}
const upDir = (id) => path.join(DATA, 'up', String(Number(id)));
const upFile = (id, name) => path.join(upDir(id), name);
function magic(buf) {
  if (buf.length > 12 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 12 && buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'webp';
  if (buf.length > 12 && buf.slice(4, 8).toString() === 'ftyp') return 'mp4';
  return null;
}
function saveKit(shopId, slot, buf, meta) { // بطاقة من الستة الجاهزة للمحل
  const m = magic(buf); if (!['png', 'jpg'].includes(m)) throw new Error('البطاقة PNG أو JPG');
  if (!(slot >= 0 && slot <= 5)) throw new Error('رقم العرض 0–5');
  fs.mkdirSync(upDir(shopId), { recursive: true });
  for (const e of ['png', 'jpg']) fs.rmSync(upFile(shopId, `kit_${slot}.${e}`), { force: true });
  fs.writeFileSync(upFile(shopId, `kit_${slot}.${m}`), buf);
  const row = db.prepare('SELECT kit FROM shops WHERE id=?').get(shopId), kit = parseKit(row && row.kit);
  while (kit.length <= slot) kit.push(null);
  kit[slot] = { title: clip(meta.title, 80), detail: clip(meta.detail, 300), hours: Math.min(Math.max(Number(meta.hours) || 72, 1), 720), why: clip(meta.why, 200), layout: LAYOUTS.includes(meta.layout) ? meta.layout : 'poster', ext: m };
  db.prepare('UPDATE shops SET kit=?, updated=? WHERE id=?').run(JSON.stringify(kit), now(), shopId);
}
function kitFile(shopId, kit, k) { const e = kit[k]; return e ? upFile(shopId, `kit_${k}.${e.ext}`) : null; }
const tfmt = (ts) => new Date(ts).toLocaleTimeString('en-US', { timeZone: 'Asia/Riyadh', hour: 'numeric', minute: '2-digit', hour12: true }).replace('AM', 'ص').replace('PM', 'م');
function orderText(o, title, shopName) {
  const its = (o.items || []).map((x) => `${x.k} ×${x.n}`).join('، ');
  return `${o.demo ? '🧪 تجريبي — لا ترسله لمحل حقيقي\n' : ''}📲 طلب تجهيز مسبق من «عروض»\nالمحل: ${shopName}\nالعرض: ${title}\nالاستلام: الساعة ${tfmt(o.pickup_ts)}\n${its ? 'الطلب: ' + its + '\n' : ''}${o.name ? 'الاسم: ' + o.name + '\n' : ''}${o.note ? 'ملاحظة: ' + o.note + '\n' : ''}الدفع في المحل.`;
}
function markSent(o) { // الطلب لا يُحتسب ولا يظهر للمحل إلا بعد إرسال الرسالة فعلاً
  if (o.status !== 'draft') return o;
  const t0 = now(); db.prepare("UPDATE orders SET status='sent', updated=? WHERE id=?").run(t0, o.id);
  db.prepare('INSERT INTO events(ts,type,shop_id,offer_id,vid,ctx) VALUES(?,?,?,?,?,?)').run(t0, 'order', o.shop_id, o.offer_id, o.vid, o.ctx || '');
  return { ...o, status: 'sent' };
}
function orderView(o) { return { id: o.id, status: o.status, pickup_ts: o.pickup_ts, ready_at: o.ready_at, demo: !!o.demo }; }
function orderAct(o, body) { // يطبّقها المحل: ready{min} | decline | done
  const t = now();
  if (body.action === 'ready') { const mn = Math.min(Math.max(Number(body.min) || 10, 1), 120); db.prepare("UPDATE orders SET status='confirmed', ready_at=?, updated=? WHERE id=?").run(t + mn * 60000, t, o.id); }
  else if (body.action === 'decline') db.prepare("UPDATE orders SET status='declined', updated=? WHERE id=?").run(t, o.id);
  else if (body.action === 'done') db.prepare("UPDATE orders SET status='done', updated=? WHERE id=?").run(t, o.id);
  else return false; return true;
}
function principal(token) {
  if (tEq(token, ADMIN)) return { owner: true, role: 'owner', name: 'المدير', perms: Object.fromEntries(MODULES.map((k) => [k, true])) };
  const x = db.prepare('SELECT * FROM staff WHERE token=? AND active=1').get(String(token)); if (!x) return null;
  return { owner: false, email: x.email || '', role: x.role, name: x.name, perms: JSON.parse(x.perms) };
}
function modOf(sub) { if (sub === '/state') return null; if (/^\/staff|^\/activity|^\/role-requests|^\/accounts/.test(sub)) return 'staff'; if (/^\/support/.test(sub)) return 'support'; if (/^\/finance/.test(sub)) return 'finance'; if (sub === '/settings') return 'settings'; return 'marketing'; }
function supportData() {
  const t = now(), rows = db.prepare("SELECT o.id, o.ts, o.pickup_ts, o.status, o.ready_at, o.demo, o.name, o.note, s.name shop, s.order_phone, f.title FROM orders o LEFT JOIN shops s ON s.id=o.shop_id LEFT JOIN offers f ON f.id=o.offer_id WHERE o.status!='draft' AND o.ts>? ORDER BY o.ts DESC LIMIT 80").all(t - 48 * 3600e3);
  return { orders: rows, now: t };
}
function supportTasks() { return []; } // لا انتظار ردّ: المحل يردّ على الزبون في واتساب مباشرة
function ensureSub(shopId) {
  if (db.prepare('SELECT 1 FROM subs WHERE shop_id=?').get(shopId)) return;
  const first = db.prepare('SELECT MIN(created) c FROM offers WHERE shop_id=? AND demo=0').get(shopId).c || now();
  db.prepare('INSERT INTO subs(shop_id,plan,price,trial_until) VALUES(?,?,?,?)').run(shopId, 'trial', 0, first + Number(getSet('trial_days', '30')) * 86400e3);
}
function financeData() {
  const t = now(); for (const r of db.prepare('SELECT DISTINCT shop_id FROM offers WHERE demo=0').all()) ensureSub(r.shop_id);
  const subs = db.prepare('SELECT b.*, s.name FROM subs b JOIN shops s ON s.id=b.shop_id ORDER BY s.name').all().map((b) => ({ ...b, status: (b.paid_until || 0) > t ? 'paid' : (b.trial_until || 0) > t ? 'trial' : 'due', days_left: Math.ceil((Math.max(b.paid_until || 0, b.trial_until || 0) - t) / 86400e3) }));
  const m0 = new Date(t + 3 * 3600e3); m0.setUTCDate(1); m0.setUTCHours(0, 0, 0, 0); const mStart = m0.getTime() - 3 * 3600e3;
  const paidMonth = db.prepare('SELECT COALESCE(SUM(amount),0) a FROM payments WHERE ts>=?').get(mStart).a;
  return { subs, payments: db.prepare('SELECT p.*, s.name shop FROM payments p LEFT JOIN shops s ON s.id=p.shop_id ORDER BY p.ts DESC LIMIT 20').all(), summary: { tracked: subs.length, trial: subs.filter((x) => x.status === 'trial').length, trial_ending: subs.filter((x) => x.status === 'trial' && x.days_left <= 7).length, paid: subs.filter((x) => x.status === 'paid').length, due: subs.filter((x) => x.status === 'due').length, paid_month: paidMonth }, trial_days: Number(getSet('trial_days', '30')) };
}
function financeTasks() {
  const d = financeData(), out = [];
  d.subs.filter((x) => x.status === 'due').slice(0, 5).forEach((x) => out.push({ id: 'fdue' + x.shop_id, kind: 'finance', prio: 4.2, title: 'انتهت تجربة ' + x.name + ' ولم يُسدَّد', why: 'سجّل الدفعة أو مدّد الفترة.', cta: 'افتح المالية' }));
  d.subs.filter((x) => x.status === 'trial' && x.days_left <= 7).slice(0, 5).forEach((x) => out.push({ id: 'fend' + x.shop_id, kind: 'finance', prio: 4.4, title: 'تنتهي تجربة ' + x.name + ' خلال ' + Math.max(0, x.days_left) + ' يوم', why: 'تواصل معه لعرض الباقة.', cta: 'افتح المالية' }));
  return out;
}
function attachCard(shopId, offerId, title) { // يربط صورة المحل المعتمدة بهذا العرض فقط إذا صُنعت لنصه بالذات (منع التقادم)
  const sh = db.prepare('SELECT card, card_title FROM shops WHERE id=?').get(shopId);
  const sw = db.prepare('SELECT cardw, cardw_title FROM shops WHERE id=?').get(shopId); // المستطيلة (4:1) اختيارية وتُربط بنصها هي
  if (sw && sw.cardw && sw.cardw_title === clip(title, 80)) { try { fs.copyFileSync(upFile(shopId, 'cardw.' + sw.cardw), upFile(shopId, `offer_${offerId}_w.${sw.cardw}`)); db.prepare('UPDATE offers SET cardw=? WHERE id=?').run(sw.cardw, offerId); } catch { /* بلا مستطيلة */ } }
  if (!sh || !sh.card || sh.card_title !== clip(title, 80)) return !!(sw && sw.cardw && sw.cardw_title === clip(title, 80));
  try { fs.copyFileSync(upFile(shopId, 'card.' + sh.card), upFile(shopId, `offer_${offerId}.${sh.card}`)); } catch { return false; }
  db.prepare('UPDATE offers SET card=? WHERE id=?').run(sh.card, offerId); return true;
}
function saveUpload(shopId, kind, buf, title) {
  const m = magic(buf); fs.mkdirSync(upDir(shopId), { recursive: true });
  if (kind === 'logo') {
    if (!['png', 'jpg', 'webp'].includes(m)) throw new Error('الشعار صورة PNG أو JPG أو WebP');
    for (const e of ['png', 'jpg', 'webp']) fs.rmSync(upFile(shopId, 'logo.' + e), { force: true });
    fs.writeFileSync(upFile(shopId, 'logo.' + m), buf);
    db.prepare('UPDATE shops SET logo=?, updated=? WHERE id=?').run(m, now(), shopId);
  } else if (kind === 'card') {
    if (!['png', 'jpg'].includes(m)) throw new Error('البطاقة PNG أو JPG');
    for (const e of ['png', 'jpg']) fs.rmSync(upFile(shopId, 'card.' + e), { force: true });
    fs.writeFileSync(upFile(shopId, 'card.' + m), buf);
    db.prepare('UPDATE shops SET card=?, card_title=?, updated=? WHERE id=?').run(m, clip(title, 80) || null, now(), shopId);
  } else if (kind === 'cardw') {
    if (!['png', 'jpg'].includes(m)) throw new Error('البطاقة PNG أو JPG');
    for (const e of ['png', 'jpg']) fs.rmSync(upFile(shopId, 'cardw.' + e), { force: true });
    fs.writeFileSync(upFile(shopId, 'cardw.' + m), buf);
    db.prepare('UPDATE shops SET cardw=?, cardw_title=?, updated=? WHERE id=?').run(m, clip(title, 80) || null, now(), shopId);
  } else if (kind === 'facade') {
    if (!['png', 'jpg', 'webp'].includes(m)) throw new Error('الصورة PNG أو JPG أو WebP');
    for (const e of ['png', 'jpg', 'webp']) fs.rmSync(upFile(shopId, 'facade.' + e), { force: true });
    fs.writeFileSync(upFile(shopId, 'facade.' + m), buf);
    db.prepare('UPDATE shops SET facade=?, updated=? WHERE id=?').run(m, now(), shopId);
  } else if (kind === 'video') {
    if (m !== 'mp4') throw new Error('الفيديو MP4 أو MOV');
    fs.writeFileSync(upFile(shopId, 'video.mp4'), buf);
    db.prepare('UPDATE shops SET video=1, updated=? WHERE id=?').run(now(), shopId);
  } else throw new Error('نوع غير معروف');
}
const offerRows = (where, args) => db.prepare(`SELECT o.id, o.title, o.detail, o.ends_at, o.created, o.shop_id, o.card, o.cardw, o.demo, o.thumb, o.win_from, o.win_to, o.win_days,
  (SELECT COUNT(*) FROM events e WHERE e.offer_id=o.id AND e.type='claim') claims,
  (SELECT COUNT(*) FROM events e WHERE e.offer_id=o.id AND e.type='claim' AND e.confirmed=1) confirmed,
  (SELECT COUNT(*) FROM events e WHERE e.offer_id=o.id AND e.type='offer_view') views FROM offers o WHERE ${where} ORDER BY o.ends_at`).all(...args);

function forward(event, uid) { // إلى دساتير (قياس القمع)؛ لا يعطّل الطلب عند الفشل
  if (!INGEST_KEY) return;
  fetch('https://dasatir.wardyat.net/api/ingest', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'ardlaban/1.0' },
    body: JSON.stringify({ key: INGEST_KEY, event, uid: String(uid || 'anon').slice(0, 40) }), signal: AbortSignal.timeout(5000) }).catch(() => {});
}

// ---------- الواجهة العامة ----------
function publicState() {
  const t = now();
  if (db.prepare('SELECT 1 FROM shops WHERE style IS NULL LIMIT 1').get()) ensureStyles();
  const offers = offerRows("o.ended=0 AND o.ends_at>? AND o.shop_id NOT IN (SELECT id FROM shops WHERE status='review' OR out_zone=1)", [t]).map((o) => {
    const s = db.prepare('SELECT * FROM shops WHERE id=?').get(o.shop_id);
    return s ? { id: o.id, title: o.title, detail: o.detail, ends_at: o.ends_at, created: o.created, claims: o.claims, confirmed: o.confirmed, card: !!o.card, cardw: !!o.cardw, thumb: !!o.thumb, demo: !!o.demo, win: (o.win_from != null || o.win_days) ? { from: o.win_from, to: o.win_to, days: o.win_days ? o.win_days.split(',').map(Number) : null } : null, shop: pubShop(s) } : null;
  }).filter(Boolean);
  const active = new Set(offers.map((o) => o.shop.id));
  // للعملاء: المحلات التي لها عرض أو انضمّت فقط (بقية المحلات للتسويق في لوحة المدير)
  const shops = db.prepare("SELECT * FROM shops WHERE status!='review' AND out_zone=0 AND (claimed=1 OR owner_email IS NOT NULL OR id IN (" + ([...active].join(',') || '0') + ")) ORDER BY name").all().map((s) => ({ ...pubShop(s), has_offer: active.has(s.id), joined: !!s.claimed }));
  return { now: t, offers, shops, wa: getSet('wa_cta'), demo: offers.some((o) => o.demo) };
}

// ---------- لوحة المحل ----------
function shopView(s) {
  const t = now();
  const offers = offerRows('o.shop_id=?', [s.id]).reverse().slice(0, 40).map((o) => ({ ...o, live: o.ends_at > t }));
  const opens = db.prepare("SELECT COUNT(*) c FROM events WHERE shop_id=? AND type='shop_open'").get(s.id).c;
  let proposal = null; try { proposal = s.proposal ? JSON.parse(s.proposal) : null; } catch { /* */ }
  const pending = db.prepare(`SELECT e.id, e.ts, e.confirmed, o.title FROM events e LEFT JOIN offers o ON o.id=e.offer_id WHERE e.shop_id=? AND e.type='claim' AND e.ts>? ORDER BY e.ts DESC LIMIT 30`).all(s.id, t - 24 * 3600e3);
  const totals = db.prepare("SELECT COUNT(*) a, COALESCE(SUM(confirmed),0) b FROM events WHERE shop_id=? AND type='claim'").get(s.id);
  return { proposal, shop: { bound: !!s.owner_email, skip_logo: !!s.skip_logo, style: s.style || 0, id: s.id, name: s.name, cat: s.cat, address: s.address, phone: s.phone, lat: s.lat, lng: s.lng, claimed: !!s.claimed, logo: !!s.logo, video: !!s.video, card: !!s.card, color: s.color || null, brand: parseBrand(s.brand), facade: !!s.facade, lv: s.updated },
    kit: parseKit(s.kit).map((e, k) => (e ? { k, title: e.title, detail: e.detail, hours: e.hours, layout: e.layout, rec: k === 0 } : null)).filter(Boolean),
    preorder: !!s.preorder, order_phone: s.order_phone || '', kw: kwOf(s, false),
    orders: db.prepare("SELECT o.id, o.token, o.ts, o.pickup_ts, o.note, o.name, o.items, o.status, o.ready_at, o.demo, f.title FROM orders o LEFT JOIN offers f ON f.id=o.offer_id WHERE o.shop_id=? AND o.status!='draft' AND o.ts>? ORDER BY o.ts DESC LIMIT 30").all(s.id, t - 12 * 3600e3),
    offers, opens, now: t, app: BASE, options: optsForShop(s), claimsList: pending, claimsTotal: totals.a, claimsConfirmed: totals.b };
}

// ---------- لوحة المسوّق ----------
function adminShops() {
  const t = now();
  return db.prepare(`SELECT s.*,
    (SELECT COUNT(*) FROM events e WHERE e.shop_id=s.id AND e.type='shop_open') opens,
    (SELECT MAX(ts) FROM events e WHERE e.shop_id=s.id AND e.type='shop_open') last_open,
    (SELECT COUNT(*) FROM offers o WHERE o.shop_id=s.id) offers_total,
    (SELECT COUNT(*) FROM offers o WHERE o.shop_id=s.id AND o.ended=0 AND o.demo=0 AND o.ends_at>?) offers_live,
    (SELECT COUNT(*) FROM events e WHERE e.shop_id=s.id AND e.type='claim') claims,
    (SELECT COUNT(*) FROM events e WHERE e.shop_id=s.id AND e.type='claim' AND e.confirmed=1) claims_ok
    FROM shops s WHERE s.status!='review' AND s.out_zone=0 ORDER BY s.id DESC`).all(t).map((s) => { let proposal = null; try { proposal = s.proposal ? JSON.parse(s.proposal) : null; } catch { /* */ } let touches = []; try { touches = s.touches ? JSON.parse(s.touches) : []; } catch { /* */ } return { ...s, proposal, touches, brand: parseBrand(s.brand), preorder: !!s.preorder, kit_ready: parseKit(s.kit).filter(Boolean).length, kit_thumb: fs.existsSync(upFile(s.id, 'kit_0_t.jpg')), facade: !!s.facade, options: optsForShop(s), photos: fs.existsSync(path.join(DATA, 'media', `shop${s.id}_0.jpg`)) ? [0, 1].filter((k) => fs.existsSync(path.join(DATA, 'media', `shop${s.id}_${k}.jpg`))) : [], link: `${BASE}/s/${s.token}` }; });
}
function adminStats() {
  const t = now(), d0 = dayKey(t), d7 = dayKey(t - 6 * 86400e3);
  const q = (sql, ...a) => db.prepare(sql).get(...a);
  const dayExpr = "date((ts/1000)+10800,'unixepoch')";
  const visitorsToday = q(`SELECT COUNT(DISTINCT vid) c FROM events WHERE type='visit' AND ${dayExpr}=?`, d0).c;
  const visitors7 = q(`SELECT COUNT(DISTINCT vid) c FROM events WHERE type='visit' AND ${dayExpr}>=?`, d7).c;
  const doorScans = q("SELECT COUNT(DISTINCT vid) c FROM events WHERE type='visit' AND src='door'").c;
  // العودة: من زاروا قبل أكثر من يوم، كم نسبة من عادوا في يوم آخر
  const old = q(`SELECT COUNT(*) c FROM (SELECT vid, MIN(ts) f FROM events WHERE type='visit' GROUP BY vid HAVING f<?)`, t - 86400e3).c;
  const back = q(`SELECT COUNT(*) c FROM (SELECT vid, MIN(ts) f, COUNT(DISTINCT ${dayExpr}) dd FROM events WHERE type='visit' GROUP BY vid HAVING f<? AND dd>=2)`, t - 86400e3).c;
  const byStatus = Object.fromEntries(db.prepare('SELECT status, COUNT(*) c FROM shops GROUP BY status').all().map((r) => [r.status, r.c]));
  return {
    shops: q('SELECT COUNT(*) c FROM shops').c, byStatus, claimed: q('SELECT COUNT(*) c FROM shops WHERE claimed=1').c,
    offersLive: q('SELECT COUNT(*) c FROM offers WHERE ended=0 AND demo=0 AND ends_at>?', t).c, demoLive: q('SELECT COUNT(*) c FROM offers WHERE ended=0 AND demo=1 AND ends_at>?', t).c,
    shopsWithLive: q('SELECT COUNT(DISTINCT shop_id) c FROM offers WHERE ended=0 AND demo=0 AND ends_at>?', t).c,
    states: (() => { const agg = {}; for (const r of db.prepare("SELECT ctx, type FROM events WHERE ctx IS NOT NULL AND ctx!='' AND ts>?" + NODEMO).all(t - 7 * 86400e3)) { const st = r.ctx.split('|')[0], a = agg[st] || (agg[st] = { pick: 0, view: 0, claim: 0 }); if (r.type === 'state_pick') a.pick++; else if (r.type === 'offer_view') a.view++; else if (r.type === 'claim') a.claim++; } return agg; })(),
    orders: (() => { const g = (st) => db.prepare('SELECT COUNT(*) c FROM orders WHERE demo=0' + (st ? " AND status='" + st + "'" : '')).get().c; return { sent: g(), confirmed: g('confirmed') + g('done'), declined: g('declined') }; })(),
    funnel: { prepared: q("SELECT COUNT(*) c FROM shops WHERE kit IS NOT NULL AND kit!='[]'").c, sent: q("SELECT COUNT(*) c FROM shops WHERE touches LIKE '%\"k\":\"page\"%'").c, opened: q("SELECT COUNT(DISTINCT shop_id) c FROM events WHERE type='shop_open'").c, picked: q("SELECT COUNT(DISTINCT shop_id) c FROM events WHERE type='kit_pick'").c, live: q('SELECT COUNT(DISTINCT shop_id) c FROM offers WHERE ended=0 AND demo=0 AND ends_at>?', t).c },
    visitorsToday, visitors7, doorScans, returningBase: old, returning: back,
    returnRate: old >= 5 ? Math.round((back / old) * 100) : null,
    claims: q("SELECT COUNT(*) c FROM events WHERE type='claim'" + NODEMO).c,
    claimsOk: q("SELECT COUNT(*) c FROM events WHERE type='claim' AND confirmed=1" + NODEMO).c,
    claims7: q(`SELECT COUNT(*) c FROM events WHERE type='claim' AND ${dayExpr}>=?`, d7).c,
    shopsWithClaims: q("SELECT COUNT(DISTINCT shop_id) c FROM events WHERE type='claim' AND confirmed=1" + NODEMO).c,
  };
}
function adminSettings() {
  return { me: getSet('me', ''), wa_cta: getSet('wa_cta', ''), msg: getSet('msg', DEFAULT_MSG), msg_first: getSet('msg_first', MSG_FIRST), msg_pack: getSet('msg_pack', MSG_PACK), msg_page: getSet('msg_page', MSG_PAGE), msg_follow: getSet('msg_follow', MSG_FOLLOW), video: BASE + '/media/intro.mp4?v=' + getSet('video_v', '2'), store_android: getSet('store_android', ''), store_ios: getSet('store_ios', ''), app_url: BASE };
}

function insertShop(o) {
  const [lat, lng] = geo(o.lat, o.lng), t = now();
  const name = clip(o.name, 80); if (!name) return null;
  const cat = CATS.includes(o.cat) ? o.cat : 'other';
  const r = db.prepare('INSERT INTO shops(name,cat,address,phone,lat,lng,token,status,source,osm_ref,note,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(name, cat, clip(o.address, 160), phoneNorm(o.phone), lat, lng, tok(), 'new', clip(o.source || 'manual', 20), o.osm_ref || null, clip(o.note, 300), t, t);
  return Number(r.lastInsertRowid);
}

// ---------- استيراد OSM (أفضل جهد؛ تغطية لبن في OSM ضعيفة) ----------
const OSM_UA = 'ardlaban/1.0 (fffaafff@gmail.com)';
const BBOX = { s: 24.5991, w: 46.4670, n: 24.6532, e: 46.6001 }; // مستطيل يحوط ظهرة لبن (حدّها الدقيق: ZONE_POLY)
function osmCat(tags) {
  const a = tags.amenity || '', s = tags.shop || '';
  if (/restaurant|fast_food|food_court/.test(a)) return 'rest';
  if (/cafe|ice_cream/.test(a) || s === 'bakery' || s === 'pastry' || s === 'confectionery') return 'cafe';
  if (a === 'barber' || /hairdresser|barber|beauty/.test(s)) return 'barber';
  if (/clothes|shoes|boutique|fashion|bag/.test(s)) return 'clothes';
  if (/supermarket|convenience|general|mini/.test(s)) return 'market';
  if (/greengrocer|butcher|farm/.test(s)) return 'veg';
  if (/laundry|dry_clean|car_repair|mobile_phone|electronics|pharmacy/.test(s + a)) return 'service';
  return 'other';
}
async function osmImport() {
  const found = []; let method = '';
  const q = `[out:json][timeout:25];(nwr["shop"](${BBOX.s},${BBOX.w},${BBOX.n},${BBOX.e});nwr["amenity"~"restaurant|cafe|fast_food|bakery|pharmacy|barber|ice_cream"](${BBOX.s},${BBOX.w},${BBOX.n},${BBOX.e}););out center tags;`;
  for (const host of ['overpass-api.de', 'overpass.kumi.systems', 'overpass.private.coffee']) {
    try {
      const r = await fetch(`https://${host}/api/interpreter`, { method: 'POST', headers: { 'User-Agent': OSM_UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q), signal: AbortSignal.timeout(8000) });
      if (!r.ok) continue;
      const j = await r.json(); method = 'overpass';
      for (const e of j.elements || []) {
        const tg = e.tags || {}, name = tg['name:ar'] || tg.name; if (!name) continue;
        found.push({ name, cat: osmCat(tg), lat: e.lat ?? e.center?.lat, lng: e.lon ?? e.center?.lon, phone: tg.phone || tg['contact:phone'] || '', osm_ref: `${e.type}/${e.id}` });
      }
      break;
    } catch { /* التالي */ }
  }
  if (!method) { // بديل: Nominatim بفئات (عدد محدود)
    method = 'nominatim';
    for (const term of ['restaurant', 'cafe', 'barber', 'supermarket', 'bakery', 'pharmacy', 'clothes', 'laundry', 'grocery', 'fast food']) {
      try {
        const u = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(term)}&format=json&limit=40&bounded=1&viewbox=${BBOX.w},${BBOX.n},${BBOX.e},${BBOX.s}&accept-language=ar&extratags=1`;
        const r = await fetch(u, { headers: { 'User-Agent': OSM_UA }, signal: AbortSignal.timeout(15000) }); if (!r.ok) continue;
        for (const x of await r.json()) {
          const name = (x.name || '').trim(); if (!name) continue;
          const c = x.addresstype === 'shop' || x.class === 'shop' ? osmCat({ shop: x.type }) : osmCat({ amenity: x.type });
          found.push({ name, cat: c, lat: Number(x.lat), lng: Number(x.lon), phone: (x.extratags && x.extratags.phone) || '', osm_ref: `${x.osm_type}/${x.osm_id}` });
        }
      } catch { /* التالي */ }
      await new Promise((r) => setTimeout(r, 1300));
    }
  }
  let added = 0;
  for (const f of found) {
    if (!inLaban(f.lat, f.lng)) continue; // داخل مضلّع ظهرة لبن فقط
    if (f.osm_ref && db.prepare('SELECT 1 FROM shops WHERE osm_ref=?').get(f.osm_ref)) continue;
    if (db.prepare('SELECT 1 FROM shops WHERE name=?').get(clip(f.name, 80))) continue;
    if (insertShop({ ...f, source: 'osm' })) added++;
  }
  return { method, found: found.length, added };
}

// ---------- HTTP ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.apk': 'application/vnd.android.package-archive' };
const send = (res, code, body, type, extra = {}) => {
  const buf = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(code, { 'Content-Type': type || 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', ...extra });
  res.end(buf);
};
const readBody = (req) => new Promise((resolve, reject) => {
  let n = 0; const ch = [];
  req.on('data', (c) => { n += c.length; if (n > 40000) { reject(new Error('كبير')); req.destroy(); } else ch.push(c); });
  req.on('end', () => { try { resolve(ch.length ? JSON.parse(Buffer.concat(ch).toString('utf8')) : {}); } catch { reject(new Error('JSON')); } });
});
const readRaw = (req, max) => new Promise((resolve, reject) => {
  let n = 0; const ch = [];
  req.on('data', (c) => { n += c.length; if (n > max) { reject(new Error('الملف كبير (الحد ' + Math.round(max / 1048576) + ' ميغابايت)')); req.destroy(); } else ch.push(c); });
  req.on('end', () => resolve(Buffer.concat(ch))); req.on('error', reject);
});
function streamFile(req, res, file, type, cache = 'public, max-age=300') {
  let st; try { st = fs.statSync(file); } catch { return send(res, 404, { error: 'لا ملف' }); }
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (m && type === 'video/mp4') { const a = m[1] ? Number(m[1]) : 0, b = m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': b - a + 1, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' });
    return fs.createReadStream(file, { start: a, end: b }).pipe(res); }
  res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': st.size, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' });
  return fs.createReadStream(file).pipe(res);
}
const IMG_TYPE = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const NOINDEX = { 'X-Robots-Tag': 'noindex, nofollow' };
function sendFile(res, file, extra = {}, req) {
  try {
    const ext = path.extname(file);
    if (ext === '.mp4' && req) { // دعم Range (آيفون يتطلبه لتشغيل الفيديو)
      const st = fs.statSync(file), m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
      if (m) { const a = m[1] ? Number(m[1]) : 0, b = m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
        res.writeHead(206, { 'Content-Type': 'video/mp4', 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': b - a + 1, 'Cache-Control': 'public, max-age=300', ...extra });
        return fs.createReadStream(file, { start: a, end: b }).pipe(res); }
      res.writeHead(200, { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': st.size, 'Cache-Control': 'public, max-age=300', ...extra });
      return fs.createReadStream(file).pipe(res);
    }
    const buf = fs.readFileSync(file);
    send(res, 200, buf, MIME[ext] || 'application/octet-stream', { 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300', ...extra });
  } catch { send(res, 404, 'غير موجود', 'text/plain; charset=utf-8'); }
}

async function api(req, res, p, ip) {
  const m = req.method;
  let r;
  // ---- عام ----
  if (p === '/api/public' && m === 'GET') return send(res, 200, publicState());
  if (p === '/api/device' && m === 'POST') { // تسجيل رمز الإشعارات
    if (limited(ip, 'dev', 20, 60000)) return send(res, 429, { error: 'كثير' });
    const b = await readBody(req), tk = clip(b.token, 400), pf = ['android', 'ios'].includes(b.platform) ? b.platform : '', v = clip(b.vid, 40);
    if (tk.length < 20 || !pf) return send(res, 400, { error: 'بيانات ناقصة' });
    const now = Date.now(), pr = JSON.stringify({ offers: b.prefs && b.prefs.offers === false ? false : true });
    db.prepare('INSERT INTO devices(token,platform,vid,created,updated,prefs) VALUES(?,?,?,?,?,?) ON CONFLICT(token) DO UPDATE SET vid=excluded.vid, updated=excluded.updated, prefs=excluded.prefs').run(tk, pf, v, now, now, pr);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/device' && m === 'DELETE') { const b = await readBody(req); db.prepare('DELETE FROM devices WHERE token=?').run(clip(b.token, 400)); return send(res, 200, { ok: true }); }
  if (p === '/api/follows' && (m === 'POST' || m === 'GET')) { // مزامنة المفضلة بين الأجهزة (بمعرّف الجهاز)
    let v, ids = null;
    if (m === 'GET') v = String(new URL(req.url, 'http://x').searchParams.get('vid') || ''); else { const b = await readBody(req); v = String(b.vid || ''); ids = Array.isArray(b.shop_ids) ? b.shop_ids.map(Number).filter(Number.isInteger).slice(0, 200) : []; }
    if (!/^[\w-]{8,64}$/.test(v)) return send(res, 400, { error: 'معرّف غير صالح' });
    if (limited(ip, 'fol', 40, 60000)) return send(res, 429, { error: 'كثير' });
    if (ids) { db.prepare('DELETE FROM follows WHERE vid=?').run(v); const ins = db.prepare('INSERT OR IGNORE INTO follows(vid,shop_id,ts) VALUES(?,?,?)'); for (const id of ids) if (db.prepare('SELECT 1 FROM shops WHERE id=?').get(id)) ins.run(v, id, Date.now()); }
    return send(res, 200, { shop_ids: db.prepare('SELECT shop_id FROM follows WHERE vid=?').all(v).map((x) => x.shop_id) });
  }
for (const col of ['name TEXT', 'cat TEXT', 'phone TEXT', 'lat REAL', 'lng REAL']) { try { db.exec('ALTER TABLE role_requests ADD COLUMN ' + col); } catch { /* موجود */ } }
db.exec('CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, email TEXT NOT NULL, created INTEGER NOT NULL)');
const SESS_TTL = 180 * 86400e3;
function newSession(email) { const t = tok(); db.prepare('INSERT INTO sessions(token,email,created) VALUES(?,?,?)').run(t, email, now()); db.prepare('DELETE FROM sessions WHERE created<?').run(now() - SESS_TTL); return t; }
function sessEmail(req) { const m = /^Bearer\s+([\w-]{20,64})$/.exec(String(req.headers.authorization || '')); if (!m) return null; const x = db.prepare('SELECT email,created FROM sessions WHERE token=?').get(m[1]); return x && now() - x.created < SESS_TTL ? x.email : null; }
// حدّ ظهرة لبن: 9 نقاط [lat,lng] رسمها المالك على خرائط Google (2026-11-05)
const ZONE_POLY = [[24.6467615,46.5929998],[24.6241505,46.5761150],[24.6189614,46.5529923],[24.6128574,46.5316463],[24.5991397,46.4979111],[24.6132393,46.4670403],[24.6305158,46.5109024],[24.6504161,46.5430728],[24.6531610,46.6001331]];
function inLaban(lat, lng) {
  if (lat == null || lng == null) return false;
  let c = false;
  for (let i = 0, n = ZONE_POLY.length; i < n; i++) { const a = ZONE_POLY[i], b = ZONE_POLY[(i + 1) % n]; if ((a[1] > lng) !== (b[1] > lng) && lat < (b[0] - a[0]) * (lng - a[1]) / (b[1] - a[1]) + a[0]) c = !c; }
  return c;
}
function distM(a, b, c, d) { const R = 6371000, r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r * Math.cos(a * r); return Math.round(R * Math.sqrt(x * x + y * y)); }
function rolesOf(email) {
  const out = [];
  if (email === OWNER_EMAIL) out.push({ kind: 'admin', label: 'المدير', name: 'المدير', link: `${BASE}/a/${ADMIN}` });
  const x = db.prepare('SELECT * FROM staff WHERE email=? AND active=1').get(email); if (x) out.push({ kind: 'staff', label: 'فريق: ' + (ROLE_LABEL[x.role] || x.role), name: x.name, link: `${BASE}/a/${x.token}` });
  for (const sh of db.prepare("SELECT id,name,token FROM shops WHERE owner_email=? AND status!='review' ORDER BY id").all(email)) out.push({ kind: 'shop', label: 'محل: ' + sh.name, name: sh.name, link: `${BASE}/s/${sh.token}` });
  const RV = (process.env.REVIEWER_EMAIL || '').toLowerCase();
  if (RV && email === RV) { const rs = db.prepare("SELECT id,token FROM shops WHERE status='review'").get(); if (rs) out.push({ kind: 'shop', label: 'محل: مراجع', name: 'مراجع', link: `${BASE}/s/${rs.token}` }); }
  out.push({ kind: 'customer', label: 'عميل', name: '', link: BASE + '/' });
  return out;
}
async function coreEmail(provider, idToken) {
  if (!CORE_KEY) return { err: 503, msg: 'الدخول غير مُفعَّل' };
  try { const cr = await fetch(CORE_URL + '/v1/auth/' + provider, { method: 'POST', headers: { 'content-type': 'application/json', 'x-app-key': CORE_KEY }, body: JSON.stringify({ id_token: String(idToken || '') }) }); const j = await cr.json(); if (!cr.ok) return { err: 401, msg: 'تعذّر التحقق من الحساب' }; const email = String((j.user && j.user.email) || '').toLowerCase(); if (!email || email.endsWith('.invalid')) return { err: 403, msg: 'لا بريد مرتبط بحسابك' }; return { email }; } catch { return { err: 502, msg: 'تعذّر الاتصال بخدمة الدخول' }; }
}
  if ((r = p.match(/^\/api\/auth\/(google|apple)$/)) && m === 'POST') { // يتحقق منه wardyat-core، ثم نُرجع أدوار الحساب (مدير/فريق/محلات/عميل) ويُنشأ حساب العميل تلقائياً
    if (limited(ip, 'authg', 10, 600000)) return send(res, 429, { error: 'محاولات كثيرة' });
    const b = await readBody(req), v = await coreEmail(r[1], b.id_token); if (v.err) return send(res, v.err, { error: v.msg });
    const email = v.email, t0 = now();
    db.prepare('INSERT INTO accounts(email,provider,created,last) VALUES(?,?,?,?) ON CONFLICT(email) DO UPDATE SET last=excluded.last').run(email, r[1], t0, t0);
    let follows = null;
    if (/^[\w-]{8,64}$/.test(String(b.vid || ''))) { // دمج متابعات هذا الجهاز بحساب العميل ثم إرجاع المجموع
      const ak = 'acct:' + email, ins = db.prepare('INSERT OR IGNORE INTO follows(vid,shop_id,ts) VALUES(?,?,?)');
      for (const f of db.prepare('SELECT shop_id FROM follows WHERE vid=?').all(String(b.vid))) ins.run(ak, f.shop_id, t0);
      follows = db.prepare('SELECT shop_id FROM follows WHERE vid=?').all(ak).map((x) => x.shop_id);
      db.prepare('DELETE FROM follows WHERE vid=?').run(String(b.vid)); const ins2 = db.prepare('INSERT OR IGNORE INTO follows(vid,shop_id,ts) VALUES(?,?,?)'); for (const id of follows) ins2.run(String(b.vid), id, t0);
    }
    const roles = rolesOf(email); logAct(email, 'login', req, '/auth/' + r[1], 200);
    const first = roles.find((x) => x.kind !== 'customer');
    return send(res, 200, { ok: true, email, name: first ? first.name : '', role: first ? first.label : 'عميل', link: first ? first.link : null, roles, follows, sess: newSession(email) });
  }
  if (p === '/api/join' && m === 'POST') { // رابط دعوة شخصي لعضو فريق/مسوّق: يربط حساب Google/Apple به مباشرة
    if (limited(ip, 'join', 8, 600000)) return send(res, 429, { error: 'محاولات كثيرة' });
    const b = await readBody(req), v = await coreEmail(b.provider === 'apple' ? 'apple' : 'google', b.id_token); if (v.err) return send(res, v.err, { error: v.msg });
    const x = db.prepare('SELECT * FROM staff WHERE token=? AND active=1').get(String(b.token || '')); if (!x) return send(res, 404, { error: 'الدعوة غير صالحة أو أُلغيت' });
    if (x.email && x.email !== v.email) return send(res, 409, { error: 'هذه الدعوة مرتبطة بحساب آخر' });
    db.prepare('UPDATE staff SET email=? WHERE id=?').run(v.email, x.id); logAct(v.email, 'join', req, '/join', 200);
    db.prepare('INSERT INTO accounts(email,provider,created,last) VALUES(?,?,?,?) ON CONFLICT(email) DO UPDATE SET last=excluded.last').run(v.email, b.provider === 'apple' ? 'apple' : 'google', now(), now());
    return send(res, 200, { ok: true, email: v.email, roles: rolesOf(v.email) });
  }
  if (p === '/api/me' && m === 'GET') { // دور الحساب الحالي + حالة طلب «سجّل كمحل» (يُحدَّث عند فتح البروفايل ليرى العميل ترقيته)
    const em = sessEmail(req); if (!em) return send(res, 401, { error: 'انتهت الجلسة، أعد الدخول' });
    const rq = db.prepare("SELECT id,kind,name,status,created FROM role_requests WHERE email=? AND kind='shop' ORDER BY id DESC LIMIT 1").get(em);
    return send(res, 200, { email: em, roles: rolesOf(em), request: rq || null });
  }
  if (p === '/api/role/request' && m === 'POST') { // «سجّل كمحل»: موقع على الخريطة + رقم المحل يتحقق منهما المدير قبل الترقية
    const b = await readBody(req); let email = sessEmail(req);
    if (!email) {
      if (limited(ip, 'rreq0', 10, 3600000)) return send(res, 429, { error: 'طلبات كثيرة، حاول لاحقاً' });
      const v = await coreEmail(b.provider === 'apple' ? 'apple' : 'google', b.id_token); if (v.err) return send(res, v.err, { error: v.msg }); email = v.email; }
    const kind = b.kind === 'marketer' ? 'marketer' : 'shop';
    if (kind === 'marketer') { if (db.prepare("SELECT 1 FROM role_requests WHERE email=? AND kind='marketer' AND status='pending'").get(email)) return send(res, 200, { ok: true, pending: true }); db.prepare("INSERT INTO role_requests(email,kind,note,created) VALUES(?,?,?,?)").run(email, 'marketer', clip(b.note, 200), now()); return send(res, 200, { ok: true, pending: true }); }
    if (rolesOf(email).some((x) => x.kind === 'shop' || x.kind === 'admin')) return send(res, 200, { ok: true, already: true });
    if (db.prepare("SELECT 1 FROM role_requests WHERE email=? AND kind='shop' AND status='pending'").get(email)) return send(res, 200, { ok: true, pending: true });
    const name = clip(b.name, 80), cat = CATS.includes(b.cat) ? b.cat : '', phone = phoneNorm(b.phone), lat = num(b.lat), lng = num(b.lng);
    if (name.length < 2) return send(res, 400, { error: 'اكتب اسم المحل' });
    if (!cat) return send(res, 400, { error: 'اختر نوع المحل' });
    if (!phone) return send(res, 400, { error: 'اكتب رقم المحل بشكل صحيح، مثل 05xxxxxxxx' });
    if (!inLaban(lat, lng)) return send(res, 400, { error: 'ضع دبوس المحل على الخريطة داخل ظهرة لبن' });
    if (limited(ip, 'rreq', 5, 3600000)) return send(res, 429, { error: 'طلبات كثيرة، حاول لاحقاً' });
    const dup = db.prepare("SELECT id, owner_email FROM shops WHERE phone=? AND status!='review' LIMIT 1").get(phone);
    if (dup && dup.owner_email && dup.owner_email !== email) return send(res, 409, { error: 'هذا الرقم مرتبط بمحل له حساب آخر. تواصل مع الدعم' });
    db.prepare('INSERT INTO role_requests(email,kind,shop_id,note,created,name,cat,phone,lat,lng) VALUES(?,?,?,?,?,?,?,?,?,?)').run(email, 'shop', dup ? dup.id : null, clip(b.note, 200), now(), name, cat, phone, lat, lng); logAct(email, 'role-request', req, '/role/request', 200);
    return send(res, 200, { ok: true, pending: true });
  }
  if (p === '/api/auth/reviewer' && m === 'POST') { // حساب مراجعي المتاجر: بريد وكلمة سر محفوظة كبصمة، يفتح لوحة محل تجريبي مخفي بلا بيانات حقيقية
    if (limited(ip, 'authr', 6, 600000)) return send(res, 429, { error: 'محاولات كثيرة، حاول بعد قليل' });
    const b = await readBody(req), em = String(b.email || '').trim().toLowerCase();
    const RE = (process.env.REVIEWER_EMAIL || '').toLowerCase(), RS = process.env.REVIEWER_SALT || '', RH = process.env.REVIEWER_HASH || '';
    if (!RE || !RS || !RH) return send(res, 503, { error: 'غير مُفعَّل' });
    let ok = false;
    try { const got = crypto.scryptSync(String(b.password || ''), RS, 32); ok = em === RE && crypto.timingSafeEqual(got, Buffer.from(RH, 'hex')); } catch { ok = false; }
    logAct(em.slice(0, 60) || '?', ok ? 'login' : 'denied', req, '/auth/reviewer', ok ? 200 : 403);
    if (!ok) return send(res, 403, { error: 'بيانات المراجعة غير صحيحة' });
    let sh = db.prepare("SELECT * FROM shops WHERE status='review'").get();
    if (!sh) { const t0 = now(); db.prepare("INSERT INTO shops(name,cat,address,token,status,claimed,source,note,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?)").run('محل تجريبي للمراجعة', 'cafe', 'ظهرة لبن، الرياض', crypto.randomBytes(18).toString('hex'), 'review', 1, 'review', 'حساب المراجعين — لا يظهر للعموم', t0, t0); sh = db.prepare("SELECT * FROM shops WHERE status='review'").get(); }
    db.prepare('INSERT INTO accounts(email,provider,created,last) VALUES(?,?,?,?) ON CONFLICT(email) DO UPDATE SET last=excluded.last').run(RE, 'reviewer', now(), now());
    return send(res, 200, { ok: true, link: `${BASE}/s/${sh.token}`, name: 'مراجع', role: 'مراجع', email: RE, sess: newSession(RE) });
  }
  if (p === '/api/account/delete' && m === 'POST') { // حذف الحساب كاملاً: بالجلسة (من التطبيق) أو بإعادة تسجيل الدخول (من صفحة الحذف)
    if (limited(ip, 'accdel', 8, 600000)) return send(res, 429, { error: 'محاولات كثيرة' });
    const b = await readBody(req); let email = sessEmail(req);
    if (!email) {
      if (!CORE_KEY) return send(res, 503, { error: 'غير مُفعَّل' });
      const prov = b.provider === 'apple' ? 'apple' : 'google'; let j;
      try { const cr = await fetch(CORE_URL + '/v1/auth/' + prov, { method: 'POST', headers: { 'content-type': 'application/json', 'x-app-key': CORE_KEY }, body: JSON.stringify({ id_token: String(b.id_token || '') }) }); j = await cr.json(); if (!cr.ok) return send(res, 401, { error: 'تعذّر التحقق من الحساب' }); } catch { return send(res, 502, { error: 'تعذّر الاتصال' }); }
      email = String((j.user && j.user.email) || '').toLowerCase();
      if (!email) return send(res, 403, { error: 'لا بريد مرتبط بحسابك' });
    }
    if (email === OWNER_EMAIL) return send(res, 403, { error: 'حساب المدير لا يُحذف من هنا. راسلنا.' });
    const ak = 'acct:' + email, cnt = {};
    cnt.sessions = db.prepare('DELETE FROM sessions WHERE email=?').run(email).changes;
    cnt.follows = db.prepare('DELETE FROM follows WHERE vid=?').run(ak).changes;
    cnt.requests = db.prepare('DELETE FROM role_requests WHERE email=?').run(email).changes;
    cnt.staff = db.prepare('UPDATE staff SET email=NULL WHERE email=?').run(email).changes;
    cnt.shops = db.prepare('UPDATE shops SET owner_email=NULL, updated=? WHERE owner_email=?').run(now(), email).changes;
    cnt.account = db.prepare('DELETE FROM accounts WHERE email=?').run(email).changes;
    logAct(email, 'account-deleted', req, '/account/delete', 200);
    return send(res, 200, { ok: true, removed: cnt });
  }
  if (p === '/api/account/request' && m === 'POST') { // طلب حذف عبر الويب لمن لا يستطيع الدخول؛ يظهر في سجل نشاط المدير
    if (limited(ip, 'accreq', 3, 3600000)) return send(res, 429, { error: 'طلبات كثيرة' });
    const b = await readBody(req), em = clip(String(b.email || '').trim().toLowerCase(), 80);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return send(res, 400, { error: 'اكتب بريداً صحيحاً' });
    const kind = ['حساب دخول', 'محل وبياناته', 'بيانات الجهاز'].includes(b.kind) ? b.kind : 'حساب دخول';
    logAct(em, 'delete-request', req, ('طلب حذف: ' + kind).slice(0, 120), 202);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/forget' && m === 'POST') { // حذف كل ما يرتبط بمعرّف الجهاز (متطلب المتاجر)
    const b = await readBody(req), v = String(b.vid || '');
    if (!/^[\w-]{8,64}$/.test(v)) return send(res, 400, { error: 'لا توجد بيانات مرتبطة بهذا الجهاز' });
    let n = 0;
    for (const q of ['DELETE FROM events WHERE vid=?', 'DELETE FROM orders WHERE vid=?', 'DELETE FROM follows WHERE vid=?', 'DELETE FROM devices WHERE vid=?']) n += Number(db.prepare(q).run(v).changes || 0);
    return send(res, 200, { ok: true, removed: n });
  }
  if (p === '/api/order' && m === 'POST') { // طلب تجهيز مسبق: يُسجَّل عندنا ويُرسل العميل نص واتساب بنفسه (لا إرسال آلي)
    if (limited(ip, 'order', 6, 600000)) return send(res, 429, { error: 'طلبات كثيرة، حاول بعد قليل' });
    const b = await readBody(req), vid = clip(b.vid, 40) || 'anon', offer = db.prepare('SELECT * FROM offers WHERE id=?').get(Number(b.offer_id));
    if (!offer || offer.ended || offer.ends_at <= now()) return send(res, 410, { error: 'انتهى العرض' });
    const shop = db.prepare('SELECT * FROM shops WHERE id=?').get(offer.shop_id), demo = offer.demo ? 1 : 0;
    if (demo ? !DEFAULT_KW[shop.cat] : !(shop.preorder && shop.order_phone)) return send(res, 400, { error: 'هذا المحل لا يقبل الطلب المسبق بعد' });
    const mins = [15, 30, 45, 60].includes(Number(b.min)) ? Number(b.min) : 30, t0 = now();
    if (db.prepare("SELECT COUNT(*) c FROM orders WHERE vid=? AND ts>? AND (status IN ('sent','confirmed') OR (status='draft' AND ts>?))").get(vid, t0 - 3600e3, t0 - 600e3).c >= 3) return send(res, 429, { error: 'لديك 3 طلبات فعّالة' });
    const allowed = kwOf(shop, demo), items = (Array.isArray(b.items) ? b.items : []).filter((x) => x && allowed.includes(x.k)).slice(0, 8).map((x) => ({ k: x.k, n: Math.max(1, Math.min(20, Math.round(Number(x.n)) || 1)) }));
    const o = { token: tok(), ts: t0, pickup_ts: t0 + mins * 60000, note: clip(b.note, 160), name: clip(b.name, 40), demo, items };
    const ins = db.prepare('INSERT INTO orders(token,ts,shop_id,offer_id,vid,pickup_ts,note,name,demo,updated,items,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,\'sent\')').run(o.token, o.ts, shop.id, offer.id, vid, o.pickup_ts, o.note, o.name, demo, t0, items.length ? JSON.stringify(items) : null);
    o.id = Number(ins.lastInsertRowid);
    db.prepare('INSERT INTO events(ts,type,shop_id,offer_id,vid,ctx) VALUES(?,?,?,?,?,?)').run(t0, 'order', shop.id, offer.id, vid, clip(b.ctx, 30));
    return send(res, 200, { ...orderView({ ...o, status: 'sent' }), text: orderText(o, offer.title, shop.name), phone: demo ? null : shop.order_phone, shop: shop.name, title: offer.title });
  }
  if ((r = p.match(/^\/api\/order\/(\d+)$/)) && m === 'GET') {
    const vidq = clip(new URL(req.url, 'http://x').searchParams.get('vid'), 40), o = db.prepare('SELECT o.*, f.title, s.name shop FROM orders o LEFT JOIN offers f ON f.id=o.offer_id LEFT JOIN shops s ON s.id=o.shop_id WHERE o.id=? AND o.vid=?').get(Number(r[1]), vidq);
    return o ? send(res, 200, { ...orderView(o), title: o.title, shop: o.shop }) : send(res, 404, { error: 'غير موجود' });
  }
  if ((r = p.match(/^\/api\/o\/([\w-]{16,40})$/))) { // صفحة تأكيد المحل برابط خاص بالطلب
    let o = db.prepare('SELECT o.*, f.title, s.name shop FROM orders o LEFT JOIN offers f ON f.id=o.offer_id LEFT JOIN shops s ON s.id=o.shop_id WHERE o.token=?').get(r[1]);
    if (!o) return send(res, 404, { error: 'رابط غير صحيح' });
    if (o.status === 'draft') o = markSent(o);
    if (m === 'POST') { if (limited(ip, 'oact', 30, 60000)) return send(res, 429, { error: 'كثير' }); const b = await readBody(req); if (!orderAct(o, b)) return send(res, 400, { error: 'إجراء غير معروف' }); }
    const o2 = db.prepare('SELECT * FROM orders WHERE id=?').get(o.id);
    return send(res, 200, { ...orderView(o2), title: o.title, shop: o.shop, name: o.name, note: o.note, items: JSON.parse(o.items || '[]'), now: now() });
  }
  if ((r = p.match(/^\/api\/claim\/(\d+)$/)) && m === 'GET') {
    const vidq = clip(new URL(req.url, 'http://x').searchParams.get('vid'), 40);
    const e = db.prepare("SELECT confirmed FROM events WHERE id=? AND type='claim' AND vid=?").get(Number(r[1]), vidq);
    return e ? send(res, 200, { confirmed: !!e.confirmed }) : send(res, 404, { error: 'غير موجود' });
  }
  if (p === '/api/ev' && m === 'POST') {
    if (limited(ip, 'ev', 90, 60000)) return send(res, 429, { error: 'كثير' });
    const b = await readBody(req), type = clip(b.type, 20), vid = clip(b.vid, 40) || 'anon';
    if (!['visit', 'offer_view', 'claim', 'map_open', 'state_pick'].includes(type)) return send(res, 400, { error: 'نوع' });
    const ctx = clip(b.ctx, 30);
    const offer = b.offer_id ? db.prepare('SELECT * FROM offers WHERE id=?').get(Number(b.offer_id)) : null;
    const shopId = offer ? offer.shop_id : (b.shop_id ? Number(b.shop_id) : null);
    const src = ['door', 'link', 'share'].includes(b.src) ? b.src : '';
    if (type === 'claim') {
      if (!offer || offer.ended || offer.ends_at <= now()) return send(res, 410, { error: 'انتهى العرض' });
      const prev = db.prepare("SELECT id, confirmed FROM events WHERE type='claim' AND offer_id=? AND vid=?").get(offer.id, vid);
      if (prev) return send(res, 200, { ok: true, dup: true, eid: prev.id, confirmed: !!prev.confirmed });
    }
    if (type === 'offer_view' && offer && db.prepare("SELECT 1 FROM events WHERE type='offer_view' AND offer_id=? AND vid=?").get(offer.id, vid)) return send(res, 200, { ok: true, dup: true });
    let isReturn = false;
    if (type === 'visit') {
      const last = db.prepare("SELECT MAX(ts) t FROM events WHERE type='visit' AND vid=?").get(vid).t;
      if (last && dayKey(last) === dayKey(now())) return send(res, 200, { ok: true, dup: true }); // زيارة واحدة لليوم
      isReturn = !!last;
    }
    const ins = db.prepare('INSERT INTO events(ts,type,shop_id,offer_id,vid,src,ctx) VALUES(?,?,?,?,?,?,?)').run(now(), type, shopId, offer ? offer.id : null, vid, src, ctx);
    if (type === 'state_pick') return send(res, 200, { ok: true });
    if (type === 'claim') { if (!(offer && offer.demo)) forward('claim', vid); return send(res, 200, { ok: true, eid: Number(ins.lastInsertRowid), confirmed: false }); }
    if (!(offer && offer.demo)) forward(type === 'offer_view' ? 'offer_view' : type === 'map_open' ? 'search' : type, vid);
    if (isReturn) forward('return', vid);
    return send(res, 200, { ok: true });
  }

  // ---- المحل (رابط شخصي) ----
  if ((r = p.match(/^\/api\/shop\/([\w-]{20,40})(\/.*)?$/))) {
    const s = db.prepare('SELECT * FROM shops WHERE token=?').get(r[1]);
    if (!s) return send(res, 404, { error: 'رابط غير صحيح' });
    const sub = r[2] || '';
    if (m !== 'GET') res.on('finish', () => logAct('محل: ' + s.name.slice(0, 30), 'shop', req, 'shop' + s.id + sub, res.statusCode));
    if (sub === '/bind' && m === 'POST') { // ربط حساب Google/Apple بالمحل مرة واحدة من رابطه؛ بعدها يدخل صاحبه بحسابه
      if (limited(ip, 'bind', 8, 600000)) return send(res, 429, { error: 'محاولات كثيرة' });
      const b = await readBody(req), v = await coreEmail(b.provider === 'apple' ? 'apple' : 'google', b.id_token); if (v.err) return send(res, v.err, { error: v.msg });
      if (s.owner_email && s.owner_email !== v.email) return send(res, 409, { error: 'المحل مرتبط بحساب آخر. اطلب من الإدارة فكّ الربط' });
      db.prepare('UPDATE shops SET owner_email=?, updated=? WHERE id=?').run(v.email, now(), s.id); return send(res, 200, { ok: true, email: v.email });
    }
    if (sub === '/skip' && m === 'POST') { const b = await readBody(req); if (b.what === 'logo') db.prepare('UPDATE shops SET skip_logo=1 WHERE id=?').run(s.id); return send(res, 200, shopView(db.prepare('SELECT * FROM shops WHERE id=?').get(s.id))); }
    if (sub === '' && m === 'GET') {
      if (!limited(ip, 'open' + s.id, 1, 600000)) { // فتحة واحدة كل 10 دقائق لكل IP
        db.prepare('INSERT INTO events(ts,type,shop_id,vid) VALUES(?,?,?,?)').run(now(), 'shop_open', s.id, ip.slice(0, 40));
        if (s.status === 'new' || s.status === 'contacted') db.prepare("UPDATE shops SET status='interested', updated=? WHERE id=?").run(now(), s.id);
      }
      return send(res, 200, shopView(db.prepare('SELECT * FROM shops WHERE id=?').get(s.id)));
    }
    if (limited(ip, 'shopw', 60, 60000)) return send(res, 429, { error: 'كثير' });
    if (sub === '/card' && m === 'GET') {
      return s.card ? streamFile(req, res, upFile(s.id, 'card.' + s.card), IMG_TYPE[s.card], 'private, max-age=60') : send(res, 404, { error: 'لا بطاقة' });
    }
    if ((r = sub.match(/^\/kit\/(\d)$/)) && m === 'GET') {
      const f = kitFile(s.id, parseKit(s.kit), Number(r[1])); return f ? streamFile(req, res, f, parseKit(s.kit)[Number(r[1])].ext === 'png' ? 'image/png' : 'image/jpeg', 'private, max-age=300') : send(res, 404, { error: 'لا بطاقة' });
    }
    if (sub === '/preorder' && m === 'POST') {
      const b = await readBody(req), ph = phoneNorm(b.phone);
      if (b.on && !ph) return send(res, 400, { error: 'أدخل رقم واتساب صحيحاً للطلبات' });
      db.prepare('UPDATE shops SET preorder=?, order_phone=?, updated=? WHERE id=?').run(b.on ? 1 : 0, ph || null, now(), s.id);
      if ('kw' in b) db.prepare('UPDATE shops SET preorder_kw=? WHERE id=?').run(JSON.stringify(cleanKw(b.kw)), s.id);
      return send(res, 200, shopView(db.prepare('SELECT * FROM shops WHERE id=?').get(s.id)));
    }
    if ((r = sub.match(/^\/orders\/(\d+)\/(ready|decline|done)$/)) && m === 'POST') {
      const o = db.prepare('SELECT * FROM orders WHERE id=? AND shop_id=?').get(Number(r[1]), s.id); if (!o) return send(res, 404, { error: 'غير موجود' });
      const b = await readBody(req); orderAct(o, { action: r[2], min: b.min });
      return send(res, 200, shopView(db.prepare('SELECT * FROM shops WHERE id=?').get(s.id)));
    }
    if (sub === '/pick' && m === 'POST') { // اعتماد عرض من الصفحة الجاهزة بضغطة واحدة
      const b = await readBody(req), k = Number(b.k), kit = parseKit(s.kit), e = kit[k];
      if (!e) return send(res, 400, { error: 'اختر عرضاً من الستة' });
      if (db.prepare('SELECT COUNT(*) c FROM offers WHERE shop_id=? AND ended=0 AND ends_at>?').get(s.id, now()).c >= 3) return send(res, 400, { error: 'لديك 3 عروض فعّالة؛ أنهِ عرضاً أولاً' });
      const t0 = now(), ins = db.prepare('INSERT INTO offers(shop_id,title,detail,ends_at,created) VALUES(?,?,?,?,?)').run(s.id, e.title, e.detail, t0 + e.hours * 3600e3, t0), oid = Number(ins.lastInsertRowid);
      notifyOffer(oid);
      try { fs.copyFileSync(kitFile(s.id, kit, k), upFile(s.id, `offer_${oid}.${e.ext}`)); db.prepare('UPDATE offers SET card=? WHERE id=?').run(e.ext, oid); } catch { /* بلا صورة */ }
      try { fs.copyFileSync(upFile(s.id, `kit_${k}_t.jpg`), upFile(s.id, `offer_${oid}_t.jpg`)); db.prepare('UPDATE offers SET thumb=1 WHERE id=?').run(oid); } catch { /* بلا مصغّرة */ }
      setWin(oid, e.title, e.detail);
      let pr = {}; try { pr = s.proposal ? JSON.parse(s.proposal) : {}; } catch { /* */ }
      pr = { ...pr, title: e.title, detail: e.detail, hours: e.hours, approved: t0, by: 'shop', pick: k };
      db.prepare("UPDATE shops SET proposal=?, claimed=1, status='active', updated=? WHERE id=?").run(JSON.stringify(pr), t0, s.id);
      db.prepare('INSERT INTO events(ts,type,shop_id,offer_id,vid) VALUES(?,?,?,?,?)').run(t0, 'kit_pick', s.id, oid, ip.slice(0, 40));
      return send(res, 200, shopView(db.prepare('SELECT * FROM shops WHERE id=?').get(s.id)));
    }
    if ((r = sub.match(/^\/upload$/)) && m === 'POST') {
      const kind = new URL(req.url, 'http://x').searchParams.get('kind');
      if (!['logo', 'video', 'facade'].includes(kind)) return send(res, 400, { error: 'نوع غير صالح' });
      if (limited(ip, 'up' + s.id, 12, 3600e3)) return send(res, 429, { error: 'محاولات كثيرة، حاول لاحقاً' });
      try { saveUpload(s.id, kind, await readRaw(req, kind === 'video' ? 25 * 1048576 : 3 * 1048576)); } catch (e) { return send(res, 400, { error: e.message }); }
      return send(res, 200, shopView(db.prepare('SELECT * FROM shops WHERE id=?').get(s.id)));
    }
    if ((r = sub.match(/^\/claims\/(\d+)\/confirm$/)) && m === 'POST') {
      const e = db.prepare("SELECT id, vid, confirmed FROM events WHERE id=? AND shop_id=? AND type='claim'").get(Number(r[1]), s.id);
      if (!e) return send(res, 404, { error: 'غير موجود' });
      if (!e.confirmed) { db.prepare('UPDATE events SET confirmed=1, confirmed_at=? WHERE id=?').run(now(), e.id); const od = db.prepare('SELECT o.demo FROM offers o JOIN events e ON e.offer_id=o.id WHERE e.id=?').get(e.id); if (!(od && od.demo)) forward('claim_ok', e.vid); }
      return send(res, 200, shopView(db.prepare('SELECT * FROM shops WHERE id=?').get(s.id)));
    }
    if (sub === '/claim' && m === 'POST') {
      db.prepare("UPDATE shops SET claimed=1, status='active', updated=? WHERE id=?").run(now(), s.id);
      return send(res, 200, shopView(db.prepare('SELECT * FROM shops WHERE id=?').get(s.id)));
    }
    if (sub === '/profile' && m === 'POST') {
      const b = await readBody(req); const [lat, lng] = b.lat != null ? geo(b.lat, b.lng) : [s.lat, s.lng];
      if (b.lat != null && lat == null) return send(res, 400, { error: 'الموقع خارج نطاق الحي' });
      const name = clip(b.name, 80) || s.name;
      if (b.style != null && Number.isInteger(Number(b.style)) && Number(b.style) >= 1 && Number(b.style) <= 20) db.prepare('UPDATE shops SET style=? WHERE id=?').run(Number(b.style), s.id);
      db.prepare('UPDATE shops SET name=?, cat=?, address=?, phone=?, lat=?, lng=?, updated=? WHERE id=?')
        .run(name, CATS.includes(b.cat) ? b.cat : s.cat, clip(b.address ?? s.address, 160), b.phone != null ? phoneNorm(b.phone) : s.phone, lat, lng, now(), s.id);
      return send(res, 200, shopView(db.prepare('SELECT * FROM shops WHERE id=?').get(s.id)));
    }
    if (sub === '/offer' && m === 'POST') {
      const b = await readBody(req), title = clip(b.title, 80);
      if (!title) return send(res, 400, { error: 'اكتب عنوان العرض' });
      const hours = Math.min(Math.max(Number(b.hours) || 12, 1), 24 * 14);
      if (db.prepare('SELECT COUNT(*) c FROM offers WHERE shop_id=? AND ended=0 AND ends_at>?').get(s.id, now()).c >= 3) return send(res, 400, { error: 'الحد 3 عروض فعّالة؛ أنهِ عرضاً أولاً' });
      const ins0 = db.prepare('INSERT INTO offers(shop_id,title,detail,ends_at,created) VALUES(?,?,?,?,?)').run(s.id, title, clip(b.detail, 300), now() + hours * 3600e3, now());
      attachCard(s.id, Number(ins0.lastInsertRowid), title); setWin(Number(ins0.lastInsertRowid), title, b.detail); notifyOffer(Number(ins0.lastInsertRowid));
      db.prepare("UPDATE shops SET claimed=1, status='active', updated=? WHERE id=?").run(now(), s.id);
      if (b.from_proposal && s.proposal) { try { const pr = JSON.parse(s.proposal); pr.approved = now(); pr.final = title; db.prepare('UPDATE shops SET proposal=? WHERE id=?').run(JSON.stringify(pr), s.id); } catch { /* */ } }
      return send(res, 200, shopView(db.prepare('SELECT * FROM shops WHERE id=?').get(s.id)));
    }
    if ((r = sub.match(/^\/offer\/(\d+)\/end$/)) && m === 'POST') {
      db.prepare('UPDATE offers SET ended=1 WHERE id=? AND shop_id=?').run(Number(r[1]), s.id);
      return send(res, 200, shopView(s));
    }
    return send(res, 404, { error: 'غير موجود' });
  }

  // ---- المسوّق (رابط سري) ----
  if ((r = p.match(/^\/api\/a\/([\w-]+)(\/.*)?$/))) {
    const who = principal(r[1]);
    if (!who) { if (limited(ip, 'badadmin', 10, 600000)) return send(res, 429, { error: 'كثير' }); return send(res, 404, { error: 'غير موجود' }); }
    const sub = r[2] || '', mod = modOf(sub);
    if (m !== 'GET') res.on('finish', () => logAct(who.name, who.role, req, 'admin' + sub, res.statusCode));
    if (mod && !(who.owner || (mod !== 'staff' && who.perms[mod]))) return send(res, 403, { error: 'ليست لديك صلاحية لهذه الشاشة' });
    const mp = who.owner || who.perms.marketing, sp = who.owner || who.perms.support, fp = who.owner || who.perms.finance;
    if (sub === '/state' && m === 'GET') {
      const st0 = adminStats(), zero = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? 0 : v)));
      return send(res, 200, { me: { owner: who.owner, bound: who.owner || !!who.email, name: who.name, role: who.role, roleLabel: who.owner ? 'المدير' : ROLE_LABEL[who.role] || who.role, perms: who.perms },
        shops: mp ? adminShops() : [], stats: (who.owner || who.perms.stats || mp) ? st0 : zero(st0), settings: (mp || who.perms.settings) ? adminSettings() : { me: '', wa_cta: '', msg: '', msg_first: '', msg_pack: '', msg_follow: '', msg_page: '', video: '' },
        tasks_extra: [...(sp ? supportTasks() : []), ...(fp ? financeTasks() : [])], base: BASE });
    }
    if (sub === '/support' && m === 'GET') return send(res, 200, supportData());
    if (sub === '/finance' && m === 'GET') return send(res, 200, financeData());
    if (sub === '/finance/payment' && m === 'POST') {
      const b = await readBody(req), shop = Number(b.shop_id), amount = Number(b.amount), months = Math.min(Math.max(Number(b.months) || 1, 1), 24);
      if (!db.prepare('SELECT 1 FROM shops WHERE id=?').get(shop) || !(amount > 0)) return send(res, 400, { error: 'المحل والمبلغ مطلوبان' });
      ensureSub(shop); const sb = db.prepare('SELECT * FROM subs WHERE shop_id=?').get(shop), base = Math.max(now(), sb.paid_until || 0);
      db.prepare('INSERT INTO payments(ts,shop_id,amount,method,months,note,by) VALUES(?,?,?,?,?,?,?)').run(now(), shop, amount, clip(b.method, 30), months, clip(b.note, 200), who.name);
      db.prepare("UPDATE subs SET paid_until=?, plan=CASE WHEN plan='trial' THEN 'basic' ELSE plan END WHERE shop_id=?").run(base + months * 30 * 86400e3, shop);
      return send(res, 200, financeData());
    }
    if (sub === '/finance/plan' && m === 'POST') {
      const b = await readBody(req), shop = Number(b.shop_id); if (!db.prepare('SELECT 1 FROM shops WHERE id=?').get(shop)) return send(res, 404, { error: 'غير موجود' });
      ensureSub(shop); db.prepare('UPDATE subs SET plan=?, price=?, note=? WHERE shop_id=?').run(['trial', 'basic', 'featured'].includes(b.plan) ? b.plan : 'basic', Math.max(0, Number(b.price) || 0), clip(b.note, 200), shop);
      if (b.trial_days != null) db.prepare('UPDATE subs SET trial_until=? WHERE shop_id=?').run(now() + Math.max(0, Number(b.trial_days)) * 86400e3, shop);
      return send(res, 200, financeData());
    }
    if (sub === '/activity' && m === 'GET') return send(res, 200, { rows: db.prepare('SELECT ts, actor, role, method, path, status FROM activity ORDER BY id DESC LIMIT 150').all() });
    if (sub === '/role-requests' && m === 'GET') { const rows = db.prepare("SELECT r.id, r.email, r.kind, r.shop_id, r.note, r.created, r.name, r.cat, r.phone, r.lat, r.lng, s.name shop FROM role_requests r LEFT JOIN shops s ON s.id=r.shop_id WHERE r.status='pending' ORDER BY r.id").all();
      const near = db.prepare("SELECT id,name,phone,lat,lng,owner_email FROM shops WHERE status!='review' AND out_zone=0 AND lat IS NOT NULL").all();
      for (const q of rows) if (q.kind === 'shop' && q.lat != null) q.matches = near.map((x) => ({ id: x.id, name: x.name, d: distM(q.lat, q.lng, x.lat, x.lng), bound: !!x.owner_email, same_phone: !!q.phone && x.phone === q.phone })).filter((x) => x.d <= 150 || x.same_phone).sort((a, b) => a.d - b.d).slice(0, 4);
      return send(res, 200, { requests: rows }); }
    if ((r = sub.match(/^\/role-requests\/(\d+)\/(approve|reject)$/)) && m === 'POST') {
      const q = db.prepare("SELECT * FROM role_requests WHERE id=? AND status='pending'").get(Number(r[1])); if (!q) return send(res, 404, { error: 'الطلب غير موجود' });
      if (r[2] === 'approve') {
        if (q.kind === 'shop' && !q.shop_id) { const b2 = await readBody(req).catch(() => ({})), pick = Number(b2.shop_id) || 0; if (pick) q.shop_id = pick; else { const nid = insertShop({ name: q.name, cat: q.cat, phone: q.phone, lat: q.lat, lng: q.lng, source: 'self', note: 'سجّله صاحبه من التطبيق' }); if (!nid) return send(res, 400, { error: 'تعذّر إنشاء المحل' }); q.shop_id = nid; } db.prepare('UPDATE role_requests SET shop_id=? WHERE id=?').run(q.shop_id, q.id); }
        if (q.kind === 'shop') { const sh = db.prepare('SELECT owner_email FROM shops WHERE id=?').get(q.shop_id); if (sh && sh.owner_email && sh.owner_email !== q.email) return send(res, 409, { error: 'المحل مرتبط بحساب آخر' }); db.prepare('UPDATE shops SET owner_email=?, updated=? WHERE id=?').run(q.email, now(), q.shop_id); }
        else { const ex = db.prepare('SELECT id FROM staff WHERE email=?').get(q.email); if (!ex) db.prepare('INSERT INTO staff(name,role,token,perms,created,email) VALUES(?,?,?,?,?,?)').run(q.email.split('@')[0].slice(0, 30), 'marketing', tok(), JSON.stringify(Object.fromEntries(MODULES.map((k) => [k, ROLE_PRESETS.marketing.includes(k)]))), now(), q.email); }
      }
      db.prepare('UPDATE role_requests SET status=?, decided=? WHERE id=?').run(r[2] === 'approve' ? 'approved' : 'rejected', now(), q.id);
      return send(res, 200, { ok: true });
    }
    if ((r = sub.match(/^\/shops\/(\d+)\/unbind$/)) && m === 'POST') { db.prepare('UPDATE shops SET owner_email=NULL, updated=? WHERE id=?').run(now(), Number(r[1])); return send(res, 200, { ok: true }); }
    if (sub === '/accounts' && m === 'GET') { // تصفّح الحسابات المسجِّلة للدخول لاختيار من يُعيَّن بدور
      const rows = db.prepare('SELECT email, provider, created, last FROM accounts ORDER BY last DESC LIMIT 300').all();
      return send(res, 200, { accounts: rows.map((a) => { const roles = rolesOf(a.email).filter((x) => x.kind !== 'customer'); return { email: a.email, provider: a.provider, created: a.created, last: a.last, roles: roles.map((x) => x.label), staff: roles.some((x) => x.kind === 'staff' || x.kind === 'admin') }; }) });
    }
    if (sub === '/staff' && m === 'GET') return send(res, 200, { staff: db.prepare('SELECT * FROM staff ORDER BY id').all().map((x) => ({ id: x.id, name: x.name, role: x.role, email: x.email || '', roleLabel: ROLE_LABEL[x.role] || x.role, perms: JSON.parse(x.perms), active: !!x.active, link: `${BASE}/a/${x.token}` })), modules: MODULES, presets: ROLE_PRESETS });
    if (sub === '/staff' && m === 'POST') {
      const b = await readBody(req), role = ROLE_PRESETS[b.role] ? b.role : null, name = clip(b.name, 40); if (!role || !name) return send(res, 400, { error: 'الاسم والدور مطلوبان' });
      const perms = Object.fromEntries(MODULES.map((k) => [k, (Array.isArray(b.perms) ? b.perms : ROLE_PRESETS[role]).includes(k)]));
      const em = /^[^@\s]+@[^@\s]+$/.test(b.email || '') ? String(b.email).toLowerCase() : null, tk = tok();
      if (em && db.prepare('SELECT 1 FROM staff WHERE email=?').get(em)) return send(res, 409, { error: 'هذا الحساب له دور في الفريق بالفعل' });
      db.prepare('INSERT INTO staff(name,role,token,perms,created,email) VALUES(?,?,?,?,?,?)').run(name, role, tk, JSON.stringify(perms), now(), em); return send(res, 200, { ok: true, link: `${BASE}/a/${tk}`, role_label: ROLE_LABEL[role], app: BASE });
    }
    if ((r = sub.match(/^\/staff\/(\d+)$/)) && m === 'PUT') {
      const id = Number(r[1]), b = await readBody(req), x = db.prepare('SELECT * FROM staff WHERE id=?').get(id); if (!x) return send(res, 404, { error: 'غير موجود' });
      const perms = Array.isArray(b.perms) ? Object.fromEntries(MODULES.map((k) => [k, b.perms.includes(k)])) : JSON.parse(x.perms);
      db.prepare('UPDATE staff SET name=?, perms=?, active=?, email=? WHERE id=?').run(clip(b.name, 40) || x.name, JSON.stringify(perms), 'active' in b ? (b.active ? 1 : 0) : x.active, 'email' in b ? (/^[^@\s]+@[^@\s]+$/.test(b.email || '') ? String(b.email).toLowerCase() : null) : x.email, id); return send(res, 200, { ok: true });
    }
    if ((r = sub.match(/^\/staff\/(\d+)\/rotate$/)) && m === 'POST') { const t2 = tok(); db.prepare('UPDATE staff SET token=? WHERE id=?').run(t2, Number(r[1])); return send(res, 200, { link: `${BASE}/a/${t2}` }); }
    if ((r = sub.match(/^\/staff\/(\d+)$/)) && m === 'DELETE') { db.prepare('DELETE FROM staff WHERE id=?').run(Number(r[1])); return send(res, 200, { ok: true }); }
    if (sub === '/settings' && m === 'POST') {
      const b = await readBody(req);
      if ('me' in b) setSet('me', clip(b.me, 40));
      if ('wa_cta' in b) setSet('wa_cta', phoneNorm(b.wa_cta));
      if ('msg' in b) setSet('msg', clip(b.msg, 800) || DEFAULT_MSG);
      if ('msg_first' in b) setSet('msg_first', clip(b.msg_first, 800) || MSG_FIRST);
      if ('msg_pack' in b) setSet('msg_pack', clip(b.msg_pack, 800) || MSG_PACK);
      if ('msg_page' in b) setSet('msg_page', clip(b.msg_page, 800) || MSG_PAGE);
      if ('msg_follow' in b) setSet('msg_follow', clip(b.msg_follow, 800) || MSG_FOLLOW);
      for (const k of ['store_android', 'store_ios']) if (k in b) setSet(k, /^https:\/\/[^\s]{4,300}$/.test(String(b[k] || '').trim()) ? String(b[k]).trim() : '');
      return send(res, 200, adminSettings());
    }
    if (sub === '/shops' && m === 'POST') {
      const b = await readBody(req), id = insertShop(b);
      return id ? send(res, 200, { id }) : send(res, 400, { error: 'الاسم مطلوب' });
    }
    if (sub === '/bulk' && m === 'POST') {
      const b = await readBody(req); let added = 0, skipped = 0;
      const lines = String(b.text || '').split(/\r?\n/).slice(0, 300);
      const catMap = { 'مطعم': 'rest', 'مطاعم': 'rest', 'مقهى': 'cafe', 'مقاهي': 'cafe', 'حلاق': 'barber', 'حلاقة': 'barber', 'ملابس': 'clothes', 'ملبوسات': 'clothes', 'سوبرماركت': 'market', 'بقالة': 'market', 'خضار': 'veg', 'خضروات': 'veg', 'مغسلة': 'service', 'صيانة': 'service' };
      for (const line of lines) {
        const parts = line.split(/[|،,;\t]/).map((x) => x.trim()); if (!parts[0]) continue;
        if (db.prepare('SELECT 1 FROM shops WHERE name=?').get(clip(parts[0], 80))) { skipped++; continue; }
        const c = catMap[parts[1]] || (CATS.includes(parts[1]) ? parts[1] : 'other');
        if (insertShop({ name: parts[0], cat: c, phone: parts[2] || '', source: 'bulk' })) added++;
      }
      return send(res, 200, { added, skipped });
    }
    if ((r = sub.match(/^\/photo\/(\d+)\/(\d)$/)) && m === 'GET') {
      const f = path.join(DATA, 'media', `shop${Number(r[1])}_${Number(r[2])}.jpg`);
      try { return send(res, 200, fs.readFileSync(f), 'image/jpeg', { 'Cache-Control': 'private, max-age=600' }); } catch { return send(res, 404, { error: 'لا صورة' }); }
    }
    if ((r = sub.match(/^\/shops\/(\d+)\/proposal$/)) && m === 'POST') {
      const b = await readBody(req), id = Number(r[1]);
      const pr = { title: clip(b.title, 80), detail: clip(b.detail, 300), hours: Math.min(Math.max(Number(b.hours) || 24, 1), 336) };
      if (!pr.title) return send(res, 400, { error: 'عنوان العرض مطلوب' });
      db.prepare('UPDATE shops SET proposal=?, batch=? WHERE id=?').run(JSON.stringify(pr), b.batch ? Number(b.batch) : 1, id);
      return send(res, 200, { ok: true });
    }
    if ((r = sub.match(/^\/shops\/(\d+)\/upload$/)) && m === 'POST') {
      const id = Number(r[1]), s0 = db.prepare('SELECT id FROM shops WHERE id=?').get(id); if (!s0) return send(res, 404, { error: 'غير موجود' });
      const kind = new URL(req.url, 'http://x').searchParams.get('kind');
      try { saveUpload(id, kind, await readRaw(req, kind === 'video' ? 25 * 1048576 : 3 * 1048576), new URL(req.url, 'http://x').searchParams.get('title') || ''); } catch (e) { return send(res, 400, { error: e.message }); }
      return send(res, 200, { ok: true });
    }
    if ((r = sub.match(/^\/shops\/(\d+)\/kit$/)) && m === 'POST') { // يرفع المتصفح بطاقة واحدة من الست مع بياناتها
      const id = Number(r[1]); if (!db.prepare('SELECT 1 FROM shops WHERE id=?').get(id)) return send(res, 404, { error: 'غير موجود' });
      const q = new URL(req.url, 'http://x').searchParams;
      try { saveKit(id, Number(q.get('slot')), await readRaw(req, 3 * 1048576), { title: q.get('title'), detail: q.get('detail'), hours: q.get('hours'), why: q.get('why'), layout: q.get('layout') }); } catch (e) { return send(res, 400, { error: e.message }); }
      return send(res, 200, { ok: true });
    }
    if ((r = sub.match(/^\/shops\/(\d+)\/kitthumb$/)) && m === 'POST') {
      const id = Number(r[1]), slot = Number(new URL(req.url, 'http://x').searchParams.get('slot')); const buf = await readRaw(req, 400 * 1024);
      if (magic(buf) !== 'jpg' || !(slot >= 0 && slot <= 5)) return send(res, 400, { error: 'مصغّرة JPG' });
      fs.mkdirSync(upDir(id), { recursive: true }); fs.writeFileSync(upFile(id, `kit_${slot}_t.jpg`), buf); return send(res, 200, { ok: true });
    }
    if ((r = sub.match(/^\/kit\/(\d+)\/(\d)$/)) && m === 'GET') {
      const s0 = db.prepare('SELECT id, kit FROM shops WHERE id=?').get(Number(r[1])); const kit = s0 ? parseKit(s0.kit) : [], f = s0 ? kitFile(s0.id, kit, Number(r[2])) : null;
      return f ? streamFile(req, res, f, kit[Number(r[2])].ext === 'png' ? 'image/png' : 'image/jpeg', 'private, no-cache') : send(res, 404, { error: 'لا بطاقة' });
    }
    if ((r = sub.match(/^\/facade\/(\d+)$/)) && m === 'GET') {
      const s0 = db.prepare('SELECT id, facade FROM shops WHERE id=?').get(Number(r[1]));
      return s0 && s0.facade ? streamFile(req, res, upFile(s0.id, 'facade.' + s0.facade), IMG_TYPE[s0.facade], 'private, no-cache') : send(res, 404, { error: 'لا صورة' });
    }
    if ((r = sub.match(/^\/card\/(\d+)$/)) && m === 'GET') {
      const s0 = db.prepare('SELECT id, card FROM shops WHERE id=?').get(Number(r[1]));
      return s0 && s0.card ? streamFile(req, res, upFile(s0.id, 'card.' + s0.card), IMG_TYPE[s0.card], 'private, no-cache') : send(res, 404, { error: 'لا بطاقة' });
    }
    if ((r = sub.match(/^\/logo\/(\d+)$/)) && m === 'GET') { // للتنزيل ككرتون مرجعي في المصنع
      const s0 = db.prepare('SELECT id, logo FROM shops WHERE id=?').get(Number(r[1]));
      return s0 && s0.logo ? streamFile(req, res, upFile(s0.id, 'logo.' + s0.logo), IMG_TYPE[s0.logo], 'private, no-cache') : send(res, 404, { error: 'لا شعار' });
    }
    if ((r = sub.match(/^\/shops\/(\d+)\/touch$/)) && m === 'POST') {
      const id = Number(r[1]), b = await readBody(req), s0 = db.prepare('SELECT * FROM shops WHERE id=?').get(id); if (!s0) return send(res, 404, { error: 'غير موجود' });
      const kind = ['first', 'pack', 'follow', 'replied', 'visit', 'approved', 'undo', 'page'].includes(b.kind) ? b.kind : null; if (!kind) return send(res, 400, { error: 'نوع' });
      let tt = []; try { tt = s0.touches ? JSON.parse(s0.touches) : []; } catch { /* */ }
      tt.push({ t: now(), k: kind, n: clip(b.note, 120) }); tt = tt.slice(-40);
      let status = s0.status;
      if (kind !== 'replied' && status === 'new') status = 'contacted';
      if (kind === 'replied' && (status === 'new' || status === 'contacted')) status = 'interested';
      db.prepare('UPDATE shops SET touches=?, status=?, updated=? WHERE id=?').run(JSON.stringify(tt), status, now(), id);
      return send(res, 200, { ok: true, status });
    }
    if ((r = sub.match(/^\/shops\/(\d+)\/approve$/)) && m === 'POST') { // اعتماد ميداني: المسوّق ينشر عرض المحل بعد موافقته صراحةً
      const id = Number(r[1]), b = await readBody(req), s0 = db.prepare('SELECT * FROM shops WHERE id=?').get(id); if (!s0) return send(res, 404, { error: 'غير موجود' });
      if (b.confirm !== true) return send(res, 400, { error: 'أكّد أن صاحب المحل وافق على نص العرض' });
      const title = clip(b.title, 80); if (!title) return send(res, 400, { error: 'اكتب نص العرض' });
      if (db.prepare('SELECT COUNT(*) c FROM offers WHERE shop_id=? AND ended=0 AND ends_at>?').get(id, now()).c >= 3) return send(res, 400, { error: 'للمحل 3 عروض فعّالة؛ أنهِ عرضاً أولاً' });
      const hours = Math.min(Math.max(Number(b.hours) || 24, 1), 24 * 30), t0 = now();
      const ins1 = db.prepare('INSERT INTO offers(shop_id,title,detail,ends_at,created) VALUES(?,?,?,?,?)').run(id, title, clip(b.detail, 300), t0 + hours * 3600e3, t0);
      attachCard(id, Number(ins1.lastInsertRowid), title); setWin(Number(ins1.lastInsertRowid), title, b.detail); notifyOffer(Number(ins1.lastInsertRowid));
      let pr = {}; try { pr = s0.proposal ? JSON.parse(s0.proposal) : {}; } catch { /* */ }
      pr = { ...pr, title, detail: clip(b.detail, 300), hours, approved: t0, by: 'marketer', note: clip(b.note, 160) };
      let tt = []; try { tt = s0.touches ? JSON.parse(s0.touches) : []; } catch { /* */ }
      tt.push({ t: t0, k: 'approved', n: clip(b.note, 120) });
      db.prepare("UPDATE shops SET proposal=?, touches=?, claimed=1, status='active', updated=? WHERE id=?").run(JSON.stringify(pr), JSON.stringify(tt.slice(-40)), t0, id);
      return send(res, 200, { ok: true });
    }
    if ((r = sub.match(/^\/shops\/(\d+)\/end-offers$/)) && m === 'POST') { // تراجع: إنهاء عروض المحل الفعّالة وإلغاء علامة الاعتماد
      const id = Number(r[1]), s0 = db.prepare('SELECT * FROM shops WHERE id=?').get(id); if (!s0) return send(res, 404, { error: 'غير موجود' });
      db.prepare('UPDATE offers SET ended=1 WHERE shop_id=? AND ended=0').run(id);
      let pr = {}; try { pr = s0.proposal ? JSON.parse(s0.proposal) : {}; } catch { /* */ }
      delete pr.approved; delete pr.by; delete pr.final;
      let tt = []; try { tt = s0.touches ? JSON.parse(s0.touches) : []; } catch { /* */ }
      tt.push({ t: now(), k: 'undo', n: '' });
      db.prepare("UPDATE shops SET proposal=?, touches=?, status='interested', updated=? WHERE id=?").run(JSON.stringify(pr), JSON.stringify(tt.slice(-40)), now(), id);
      return send(res, 200, { ok: true });
    }
    if ((r = sub.match(/^\/shops\/(\d+)\/preorder$/)) && m === 'POST') {
      const id = Number(r[1]), b = await readBody(req), ph = phoneNorm(b.phone); if (!db.prepare('SELECT 1 FROM shops WHERE id=?').get(id)) return send(res, 404, { error: 'غير موجود' });
      if (b.on && !ph) return send(res, 400, { error: 'أدخل رقم واتساب صحيحاً للطلبات' });
      db.prepare('UPDATE shops SET preorder=?, order_phone=?, updated=? WHERE id=?').run(b.on ? 1 : 0, ph || null, now(), id); return send(res, 200, { ok: true });
    }
    if ((r = sub.match(/^\/shops\/(\d+)\/opts$/)) && m === 'POST') { // ستة عروض مكتوبة خصيصاً لهذا المحل
      const id = Number(r[1]), b = await readBody(req); if (!db.prepare('SELECT 1 FROM shops WHERE id=?').get(id)) return send(res, 404, { error: 'غير موجود' });
      const list = (Array.isArray(b.opts) ? b.opts : []).map((o) => ({ title: clip(o.title, 80), detail: clip(o.detail, 300), hours: Math.min(Math.max(Number(o.hours) || 72, 1), 720), why: clip(o.why, 200) })).filter((o) => o.title);
      if (list.length < 6) return send(res, 400, { error: 'ستة عروض مطلوبة' });
      db.prepare('UPDATE shops SET opts=?, updated=? WHERE id=?').run(JSON.stringify(list.slice(0, 6)), now(), id); return send(res, 200, { ok: true });
    }
    if ((r = sub.match(/^\/shops\/(\d+)\/brand$/)) && m === 'POST') { // هوية المحل البصرية: ألوان + قالب + مزاج + العنصر المميز
      const id = Number(r[1]), b = await readBody(req); if (!db.prepare('SELECT 1 FROM shops WHERE id=?').get(id)) return send(res, 404, { error: 'غير موجود' });
      const br = cleanBrand(b); if (br.palette.length < 2) return send(res, 400, { error: 'اختر لونين على الأقل' });
      db.prepare('UPDATE shops SET brand=?, color=?, updated=? WHERE id=?').run(JSON.stringify(br), br.palette[0], now(), id);
      return send(res, 200, { ok: true, brand: br });
    }
    if ((r = sub.match(/^\/shops\/(\d+)\/rotate$/)) && m === 'POST') {
      const id = Number(r[1]), t2 = tok(); db.prepare('UPDATE shops SET token=?, updated=? WHERE id=?').run(t2, now(), id);
      return send(res, 200, { link: `${BASE}/s/${t2}` });
    }
    if (sub === '/demo/publish-all' && m === 'POST') { // وضع التجربة: عرض لكل محل مجهّز، بعلامة تجريبي، 14 يوماً، دون المساس بمراحل المسوّق
      const t0 = now(), ends = t0 + 14 * 86400e3; let n = 0;
      for (const s0 of db.prepare('SELECT * FROM shops ORDER BY id').all()) {
        const kit = parseKit(s0.kit), e = kit[0]; if (!e) continue;
        if (db.prepare('SELECT 1 FROM offers WHERE shop_id=? AND ended=0 AND ends_at>?').get(s0.id, t0)) continue;
        const ins = db.prepare('INSERT INTO offers(shop_id,title,detail,ends_at,created,demo) VALUES(?,?,?,?,?,1)').run(s0.id, e.title, e.detail, ends, t0 - n * 45000), oid = Number(ins.lastInsertRowid);
        try { fs.copyFileSync(kitFile(s0.id, kit, 0), upFile(s0.id, `offer_${oid}.${e.ext}`)); db.prepare('UPDATE offers SET card=? WHERE id=?').run(e.ext, oid); } catch { /* بلا صورة */ }
        try { fs.copyFileSync(upFile(s0.id, 'kit_0_t.jpg'), upFile(s0.id, `offer_${oid}_t.jpg`)); db.prepare('UPDATE offers SET thumb=1 WHERE id=?').run(oid); } catch { /* بلا مصغّرة */ }
        setWin(oid, e.title, e.detail);
        n++;
      }
      return send(res, 200, { published: n });
    }
    if (sub === '/demo/end-all' && m === 'POST') { const r0 = db.prepare('UPDATE offers SET ended=1 WHERE demo=1 AND ended=0').run(); return send(res, 200, { ended: Number(r0.changes) }); }
    if (sub === '/import-osm' && m === 'POST') return send(res, 200, await osmImport());
    if ((r = sub.match(/^\/shops\/(\d+)$/))) {
      const id = Number(r[1]), s = db.prepare('SELECT * FROM shops WHERE id=?').get(id);
      if (!s) return send(res, 404, { error: 'غير موجود' });
      if (m === 'DELETE') { db.prepare('DELETE FROM offers WHERE shop_id=?').run(id); db.prepare('DELETE FROM events WHERE shop_id=?').run(id); db.prepare('DELETE FROM orders WHERE shop_id=?').run(id); db.prepare('DELETE FROM shops WHERE id=?').run(id); fs.rmSync(upDir(id), { recursive: true, force: true }); return send(res, 200, { ok: true }); }
      if (m === 'PUT') {
        const b = await readBody(req); const [lat, lng] = 'lat' in b ? geo(b.lat, b.lng) : [s.lat, s.lng];
        db.prepare('UPDATE shops SET color=?, name=?, cat=?, phone=?, address=?, status=?, note=?, lat=?, lng=?, updated=? WHERE id=?').run(
          'color' in b ? (/^#[0-9a-f]{6}$/i.test(b.color || '') ? b.color : null) : (s.color || null),
          clip(b.name, 80) || s.name, CATS.includes(b.cat) ? b.cat : s.cat, 'phone' in b ? phoneNorm(b.phone) : s.phone, 'address' in b ? clip(b.address, 160) : s.address,
          STATUSES.includes(b.status) ? b.status : s.status, 'note' in b ? clip(b.note, 300) : s.note, lat, lng, now(), id);
        if ('kw' in b) db.prepare('UPDATE shops SET preorder_kw=? WHERE id=?').run(JSON.stringify(cleanKw(b.kw)), id);
        if ('style' in b && Number.isInteger(Number(b.style)) && Number(b.style) >= 1 && Number(b.style) <= 20) db.prepare('UPDATE shops SET style=? WHERE id=?').run(Number(b.style), id);
        return send(res, 200, { ok: true });
      }
    }
    if ((r = sub.match(/^\/shops\/(\d+)\/contacted$/)) && m === 'POST') {
      db.prepare("UPDATE shops SET status=CASE WHEN status='new' THEN 'contacted' ELSE status END, updated=? WHERE id=?").run(now(), Number(r[1]));
      return send(res, 200, { ok: true });
    }
    return send(res, 404, { error: 'غير موجود' });
  }
  return send(res, 404, { error: 'غير موجود' });
}

http.createServer(async (req, res) => {
  const ip = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return send(res, 400, 'x', 'text/plain'); }
  try {
    const org = req.headers.origin;
    if (org && /^(https?:\/\/localhost|capacitor:\/\/localhost|ionic:\/\/localhost)(:\d+)?$/.test(org)) {
      res.setHeader('Access-Control-Allow-Origin', org); res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'content-type');
      if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    }
    if (req.method === 'GET' && /^ardlaban\.wardyat\.net/i.test(String(req.headers.host || '')) && !BASE.includes('ardlaban.wardyat.net') && !p.startsWith('/api/') && !p.startsWith('/m/') && p !== '/healthz') { res.writeHead(301, { Location: BASE + req.url }); return res.end(); } // الدومين القديم يُحوَّل إلى offers
    if (p === '/.well-known/assetlinks.json') {
      const fp = (db.prepare("SELECT v FROM settings WHERE k='android_sha256'").get() || {}).v;
      return send(res, 200, fp ? [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: 'net.wardyat.offers', sha256_cert_fingerprints: fp.split(',') } }] : [], 'application/json', { 'Cache-Control': 'public, max-age=300' });
    }
    if (p === '/.well-known/apple-app-site-association' || p === '/apple-app-site-association') {
      return send(res, 200, { applinks: { apps: [], details: [{ appIDs: ['823299AJGN.net.wardyat.offers'], components: [{ '/': '/s/*' }, { '/': '/a/*' }, { '/': '/o/*' }, { '/': '/' }] }] } }, 'application/json', { 'Cache-Control': 'public, max-age=300' });
    }
    if (p.startsWith('/api/')) return await api(req, res, p, ip);
    if (p === '/healthz') return send(res, 200, 'ok', 'text/plain');
    if (/^\/s\/[\w-]{20,40}\/?$/.test(p)) {
      const tk = p.split('/')[2], s0 = db.prepare('SELECT name, kit FROM shops WHERE token=?').get(tk);
      let html = fs.readFileSync(path.join(SITE, 'shop.html'), 'utf8');
      const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      const og = s0 ? `<meta property="og:type" content="website"><meta property="og:title" content="${esc(s0.name)} — صفحتكم جاهزة في عروض"><meta property="og:description" content="جهّزنا لمحلكم ستة عروض مصممة باسمكم: اختاروا واحداً وبضغطة واحدة ينزل لأهل الحي."><meta property="og:url" content="${BASE}/s/${tk}">${parseKit(s0.kit).filter(Boolean).length ? `<meta property="og:image" content="${BASE}/s/${tk}/og.jpg"><meta name="twitter:card" content="summary_large_image">` : ''}` : '';
      html = html.replace('<!--OG-->', og);
      return send(res, 200, html, 'text/html; charset=utf-8', { ...NOINDEX, 'Cache-Control': 'no-cache' });
    }
    if (/^\/o\/[\w-]{16,40}\/?$/.test(p)) return sendFile(res, path.join(SITE, 'order.html'), NOINDEX);
    if (/^\/a\/[\w-]+\/?$/.test(p)) {
      const t = p.split('/')[2];
      return principal(t) ? sendFile(res, path.join(SITE, 'admin.html'), NOINDEX) : send(res, 404, 'غير موجود', 'text/plain; charset=utf-8');
    }
    let mm;
    if ((mm = p.match(/^\/pwa\/(shop|admin)\/([\w-]+)\.webmanifest$/))) { // manifest خاص بكل صفحة ليُثبَّت كل دور كتطبيق مستقل
      const icons = [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }];
      let name, start;
      if (mm[1] === 'admin') { if (!tEq(mm[2], ADMIN)) return send(res, 404, 'x', 'text/plain'); name = 'لوحة المسوّق — عروض'; start = `/a/${mm[2]}`; }
      else { const s0 = db.prepare('SELECT name FROM shops WHERE token=?').get(mm[2]); if (!s0) return send(res, 404, 'x', 'text/plain'); name = `${s0.name} — عروض`; start = `/s/${mm[2]}`; }
      return send(res, 200, JSON.stringify({ name, short_name: mm[1] === 'admin' ? 'مسوّق لبن' : 'محلي', start_url: start, scope: '/', display: 'standalone', background_color: '#fbf7f0', theme_color: '#f26a21', lang: 'ar', dir: 'rtl', icons }), 'application/manifest+json', NOINDEX);
    }
    if ((mm = p.match(/^\/m\/ocard\/(\d+)$/))) { // صورة العرض (جيمناي) الخاصة بعرض بعينه
      const o0 = db.prepare('SELECT id, shop_id, card FROM offers WHERE id=?').get(Number(mm[1]));
      return o0 && o0.card ? streamFile(req, res, upFile(o0.shop_id, `offer_${o0.id}.${o0.card}`), IMG_TYPE[o0.card] || 'image/png') : send(res, 404, 'لا صورة', 'text/plain');
    }
    if ((mm = p.match(/^\/m\/ocardw\/(\d+)$/))) { // نسخة المستطيل 4:1 لوضع القائمة
      const o0 = db.prepare('SELECT id, shop_id, cardw FROM offers WHERE id=?').get(Number(mm[1]));
      return o0 && o0.cardw ? streamFile(req, res, upFile(o0.shop_id, `offer_${o0.id}_w.${o0.cardw}`), IMG_TYPE[o0.cardw] || 'image/png', 'public, max-age=3600') : send(res, 404, 'لا صورة', 'text/plain');
    }
    if ((mm = p.match(/^\/m\/othumb\/(\d+)$/))) {
      const o0 = db.prepare('SELECT id, shop_id, thumb FROM offers WHERE id=?').get(Number(mm[1]));
      return o0 && o0.thumb ? streamFile(req, res, upFile(o0.shop_id, `offer_${o0.id}_t.jpg`), 'image/jpeg', 'public, max-age=86400') : send(res, 404, 'لا مصغّرة', 'text/plain');
    }
    if ((mm = p.match(/^\/m\/facade\/(\d+)$/))) {
      const s0 = db.prepare('SELECT id, facade FROM shops WHERE id=?').get(Number(mm[1]));
      return s0 && s0.facade ? streamFile(req, res, upFile(s0.id, 'facade.' + s0.facade), IMG_TYPE[s0.facade]) : send(res, 404, 'لا صورة', 'text/plain');
    }
    if ((mm = p.match(/^\/s\/([\w-]{20,40})\/og\.jpg$/))) { // صورة معاينة واتساب: أول بطاقة من الصفحة الجاهزة
      const s0 = db.prepare('SELECT id, kit FROM shops WHERE token=?').get(mm[1]); const kit = s0 ? parseKit(s0.kit) : [], f = s0 ? kitFile(s0.id, kit, 0) : null;
      return f ? streamFile(req, res, f, kit[0].ext === 'png' ? 'image/png' : 'image/jpeg', 'public, max-age=600') : send(res, 404, 'x', 'text/plain');
    }
    if ((mm = p.match(/^\/m\/(logo|video)\/(\d+)$/))) {
      const s0 = db.prepare('SELECT id, logo, video FROM shops WHERE id=?').get(Number(mm[2]));
      if (mm[1] === 'logo') return s0 && s0.logo ? streamFile(req, res, upFile(s0.id, 'logo.' + s0.logo), IMG_TYPE[s0.logo]) : send(res, 404, 'لا شعار', 'text/plain');
      return s0 && s0.video ? streamFile(req, res, upFile(s0.id, 'video.mp4'), 'video/mp4') : send(res, 404, 'لا فيديو', 'text/plain');
    }
    if (p === '/robots.txt') return send(res, 200, 'User-agent: *\nDisallow: /s/\nDisallow: /a/\nDisallow: /api/\n', 'text/plain');
    const rel = p === '/' ? 'index.html' : p.replace(/^\/+/, '');
    const f = path.join(SITE, rel);
    if (!f.startsWith(SITE + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return send(res, 404, 'غير موجود', 'text/plain; charset=utf-8');
    if (['shop.html', 'admin.html', 'order.html'].includes(rel)) return send(res, 404, 'غير موجود', 'text/plain; charset=utf-8');
    const dlx = /\.(mp4|apk)$/.test(rel) && /[?&](dl|download)=1(&|$)/.test(req.url) ? { 'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(rel.startsWith('media/promo/') ? 'عروض-حي-لبن.mp4' : path.basename(rel)) } : {};
    return sendFile(res, f, rel === 'index.html' && demoLive() ? NOINDEX : dlx, req);
  } catch (e) {
    if (!res.headersSent) send(res, 400, { error: e.message === 'JSON' ? 'بيانات غير صالحة' : 'خطأ' });
    if (!/JSON|كبير/.test(e.message)) console.error(new Date().toISOString(), p, e);
  }
}).listen(Number(process.env.PORT) || 3000, () => console.log('ardlaban up'));

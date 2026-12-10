// خريطة القرارات (أمر المالك 2026-12-10): دليل كل دور إلى القرار الصائب في الحالات الصعبة، والغاية طلبات مكتملة خضراء.
// كل احتمال هنا مأخوذ من الكود لا من التخمين، ومعه موضعه (src) ليُراجَع. أي تغيير في منطق الطلب يُحدَّث هنا معه:
// اختبار decisionmap.test.js يتحقق أن الأرقام تطابق الإعدادات وأن كل مرجع src موجود في الكود.
// تُعرض في «المزيد ← خريطة القرارات» مع عدد الطلبات الحقيقية في كل خطوة الآن، ومرشِّح «دوري».
const store = require('./store');
const cfg = require('./config');
const sat = require('./sat');
const d = () => store.data();

const WHO = { c: 'العميل', t: 'الفني', s: 'المحل', a: 'المشرف', m: 'المالك', sys: 'النظام' };
const env = (k, v) => Number(process.env[k] || v);

function steps() {
  const expH = env('EXPANSION_HOURS', 72); const sla = env('TICKET_SLA_HOURS', 4); const areaH = env('TICKET_AREA_HOURS', 24); const adminH = env('TICKET_ADMIN_HOURS', 48);
  const reopenH = env('TICKET_REOPEN_HOURS', 72); const dues = env('DUES_LIMIT', 50); const wDays = env('WARRANTY_DAYS', 7);
  const R = cfg.referralMinutes; const T = cfg.requestMinutes;
  return [
    { id: 'new', n: 1, title: 'العميل يرسل الطلب', who: ['c'], wait: null, statuses: [],
      what: 'يختار الحرفة والخدمات ويحدد موقعه ويصف المشكلة.',
      ways: [
        { if: 'الحرفة لم تُفتح بعد في منطقته', then: 'لا يُنشأ الطلب، ويُسجَّل اهتمامه في قائمة الانتظار ليُبلَّغ فور فتحها', who: 'sys', tone: 'bad', src: 'server.js: activeCrafts / waitlist' },
        { if: 'عنده 3 طلبات لم تنتهِ ولم تُلغَ', then: 'يُرفض: «لديك طلبات مفتوحة كثيرة»', who: 'sys', tone: 'bad', src: 'server.js: open.length >= 3' },
        { if: 'حسابه موقوف', then: 'يُرفض ويُوجَّه للدعم', who: 'sys', tone: 'bad', src: 'server.js: user.suspended' },
        { if: 'غير ذلك', then: 'يُنشأ ويبدأ البحث فوراً', who: 'sys', tone: 'ok', next: 'direct', src: 'engine.dispatch' },
      ],
      best: { m: 'إن تكرر رفض حرفة لم تُفتح في حي: افتحها حين يوجد فيه محل مسؤول، فقائمة الانتظار عملاء جاهزون' } },
    { id: 'direct', n: 2, title: 'النظام يبحث عن فني قريب', who: ['sys'], wait: 'لحظي، ويُعاد الفحص كل 15 ثانية', statuses: [],
      what: `يُختار من الفنيين: موثّق، مفعّل، متصل، غير موقوف مؤقتاً، من نفس الحرفة، ضمن ${cfg.directRadiusKm} كم (أو نصف القطر الذي حدده الفني)، وليس عنده طلب جارٍ.`,
      ways: [
        { if: 'وجد فنياً أو أكثر بالشروط', then: 'يُبلَّغون كلهم، ويصير الطلب «مفتوحاً للعروض»', who: 'sys', tone: 'ok', next: 'offers', card: 'وُجد N فني قريب', src: 'engine.nearbyWorkers / dispatch' },
        { if: 'الفنيون القريبون كلهم مشغولون بطلبات جارية', then: 'لا يُبلَّغون. الطلب يذهب للمحلات، فإن فرغ أحدهم وما زال الطلب بلا فني ولا ترشيح يُحوَّل إليه آلياً', who: 'sys', tone: 'warn', next: 'shops', src: 'engine.busyWorkers / promote' },
        { if: 'القريبون غير متصلين أو غير موثّقين أو أوقفوا استقبال الطلبات', then: 'لا يُبلَّغون. إن اتصل أحدهم أو وُثّق لاحقاً يُحوَّل الطلب إليه آلياً', who: 'sys', tone: 'warn', next: 'shops', src: 'engine.nearbyWorkers / promote' },
        { if: 'لا أحد في المدى', then: 'يذهب للمحلات', who: 'sys', tone: 'warn', next: 'shops', src: 'engine.dispatch' },
      ],
      best: { t: 'ابقَ «متصلاً» وقت عملك: الطلب القريب لا يصلك وأنت غير متصل أو عندك طلب لم تغلقه', s: 'تأكد أن فنييك متصلون وموثّقون؛ الفني غير المتصل لا يصله شيء', a: 'حي يتكرر فيه «لا أحد في المدى» يحتاج فنياً متصلاً: جنّد فيه' } },
    { id: 'shops', n: 3, title: 'النظام يرسل الطلب للمحلات', who: ['sys', 's'], wait: `${R} دقيقة لكل جولة، و${T} دقيقة للطلب كله`, statuses: ['searching'],
      what: 'المحل يرد على الطلب: يرشّح فنياً من فريقه بموعد وصول، أو يعتذر.',
      ways: [
        { if: `لا محل مسؤول للحي ولا محل مسجّل ضمن ${cfg.shopRadiusKm} كم`, then: `«طلب توسّع»: لا نراسل أحداً؛ يُقال للعميل «قد يستغرق حتى ${expH} ساعة» وتختار الإدارة محلاً للحي`, who: 'm', tone: 'warn', next: 'expansion', src: 'expansion.qualifies' },
        { if: 'للحي محل مسؤول عن هذه الحرفة', then: `الجولة الأولى له وحده (${R} دقيقة)`, who: 'sys', tone: 'ok', src: 'engine.nextRound round 1' },
        { if: 'لم يرد، أو لا محل مسؤول', then: `جولة لكل المحلات المسجّلة ضمن ${cfg.shopRadiusKm} كم ومحلات الخرائط ضمن ${cfg.scrapedRadiusKm} كم معاً، حتى ${cfg.blastMax} محلاً`, who: 'sys', tone: 'ok', src: 'engine.nextRound' },
        { if: 'لم يرد أحد في الجولة', then: `جولة أخرى بنصف قطر مضاعف (${cfg.maxRounds} جولات بعد المحل المسؤول). محل الخرائط غير المسجّل لا يُراسَل أكثر من مرة كل ${cfg.shopCooldownHours} ساعة`, who: 'sys', tone: 'warn', src: 'engine.sweep / candidateShops' },
        { if: 'محل رشّح فنياً', then: 'تتوقف الجولات. العميل يرى الفني بتقييمه وموعده: يقبله ← «مُسند»، أو يرفضه ← نواصل البحث بمهلة 20 دقيقة إضافية', who: 'c', tone: 'ok', next: 'assigned', src: 'server.js accept / reject' },
        { if: 'محل اعتذر', then: 'ننتظر بقية محلات الجولة ثم الجولة التالية', who: 's', tone: 'warn', src: 'referral declined' },
        { if: 'انتهت الجولات بلا رد، أو مرت مهلة الطلب', then: 'يصير «ينتظر فنياً»: «سنبلغك فور توفر حرفي»', who: 'sys', tone: 'bad', next: 'waiting', src: 'engine.sweep' },
      ],
      best: { s: `رشّح فنياً خلال ${R} دقيقة ولو بموعد بعيد؛ الصمت يُخرج الطلب منك. لا تعتذر إن كان عندك فني يستطيع اليوم`, a: 'محلات حيّك التي لا ترد: اتصل بها أو استبدل المحل المسؤول' } },
    { id: 'offers', n: 4, title: 'الفنيون يقدّمون عروضهم والعميل يختار', who: ['t', 'c'], wait: `حتى نهاية مهلة الطلب (${T} دقيقة)`, statuses: ['open'],
      what: 'كل فني مُبلَّغ يقدّم سعراً وموعد وصول، أو كشفاً مجانياً. العروض تُرتَّب للعميل.',
      ways: [
        { if: `على الفني مستحقات ${dues} ريال أو أكثر، أو تأخر في السداد`, then: 'يُمنع من تقديم عرض حتى يسدد', who: 'sys', tone: 'bad', src: 'server.js DUES_LIMIT / collection.overdue' },
        { if: 'وصل عرض أو أكثر', then: 'العميل يختار ← «مُسند»، ويصله رمز وصول من 4 أرقام', who: 'c', tone: 'ok', next: 'assigned', card: 'العرض المختار', src: 'server.js accept' },
        { if: 'لم يصل عرض حتى نهاية المهلة', then: 'يصير «ينتظر فنياً»', who: 'sys', tone: 'bad', next: 'waiting', src: 'engine.sweep deadline' },
        { if: 'العميل ألغى', then: 'يختار السبب: السعر، تأخرتم، وجدت غيركم، خطأ، غير ذلك. «تأخرتم» = أحمر خسرناه', who: 'c', tone: 'bad', next: 'satisfaction', src: 'CANCEL_REASONS' },
      ],
      best: { t: 'قدّم عرضك فوراً بسعر واضح وموعد تلتزم به؛ الموعد الذي تكسره يبدأ الملاحقة عليك', c: 'اختر الأعلى تقييماً لا الأرخص فقط' } },
    { id: 'waiting', n: 5, title: 'الطلب ينتظر فنياً (أصعب حالة)', who: ['s', 'a', 'm'], wait: 'المحل حتى ساعة ← المشرف حتى 3 ساعات ← المالك', statuses: ['waiting'],
      what: 'سلّم المسؤولية: المهمة في سكرتير المحل أولاً، ثم المشرف، ثم المالك. لا يصل المالك شيء قبل مهلته.',
      ways: [
        { if: 'فني صار متاحاً (اتصل أو وُثّق)', then: 'يُحوَّل الطلب إليه آلياً ← عروض', who: 'sys', tone: 'ok', next: 'offers', src: 'engine.promote' },
        { if: 'المحل أرسل فنياً من فريقه', then: '«مُسند»', who: 's', tone: 'ok', next: 'assigned', src: 'tasks waiting / shop' },
        { if: 'الإدارة وسّعت البحث', then: 'يُراسَل حتى 10 محلات إضافية بنصف قطر ×3 ويعود الطلب للبحث', who: 'm', tone: 'warn', next: 'shops', src: 'engine.expand' },
        { if: 'من بيده المهمة أغلق الطلب', then: 'بطاقة «أُغلق الطلب» باسمه ودوره وسببه، ويُبلَّغ العميل بالاعتذار ويُسأل عن رضاه', who: 'm', tone: 'bad', next: 'satisfaction', card: 'أُغلق الطلب · نفّذه: الاسم (الدور)', src: 'server.js requests/close' },
        { if: 'العميل ألغى لأننا تأخرنا', then: 'أحمر «خسرناه» ومهمة «اتصل واعتذر» في السكرتير', who: 'c', tone: 'bad', next: 'satisfaction', src: 'tasks lost' },
      ],
      best: { s: 'أرسل أي فني من فريقك يستطيع اليوم، واتصل بالعميل وأعطه موعداً صادقاً', a: 'اتصل بمحل آخر في الحي واطلب منه فنياً الآن، ثم اتصل بالعميل. الإغلاق آخر حل', m: 'وسّع البحث مرة واحدة. إن لم يأتِ أحد: اتصل بالعميل واعتذر ثم أغلق بسبب واضح، ولا تتركه معلقاً أياماً: المعلّق يصير أحمر' } },
    { id: 'expansion', n: 6, title: 'طلب توسّع (حي بلا محلات)', who: ['m'], wait: `حتى ${expH} ساعة`, statuses: [],
      what: 'الإدارة تختار أفضل محل في الحي بتقييماته وتدعوه ليكون المسؤول.',
      ways: [
        { if: 'عُيّن محل مسؤول للحي والحرفة', then: 'تعود طلبات الحي المنتظرة للبحث، ويصل العميل «وجدنا لك فنياً»', who: 'm', tone: 'ok', next: 'shops', src: 'engine.release' },
        { if: 'فني صار متاحاً في المدى', then: 'يُحوَّل الطلب إليه آلياً', who: 'sys', tone: 'ok', next: 'offers', src: 'engine.promote' },
        { if: `مرت ${expH} ساعة بلا تعيين`, then: 'يُغلق باعتذار، ويُسجَّل العميل في قائمة الانتظار. أحمر «خسرناه»', who: 'sys', tone: 'bad', next: 'satisfaction', src: 'engine.sweep expansion.expired' },
      ],
      best: { m: 'عيّن محلاً للحي في اليوم نفسه؛ كل ساعة تأخير تقرّب الطلب من الإغلاق الأحمر' } },
    { id: 'assigned', n: 7, title: 'الفني قَبِل ولم يصل (الملاحقة)', who: ['t', 's', 'a', 'm'], wait: 'الفني 10 د ← المحل 10 د ← المشرف 15 د ← المالك', statuses: ['assigned', 'enroute'],
      what: 'تبدأ الملاحقة خلال أول 6 ساعات من القبول إذا: لم يضغط «في الطريق» خلال 15 دقيقة، أو تأخر 10 دقائق عن موعده، أو انقطعت إشارته 5 دقائق.',
      ways: [
        { if: 'الفني ضغط «في الطريق» أو «وصلت»', then: 'تنتهي الملاحقة', who: 't', tone: 'ok', next: 'inspect', card: 'في الطريق · وصل الفني', src: 'chase buttons worker' },
        { if: 'الفني ضغط «سأتأخر 15 دقيقة»', then: 'يُمدَّد موعده ويُبلَّغ العميل', who: 't', tone: 'warn', src: 'chase late15' },
        { if: 'الفني ضغط «لا أستطيع» أو صمت 10 دقائق', then: 'يُعرض الطلب فوراً على أقرب 5 فنيين متاحين من أي محل بالسعر المتفق عليه، بلا إذن المحل. أول من يضغط «اقبل» يُسند إليه ويُبلَّغ العميل', who: 't', tone: 'warn', card: 'الملاحقة · عميل ينتظر فنياً بديلاً', src: 'chase.js open' },
        { if: 'لم يقبل أي بديل خلال 20 دقيقة', then: 'تنتقل لمحله: «أرسل فلان» من فريقه أو «ليس عندي فني»', who: 's', tone: 'warn', src: 'chase.js shop' },
        { if: 'سُحب الطلب من الفني', then: 'يصله في سكرتيره «ما سبب تأخرك؟» بأزرار جاهزة أو «أخرى»؛ ومحله ومشرفه والمالك: «جمّده حتى يبرر» بضغطة، وبعد المبرر «أعده» أو «أبقه» أو «أعده وأرسله»', who: 's', tone: 'warn', src: 'tasks wjust / hold' },
        { if: 'المحل قال «ليس عندي فني» أو صمت 10 دقائق', then: 'تنتقل للمشرف: «أرسله إلى محل كذا» أو «اختر محلاً آخر» أو «لا يوجد محل»', who: 'a', tone: 'warn', src: 'chase buttons supervisor' },
        { if: 'المشرف قال «لا يوجد محل» أو صمت 15 دقيقة', then: 'تنتقل للمالك: «سلّم مشرفاً آخر» (يحل محله في كل الطلبات) أو «أغلق الطلب واعتذر للعميل»', who: 'm', tone: 'bad', src: 'chase buttons owner' },
        { if: 'الإدارة سحبت الطلب من الفني', then: 'يعود للبحث ساعة كاملة ويُبلَّغ الطرفان', who: 'm', tone: 'warn', next: 'shops', card: 'سُحب من الفني · نفّذه: الاسم', src: 'server.js reassign' },
        { if: 'العميل ألغى قبل بدء العمل', then: 'مسموح، ويُبلَّغ الفني', who: 'c', tone: 'bad', next: 'satisfaction', src: 'server.js cancel' },
      ],
      best: { t: 'اضغط «في الطريق» فور تحركك. إن لم تستطع اضغط «لا أستطيع» فوراً بدل الصمت؛ وإن وصلك «عميل ينتظر فنياً بديلاً» فاقبله إن كنت تستطيع الوصول', s: 'أرسل أقرب فني متصل من فريقك خلال 10 دقائق ولا تنتظر', a: 'حوّله لأقرب محل يرد، واتصل بالعميل', m: 'سلّم مشرفاً آخر إن تكرر صمت المشرف؛ الإغلاق فقط إن لم يبقَ أحد' } },
    { id: 'inspect', n: 8, title: 'الكشف والفاتورة', who: ['t', 'c'], wait: null, statuses: ['arrived', 'inspecting', 'quoted'],
      what: 'الفني يصل ويكشف ويرسل فاتورة ببنود الخدمات. العميل يرى بطاقة الفاتورة وتحتها زرّان.',
      ways: [
        { if: 'العميل وافق', then: 'يبدأ العمل', who: 'c', tone: 'ok', next: 'working', card: 'فاتورة: المبلغ', src: 'server.js bill approve' },
        { if: 'العميل رفض', then: 'تعود للفني مع ملاحظة العميل ليعدّلها ويعيد إرسالها', who: 'c', tone: 'warn', card: 'رُفضت الفاتورة', src: 'server.js bill reject' },
        { if: 'العميل ألغى', then: 'مسموح قبل بدء العمل', who: 'c', tone: 'bad', next: 'satisfaction', src: 'server.js cancel' },
      ],
      best: { t: 'اشرح البنود قبل الإرسال والتزم بأسعار الخدمات المعروضة؛ الفاتورة المرفوضة مرتين تخسر الطلب', c: 'إن لم تقتنع ارفض بملاحظة واضحة بدل الإلغاء' } },
    { id: 'working', n: 9, title: 'العمل جارٍ', who: ['t'], wait: null, statuses: ['working'],
      what: 'لا يمكن للعميل الإلغاء بعد بدء العمل؛ إن كانت عنده مشكلة يفتح بلاغاً.',
      ways: [
        { if: 'أنجز الفني', then: 'يرفع صورة «بعد» ويضغط «أنجزت» ← بانتظار الدفع', who: 't', tone: 'ok', next: 'payment', card: 'أُنجز العمل', src: 'caseacts closing' },
        { if: 'العميل عنده مشكلة', then: 'بلاغ', who: 'c', tone: 'bad', next: 'complaint', src: 'server.js complain' },
      ],
      best: { t: 'صوّر بعد الإصلاح واشرح للعميل ما أصلحته قبل أن تطلب المبلغ' } },
    { id: 'payment', n: 10, title: 'الدفع', who: ['t', 'c'], wait: null, statuses: ['awaiting_payment'],
      what: 'الفني يؤكد استلام المبلغ كاشاً. تأكيد الحوالات للمالك وحده.',
      ways: [
        { if: 'الفني أكد استلام الكاش', then: '«تم»، ويُسأل العميل «هل دفعت؟»', who: 't', tone: 'ok', next: 'opinion', card: 'تم الدفع', src: 'worker status done' },
        { if: 'العميل قال: لم أدفع', then: 'نزاع آلي «العميل ينفي الدفع» يصل الإدارة', who: 'c', tone: 'bad', next: 'complaint', src: 'server.js paid' },
        { if: 'الفني بلّغ: العميل لم يدفع', then: 'بلاغ الفني يبدأ عند المشرف ثم الإدارة', who: 't', tone: 'bad', next: 'complaint', src: 'tickets.open worker' },
      ],
      best: { t: 'لا تضغط «استلمت» قبل أن تستلم فعلاً. إن رفض العميل الدفع: «بلّغ عن مشكلة» ← «العميل لم يدفع» من داخل الطلب', m: 'تحقق من الحوالة قبل تأكيدها؛ لا يؤكدها غيرك' } },
    { id: 'opinion', n: 11, title: 'رأي العميل بعد الإنجاز', who: ['c'], wait: `ضمان ${wDays} أيام`, statuses: ['done'],
      what: 'يُسأل «انحلت؟» (إن أرسل الفني تقرير الزيارة) ثم يقيّم الفني والمحل بالنجوم. التقييم بطاقة باسمه في الطلب.',
      ways: [
        { if: 'انحلت + 4 أو 5 نجوم', then: 'أخضر', who: 'c', tone: 'ok', next: 'satisfaction', src: 'sat.of' },
        { if: '3 نجوم', then: 'أصفر', who: 'c', tone: 'warn', next: 'satisfaction', src: 'sat.of' },
        { if: 'نجمة أو نجمتان', then: 'أحمر ومهمة «غير راضٍ» بتوصية الاتصال والتعويض', who: 'c', tone: 'bad', next: 'satisfaction', src: 'tasks sad' },
        { if: `«ما انحلت» أو «عندي مشكلة» خلال ${wDays} أيام`, then: 'بلاغ ضمان', who: 'c', tone: 'bad', next: 'complaint', src: 'tickets.open warrantyUntil' },
        { if: `بعد ${wDays} أيام`, then: 'انتهى الضمان: لا يُقبل بلاغ ضمان جديد', who: 'sys', tone: 'warn', src: 'tickets.open انتهت مدة الضمان' },
        { if: 'لم يقيّم يوماً', then: 'مهمة متابعة في السكرتير (المحل أولاً)', who: 's', tone: 'warn', next: 'satisfaction', src: 'tasks done && !review' },
      ],
      best: { s: 'اتصل بكل عميل لم يقيّم واسأله: انحلت؟ الطلب بلا رأي لا يُحسب أخضر', t: 'اطلب من العميل تقييمك قبل أن تغادر' } },
    { id: 'complaint', n: 12, title: 'البلاغ والشكوى', who: ['s', 'a', 'm'], wait: `المحل ${sla} ساعات ← مشرف الحي ${areaH} ساعة ← المالك ${adminH} ساعة`, statuses: [],
      what: 'ملف إجراء واحد يراه أصحاب القرار، وكل قرار بطاقة باسم صاحبه. التصعيد اختيار العميل.',
      ways: [
        { if: 'للفني محل فعّال', then: `يبدأ عند المحل بمهلة ${sla} ساعات: إصلاح من الفني نفسه، أو فني بديل من فريقه بلا كلفة على العميل`, who: 's', tone: 'ok', src: 'tickets.open / supervisorResolve' },
        { if: 'الفني بلا محل', then: `يبدأ عند المالك مباشرة بمهلة ${adminH} ساعة`, who: 'm', tone: 'warn', src: 'tickets.open open_admin' },
        { if: `صمت المحل ${sla} ساعات، أو صعّد العميل`, then: `ينتقل لمشرف الحي (${areaH} ساعة) إن وُجد، وإلا للمالك`, who: 'a', tone: 'warn', src: 'tickets.escalate / sweep' },
        { if: 'مشرف الحي', then: 'يقترح: إصلاح من الفني نفسه، أو فني بديل، أو استرداد مبلغ، أو «الشكوى لا تثبت». صمته في مهلته يرفعه للمالك', who: 'a', tone: 'warn', src: 'tickets.propose PROPOSALS' },
        { if: 'المالك يقرر', then: 'ثبتت ← تعويض يُقسم 50/30/20 (فني/محل/مشرف) بسقف سعر العمل وسقف المطالبات، أو تُرفض. صندوق الضمان لزيارة الضمان المجانية فقط', who: 'm', tone: 'warn', next: 'satisfaction', card: 'قرار المالك · نفّذه: الاسم', src: 'tickets.adminResolve' },
        { if: 'الفني بلّغ من داخل الطلب (لم يدفع، غير آمن، غير موجود، إساءة، أخرى)', then: 'يبدأ عند محله بمهلته: «تأكدت» فيصعد بإثباته، أو «أغلقه». والعميل يُسأل «هل دفعت؟» بثلاثة أزرار (كاش، تحويل بإيصال، لم أدفع بعد). بلا محل: المشرف ثم المالك', who: 's', tone: 'warn', src: 'tickets.shopAct confirm/dismiss' },
        { if: 'بلاغ العميل وصل الفني', then: 'يرد الفني بضغطة: «لم يحدث» أو «حدث وأتحمله» أو «حدث بغير تقصير» أو يكتب؛ ردّه يظهر للمحل قبل قراره', who: 't', tone: 'warn', src: 'tasks wtk' },
        { if: 'ضرر في الممتلكات', then: 'صورة الضرر إلزامية. المحل: «الفني يصلح الضرر مجاناً» أو «أرسل بديلاً» أو «استرجع كامل المبلغ» أو «نصفه» أو «لا يثبت» فيصعد. الاسترجاع فوق 200 ريال يقرّه المالك بضغطة', who: 's', tone: 'bad', src: 'tickets.shopAct' },
        { if: 'ثبت «العميل لم يدفع»', then: 'تتوقف طلبات العميل حتى يسدد، وتسقط عمولة الطلب عن الفني', who: 'm', tone: 'bad', src: 'tickets.adminResolve unpaidHold' },
        { if: `لم ينفع «إصلاح الفني نفسه» وأعاد العميل الفتح خلال ${reopenH} ساعة`, then: 'يعود للمحل ليرسل فنياً آخر أو يعوّض', who: 's', tone: 'bad', src: 'tickets.escalate redo_same' },
      ],
      best: { t: 'بلّغ من داخل الطلب فور حدوث المشكلة واكتب ما حدث؛ لا تتجادل مع العميل', s: `حلّها خلال ${sla} ساعات بإصلاح مجاني أو فني بديل؛ هذا أرخص لك من التعويض`, a: 'اسمع الطرفين واقترح قبل المهلة؛ الاقتراح الصامت يذهب للمالك', m: 'قرر خلال يوم: ثبوت بتعويض عادل أو رفض مسبَّب، ثم اتصل بالعميل' } },
    { id: 'satisfaction', n: 13, title: 'لون رضا العميل وما بعده', who: ['sys', 's', 'a', 'm'], wait: 'مهمة «غير راضٍ»: المحل ← المشرف بعد 6 س ← المالك بعد 24 س', statuses: [],
      what: 'كل طلب منتهٍ له لون في قائمة طلبات المالك («مغلقة» و«غير راضٍ»)، وشريط بلونه أعلى محادثته.',
      ways: [
        { if: 'أُغلق بسببنا دون تقييم', then: 'يُسأل العميل «هل أنت راضٍ عن طريقة إنهاء طلبك؟» بزرين وسطر اختياري', who: 'c', tone: 'warn', src: 'sat.askable' },
        { if: 'أخضر', then: 'قال راضٍ، أو 4–5 نجوم، أو أكد انحلت، بلا سبب أحمر', who: 'sys', tone: 'ok', src: 'sat.of' },
        { if: 'أصفر', then: '3 نجوم، أو شكوى ثبتت وعولجت', who: 'sys', tone: 'warn', src: 'sat.of' },
        { if: 'أحمر', then: 'غير راضٍ، أو 1–2 نجوم، أو ما انحلت، أو شكوى مفتوحة/مرفوضة، أو خسرناه. يصير مهمة في السكرتير بالتوصية', who: 'm', tone: 'bad', src: 'sat.of / tasks sad' },
        { if: 'رمادي', then: 'جارٍ، أو بلا تقييم، أو ألغاه العميل بنفسه', who: 'sys', tone: 'warn', src: 'sat.of' },
      ],
      best: { s: 'كل أحمر من فنييك: اتصل بالعميل خلال 6 ساعات قبل أن يصعد للمشرف', a: 'أحمر وصلك: اتصل واعرض إصلاحاً أو فنياً بديلاً', m: 'افتح الأحمر، اقرأ البطاقات لتعرف من أخطأ، واتصل بالعميل، وأعد طلبه بأولوية' } },
  ];
}

/** الخريطة مع أعداد الطلبات الحقيقية الآن في كل خطوة وألوان الرضا */
function view() {
  const all = Object.values(d().requests || {}).filter((r) => !r.test && !r.warrantyOf);
  const count = (sts) => all.filter((r) => sts.includes(r.status)).length;
  const colors = { green: 0, amber: 0, red: 0, grey: 0 };
  for (const r of all) colors[sat.of(r).level]++;
  const openT = Object.values(d().tickets || {}).filter((t) => ['open_supervisor', 'open_area', 'open_admin'].includes(t.status)).length;
  const out = steps().map((s) => ({ ...s, now: s.id === 'expansion' ? all.filter((r) => r.expansion).length : s.id === 'complaint' ? openT : s.id === 'satisfaction' ? colors.red : count(s.statuses) }));
  const { CASES: cases, REVIEW: review } = require('./peoplecases');
  return { who: WHO, total: all.length, colors, cases, review, gaps: cases.filter((c) => c.gap && !c.fixed).length, steps: out };
}

module.exports = { steps, view, WHO };

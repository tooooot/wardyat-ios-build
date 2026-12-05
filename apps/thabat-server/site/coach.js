'use strict';
// وضع المدرّب (تجربة المالك على ملف «أنا» فقط): آية + كلمة + خمس صلوات بدرجة من 100.
// ثلاثة منبهات لكل صلاة على الأكثر: الحصة قبل الأذان بعشر دقائق، ثم الأذان، ثم «هل صلّيت؟» صامتاً بعد ساعة (بعد الخروج من المسجد)؛
// ومن الأذان إلى ساعة بعده لا يرن غير الأذان. وما أُنجز لا يُنبَّه له.
// كل شيء مفعّل افتراضياً. السجل على الجهاز (localStorage). يعتمد على BilalCalc (prayer/calc.js) وإشعارات Capacitor المحلية.
(function () {
  const TRIAL = ['-nXKPaht'];
  const PR = [['fajr', 'الفجر'], ['dhuhr', 'الظهر'], ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء']];
  const PTS = { mosque: 10, home: 5, ayah: 25, word: 15, read: 10 };
  const TASKS = [['ayah', 'الآية'], ['word', 'الكلمة'], ['read', 'القراءة']];
  const PRE = 10, AFTER = 60;   // الحصة قبل الأذان بدقائق، والسؤال بعده (وقت الصلاة من الأذان إلى AFTER)
  const DAY_START = 6 * 60 + 30, DAY_END = 23 * 60;
  const NUDGE = 45, NIGHT = 60;   // ملاحقة صامتة (إضاءة الشاشة) ما دام شيء باقياً؛ وبعد العشاء حتى الواحدة
  const ID0 = 500, ID1 = 2000, CH = 'coach';
  const rd = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (_) { return d; } };
  const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const LN = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
  const CA = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CoachAlarm;   // المنبّه ملء الشاشة (نسخة التجربة على أندرويد)
  const dkey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dayAt = (base, add, min) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + add, 0, min || 0);
  const cities = () => (window.Rounds && window.Rounds.CITIES) || [['جدة', 21.5, 39.17]];
  const km = (a, b, c, d) => { const r = Math.PI / 180, x = (d - b) * r * Math.cos((a + c) / 2 * r), y = (c - a) * r; return 6371 * Math.hypot(x, y); };
  // الموقع من الجهاز؛ والاسم أقرب مدينة معروفة. حتى يصل الموقع أول مرة: جدة
  const city = () => {
    const g = rd('coach_loc', null);
    if (!g) return cities()[0];
    const near = cities().map(c => ({ c, d: km(g.lat, g.lon, c[1], c[2]) })).sort((a, b) => a.d - b.d)[0];
    return [near.d <= 60 ? near.c[0] : 'موقعك', g.lat, g.lon];
  };
  let locErr = '', located = false;
  function locate(done) {   // مرة في كل تشغيل؛ نعيد الجدولة فقط إن تحركتَ أكثر من ٣ كم
    if (located || !navigator.geolocation) return;
    located = true;
    navigator.geolocation.getCurrentPosition(p => {
      const g = rd('coach_loc', null), lat = +p.coords.latitude.toFixed(3), lon = +p.coords.longitude.toFixed(3);
      locErr = '';
      if (g && km(g.lat, g.lon, lat, lon) < 3) return done(false);
      wr('coach_loc', { lat, lon }); done(true);
    }, e => { located = false; locErr = e && e.code === 1 ? 'denied' : 'fail'; done(false); }, { enableHighAccuracy: false, timeout: 20000, maximumAge: 36e5 });
  }
  const times = d => { const c = city(); return window.BilalCalc.compute(c[1], c[2], d, { method: 'auto' }); };
  const dayRec = key => (rd('coach_log', {})[key]) || {};
  const patch = (key, o) => { const all = rd('coach_log', {}); all[key] = { ...(all[key] || {}), ...o }; Object.keys(all).sort().slice(0, -60).forEach(k => delete all[k]); wr('coach_log', all); };
  // المهام المفعّلة فقط (القراءة غير المفعّلة لا تُعدّ باقية)، ونصيبها معاً ٥٠ درجة
  const mine = () => { const h = rd('coach_habits', ['ayah']); return TASKS.filter(([k]) => k === 'ayah' || h.includes(k)); };
  const score = r => PR.reduce((a, [k]) => a + (PTS[r[k]] || 0), 0) + Math.round(50 * mine().reduce((a, [k]) => a + (r[k] ? PTS[k] : 0), 0) / mine().reduce((a, [k]) => a + PTS[k], 0));
  const left = r => mine().filter(([k]) => !r[k]);
  const names = r => left(r).map(t => t[1]).join(' · ');
  const missing = r => [...PR.filter(([k]) => !r[k]).map(p => p[1]), ...left(r).map(t => t[1])];

  // المواعيد القادمة (بلا أثر جانبي): اليوم ويومان بمنبهاتها، ثم تذكير يومي لعشرة أيام إن لم يُفتح التطبيق
  function plan(now) {
    const out = [];
    const add = (at, title, body, extra) => { if (at > now) out.push({ at, title, body, extra }); };
    const nudges = (from, till, k, nm) => {
      for (let n = from + NUDGE * 6e4; n < till; n += NUDGE * 6e4) {
        const key = dkey(new Date(n)), r = dayRec(key);
        if (key !== rd('coach_pause', '') && left(r).length) add(new Date(n), 'حصتك تنتظرك', `بقي: ${names(r)}`, { coach: 'nudge', date: key, prayer: k, name: nm });
      }
    };
    nudges(+times(dayAt(now, -1, 12 * 60)).isha + AFTER * 6e4, +dayAt(now, 0, NIGHT), 'isha', 'العشاء');   // بقية ليلة أمس
    for (let d = 0; d < 3; d++) {
      if (dkey(dayAt(now, d, 12 * 60)) === rd('coach_pause', '')) continue;
      const day = dayAt(now, d, 12 * 60), key = dkey(day), r = dayRec(key), t = times(day), end = dayAt(now, d, DAY_END);
      PR.forEach(([k, nm], i) => {
        const next = i < 4 ? +t[PR[i + 1][0]] - PRE * 6e4 : +end;
        const stop = Math.min(next, +end), x = kind => ({ coach: kind, date: key, prayer: k, name: nm });
        if (left(r).length) add(new Date(+t[k] - PRE * 6e4), `حصتك قبل أذان ${nm}`, `بقي: ${names(r)}`, x('pre'));
        if (!r[k]) add(new Date(+t[k]), `حان وقت صلاة ${nm}`, 'حيَّ على الصلاة', x('adhan'));
        const after = +t[k] + AFTER * 6e4;
        if ((!r[k] || left(r).length) && after < stop) add(new Date(after), r[k] ? 'حصة المدرّب' : `هل صلّيت ${nm}؟`, left(r).length ? `بقي: ${names(r)}` : 'سجّل صلاتك', x('coach2'));
        nudges(after, i < 4 ? next : +dayAt(now, d + 1, NIGHT), k, nm);
      });
      add(end, `تقرير اليوم: ${score(r)} من 100`, missing(r).length ? `فاتك: ${missing(r).join('، ')}` : 'يوم كامل، ما شاء الله.', { coach: 'report', date: key });
    }
    for (let d = 3; d < 13; d++) add(dayAt(now, d, DAY_START), 'مدرّبك ينتظرك', 'افتح ثبات لتعود المتابعة.', { coach: 'idle' });
    return out.sort((a, b) => a.at - b.at).slice(0, 400).map((x, i) => ({ ...x, id: ID0 + i }));
  }
  // ما يحتاجه المنبّه ليقرّر عند موعده: الصلوات المسجلة والباقي من المهام
  function facts(now) {
    const done = {}, tasks = {}, adhans = [];
    for (let d = 0; d < 3; d++) {
      const key = dkey(dayAt(now, d, 12 * 60)), r = dayRec(key);
      PR.forEach(([k]) => { if (r[k]) done[`${key}|${k}`] = r[k]; });
      tasks[key] = left(r).map(([id, name]) => ({ id, name }));
      const t = times(dayAt(now, d, 12 * 60)); PR.forEach(([k]) => adhans.push(+t[k]));
    }
    return { done, tasks, adhans, paused: rd('coach_pause', '') };
  }

  let chain = Promise.resolve(), status = { perm: null, exact: null, err: '', next: null };
  // المنبّه الأصلي يُجدول أولاً وحده: لا يوقفه إذن إشعارات ناقص ولا خطأ في الإشعارات العادية
  const ringKind = x => ['adhan', 'pre', 'coach2', 'nudge'].includes(x.extra.coach);
  async function doSchedule() {
    const ln = LN(), ca = CA(); if (!window.BilalCalc || !window.adhan || !rd('coach_on', false)) return status;
    const errs = [];
    let list = [];
    try {
      if (ca) ((await ca.take()).actions || []).forEach(a => patch(a.date, { [a.prayer]: a.where }));
      list = plan(new Date());
      status.next = list[0] || null;
      if (ca) {
        await ca.set({ items: list.filter(ringKind).map(x => ({ at: +x.at, kind: x.extra.coach, title: x.title, body: x.body, date: x.extra.date, prayer: x.extra.prayer, name: x.extra.name })), ...facts(new Date()),
          url: rd('coach_kid', '') ? `https://thabat.wardyat.net/api/v2/kids/${rd('coach_kid', '')}/alarmlog` : '', session: localStorage.getItem('ayah_session') || '' });
        list = list.filter(x => !ringKind(x));
      }
    } catch (e) { errs.push('المنبّه: ' + String((e && e.message) || e).slice(0, 100)); }
    try {
      if (ln) {
        let p = await ln.checkPermissions(); if (p.display !== 'granted') p = await ln.requestPermissions();
        status.perm = p.display === 'granted';
        if (status.perm) {
          try { status.exact = (await ln.checkExactNotificationSetting()).exact_alarm === 'granted'; } catch (_) { status.exact = null; }   // iOS لا يملك هذا الإذن
          try { await ln.createChannel({ id: CH, name: 'المدرّب', importance: 5, vibration: true, visibility: 1 }); } catch (_) {}
          try { await ln.createChannel({ id: CH + '_quiet', name: 'المدرّب (صامت)', importance: 2, vibration: true, visibility: 1 }); } catch (_) {}
          const pend = ((await ln.getPending()).notifications || []).filter(n => n.id === 1 || (n.id >= 200 && n.id < 300) || (n.id >= ID0 && n.id < ID1));   // نلغي أيضاً التذكير القديم ومنبّه الجولة
          if (pend.length) await ln.cancel({ notifications: pend.map(n => ({ id: n.id })) });
          if (list.length) await ln.schedule({ notifications: list.map(x => ({ id: x.id, title: x.title, body: x.body, channelId: x.extra.coach === 'adhan' ? CH : CH + '_quiet', extra: x.extra, schedule: { at: x.at, allowWhileIdle: true } })) });
        }
      }
    } catch (e) { errs.push('الإشعارات: ' + String((e && e.message) || e).slice(0, 100)); }
    try { if (ca) status.ca = await ca.status(); } catch (e) { errs.push('الحالة: ' + String((e && e.message) || e).slice(0, 100)); }
    status.err = errs.join(' | ');
    if (status.err) try { window.diag && window.diag('coach_err', status.err); } catch (_) {}
    return status;
  }
  const schedule = () => (chain = chain.then(doSchedule, doSchedule));
  const clearShown = () => { try { LN().removeAllDeliveredNotifications(); } catch (_) {} };

  function mark(key, prayer, where) { patch(key, { [prayer]: where }); clearShown(); return schedule(); }

  const ln0 = LN();

  // ── الحصة: مهمة بعد مهمة ──
  let timer = null;
  const closeSession = () => { clearInterval(timer); const o = document.getElementById('coach-session'); if (o) o.remove(); };
  const ses = () => rd('coach_session', null);
  function endSession() { wr('coach_session', null); closeSession(); }
  function startSession() { wr('coach_session', { date: dkey(new Date()), last: '' }); }
  function runSession(s, open) {
    closeSession();
    const now = new Date(), key = dkey(now), st = ses();
    if (!st || st.date !== key) return;
    const r = dayRec(key), have = s.habits || ['ayah'], tasks = TASKS.filter(([k]) => have.includes(k) || r[k]);
    const i = tasks.findIndex(([k]) => !r[k]);
    const box = el('div', { id: 'coach-session', style: 'position:fixed;inset:0;z-index:9999;background:#0f3d33;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center' });
    box.append(el('h1', { style: 'margin:0' }, 'حصة المدرّب'), ...tasks.map(([k, nm], n) => el('div', { style: `font-size:1.3rem;opacity:${n === i ? 1 : .6};font-weight:${n === i ? 800 : 400}` }, `${r[k] ? '✓' : n + 1 + '.'} ${nm}`)));
    document.body.append(box);
    if (i < 0) { box.append(el('h2', {}, 'أتممت حصة اليوم، ما شاء الله'), el('button', { class: 'btn gold', onclick: endSession }, 'تم')); wr('coach_session', null); return; }
    const [id, nm] = tasks[i];
    const go = () => { clearInterval(timer); wr('coach_session', { ...st, last: id }); closeSession(); open[id](); };
    const info = el('div', {}, `التالي: ${nm} (${i + 1} من ${tasks.length})`);
    box.append(info, el('button', { class: 'btn gold', onclick: go }, `ابدأ ${nm}`),
      el('button', { class: 'btn ghost', onclick: () => { clearInterval(timer); wr('coach_session', { ...st, last: id }); closeSession(); toast('يذكّرك المدرّب في موعده القادم'); } }, 'خروج'));
    if (st.last !== id) { let n = 4; timer = setInterval(() => { if (--n <= 0) go(); else info.textContent = `التالي: ${nm} (${i + 1} من ${tasks.length}) — يبدأ بعد ${n}`; }, 1000); }   // رجعتَ دون إنجازها: لا نعيد فتحها قسراً
  }
  async function checkStart() {
    const ca = CA(); if (!ca) return;
    try { if ((await ca.takeStart()).start) { wr('coach_mode', 'me'); startSession(); if (location.hash === '#/plan') window.dispatchEvent(new Event('coach-change')); else location.hash = '#/plan'; } } catch (_) {}
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkStart(); });
  checkStart();

  let asked = false;   // نفتح صفحة الإذن بأنفسنا مرة واحدة في كل تشغيل بدل أن يبحث عنها
  function askOverlay() {
    if (asked || !CA() || !status.ca) return;
    if (status.ca.overlay !== false) return askBattery();
    asked = true;
    alert('لمسة واحدة يفرضها أندرويد: في الصفحة التالية فعّل المفتاح (اختر «ثبات تجربه» إن ظهرت قائمة) ثم ارجع.');
    CA().open({ which: 'overlay' });
  }
  // وإذن العمل في الخلفية: نافذة النظام نفسها وفيها زر «سماح»
  function askBattery() {
    if (status.ca.battery !== false) return;
    asked = true;
    CA().open({ which: 'battery' }).catch(() => {});
  }
  try { CA() && CA().keepAwake && CA().keepAwake({ on: false }); } catch (_) {}
  const fmt = d => d.toLocaleTimeString('ar', { hour: 'numeric', minute: '2-digit' });

  // ── شاشة اليوم: الدرجة، ثم شيء واحد تفعله الآن، ثم حال الصلوات والمهام؛ وما عداها مطويّ ──
  const CSS = `.co-score{text-align:center;padding:6px 0 2px}.co-score b{font-size:3.4rem;line-height:1.1;color:var(--em1)}.co-score span{color:var(--mute)}
.co-now{background:linear-gradient(160deg,var(--em1),var(--em0));color:#fff;border-radius:var(--r);padding:22px 18px;text-align:center;margin:12px 0 18px;box-shadow:var(--sh)}
.co-now h2{margin:0 0 4px;font-size:1.7rem;color:#fff}.co-now p{margin:0;color:#bfe0d4}.co-two{display:flex;gap:10px}.co-two .btn{margin:14px 0 0}
.co-now .btn.ghost{color:#fff;box-shadow:inset 0 0 0 1.6px #ffffff55}
.co-strip{display:grid;gap:8px;margin:0 0 12px}.co-strip.p{grid-template-columns:repeat(5,1fr)}.co-strip.t{grid-template-columns:repeat(var(--n),1fr)}
.co-t{border:0;border-radius:16px;background:var(--card);box-shadow:var(--sh);padding:10px 2px;font:inherit;color:var(--ink);display:flex;flex-direction:column;align-items:center;gap:2px;min-height:76px;justify-content:center}
.co-t i{font-style:normal;font-size:1.35rem;font-weight:800;line-height:1.2}.co-t small{color:var(--mute);font-size:.72rem}
.co-t.ok{background:#dff3e6}.co-t.ok i{color:var(--ok)}.co-t.half{background:#fdf0d4}.co-t.due i{color:var(--mute)}.co-t.ask{box-shadow:0 0 0 3px var(--gold)}.co-t.later{opacity:.5}
.co-more{margin-top:18px}.co-more summary{color:var(--mute);text-align:center;padding:12px;cursor:pointer}`;
  let moreOpen = false;
  // ── سجل التنبيهات: يُقرأ من المنبّه، ويُنسخ إلى الخادم للمراجعة ──
  const KIND = { pre: 'الحصة قبل الأذان', adhan: 'الأذان', coach1: 'المدرّب بصوت', coach2: 'بعد المسجد', nudge: 'تذكير مضيء' };
  const RES = { '': 'رنّ', noneed: 'لم يرن: أنجزتَ', call: 'أُجّل: مكالمة', inapp: 'أُجّل: كنتَ في التطبيق', inprayer: 'أُجّل: وقت صلاة', ignored: 'لم ترد', go: 'سأذهب للصلاة', mosque: 'في المسجد', home: 'في البيت', notyet: 'لم أصلِّ بعد', later10: 'بعد 10 دقائق', nextprayer: 'للصلاة القادمة', start: 'بدأت الحصة', dismiss: 'ليس الآن' };
  const rang = e => !['noneed', 'call', 'inapp', 'inprayer'].includes(e.r);
  let entries = [], sent = '';
  async function syncLog(kidId) {
    const ca = CA(); if (!ca || !ca.log) return;
    try {
      entries = (await ca.log()).entries || [];
      const c = status.ca || {}, st = { app: c.version || '', perm: status.perm, notifications: c.notifications, overlay: c.overlay, fullScreen: c.fullScreen, exact: c.exact, battery: c.battery, count: c.count, next: c.next, paused: rd('coach_pause', ''), loc: !!rd('coach_loc', null), err: status.err };
      const data = { entries: entries.slice(-80), status: st }, body = JSON.stringify(data);
      if (body !== sent && window.api) { await window.api(`v2/kids/${kidId}/alarmlog`, 'POST', data); sent = body; }
    } catch (_) {}
  }
  function logBox() {
    const today = entries.filter(e => KIND[e.kind] && dkey(new Date(e.t)) === dkey(new Date()));
    return el('details', {}, el('summary', {}, `سجل التنبيهات — رنّ اليوم ${today.filter(rang).length}`),
      today.length ? today.slice().reverse().map(e => el('div', { class: 'sw' }, el('span', {}, `${fmt(new Date(e.t))} · ${(PR.find(p => p[0] === e.prayer) || [])[1] || ''} · ${KIND[e.kind] || e.kind}${e.snooze ? ' (إعادة)' : ''}`), el('span', { class: 'mute' }, e.r.split(',').map(x => RES[x] || x).join(' ← ')))) : el('div', { class: 'mute' }, 'لا تنبيهات اليوم.'));
  }

  function card(s, open, extra) {
    wr('coach_on', true);
    wr('coach_habits', s.habits || ['ayah']);
    wr('coach_kid', s.id);
    if (!document.getElementById('co-css')) document.head.append(el('style', { id: 'co-css' }, CSS));
    const box = el('div', {});
    let sel = null;   // صلاة اخترتَها من الشريط لتعدّلها
    const draw = () => {
      const now = new Date(), key = dkey(now), r = dayRec(key), t = times(now), y = dayRec(dkey(dayAt(now, -1, 720)));
      const tasks = mine(), todo = tasks.filter(([k]) => !r[k]);
      const due = PR.filter(([k]) => now >= t[k]), ask = sel || [...due].reverse().find(([k]) => !r[k]), nextP = PR.find(([k]) => now < t[k]);
      const warn = [];
      const mineP = (extra && extra.pending) || [];
      const need = (text, fn) => warn.push(el('div', { class: 'note', style: 'margin-bottom:10px' }, text + ' ', fn ? el('button', { class: 'btn sm', onclick: fn }, 'اسمح') : ''));
      if (status.perm === false) need('الإشعارات مغلقة. افتح إعدادات الجوال ← التطبيقات ← ثبات ← الإشعارات.');
      if (status.perm && status.exact === false) need('المنبّهات الدقيقة مغلقة.', async () => { try { await LN().changeExactNotificationSetting(); } catch (_) {} await schedule(); draw(); });
      if (status.ca && status.ca.overlay === false) need('لن تملأ الشاشة دون «الظهور فوق التطبيقات».', () => CA().open({ which: 'overlay' }));
      if (status.ca && status.ca.fullScreen === false) need('إشعارات ملء الشاشة مغلقة.', () => CA().open({ which: 'fullScreen' }));
      if (status.ca && status.ca.battery === false) need('الجوال قد يوقف المنبّه لتوفير البطارية.', () => CA().open({ which: 'battery' }));
      if (status.ca && status.ca.missed && dkey(new Date(status.ca.missed)) === key) need(`فات منبّه ${fmt(new Date(status.ca.missed))} ولم يرن.`);
      if (status.err) need('تعذّرت جدولة التنبيهات: ' + status.err);
      const paused = rd('coach_pause', '') === key;
      if (status.ca && status.ca.count === 0 && !paused) need('لا يوجد أي منبّه مجدول.');
      if (paused) need('المدرّب موقوف لبقية اليوم.');

      const choose = (k, w) => async () => { sel = null; await mark(key, k, r[k] === w ? null : w); draw(); };
      let focus;
      if (ask) {
        const [k, nm] = ask;
        focus = [el('h2', {}, `صلّيت ${nm}؟`), el('p', {}, r[k] ? 'اضغط اختيارك مرة أخرى لإلغائه' : `أُذّن ${fmt(t[k])}`),
          el('div', { class: 'co-two' }, el('button', { class: 'btn' + (r[k] === 'home' ? ' ghost' : ' gold'), onclick: choose(k, 'mosque') }, 'في المسجد'), el('button', { class: 'btn' + (r[k] === 'home' ? ' gold' : ' ghost'), onclick: choose(k, 'home') }, 'في البيت'))];
      } else if (todo.length) {
        focus = [el('h2', {}, todo.length === tasks.length ? 'حصتك تنتظرك' : 'أكمل حصتك'), el('p', {}, todo.map(x => x[1]).join(' ← ')),
          el('button', { class: 'btn gold', onclick: () => { startSession(); runSession(s, open); } }, `ابدأ ${todo[0][1]}`)];
      } else {
        focus = [el('h2', {}, nextP ? `التالي: ${nextP[1]}` : 'يومك تم'), el('p', {}, nextP ? fmt(t[nextP[0]]) : 'ما شاء الله')];
      }
      const prayers = el('div', { class: 'co-strip p' }, PR.map(p => {
        const [k, nm] = p, isDue = now >= t[k], w = r[k];
        return el('button', { class: 'co-t ' + (w === 'mosque' ? 'ok' : w === 'home' ? 'half' : isDue ? 'due' : 'later') + (ask && ask[0] === k ? ' ask' : ''), disabled: !isDue, 'aria-label': `${nm} ${w === 'mosque' ? 'في المسجد' : w === 'home' ? 'في البيت' : 'لم تُسجّل'}`, onclick: () => { sel = p; draw(); } },
          el('i', {}, w === 'mosque' ? '✓' : w === 'home' ? '½' : isDue ? '؟' : '·'), nm, el('small', {}, t[k].toLocaleTimeString('ar', { hour: 'numeric', minute: '2-digit' }).replace(/\s*[صم]$/, '')));
      }));
      const strip = el('div', { class: 'co-strip t', style: `--n:${tasks.length}` }, tasks.map(([k, nm]) =>
        el('button', { class: 'co-t ' + (r[k] ? 'ok' : 'due'), disabled: !!r[k], onclick: open[k] }, el('i', {}, r[k] ? '✓' : '○'), nm)));
      if (!rd('coach_loc', null) && locErr) need(locErr === 'denied' ? 'الموقع مغلق، فالمواقيت الآن على جدة. اسمح بالموقع من: الأذونات ← الموقع.' : 'لم أحدد موقعك بعد، فالمواقيت الآن على جدة. تأكد من تشغيل الموقع.', locErr === 'denied' && CA() ? () => CA().open({ which: 'app' }) : () => { located = false; locate(moved => { if (moved) schedule(); draw(); }); });
      const more = el('details', { class: 'co-more', open: moreOpen, ontoggle: e => { moreOpen = e.target.open; } }, el('summary', {}, 'المزيد'),
        el('div', { class: 'card' }, ((extra && extra.reviews) || []).map(x => el('button', { class: 'btn ghost', onclick: x.fn }, x.label)),
          el('div', { class: 'sw' }, el('span', {}, 'المواقيت حسب'), el('b', {}, rd('coach_loc', null) ? city()[0] : 'جدة (بانتظار الموقع)')),
          el('div', { class: 'mute' }, status.next ? `أقرب موعد: ${fmt(status.next.at)} — ${status.next.title}` : ''),
          status.ca ? el('div', { class: 'mute' }, `المنبّهات المجدولة: ${status.ca.count}${status.ca.next ? ` — القادم ${fmt(new Date(status.ca.next))}` : ''}`) : '',
          CA() && CA().test ? el('button', { class: 'btn ghost', onclick: async () => { await CA().test(); toast('اقفل الشاشة الآن، يرن بعد 10 ثوانٍ'); } }, 'جرّب المنبّه الآن') : '',
          logBox(),
          el('button', { class: 'link', onclick: async () => { wr('coach_pause', paused ? '' : key); await schedule(); draw(); } }, paused ? 'أعد تشغيل المدرّب' : 'أوقف المدرّب لبقية اليوم')));
      const judge = mineP.map(x => { const slot = el('div'); return el('div', { class: 'card' }, el('h2', {}, 'اسمع نفسك ثم احكم'), el('div', { class: 'mute' }, `${x.label} — ${x.date}`),
        x.hasRec ? el('div', {}, Array.from({ length: x.n }, (_, i) => el('button', { class: 'btn ghost', onclick: () => x.play(slot, i) }, x.n > 1 ? `▶ المقطع ${i + 1}` : '▶ استمع لصوتك'))) : el('div', { class: 'mute' }, 'لا يوجد تسجيل'), slot,
        el('div', { class: 'co-two' }, el('button', { class: 'btn gold', onclick: () => x.judge(true) }, '✓ أتقنتها'), el('button', { class: 'btn ghost', onclick: () => x.judge(false) }, '↻ أعيدها'))); });
      box.replaceChildren(...warn, ...judge,
        el('div', { class: 'co-score' }, el('b', {}, score(r)), el('span', {}, ' / 100'), el('div', { class: 'bar' }, el('i', { style: `width:${score(r)}%` })), Object.keys(y).length ? el('span', {}, `أمس ${score(y)}`) : ''),
        el('div', { class: 'co-now' }, ...focus), prayers, strip, more);
    };
    const today = dkey(new Date()), before = dayRec(today);
    const ayah = !!((s.newToday && !(s.pending || []).some(p => p.date === today)) || s.finished), word = !!((s.habitsDone || {}).word || (s.habitsPending || {}).word), read = !!((s.habitsDone || {}).read || (s.habitsPending || {}).read);
    if ((ayah && !before.ayah) || (word && !before.word) || (read && !before.read)) clearShown();
    patch(today, { ayah, word, read });
    draw(); schedule().then(async () => { await syncLog(s.id); draw(); askOverlay(); runSession(s, open); locate(async moved => { if (moved) await schedule(); draw(); }); });
    return box;
  }
  const active = kidId => !!(window.NATIVE && CA() && TRIAL.includes(kidId));
  const mode = () => (rd('coach_mode', 'me') === 'guardian' ? 'guardian' : 'me');
  const setMode = m => { wr('coach_mode', m); location.hash = m === 'guardian' ? '#/home' : '#/plan'; };
  // ثبات الأصلي: نلغي مرة واحدة ما جدولته بطاقة المدرّب الأولى من إشعارات
  if (!CA() && ln0 && rd('coach_on', false)) ln0.getPending().then(p => { const n = ((p && p.notifications) || []).filter(x => x.id >= ID0 && x.id < ID1).map(x => ({ id: x.id })); return n.length ? ln0.cancel({ notifications: n }) : null; }).then(() => wr('coach_on', false)).catch(() => {});
  // درجاتي في آخر سبعة أيام
  function history() {
    const log = rd('coach_log', {}), days = [];
    for (let i = 6; i >= 0; i--) { const d = dayAt(new Date(), -i, 720); days.push({ d, r: log[dkey(d)] || {} }); }
    const all = days.reduce((a, x) => a + PR.filter(([k]) => x.r[k]).length, 0), mosque = days.reduce((a, x) => a + PR.filter(([k]) => x.r[k] === 'mosque').length, 0);
    return el('div', { class: 'card' }, el('h2', {}, 'درجاتي'), el('div', { class: 'week' }, days.map(x => el('div', { class: 'b' }, el('span', { class: 'v' }, score(x.r)), el('i', { style: `height:${Math.max(4, Math.round(score(x.r) * .62))}px;${score(x.r) ? '' : 'background:var(--line)'}` }), el('span', { class: 'd' }, x.d.toLocaleDateString('ar', { weekday: 'short' }))))),
      el('p', { class: 'mute' }, `صلواتي المسجلة: ${all} من 35، منها ${mosque} في المسجد`));
  }
  window.Coach = { history, active, mode, setMode, card, plan, score };
})();

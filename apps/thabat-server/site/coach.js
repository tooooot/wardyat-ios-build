'use strict';
// وضع المدرّب (تجربة المالك على ملف «أنا» فقط): آية + كلمة + خمس صلوات بدرجة من 100، وتنبيه يتكرر حتى الإنجاز.
// كل شيء مفعّل افتراضياً. السجل على الجهاز (localStorage). يعتمد على BilalCalc (prayer/calc.js) وإشعارات Capacitor المحلية.
(function () {
  const TRIAL = ['-nXKPaht'];
  const PR = [['fajr', 'الفجر'], ['dhuhr', 'الظهر'], ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء']];
  const PTS = { mosque: 10, home: 5, ayah: 25, word: 15, read: 10 };
  const TASKS = [['ayah', 'الآية'], ['word', 'الكلمة'], ['read', 'القراءة']], SESSION_AFTER = 40;
  const PRAYER_EVERY = 15, DAY_START = 6 * 60 + 30, DAY_END = 23 * 60;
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
  const score = r => PR.reduce((a, [k]) => a + (PTS[r[k]] || 0), 0) + TASKS.reduce((a, [k]) => a + (r[k] ? PTS[k] : 0), 0);
  const left = r => TASKS.filter(([k]) => !r[k]).map(t => t[1]);
  const sessionText = r => { const done = TASKS.filter(([k]) => r[k]).map(t => t[1]); return (done.length ? `أنجزت: ${done.join('، ')}. ` : '') + `بقي: ${left(r).join(' · ')}`; };
  const missing = r => [...PR.filter(([k]) => !r[k]).map(p => p[1]), ...left(r)];

  // قائمة الإشعارات القادمة (بلا أثر جانبي): اليوم ويومان بالملاحقة الكاملة، ثم تذكير يومي لعشرة أيام إن لم يُفتح التطبيق
  function plan(now) {
    const out = [];
    const add = (at, title, body, extra, actions) => { if (at > now) out.push({ at, title, body, extra, actions }); };
    for (let d = 0; d < 3; d++) {
      if (dkey(dayAt(now, d, 12 * 60)) === rd('coach_pause', '')) continue;
      const day = dayAt(now, d, 12 * 60), key = dkey(day), r = dayRec(key), t = times(day), end = dayAt(now, d, DAY_END);
      PR.forEach(([k, nm], i) => {
        if (r[k]) return;
        const next = k === 'fajr' ? t.sunrise : i < 4 ? t[PR[i + 1][0]] : end;
        const stop = Math.min(+next, +end);
        for (let at = +t[k], n = 0; n === 0 || at < stop; at += PRAYER_EVERY * 6e4, n++)
          add(new Date(at), n ? `لم تسجّل صلاة ${nm} بعد` : `حان وقت صلاة ${nm}`, n ? 'قم الآن، ثم سجّل أين صليت.' : 'بعد الصلاة سجّل: المسجد 10 درجات، البيت 5.', { coach: 'prayer', date: key, prayer: k, until: stop }, true);
      });
      if (left(r).length) PR.forEach(([k], i) => {   // حصة المدرّب بعد كل صلاة بالباقي فقط
        const at = +t[k] + SESSION_AFTER * 6e4, nextAt = i < 4 ? +t[PR[i + 1][0]] + SESSION_AFTER * 6e4 : +end;
        if (at < +end) add(new Date(at), 'حصة المدرّب', sessionText(r), { coach: 'session', date: key, until: Math.min(nextAt, +end) });
      });
      add(end, `تقرير اليوم: ${score(r)} من 100`, missing(r).length ? `فاتك: ${missing(r).join('، ')}` : 'يوم كامل، ما شاء الله.', { coach: 'report', date: key });
    }
    for (let d = 3; d < 13; d++) add(dayAt(now, d, DAY_START), 'مدرّبك ينتظرك', 'افتح ثبات لتعود المتابعة.', { coach: 'idle' });
    return out.sort((a, b) => a.at - b.at).slice(0, 400).map((x, i) => ({ ...x, id: ID0 + i }));
  }

  let chain = Promise.resolve(), status = { perm: null, exact: null, err: '', next: null };
  async function doSchedule() {
    const ln = LN(); if (!ln || !window.BilalCalc || !window.adhan || !rd('coach_on', false)) return status;
    try {
      const ca = CA();
      if (ca) { ((await ca.take()).actions || []).forEach(a => patch(a.date, { [a.prayer]: a.where })); status.ca = await ca.status(); if (ses() && status.ca.skipped > (ses().ts || 0)) { wr('coach_session', null); closeSession(); } }   // «ليس الآن» تنهي الحصة المفتوحة
      let p = await ln.checkPermissions(); if (p.display !== 'granted') p = await ln.requestPermissions();
      status.perm = p.display === 'granted'; if (!status.perm) return status;
      try { status.exact = (await ln.checkExactNotificationSetting()).exact_alarm === 'granted'; } catch (_) { status.exact = null; }   // iOS لا يملك هذا الإذن
      try { await ln.createChannel({ id: CH, name: 'المدرّب', importance: 5, vibration: true, visibility: 1 }); } catch (_) {}
      try { await ln.registerActionTypes({ types: [{ id: 'coach_prayer', actions: [{ id: 'mosque', title: 'في المسجد', foreground: true }, { id: 'home', title: 'في البيت', foreground: true }, { id: 'later', title: 'لم أصلِّ بعد' }] }] }); } catch (_) {}
      const pend = ((await ln.getPending()).notifications || []).filter(n => n.id === 1 || (n.id >= 200 && n.id < 300) || (n.id >= ID0 && n.id < ID1));   // نلغي أيضاً التذكير القديم ومنبّه الجولة
      if (pend.length) await ln.cancel({ notifications: pend.map(n => ({ id: n.id })) });
      let list = plan(new Date());
      status.next = list[0] || null;
      if (ca) {
        const ring = x => x.extra.coach === 'prayer' || x.extra.coach === 'session';
        await ca.set({ items: list.filter(ring).map(x => ({ at: +x.at, kind: x.extra.coach, title: x.title, body: x.body, date: x.extra.date, prayer: x.extra.prayer || '', until: x.extra.until })) });
        list = list.filter(x => !ring(x));
      }
      if (list.length) await ln.schedule({ notifications: list.map(x => ({ id: x.id, title: x.title, body: x.body, channelId: CH, extra: x.extra, ...(x.actions ? { actionTypeId: 'coach_prayer' } : {}), schedule: { at: x.at, allowWhileIdle: true } })) });
      status.err = '';
    } catch (e) { status.err = String((e && e.message) || e).slice(0, 100); try { window.diag && window.diag('coach_err', status.err); } catch (_) {} }
    return status;
  }
  const schedule = () => (chain = chain.then(doSchedule, doSchedule));
  const clearShown = () => { try { LN().removeAllDeliveredNotifications(); } catch (_) {} };

  function mark(key, prayer, where) { patch(key, { [prayer]: where }); clearShown(); return schedule(); }

  // الضغط على زر داخل الإشعار
  const ln0 = LN();
  if (ln0) ln0.addListener('localNotificationActionPerformed', a => {
    const x = a && a.notification && a.notification.extra;
    if (!x || x.coach !== 'prayer' || (a.actionId !== 'mosque' && a.actionId !== 'home')) return;
    mark(x.date, x.prayer, a.actionId).then(() => window.dispatchEvent(new Event('coach-change')));
  });

  // ── الحصة: مهمة بعد مهمة ──
  let timer = null;
  const closeSession = () => { clearInterval(timer); const o = document.getElementById('coach-session'); if (o) o.remove(); };
  const ses = () => rd('coach_session', null);
  const setNative = item => { const ca = CA(); if (ca) ca.session({ item }).catch(() => {}); };
  function endSession() { wr('coach_session', null); setNative({}); closeSession(); }
  function startSession() { wr('coach_session', { date: dkey(new Date()), last: '', ts: Date.now() }); const ca = CA(); if (ca && ca.unhold) ca.unhold().catch(() => {}); }
  function runSession(s, open) {
    closeSession();
    const now = new Date(), key = dkey(now), st = ses();
    if (!st || st.date !== key) return;
    const r = dayRec(key), have = s.habits || ['ayah'], tasks = TASKS.filter(([k]) => have.includes(k) || r[k]);
    const i = tasks.findIndex(([k]) => !r[k]);
    const box = el('div', { id: 'coach-session', style: 'position:fixed;inset:0;z-index:9999;background:#0f3d33;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center' });
    box.append(el('h1', { style: 'margin:0' }, 'حصة المدرّب'), ...tasks.map(([k, nm], n) => el('div', { style: `font-size:1.3rem;opacity:${n === i ? 1 : .6};font-weight:${n === i ? 800 : 400}` }, `${r[k] ? '✓' : n + 1 + '.'} ${nm}`)));
    document.body.append(box);
    if (i < 0) { box.append(el('h2', {}, 'أتممت حصة اليوم، ما شاء الله'), el('button', { class: 'btn gold', onclick: endSession }, 'تم')); wr('coach_session', null); setNative({}); return; }
    const [id, nm] = tasks[i];
    setNative({ kind: 'session', date: key, prayer: '', title: 'لم تكمل حصتك', body: sessionText(r), until: +dayAt(now, 0, DAY_END) });
    const go = () => { clearInterval(timer); wr('coach_session', { ...st, last: id }); closeSession(); open[id](); };
    const info = el('div', {}, `التالي: ${nm} (${i + 1} من ${tasks.length})`);
    box.append(info, el('button', { class: 'btn gold', onclick: go }, `ابدأ ${nm}`),
      el('button', { class: 'btn ghost', onclick: () => { clearInterval(timer); wr('coach_session', { ...st, last: id }); closeSession(); toast('سأذكّرك بعد 10 دقائق من خروجك من التطبيق'); } }, 'خروج'));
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
    if (asked || !CA() || !status.ca || status.ca.overlay !== false) return;
    asked = true;
    alert('لمسة واحدة يفرضها أندرويد: في الصفحة التالية فعّل المفتاح (اختر «ثبات تجربه» إن ظهرت قائمة) ثم ارجع.');
    CA().open({ which: 'overlay' });
  }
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
  function card(s, open, extra) {
    wr('coach_on', true);
    if (!document.getElementById('co-css')) document.head.append(el('style', { id: 'co-css' }, CSS));
    const box = el('div', {});
    let sel = null;   // صلاة اخترتَها من الشريط لتعدّلها
    const draw = () => {
      const now = new Date(), key = dkey(now), r = dayRec(key), t = times(now), y = dayRec(dkey(dayAt(now, -1, 720)));
      const have = s.habits || ['ayah'], tasks = TASKS.filter(([k]) => k === 'ayah' || have.includes(k)), todo = tasks.filter(([k]) => !r[k]);
      const due = PR.filter(([k]) => now >= t[k]), ask = sel || [...due].reverse().find(([k]) => !r[k]), nextP = PR.find(([k]) => now < t[k]);
      const warn = [];
      const mineP = (extra && extra.pending) || [];
      const need = (text, fn) => warn.push(el('div', { class: 'note', style: 'margin-bottom:10px' }, text + ' ', fn ? el('button', { class: 'btn sm', onclick: fn }, 'اسمح') : ''));
      if (status.perm === false) need('الإشعارات مغلقة. افتح إعدادات الجوال ← التطبيقات ← ثبات ← الإشعارات.');
      if (status.perm && status.exact === false) need('المنبّهات الدقيقة مغلقة.', async () => { try { await LN().changeExactNotificationSetting(); } catch (_) {} await schedule(); draw(); });
      if (status.ca && status.ca.overlay === false) need('لن تملأ الشاشة دون «الظهور فوق التطبيقات».', () => CA().open({ which: 'overlay' }));
      if (status.ca && status.ca.fullScreen === false) need('إشعارات ملء الشاشة مغلقة.', () => CA().open({ which: 'fullScreen' }));
      if (status.err) need('تعذّرت جدولة التنبيهات: ' + status.err);
      const paused = rd('coach_pause', '') === key;
      if (paused) need('المدرّب موقوف لبقية اليوم.');
      else if (status.ca && status.ca.hold > Date.now() && todo.length) warn.push(el('div', { class: 'mute', style: 'text-align:center' }, new Date(status.ca.hold).getDate() === now.getDate() ? `أجّلتَ الحصة حتى ${fmt(new Date(status.ca.hold))}` : 'أجّلتَ الحصة إلى الغد'));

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
      if (!rd('coach_loc', null) && locErr) need(locErr === 'denied' ? 'الموقع مغلق، فالمواقيت الآن على جدة. اسمح بالموقع من: الأذونات ← الموقع.' : 'لم أحدد موقعك بعد، فالمواقيت الآن على جدة. تأكد من تشغيل الموقع.', locErr === 'denied' && CA() ? () => CA().open({ which: 'app' }) : null);
      const more = el('details', { class: 'co-more', open: moreOpen, ontoggle: e => { moreOpen = e.target.open; } }, el('summary', {}, 'المزيد'),
        el('div', { class: 'card' }, ((extra && extra.reviews) || []).map(x => el('button', { class: 'btn ghost', onclick: x.fn }, x.label)),
          el('div', { class: 'sw' }, el('span', {}, 'المواقيت حسب'), el('b', {}, rd('coach_loc', null) ? city()[0] : 'جدة (بانتظار الموقع)')),
          el('div', { class: 'mute' }, status.next ? `التنبيه القادم: ${fmt(status.next.at)} — ${status.next.title}` : ''),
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
    draw(); schedule().then(() => { draw(); askOverlay(); runSession(s, open); locate(async moved => { if (moved) await schedule(); draw(); }); });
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

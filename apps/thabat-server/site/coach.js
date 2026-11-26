'use strict';
// وضع المدرّب (تجربة المالك على ملف «أنا» فقط): آية + كلمة + خمس صلوات بدرجة من 100، وتنبيه يتكرر حتى الإنجاز.
// كل شيء مفعّل افتراضياً. السجل على الجهاز (localStorage). يعتمد على BilalCalc (prayer/calc.js) وإشعارات Capacitor المحلية.
(function () {
  const TRIAL = ['-nXKPaht'];
  const PR = [['fajr', 'الفجر'], ['dhuhr', 'الظهر'], ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء']];
  const PTS = { mosque: 10, home: 5, ayah: 25, word: 15, read: 10 };
  const TASKS = [['ayah', 'الآية'], ['word', 'الكلمة'], ['read', 'القراءة']], SESSION_AFTER = 40;
  const PRAYER_EVERY = 15, DAY_START = 6 * 60 + 30, DAY_END = 23 * 60;
  const ID0 = 500, ID1 = 2000, TEST_ID = 499, CH = 'coach';
  const rd = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (_) { return d; } };
  const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const LN = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
  const CA = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CoachAlarm;   // المنبّه ملء الشاشة (نسخة التجربة على أندرويد)
  const dkey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dayAt = (base, add, min) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + add, 0, min || 0);
  const cities = () => (window.Rounds && window.Rounds.CITIES) || [['جدة', 21.5, 39.17]];
  const city = () => cities().find(c => c[0] === rd('coach_city', '')) || cities()[0];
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
      if (ca) { ((await ca.take()).actions || []).forEach(a => patch(a.date, { [a.prayer]: a.where })); status.ca = await ca.status(); }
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
    if (i < 0) { box.append(el('h2', {}, 'أتممت حصة اليوم، ما شاء الله'), el('button', { class: 'btn gold', onclick: endSession }, 'تم')); wr('coach_session', null); setNative({}); return; }
    const [id, nm] = tasks[i];
    setNative({ kind: 'session', date: key, prayer: '', title: 'لم تكمل حصتك', body: sessionText(r), until: +dayAt(now, 0, DAY_END) });
    const go = () => { clearInterval(timer); wr('coach_session', { date: key, last: id }); closeSession(); open[id](); };
    const info = el('div', {}, `التالي: ${nm} (${i + 1} من ${tasks.length})`);
    box.append(info, el('button', { class: 'btn gold', onclick: go }, `ابدأ ${nm}`),
      el('button', { class: 'btn ghost', onclick: () => { clearInterval(timer); closeSession(); toast('سأذكّرك بعد 10 دقائق من خروجك من التطبيق'); } }, 'خروج'));
    if (st.last !== id) { let n = 4; timer = setInterval(() => { if (--n <= 0) go(); else info.textContent = `التالي: ${nm} (${i + 1} من ${tasks.length}) — يبدأ بعد ${n}`; }, 1000); }   // رجعتَ دون إنجازها: لا نعيد فتحها قسراً
  }
  async function checkStart() {
    const ca = CA(); if (!ca) return;
    try { if ((await ca.takeStart()).start) { startSession(); if (location.hash === '#/plan') window.dispatchEvent(new Event('coach-change')); else location.hash = '#/plan'; } } catch (_) {}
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

  // بطاقة اليوم. open = {ayah:fn, word:fn}
  function card(s, open) {
    wr('coach_on', true);
    const box = el('div', {});
    const draw = () => {
      const now = new Date(), key = dkey(now), r = dayRec(key), t = times(now), y = dayRec(dkey(dayAt(now, -1, 720)));
      const prayerRow = ([k, nm]) => {
        const due = now >= t[k];
        const pick = (w, label) => el('button', { class: 'btn sm' + (r[k] === w ? '' : ' ghost'), style: 'margin-inline-start:6px', disabled: !due, onclick: async () => { await mark(key, k, r[k] === w ? null : w); draw(); } }, label);
        return el('div', { class: 'sw' }, el('span', {}, el('b', {}, nm), el('span', { class: 'mute' }, ` ${fmt(t[k])}`)), el('span', {}, pick('mosque', 'المسجد'), pick('home', 'البيت')));
      };
      const habitRow = (id, nm, done) => el('div', { class: 'sw' }, el('span', {}, el('b', {}, nm), el('span', { class: 'mute' }, ` ${PTS[id]} درجة`)),
        done ? el('span', { class: 'chip ok' }, 'تمّت') : el('button', { class: 'btn sm gold', onclick: open[id] }, 'ابدأ'));
      const warn = [];
      if (status.perm === false) warn.push(el('div', { class: 'note' }, 'الإشعارات مغلقة، فلن أستطيع تنبيهك. افتح إعدادات الجوال ← التطبيقات ← ثبات ← الإشعارات.'));
      if (status.perm && status.exact === false) warn.push(el('div', { class: 'note' }, 'المنبّهات الدقيقة مغلقة فقد يتأخر التنبيه. ', el('button', { class: 'btn sm', onclick: async () => { try { await LN().changeExactNotificationSetting(); } catch (_) {} await schedule(); draw(); } }, 'اسمح بها')));
      const need = (k, text) => { if (status.ca && status.ca[k] === false) warn.push(el('div', { class: 'note' }, text + ' ', el('button', { class: 'btn sm', onclick: () => CA().open({ which: k }) }, 'اسمح'))); };
      need('overlay', 'بدون «الظهور فوق التطبيقات» لن تملأ الشاشة وأنت تستعمل الجوال. إن كان الخيار رمادياً: إعدادات ← التطبيقات ← ثبات تجربه ← ⋮ ← السماح بالإعدادات المقيّدة.');
      need('fullScreen', 'إشعارات ملء الشاشة مغلقة.');
      if (status.err) warn.push(el('div', { class: 'note' }, 'تعذّرت جدولة التنبيهات: ' + status.err));
      const sel = el('select', { 'aria-label': 'المدينة', onchange: async e => { wr('coach_city', e.target.value); await schedule(); draw(); } }, cities().map(c => el('option', { value: c[0], selected: c[0] === city()[0] }, c[0])));
      box.replaceChildren(el('div', { class: 'card' },
        el('div', { class: 'row sb' }, el('h2', { style: 'margin:0' }, `درجتك اليوم: ${score(r)} من 100`), el('span', { class: 'chip gray' }, Object.keys(y).length ? `أمس ${score(y)}` : 'أول يوم')),
        el('div', { class: 'bar' }, el('i', { style: `width:${score(r)}%` })),
        warn, habitRow('ayah', 'آية اليوم', r.ayah), habitRow('word', 'كلمة اليوم', r.word), (s.habits || []).includes('read') ? habitRow('read', 'القراءة', r.read) : '',
        left(r).length ? el('button', { class: 'btn gold', onclick: () => { startSession(); runSession(s, open); } }, 'ابدأ الحصة الآن') : '',
        CA() ? el('button', { class: 'btn ghost', onclick: async () => { await CA().test({ kind: 'session', body: left(r).length ? sessionText(r) : 'تجربة: الآية · الكلمة · القراءة' }); toast('سيرن بعد 10 ثوانٍ: اقفل الشاشة'); } }, 'جرّب حصة المدرّب') : '',
        PR.map(prayerRow),
        el('div', { class: 'sw' }, el('span', {}, 'مدينتك'), sel),
        el('div', { class: 'mute' }, status.next ? `التنبيه القادم: ${fmt(status.next.at)} — ${status.next.title}` : ''),
        el('button', { class: 'btn ghost', onclick: async () => { if (CA()) { await CA().test(); toast('سيرن بعد 10 ثوانٍ: اقفل الشاشة أو افتح تطبيقاً آخر'); return; } try { await LN().schedule({ notifications: [{ id: TEST_ID, title: 'تجربة المدرّب', body: 'التنبيه يعمل.', channelId: CH, schedule: { at: new Date(Date.now() + 10000), allowWhileIdle: true } }] }); toast('سيصلك بعد 10 ثوانٍ، اخرج من التطبيق'); } catch (_) { toast('تعذّر التنبيه'); } } }, 'جرّب التنبيه'),
        el('button', { class: 'link', onclick: async () => { wr('coach_pause', rd('coach_pause', '') === key ? '' : key); await schedule(); draw(); } }, rd('coach_pause', '') === key ? 'المدرّب موقوف لليوم — أعد تشغيله' : 'أوقف المدرّب لبقية اليوم')));
    };
    const today = dkey(new Date()), before = dayRec(today);
    const ayah = !!(s.newToday || s.finished), word = !!((s.habitsDone || {}).word || (s.habitsPending || {}).word), read = !!((s.habitsDone || {}).read || (s.habitsPending || {}).read);
    if ((ayah && !before.ayah) || (word && !before.word) || (read && !before.read)) clearShown();
    patch(today, { ayah, word, read });
    draw(); schedule().then(() => { draw(); askOverlay(); });
    setTimeout(() => runSession(s, open), 0);
    return box;
  }
  window.Coach = { active: kidId => !!(window.NATIVE && TRIAL.includes(kidId)), card, plan, score };
})();

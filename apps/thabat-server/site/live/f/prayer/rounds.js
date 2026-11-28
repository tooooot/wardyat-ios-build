'use strict';
// منبّه الجولة بعد الصلاة: الجهاز يحسب المواقيت (بلا خادم) ويجدول إشعارات محلية: الأذان + مدة الإقامة والصلاة والرجوع للبيت.
// الإعداد على الجهاز (localStorage 'thabat_rounds'): {on, prayers:[..], off:{asr:40,...}, city:{name,lat,lon}}؛ الافتراضي عصر ومغرب وعشاء.
(function () {
  const PR = [['fajr', 'الفجر', 45], ['dhuhr', 'الظهر', 40], ['asr', 'العصر', 40], ['maghrib', 'المغرب', 25], ['isha', 'العشاء', 35]];
  const CITIES = [['جدة', 21.5, 39.17], ['مكة المكرمة', 21.4267, 39.8317], ['المدينة المنورة', 24.54, 39.63], ['الرياض', 24.67, 46.69], ['رابغ', 22.79, 39.03], ['الدمام', 26.44, 50.1], ['الطائف', 21.25, 40.4], ['أبها', 18.22, 42.51], ['تبوك', 28.4, 36.58], ['بريدة', 26.35, 43.96], ['حائل', 27.52, 41.7], ['جازان', 16.89, 42.54], ['ينبع', 24.09, 38.07], ['الأحساء', 24.1389, 49.4277]];
  const KEY = 'thabat_rounds', IDB = 200;
  const rd = k => { try { return localStorage.getItem(k); } catch (_) { return null; } }, wr = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  const defaults = () => ({ on: false, prayers: ['asr', 'maghrib', 'isha'], off: Object.fromEntries(PR.map(p => [p[0], p[2]])), city: { name: CITIES[0][0], lat: CITIES[0][1], lon: CITIES[0][2] } });
  const get = () => { try { const c = JSON.parse(rd(KEY) || 'null'); return c ? { ...defaults(), ...c, off: { ...defaults().off, ...(c.off || {}) } } : defaults(); } catch (_) { return defaults(); } };
  const set = c => wr(KEY, JSON.stringify(c));
  const LN = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
  const NM = { ayah: 'آية اليوم', word: 'كلماتي', read: 'انطلاقة', read_en: 'انطلاقة EN' };
  // المواقيت القادمة المجدولة: [{id, at:Date, prayer}] لأيام قادمة
  function plan(c, now, days) {
    const out = []; if (!window.BilalCalc || !window.adhan) return out;
    for (let d = 0; d < (days || 7); d++) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d), t = window.BilalCalc.compute(c.city.lat, c.city.lon, day, { method: 'auto' });
      for (const [k] of PR) if (c.prayers.includes(k)) { const at = new Date(t[k].getTime() + (+c.off[k] || 40) * 6e4); if (at > now) out.push({ prayer: k, at, adhan: t[k] }); }
    }
    return out.map((x, i) => ({ ...x, id: IDB + i }));
  }
  async function schedule(habits) {
    const ln = LN(); if (!ln) return { ok: false, why: 'web' };
    try {
      if (habits && habits.length) wr(KEY + '_h', JSON.stringify(habits));
      const pending = await ln.getPending().catch(() => ({ notifications: [] }));
      const old = (pending.notifications || []).filter(n => n.id >= IDB && n.id < IDB + 100).map(n => ({ id: n.id }));
      if (old.length) await ln.cancel({ notifications: old });
      const c = get(); if (!c.on) return { ok: true, n: 0 };
      const perm = await ln.requestPermissions(); if (perm.display !== 'granted') return { ok: false, why: 'perm' };
      let hs = habits; if (!hs) { try { hs = JSON.parse(rd(KEY + '_h') || '[]'); } catch (_) { hs = []; } }
      const names = (hs.length ? hs : ['ayah', 'word', 'read']).map(h => NM[h]).filter(Boolean).join(' · ');
      const list = plan(c, new Date(), 7).slice(0, 40), pn = Object.fromEntries(PR.map(p => [p[0], p[1]]));
      if (list.length) await ln.schedule({ notifications: list.map(x => ({ id: x.id, title: 'وقت جولتك في ثبات 🌟', body: `بعد صلاة ${pn[x.prayer]}: ${names}`, schedule: { at: x.at, allowWhileIdle: true } })) });
      return { ok: true, n: list.length, next: list[0] || null };
    } catch (e) { return { ok: false, why: 'err' }; }
  }
  window.Rounds = { PR, CITIES, get, set, schedule, plan };
})();

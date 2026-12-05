'use strict';
// ثبات — التطبيق: تسجيل الدخول (Google/Apple) ← رحلة الأب (عائلة، أولاد، مكافأة، دعوات) ← الرئيسية بشريط سفلي.
// الابن: يفتح رابط الدعوة، يسجّل دخوله فيرتبط بملفه تلقائياً ويبدأ مباشرة. التوجيه بـ #/…
const root = $('#root');
const ls = { get: k => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} }, del: k => { try { localStorage.removeItem(k); } catch (_) {} } };
const ss = { get: k => { try { return sessionStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (_) {} } };
let ME = null, FAM = null, KS = null, CFG = { google: false, apple: false, reviewer: false }, QURAN = null;

// ───── أيقونات وشعارات ─────
const ICONS = {
  home: 'M3 11l9-8 9 8M5 10v10h14V10', users: 'M16 19v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 10a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM21 19v-1a4 4 0 00-3-3.9M16 3.2a3.5 3.5 0 010 6.6',
  habits: 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3', chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2', user: 'M20 21v-1a5 5 0 00-5-5H9a5 5 0 00-5 5v1M12 11a4 4 0 100-8 4 4 0 000 8z',
  today: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4', star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  back: 'M9 6l6 6-6 6', plus: 'M12 5v14M5 12h14', check: 'M5 13l4 4L19 7', share: 'M12 15V3M8 7l4-4 4 4M5 12v8h14v-8',
  gear: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 01-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 010-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 014 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 010 4h-.1a1.7 1.7 0 00-1.5 1z',
  family: 'M3 21v-1a5 5 0 015-5h2M7 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM13 21v-1a4 4 0 014-4h1a3 3 0 013 3v2M17.5 12a3 3 0 100-6 3 3 0 000 6z', kid: 'M12 12a4 4 0 100-8 4 4 0 000 8zM5 21v-2a6 6 0 0112 0v2',
  gift: 'M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7S10 3 7.5 3 5 6 7.5 7M12 7s2-4 4.5-4S19 6 16.5 7', mail: 'M3 6h18v12H3zM3 7l9 7 9-7', book: 'M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zM4 21V5M9 7h6M9 11h6',
  seed: 'M12 21v-9M12 12C12 8 9 6 5 6c0 4 3 6 7 6zM12 14c0-3 2-5 6-5 0 3-2 5-6 5z',
};
const NS = 'http://www.w3.org/2000/svg';
const ic = (n, cls) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); if (cls) s.setAttribute('class', cls); const p = document.createElementNS(NS, 'path'); p.setAttribute('d', ICONS[n]); s.append(p); return s; };
const raw = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const GOOGLE = '<svg viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z"/><path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 019.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 000 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.1 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>';
const APPLE = '<svg viewBox="0 0 24 24" fill="#fff"><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>';

// ───── أدوات ─────
const initial = n => (String(n || '؟').trim()[0] || '؟');
const avatar = (name, i = 0, size) => el('div', { class: 'avatar av' + (i % 5), ...(size ? { style: `width:${size}px;height:${size}px;font-size:${Math.round(size / 2.4)}px` } : {}) }, initial(name));
const toast = t => { const d = el('div', { class: 'toast' }, t); document.body.append(d); setTimeout(() => d.remove(), 2400); };
const errMsg = e => (e && e.message) || 'حدث خطأ، حاول مرة أخرى';
const skeleton = (n = 3) => el('div', {}, Array.from({ length: n }, () => el('div', { class: 'sk' })));
const empty = (icon, title, text, cta) => el('div', { class: 'empty' }, el('div', { class: 'illus' }, ic(icon)), el('h2', {}, title), el('p', {}, text), cta || '');
const errorBox = retry => el('div', { class: 'empty' }, el('div', { class: 'illus' }, ic('gear')), el('h2', {}, 'تعذّر التحميل'), el('p', {}, 'تحقّق من الاتصال ثم أعد المحاولة.'), el('button', { class: 'btn sm', onclick: retry }, 'إعادة المحاولة'));
const go = h => { location.hash = '#/' + h; };
const here = () => location.hash.replace(/^#\/?/, '');
function mount(nodes, plain) { root.replaceChildren(el('div', { class: 'screen' + (plain ? ' plain' : '') }, nodes)); window.scrollTo(0, 0); }
const mountRaw = (...n) => { root.replaceChildren(...n); window.scrollTo(0, 0); };
function header(title, { back, actions } = {}) {
  const b = back ? el('button', { class: 'ib', 'aria-label': 'رجوع', onclick: () => (typeof back === 'string' ? go(back) : back()) }, ic('back')) : null;
  return el('div', { class: 'hdr' }, b, el('h1', {}, title), actions || '');
}
const tabbar = (tabs, active) => el('div', { class: 'tabbar' }, el('nav', {}, tabs.map(([id, label, i]) => el('button', { class: 'tab' + (id === active ? ' on' : ''), onclick: () => go(id) }, ic(i), label))));
const confirmTyped = async (msg, word = 'حذف') => confirm(msg) && prompt('للتأكيد اكتب كلمة: ' + word) === word;
const ring = (done, total, label) => { const C = 2 * Math.PI * 40, off = total ? C * (1 - Math.min(1, done / total)) : C;
  return el('div', { class: 'ring' }, raw(`<svg viewBox="0 0 96 96"><circle class="bg" cx="48" cy="48" r="40"/><circle class="fg" cx="48" cy="48" r="40" stroke-dasharray="${C}" stroke-dashoffset="${off}"/></svg>`), el('b', {}, label)); };
async function refreshMe() { ME = await api('v2/me'); return ME; }
async function logout() { try { await api('v2/logout', 'POST', {}); } catch (_) {} ['ayah_session', 'ayah_invite', 'ayah_j'].forEach(ls.del); location.href = '/app'; }

// ───── تسجيل الدخول والدعوة ─────
const startAuth = prov => {
  if (!window.NATIVE) return nativeBrowser('/auth/start/' + prov);
  const id = Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(16).padStart(2, '0')).join('');
  nativeBrowser('/auth/start/' + prov + '?app=1&poll=' + id);
  const t0 = Date.now(), tick = async () => {   // التطبيق يستلم الدخول بنفسه دون الاعتماد على فتح رابط thabat://
    if (Date.now() - t0 > 300e3) return;
    try { const r = await api('auth/poll?id=' + id); if (r && r.t) { location.href = '/auth/done?t=' + encodeURIComponent(r.t); return; } } catch (_) {}
    setTimeout(tick, 600);
  };
  setTimeout(tick, 600);
};
function reviewerBox() {   // دخول مراجعي المتاجر (حساب موحّد لكل تطبيقاتنا)
  const u = el('input', { placeholder: 'اسم المستخدم', autocomplete: 'username', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', dir: 'ltr' }), p = el('input', { type: 'password', placeholder: 'كلمة المرور', autocomplete: 'current-password', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', dir: 'ltr' }), m = el('div', { class: 'mute' });
  let role = 'guardian';
  const seg = el('div', { class: 'seg' }, [['guardian', 'أب/أم'], ['student', 'ابن']].map(([r, t]) => el('button', { class: r === role ? 'on' : '', onclick: e => { role = r; [...seg.children].forEach(c => c.classList.toggle('on', c === e.target)); } }, t)));
  const f = el('div', { hidden: true }, seg, u, p, el('button', { class: 'btn ghost', onclick: async () => { try { const r = await api('auth/reviewer', 'POST', { user: u.value.trim(), pass: p.value.trim(), role }); ls.set('ayah_session', r.session); location.href = '/app'; } catch (e) { m.textContent = errMsg(e); } } }, 'دخول'), m);
  return el('div', { style: 'text-align:center' }, el('button', { class: 'link', style: 'font-size:.8rem;color:var(--mute);font-weight:600', onclick: () => { f.hidden = !f.hidden; } }, 'دخول المراجعين (للمتاجر)'), f);
}
function signin(inv, who) {
  const top = el('div', { class: 'top' }, el('img', { class: 'logo', src: '/icon-192.png', alt: '' }), el('h1', {}, 'ثبات'),
    inv ? [el('div', { class: 'invitehero' }, el('span', { class: 'mute', style: 'color:#bfe0d4' }, `دعتك عائلة «${inv.family}»`), el('b', {}, `أهلاً ${inv.kid}`)), el('p', { class: 'tagline' }, 'سجّل دخولك بحسابك فيرتبط بملفك تلقائياً وتبدأ مباشرة.')]
      : el('p', { class: 'tagline' }, who === 'student' ? 'أهلاً بك يا بطل! ادخل بحسابك وتابع عاداتك.' : 'عادات يومية صغيرة تثبت: آية، وكلمة، وقراءة.'));
  const btns = [CFG.google ? el('button', { class: 'btn google', onclick: () => startAuth('google') }, raw(GOOGLE), 'المتابعة بـ Google') : null,
    CFG.apple ? el('button', { class: 'btn apple', onclick: () => startAuth('apple') }, raw(APPLE), 'المتابعة بـ Apple') : null,
    !CFG.google && !CFG.apple ? el('p', { class: 'note' }, 'الدخول بالحساب سيُفعَّل قريباً.') : null];
  mountRaw(el('div', { class: 'signin' }, top, el('div', { class: 'sheetcard' }, el('h2', {}, inv ? 'تابع للدخول' : who === 'student' ? 'دخول الابن' : 'ابدأ الآن'), el('p', { class: 'lead' }, inv ? 'بحسابك الخاص، خطوة واحدة.' : who === 'student' ? 'ادخل بحسابك. هذه أول مرة؟ افتح رابط الدعوة الذي أرسله لك أبوك من هذا الجهاز.' : 'ادخل أو أنشئ حسابك بحساب واحد في خطوة واحدة.'), btns,
    !inv && who === 'guardian' ? el('button', { class: 'link', style: 'margin-top:10px', onclick: () => { ls.del('ayah_want'); chooserFull(); } }, 'أنا ابن / وصلتني دعوة') : null,
    !inv && who === 'student' ? el('button', { class: 'link', style: 'margin-top:10px', onclick: () => { ls.del('ayah_want'); chooser(); } }, 'رجوع') : null,
    el('p', { class: 'legal' }, 'بمتابعتك توافق على ', el('a', { href: '/privacy' }, 'سياسة الخصوصية')), CFG.reviewer && window.BUNDLED ? reviewerBox() : null)));
}
function chooser() { ls.set('ayah_want', 'guardian'); signin(null, 'guardian'); }   // ٣ خطوات: لا سؤال «من أنت؟»؛ الأب هو الافتراضي وفي الشاشة رابط «أنا ابن»
function chooserFull() {   // «من أنت؟» تظهر فقط لمن يطلبها
  const pick = who => { ls.set('ayah_want', who); signin(null, who); };
  mountRaw(el('div', { class: 'signin' }, el('div', { class: 'top' }, el('img', { class: 'logo', src: '/icon-192.png', alt: '' }), el('h1', {}, 'ثبات'), el('p', { class: 'tagline' }, 'عادات يومية صغيرة تثبت: آية، وكلمة، وقراءة.')),
    el('div', { class: 'sheetcard' }, el('h2', {}, 'من أنت؟'), el('p', { class: 'lead' }, 'اختر لنبدأ بما يناسبك.'),
      el('button', { class: 'btn gold', onclick: () => pick('guardian') }, 'أنا أب / أم'), el('button', { class: 'btn ghost', onclick: () => pick('student') }, 'أنا ابن'), el('button', { class: 'link', style: 'margin-top:6px', onclick: pasteInvite }, 'وصلتني دعوة'),
      el('p', { class: 'legal' }, 'بمتابعتك توافق على ', el('a', { href: '/privacy' }, 'سياسة الخصوصية')), CFG.reviewer && window.BUNDLED ? reviewerBox() : null)));
}

// ───── ربط الدعوة بعد التثبيت (أول تشغيل بلا حساب) ─────
const devFp = () => { const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua), and = /Android/.test(ua);
  return { plat: ios ? 'ios' : and ? 'android' : '', model: (ua.match(/Android [\d.]+; ([^;)]+)/) || [])[1] || '', os: (ua.match(/(?:OS|Android) (\d+)/) || [])[1] || '', scr: screen.width + 'x' + screen.height + '@' + (window.devicePixelRatio || 1), lang: navigator.language || '', tz: (Intl.DateTimeFormat().resolvedOptions().timeZone) || '' }; };
const takeToken = txt => { const m = /\/i\/([\w-]+)/.exec(String(txt || '')); return m ? m[1] : null; };
function pasteInvite() {   // «وصلتني دعوة»: الصق الرابط من الحافظة أو يدوياً
  const inp = el('input', { placeholder: 'ألصق رابط الدعوة هنا', dir: 'ltr', autocomplete: 'off' }), msg = el('div', { class: 'mute' });
  const use = t => { const tok = takeToken(t); if (!tok) { msg.textContent = 'هذا ليس رابط دعوة ثبات. انسخ الرابط من رسالة الدعوة.'; return; } ls.set('ayah_invite', tok); ls.set('ayah_kind', 'student'); boot(); };
  mountRaw(el('div', { class: 'signin' }, el('div', { class: 'top' }, el('img', { class: 'logo', src: '/icon-192.png', alt: '' }), el('h1', {}, 'ثبات')),
    el('div', { class: 'sheetcard' }, el('h2', {}, 'وصلتني دعوة'), el('p', { class: 'lead' }, 'انسخ رابط الدعوة من الرسالة ثم اضغط «ألصق». أو اضغط الرابط في الرسالة مباشرة.'),
      el('button', { class: 'btn gold', onclick: async () => { try { use(await navigator.clipboard.readText()); } catch (_) { msg.textContent = 'لم أستطع القراءة من الحافظة. ألصق الرابط في الحقل.'; } } }, 'ألصق من الحافظة'),
      inp, el('button', { class: 'btn', onclick: () => use(inp.value) }, 'متابعة'), msg, el('button', { class: 'link', onclick: chooser }, 'رجوع'))));
}
async function clipboardInvite() {   // أول تشغيل بلا رابط: إن كانت الحافظة فيها رابط دعوة ثبات نستعمله (/i/ ابن، /r/ أب/أم)
  if (!window.NATIVE) return false;
  let txt = ''; try { txt = await navigator.clipboard.readText(); } catch (_) { return false; }
  if (txt && ls.get('ayah_clip_seen') === txt) return false; ls.set('ayah_clip_seen', String(txt || '').slice(0, 300));   // لا نعيد استعمال النص نفسه
  const m = /\/([ir])\/([\w-]+)/.exec(String(txt || '')); if (!m || !/thabat\.wardyat\.net/.test(txt)) return false;
  if (m[1] === 'i') { ls.set('ayah_invite', m[2]); ls.set('ayah_kind', 'student'); } else { ls.set('ayah_join', m[2]); }
  boot(); return true;
}
async function referrerInvite() {   // أندرويد: Google Play يحمل رمز الدعوة مع التثبيت (Install Referrer): معرفة مؤكدة بلا أي سؤال
  if (!window.NATIVE || !/Android/.test(navigator.userAgent) || ls.get('ayah_ref_done')) return false;
  let ref = ''; try { const P = window.Capacitor.registerPlugin('InstallReferrer'); ref = ((await P.get()) || {}).referrer || ''; } catch (_) { return false; }
  ls.set('ayah_ref_done', '1');
  const m = /thabat_([ir])_([\w-]+)/.exec(decodeURIComponent(ref)); if (!m) return false;
  if (m[1] === 'i') { try { await api('v2/invites/' + m[2]); } catch (_) { return false; } ls.set('ayah_invite', m[2]); ls.set('ayah_kind', 'student'); } else ls.set('ayah_join', m[2]);
  boot(); return true;
}
async function deferredInvite() {   // أول تشغيل داخل التطبيق: هل زار هذا الجهاز صفحة دعوة قبل دقائق؟
  if (!window.NATIVE || Date.now() - (+ls.get('ayah_dl_skip') || 0) < 30 * 60e3) return false;   // كل تشغيل بلا حساب (ليس مرة واحدة): قد يكون التطبيق مثبّتاً قبل الدعوة
  let vid = ''; try { const D = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Device; if (D && /iPhone|iPad|iPod/.test(navigator.userAgent)) vid = ((await D.getId()) || {}).identifier || ''; } catch (_) {}   // iOS: معرّف المورّد نفسه الذي سجّله App Clip
  let r; try { r = await api('v2/invite-match', 'POST', { fp: devFp(), vid }); } catch (_) { return false; }
  if (!r || !r.matches || !r.matches.length) return false;
  const pick = async mid => { try { const t = await api('v2/invite-match/claim', 'POST', { mid }); ls.set('ayah_invite', t.token); ls.set('ayah_kind', 'student'); boot(); } catch (_) { chooser(); } };
  if (r.exact && r.matches.length === 1) { pick(r.matches[0].mid); return true; }   // مطابقة دقيقة (App Clip): بلا سؤال
  mountRaw(el('div', { class: 'signin' }, el('div', { class: 'top' }, el('img', { class: 'logo', src: '/icon-192.png', alt: '' }), el('h1', {}, 'ثبات')),
    el('div', { class: 'sheetcard' }, el('h2', {}, r.matches.length > 1 ? 'من أنت؟' : `هل أنت ${r.matches[0].kid}؟`), el('p', { class: 'lead' }, 'وجدنا دعوة أُرسلت إلى جوالك قبل قليل.'),
      ...r.matches.map(x => el('button', { class: 'btn gold', onclick: () => pick(x.mid) }, r.matches.length > 1 ? x.kid : `نعم، أنا ${x.kid}`)),
      el('button', { class: 'btn ghost', onclick: () => { ls.set('ayah_dl_skip', String(Date.now())); chooser(); } }, 'لست أنا'))));
  return true;
}
const inviteProblem = (title, text) => mount([empty('mail', title, text, el('button', { class: 'btn', onclick: () => { location.href = '/app'; } }, 'متابعة'))], true);
async function claimInvite(token) {   // يُنفَّذ تلقائياً بعد الدخول: لا ضغطة إضافية ولا اختيار دور
  mount([el('div', { class: 'hero' }, el('div', { class: 'mute' }, 'لحظة…'), el('h1', {}, 'نربط حسابك بملفك')), skeleton(1)], true);
  try { const r = await api('v2/invites/' + token + '/claim', 'POST', {}); ls.del('ayah_invite'); ss.set('ayah_pick', r.kidId); await refreshMe(); if (here() !== 'today') go('today'); else route(); }
  catch (e) { ls.del('ayah_invite'); if (e.status === 403) return inviteProblem('هذا حساب أب/أم', 'افتح رابط الدعوة من جهاز الابن وبحسابه.'); if (e.status === 409) return inviteProblem('الدعوة مستخدمة', 'استُخدمت هذه الدعوة بحساب آخر. اطلب من أبيك دعوة جديدة.'); inviteProblem('الدعوة غير صالحة', 'قد تكون أُلغيت. اطلب من أبيك دعوة جديدة.'); }
}
async function joinAccept(token) {   // الأب فتح رابط طلب انضمام من ابنه
  const done = () => { ls.del('ayah_join'); location.href = '/app'; };
  if (ME.account.role === 'student') return mount([empty('mail', 'هذا رابط للأب أو الأم', 'افتحه بحساب الأب أو الأم لتضيف ابنك.', el('button', { class: 'btn', onclick: done }, 'متابعة'))], true);
  let r; try { r = await api('v2/join-requests/' + token); } catch (e) { return mount([empty('mail', 'الطلب غير صالح', 'انتهت صلاحية الرابط. اطلب من ابنك طلباً جديداً.', el('button', { class: 'btn', onclick: done }, 'متابعة'))], true); }
  if (r.mine) return mount([empty('mail', 'هذا طلبك أنت', 'أرسل الرابط لأبيك أو أمك ليفتحه بحسابه.', el('button', { class: 'btn', onclick: done }, 'متابعة'))], true);
  if (r.done) return mount([empty('check', 'قُبل هذا الطلب', 'أُضيف الابن إلى عائلة سابقاً.', el('button', { class: 'btn', onclick: done }, 'متابعة'))], true);
  mount([empty('mail', `${r.name} يطلب الانضمام`, `${r.age} سنة. هل هو ابنك؟ بالقبول يُضاف إلى عائلتك ويرتبط حسابه بملفه.`,
    el('div', {}, el('button', { class: 'btn gold', onclick: async () => { try { await api('v2/join-requests/' + token + '/accept', 'POST', {}); toast('أُضيف ' + r.name); done(); } catch (e) { toast(errMsg(e)); } } }, 'نعم، أضفه إلى عائلتي'), el('button', { class: 'btn ghost', onclick: done }, 'ليس ابني / لاحقاً')))], true);
}
function iAmKid() {
  const name = el('input', { placeholder: 'اسمك', maxlength: 30, 'aria-label': 'اسمك' });
  const age = el('select', { 'aria-label': 'العمر' }, [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].map(a => el('option', { value: a, selected: a === 9 }, `${a} سنة`)));
  const box = el('div', {}), who = el('button', { class: 'btn gold', onclick: async () => { try { await api('v2/role', 'POST', { role: 'guardian' }); await refreshMe(); route(); } catch (e) { toast(errMsg(e)); } } }, 'أنا في الحقيقة أب / أم');
  let timer = null;
  const wait = url => {   // بعد الإرسال: ننتظر قبول الأب ثم ندخل تلقائياً
    box.replaceChildren(el('p', { class: 'note' }, 'أرسل هذا الرابط لأبيك أو أمك. عندما يفتحه بحسابه ويقبل، سيظهر ملفك هنا تلقائياً.'),
      el('button', { class: 'btn', onclick: () => { try { if (navigator.share) navigator.share({ title: 'ثبات', text: `أرجو أن تضيفني إلى عائلتنا في ثبات: ${name.value}`, url }).catch(() => {}); else { navigator.clipboard.writeText(url); toast('نُسخ الرابط'); } } catch (_) { prompt('انسخ الرابط:', url); } } }, 'إرسال الرابط لأبي'),
      el('div', { class: 'mute', style: 'text-align:center;margin-top:8px' }, 'بانتظار موافقة أبيك…'));
    clearInterval(timer); timer = setInterval(async () => { try { await refreshMe(); if (ME.profiles.length) { clearInterval(timer); go('today'); route(); } } catch (_) {} }, 4000);
  };
  const send = async () => { if (!name.value.trim()) { toast('اكتب اسمك'); return; } try { const r = await api('v2/join-requests', 'POST', { name: name.value, age: +age.value }); wait(r.url); } catch (e) { toast(errMsg(e)); } };
  mount([header('أنا ابن', { back: () => route() }), el('div', { class: 'card' },
    el('h2', {}, 'اطلب من أبيك أن يضيفك'), el('p', { class: 'mute' }, 'اكتب اسمك وعمرك ثم أرسل الرابط لأبيك. أو افتح رابط الدعوة إن كان قد أرسله لك.'),
    el('label', {}, 'اسمك'), name, el('label', {}, 'العمر'), age, el('button', { class: 'btn gold', onclick: send }, 'أنشئ طلباً لأبي'), box),
    who, el('button', { class: 'btn ghost', onclick: logout }, 'تسجيل الخروج')], true);
}

// ───── رحلة الأب: عائلة ← أولاد ← مكافأة ← دعوات ─────
const STEPS = ['العائلة', 'الأولاد', 'المكافأة', 'الدعوات'];
function journeyShell(step, illus, title, lead, body, { next, nextLabel, skip, back } = {}) {
  const top = el('div', { class: 'jtop' }, back ? el('button', { class: 'ib', 'aria-label': 'رجوع', onclick: back }, ic('back')) : '', el('div', { class: 'jsteps' }, STEPS.map((_, i) => el('i', { class: i < step ? 'done' : i === step ? 'on' : '' }))));
  const bar = el('div', { class: 'jbar' }, el('div', { class: 'in' }, next ? el('button', { class: 'btn', onclick: next }, nextLabel || 'متابعة') : '', skip ? el('button', { class: 'link', style: 'display:block;margin:0 auto', onclick: skip }, 'تخطي الآن') : ''));
  root.replaceChildren(el('div', { class: 'journey' }, top, el('div', { class: 'jlabel' }, `الخطوة ${step + 1} من ${STEPS.length} · ${STEPS[step]}`), el('div', { class: 'jillus' }, ic(illus)), el('h1', {}, title), el('p', { class: 'lead' }, lead), body), bar);
  window.scrollTo(0, 0);
}
function journey() {
  const ob = ME.onboarding, saved = +ls.get('ayah_j');
  if (ob === 'family') { api('v2/family', 'POST', { name: 'عائلتي' }).then(async () => { ls.set('ayah_j', '1'); await refreshMe(); route(); }).catch(e => { toast(errMsg(e)); jFamily(); }); return mount([skeleton(2)], true); }   // الاسم الافتراضي يُعدَّل لاحقاً من الإعدادات: خطوة أقل
  if (ob === 'kid' || !saved || saved === 1) return jKids();
  if (saved === 2) return jReward();
  return jInvites();
}
function jFamily() {
  const name = el('input', { value: 'عائلتي', maxlength: 40, 'aria-label': 'اسم العائلة' });
  journeyShell(0, 'family', 'سمِّ عائلتك', 'مثل: آل أحمد. يراه أولادك في التطبيق.', el('div', { class: 'card' }, el('label', {}, 'اسم العائلة'), name, el('button', { class: 'link', onclick: iAmKid }, 'لستُ أباً أو أماً: أنا ابن')),
    { next: async () => { try { await api('v2/family', 'POST', { name: name.value }); ls.set('ayah_j', '1'); await refreshMe(); route(); } catch (e) { toast(errMsg(e)); } } });
}
async function surahNames() { if (!QURAN) QURAN = (await (await fetch('/data/quran.json')).json()).map(s => ({ n: s.n, name: s.name })); return QURAN; }
const ageStart = a => (a >= 10 ? 67 : 114);
async function jKids() {
  mount([skeleton(2)], true);
  try { FAM = await api('v2/family'); } catch (e) { return mount([errorBox(jKids)], true); }
  const names = await surahNames().catch(() => []);
  const name = el('input', { placeholder: 'اسم الولد', maxlength: 30, 'aria-label': 'اسم الولد' });
  const age = el('select', { 'aria-label': 'العمر' }, [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].map(a => el('option', { value: a, selected: a === 9 }, `${a} سنة`)));
  const start = el('select', { 'aria-label': 'سورة البداية' }, names.map(s => el('option', { value: s.n, selected: s.n === 114 }, `${s.name} (${s.n})`)));
  age.addEventListener('change', () => { start.value = ageStart(+age.value); });
  const list = FAM.kids.length ? el('div', { class: 'card' }, el('h2', {}, 'أولادك'), FAM.kids.map((k, i) => el('div', { class: 'kidmini' }, avatar(k.name, i, 42), el('div', { class: 'grow' }, el('h3', {}, k.name), el('div', { class: 'mute' }, `${k.age} سنة`)), el('button', { class: 'btn sm danger', 'aria-label': 'حذف ' + k.name, onclick: async () => { if (await confirmTyped(`حذف ${k.name} وكل سجله نهائياً؟`)) { try { await api('v2/kids/' + k.id, 'DELETE'); await refreshMe(); toast('حُذف'); jKids(); } catch (e) { toast(errMsg(e)); } } } }, 'حذف')))) : '';
  const full = FAM.kids.length >= 8;
  const add = async () => {
    if (!name.value.trim()) { toast('اكتب اسم الولد'); return false; }
    try { await api('v2/kids', 'POST', { name: name.value, age: +age.value, start: +start.value, habits: ['ayah'] }); await refreshMe(); return true; } catch (e) { toast(errMsg(e)); return false; }
  };
  journeyShell(1, 'kid', FAM.kids.length ? 'أضف ولداً آخر؟' : 'أضف ولدك الأول', 'الاسم والعمر فقط، والباقي يُضبط تلقائياً بحسب العمر ويمكنك تعديله لاحقاً.',
    el('div', {}, list, full ? el('div', { class: 'card' }, el('p', { class: 'lead' }, 'وصلت إلى الحد الأقصى: 8 أعضاء. احذف عضواً من القائمة أعلاه إن أردت إضافة آخر، أو اخرج بزر الرجوع.')) : el('div', { class: 'card' }, el('label', {}, 'اسم الولد'), name, el('label', {}, 'العمر'), age, el('label', {}, 'تبدأ الخطة من سورة (آية واحدة يومياً)'), start,
      el('button', { class: FAM.kids.length ? 'btn ghost' : 'btn', onclick: async () => { if (await add()) { toast('أُضيف'); if (FAM.kids.length) jKids(); else { ls.set('ayah_j', '3'); route(); } } } }, FAM.kids.length ? 'إضافة ولد آخر' : 'إضافة الولد'))),
    FAM.kids.length ? { next: async () => { if (!full && name.value.trim() && !(await add())) return; ls.set('ayah_j', '2'); route(); }, nextLabel: 'متابعة إلى المكافأة', back: () => { ls.del('ayah_j'); go('kids'); } } : {});
}
function rewardEditor(k, { compact, onSaved } = {}) {
  const plan = { ...k.plan }, calc = el('p', { class: 'note' });
  const act = () => { const [y, m, d] = new Date().toISOString().slice(0, 10).split('-').map(Number); let sy = y, sm = m; if (d < plan.cycleDay) { sm--; if (sm < 1) { sm = 12; sy--; } }
    let non = 0; for (let t = new Date(Date.UTC(sy, sm - 1, plan.cycleDay)), e = new Date(Date.UTC(sy, sm, plan.cycleDay - 1)); t <= e; t.setUTCDate(t.getUTCDate() + 1)) if (!(plan.restWeekday >= 0 && t.getUTCDay() === plan.restWeekday)) non++;
    return Math.max(1, non - Math.min(plan.extraRestDays, Math.max(0, non - 1))); };
  const showCalc = () => { if (plan.mode === 'none' || !(+plan.amount > 0)) { calc.textContent = 'اختر مصروفاً أو مبلغاً مقطوعاً لتظهر قيمة اليوم الكامل.'; return; }
    const a = act(); calc.textContent = `${a} يوماً فعّالاً في الدورة: اليوم الكامل = ${(plan.amount / a).toFixed(2)} ريال، والنقطة = ${(plan.amount / (a * 100)).toFixed(3)} ريال. الالتزام الكامل يبلغ ${plan.amount} ريال آخر الدورة.`; };
  const seg = (opts, cur, on) => { const d = el('div', { class: 'seg' }, opts.map(([v, t]) => el('button', { class: String(v) === String(cur) ? 'on' : '', onclick: e => { [...d.children].forEach(c => c.classList.toggle('on', c === e.target)); on(v); showCalc(); } }, t))); return d; };
  const amount = el('input', { type: 'number', min: 0, step: 1, value: plan.amount || '', placeholder: 'المبلغ بالريال', inputmode: 'decimal', 'aria-label': 'المبلغ' });
  amount.addEventListener('input', () => { plan.amount = +amount.value || 0; showCalc(); });
  const cyc = el('select', {}, Array.from({ length: 28 }, (_, i) => i + 1).map(d => el('option', { value: d, selected: d === plan.cycleDay }, d === 1 ? 'أول الشهر' : `يوم ${d}`))); cyc.addEventListener('change', () => { plan.cycleDay = +cyc.value; showCalc(); });
  const extra = el('select', {}, [0, 1, 2, 3, 4, 5].map(d => el('option', { value: d, selected: d === plan.extraRestDays }, `${d} أيام إجازة`))); extra.addEventListener('change', () => { plan.extraRestDays = +extra.value; showCalc(); });
  const rest = seg([[5, 'الجمعة'], [4, 'الخميس'], [-1, 'بلا']], plan.restWeekday, v => { plan.restWeekday = +v; });
  const showM = el('button', { class: 'toggle' + (plan.showMoney ? ' on' : ''), 'aria-label': 'إظهار المبلغ للولد', onclick: () => { plan.showMoney = !plan.showMoney; showM.classList.toggle('on', plan.showMoney); } });
  const more = el('div', { hidden: !!compact }, el('label', {}, 'يوم صرف المصروف (بداية الدورة)'), cyc, el('label', {}, 'يوم الراحة الأسبوعي'), rest, el('label', {}, 'إجازات الشهر'), extra, el('div', { class: 'sw' }, el('span', {}, 'إظهار المبلغ للولد'), showM));
  const box = el('div', { hidden: plan.mode === 'none' }, el('label', {}, plan.mode === 'bonus' ? 'المبلغ الإضافي الشهري' : 'مصروف الولد الشهري'), amount, more, calc);
  const modeSeg = seg([['none', 'بدون'], ['allowance', 'المصروف'], ['bonus', 'مبلغ إضافي']], plan.mode, v => { plan.mode = v; box.hidden = v === 'none'; });
  showCalc();
  return { node: el('div', {}, modeSeg, box), plan, save: async () => { await api('v2/kids/' + k.id, 'PUT', { plan }); FAM = null; onSaved && onSaved(); } };
}
async function jReward() {
  mount([skeleton(2)], true);
  try { FAM = await api('v2/family'); } catch (e) { return mount([errorBox(jReward)], true); }
  const eds = FAM.kids.map(k => rewardEditor(k, { compact: true }));
  journeyShell(2, 'gift', 'مكافأة الالتزام', 'اربط مصروف ولدك أو مبلغاً إضافياً بالتزامه. كل يوم كامل = 100 نقطة، ويُحسب المبلغ ليبلغ سقفه آخر الشهر إن التزم. التطبيق لا يدفع؛ أنت تسلّم المكافأة.',
    el('div', {}, FAM.kids.map((k, i) => el('div', { class: 'card' }, el('div', { class: 'row', style: 'margin-bottom:8px' }, avatar(k.name, i, 40), el('h2', { style: 'margin:0' }, k.name)), eds[i].node))),
    { next: async () => { try { for (const e of eds) if (e.plan.mode !== 'none') await e.save(); ls.set('ayah_j', '3'); route(); } catch (e) { toast(errMsg(e)); } }, nextLabel: 'حفظ ومتابعة', skip: () => { ls.set('ayah_j', '3'); route(); }, back: () => { ls.set('ayah_j', '1'); route(); } });
}
async function jInvites() {
  mount([skeleton(2)], true);
  try { FAM = await api('v2/family'); } catch (e) { return mount([errorBox(jInvites)], true); }
  journeyShell(3, 'mail', 'أرسل الدعوات لأولادك', 'يفتح كل ولد رابطه من جواله ويسجّل دخوله بحسابه، فيرتبط بملفه تلقائياً ويبدأ مباشرة.',
    el('div', { class: 'card' }, FAM.kids.map((k, i) => el('div', { class: 'kidmini' }, avatar(k.name, i, 42), el('div', { class: 'grow' }, el('h3', {}, k.name), inviteChip(k)),
      k.invite && k.invite.url ? el('button', { class: 'btn sm', onclick: () => shareInvite(k.name, k.invite.url) }, ic('share'), 'إرسال') : ''))),
    { next: () => { ls.del('ayah_j'); if (here() !== 'home') go('home'); else route(); }, nextLabel: 'إنهاء، إلى الرئيسية', back: () => { ls.set('ayah_j', '2'); route(); } });
}
async function shareInvite(kid, url) {
  const text = `ادخل إلى ثبات من هذا الرابط لتبدأ عاداتك اليومية يا ${kid}`;
  try { if (navigator.share) { await navigator.share({ title: 'ثبات', text, url }); return; } await navigator.clipboard.writeText(url); toast('نُسخ الرابط'); } catch (e) { if (e && e.name !== 'AbortError') prompt('انسخ الرابط:', url); }
}
const inviteChip = k => { const s = k.invite && k.invite.status; return el('span', { class: 'chip ' + (s === 'claimed' ? 'ok' : s === 'invited' ? 'warn' : 'gray') }, s === 'claimed' ? 'مرتبط' : s === 'invited' ? 'لم يقبل الدعوة بعد' : 'بلا دعوة'); };

// ───── الأب ─────
const GTABS0 = [['home', 'الرئيسية', 'home'], ['kids', 'الأولاد', 'users'], ['habits', 'العادات', 'habits'], ['progress', 'التقدّم', 'chart'], ['profile', 'البروفايل', 'user']];
const trial = () => !!(window.Coach && ME && Coach.active(ME.selfKidId));   // «ثبات تجربه»: وضعان منفصلان، شخصي وولي أمر
const personal = () => trial() && Coach.mode() === 'me';
const gtabs = () => (personal() ? [['plan', 'يومي', 'star'], ['myplan', 'خطتي', 'habits'], ['mine', 'تقدّمي', 'chart'], ['to-kids', 'أولادي', 'users'], ['settings', 'الإعدادات', 'gear']] : trial() ? [['to-me', 'يومي', 'star'], ...GTABS0.filter(t => t[0] !== 'habits')] : ME && ME.selfKidId ? [GTABS0[0], ['plan', 'خطتي', 'star'], ...GTABS0.slice(1)] : GTABS0);   // «خطتي» للأب تظهر بعد إنشائها
function guardianShell(tab, title, build, { back, actions } = {}) {
  mount([header(title, { back, actions }), skeleton(3)]);
  api('v2/family').then(f => { if (trial() && !personal()) f = { ...f, kids: f.kids.filter(k => !k.self) }; FAM = f; root.replaceChildren(el('div', { class: 'screen' }, header(title, { back, actions }), build(f)), tabbar(gtabs(), tab)); window.scrollTo(0, 0); })
    .catch(e => { if (e.status === 401) { ls.del('ayah_session'); return boot(); } root.replaceChildren(el('div', { class: 'screen' }, header(title), errorBox(() => guardianShell(tab, title, build, { back, actions }))), tabbar(gtabs(), tab)); });
}
const statusChip = k => k.newToday ? el('span', { class: 'chip ok' }, ic('check', ''), 'أنجز اليوم') : el('span', { class: 'chip warn' }, 'لم يبدأ');
function kidCard(k, i, onclick) {
  const pts = k.points || {};
  return el('div', { class: 'card tap', onclick },
    el('div', { class: 'row' }, avatar(k.name, i), el('div', { class: 'grow' }, el('h2', { style: 'margin:0' }, k.name), el('div', { class: 'mute' }, `${k.age} سنة`)), statusChip(k)),
    el('div', { class: 'stats' }, [[k.streak, 'أيام متواصلة'], [k.memorized, 'آية محفوظة'], [k.reviewsDue, 'مراجعات'], [Math.round(pts.points), 'نقطة الدورة']].map(([v, l]) => el('div', { class: 'stat' }, el('b', {}, v), el('span', {}, l)))));
}
const WHY = { unsupported: 'جهازه لا يدعم سماع التسميع', 'not-allowed': 'الميكروفون ممنوع على جهازه', 'service-not-allowed': 'خدمة التعرّف على الكلام مغلقة في جهازه', 'no-speech': 'لم يلتقط التطبيق صوتاً', 'audio-capture': 'لا ميكروفون في جهازه', network: 'انقطع الاتصال أثناء التسميع' };
function pendingBox(k) {
  if (!k.pending.length) return null;
  return el('div', { class: 'card' }, el('h2', {}, `تسميع ينتظر تأكيدك — ${k.name}`),
    el('p', { class: 'note' }, 'لم يستطع التطبيق التحقق من تسميعه بالصوت. أكّد فقط إن سمعتَه بنفسك؛ لا تُحسب الآية ولا النقاط قبل تأكيدك.'),
    ...k.pending.map(p => { const slot = el('div'); return el('div', { style: 'padding:8px 0;border-bottom:1px solid var(--line)' }, el('div', { class: 'row sb' }, el('b', {}, p.label), el('span', { class: 'mute' }, p.date)), el('div', { class: 'mute', style: 'margin:2px 0 6px' }, WHY[p.why] || 'لم يُسمَّع بالصوت'),
      p.hasRec ? [el('div', { class: 'row' }, Array.from({ length: p.nRec || 1 }, (_, i) => el('button', { class: 'btn sm ghost', onclick: () => playRec(k, p, slot, i) }, p.nRec > 1 ? `▶ المقطع ${i + 1}` : '▶ استمع لتسميعه'))), slot] : el('div', { class: 'mute' }, 'لا يوجد تسجيل لهذا التسميع.'),
      FAM && FAM.kids.length > 1 ? moveRow(k, p) : '',
      el('div', { class: 'row' }, el('button', { class: 'btn sm', onclick: () => confirmSession(k, p, true) }, 'سمعتُه وصحّ'), el('button', { class: 'btn sm ghost', onclick: () => confirmSession(k, p, false) }, 'لم أسمعه / يعيد'))); }));
}
const listenRows = (k, rs) => rs.map(r => { const slot = el('div'); return el('div', { style: 'padding:8px 0;border-bottom:1px solid var(--line)' },
  el('div', { class: 'row sb' }, el('b', {}, `${r.kind === 'review' ? 'مراجعة: ' : ''}${r.label}`), el('span', { class: 'mute' }, r.date)),
  el('div', { class: 'row', style: 'flex-wrap:wrap;gap:6px;margin-top:6px' }, Array.from({ length: r.n || 1 }, (_, i) => el('button', { class: 'btn sm ghost', onclick: () => playRec(k, { sid: r.sid, label: r.label, date: r.date }, slot, i) }, r.n > 1 ? `▶ المقطع ${i + 1}` : '▶ استمع')),
    el('button', { class: 'btn sm', onclick: async () => { try { await api(`v2/kids/${k.id}/sessions/${r.sid}/heard`, 'POST', {}); toast('تم، حُذفت نسخة الخادم'); route(); } catch (e) { toast(errMsg(e)); } } }, '✓ سمعته')), slot); });
function listenBox(k) {   // تسجيلات سليمة بانتظار استماع الأب: استمع ثم «سمعته» فتُحذف من الخادم
  const rs = (k.recordings || []).filter(r => !(k.pending || []).some(p => p.sid === r.sid));
  if (!rs.length) return null;
  return el('div', { class: 'card' }, el('h2', {}, `بانتظار استماعك — ${k.name}`), el('p', { class: 'note' }, 'اضغط ▶ للاستماع ثم «✓ سمعته». تبقى نسخة على جهازك 14 يوماً.'), ...listenRows(k, rs));
}
function kidRecordingsCard(k) {   // صفحة الولد: ما لم يُسمَع بعد + ما حُفظ على جهاز الأب
  const box = el('div', { class: 'card' }, el('h2', {}, 'التسجيلات')), b = listenBox(k);
  if (b) box.append(...Array.from(b.children).slice(1)); else box.append(el('p', { class: 'mute' }, 'لا يوجد تسجيل بانتظار استماعك. تظهر هنا تسجيلات التسميع الجديدة.'));
  if (typeof Rec !== 'undefined' && Rec.supported()) Rec.list('p:' + k.id).then(list => { if (!list.length) return; box.append(el('h3', { style: 'margin-top:12px' }, 'محفوظ على جهازك'), ...list.map(r => { const row = el('div', { class: 'kidmini' }, el('div', { class: 'grow' }, el('b', {}, r.label), el('div', { class: 'mute' }, r.date)),
    el('button', { class: 'btn sm ghost', onclick: () => row.after(el('audio', { controls: true, autoplay: true, src: URL.createObjectURL(r.blob), style: 'width:100%' })) }, '▶'), el('button', { class: 'btn sm danger', onclick: async () => { await Rec.remove(r.id); row.remove(); } }, 'حذف')); return row; })); }).catch(() => {});
  return box;
}
function moveRow(k, p) {   // سُجّل التسميع على ولد خطأً: انقله إلى أخيه
  const sel = el('select', { 'aria-label': 'نقل إلى', style: 'min-height:40px;margin:0;flex:1' }, FAM.kids.filter(x => x.id !== k.id).map(x => el('option', { value: x.id }, x.name)));
  return el('div', { class: 'row', style: 'margin:6px 0' }, el('span', { class: 'mute' }, 'ليس ولدك هذا؟'), sel, el('button', { class: 'btn sm ghost', onclick: async () => { try { await api(`v2/kids/${k.id}/sessions/${p.sid}/move`, 'POST', { toKid: sel.value }); toast('نُقل التسميع'); route(); } catch (e) { toast(errMsg(e)); } } }, 'نقل'));
}
async function playRec(k, p, slot, i = 0) {   // يجلب التسجيل المؤقت بجلسة الأب ويشغّله
  try { const r = await fetch(`/api/v2/kids/${k.id}/sessions/${p.sid}/recording?i=${i}`, { headers: { 'X-Session': ls.get('ayah_session') || '' } }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'لا يوجد تسجيل'); const b = await r.blob(); try { if (typeof Rec !== 'undefined' && p.sid) await Rec.save({ id: `par_${p.sid}_${i}`, kidId: 'p:' + k.id, label: (p.label || 'تسميع') + (i ? ` — المقطع ${i + 1}` : ''), date: p.date || '', kind: 'parent', t: Date.now(), mime: b.type }, b); } catch (_) {} slot.replaceChildren(el('audio', { controls: true, autoplay: true, src: URL.createObjectURL(b), style: 'width:100%;margin-top:6px' })); } catch (e) { toast(errMsg(e)); }
}
async function confirmSession(k, p, ok) { try { await api(`v2/kids/${k.id}/confirm`, 'POST', { sid: p.sid, ok }); toast(ok ? 'تم التأكيد' : 'طُلبت الإعادة'); route(); } catch (e) { toast(errMsg(e)); } }
const todayAr = () => { try { return new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()); } catch (_) { return ''; } };
async function fetchRec(it, i) {   // يجلب تسجيلاً بجلسة الأب (آية، أو وحدة كلماتي/انطلاقة)
  const r = await fetch(it.habit ? `/api/v2/kids/${it.k.id}/habit-rec?habit=${it.habit}&rid=${encodeURIComponent(it.rid)}` : `/api/v2/kids/${it.k.id}/sessions/${it.sid}/recording?i=${i}`, { headers: { 'X-Session': ls.get('ayah_session') || '' } });
  if (!r.ok) throw new Error('لا يوجد تسجيل'); return r.blob();
}
function reviewBlock(kids) {   // المراجعة السريعة: شغّل الكل ← يستمع الأب ← «سمعت الكل» بضغطة واحدة؛ التسميع المعلّق بقرار صح/يعيد
  const items = [];
  kids.forEach(k => {
    (k.pending || []).forEach(p => items.push({ k, sid: p.sid, label: p.label, date: p.date, n: p.nRec || (p.hasRec ? 1 : 0), pend: true }));
    (k.recordings || []).filter(r => !(k.pending || []).some(p => p.sid === r.sid)).forEach(r => items.push({ k, sid: r.sid, label: r.label, date: r.date, n: r.n || 1, pend: false, kind: r.kind }));
    const cut = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);   // تسجيلات كلماتي وانطلاقة التي لم يسمعها الأب
    (k.skills || []).forEach(sk => (sk.recs || []).filter(r => !r.heard && r.date >= cut).forEach(r => items.push({ k, habit: sk.habit, rid: r.rid, sid: 'h:' + r.rid, label: `${sk.name}${r.label ? ': ' + r.label : ''}`, date: r.date, n: 1, pend: false })));
  });
  if (!items.length) return null;
  const heard = new Set(), audio = el('audio', { controls: true, style: 'width:100%;margin-top:8px', hidden: true }), now = el('div', { class: 'mute', style: 'margin-top:6px;min-height:1.3em' });
  const rows = new Map(), plain = items.filter(x => !x.pend), need = items.filter(x => x.n > 0);
  const bar = el('button', { class: 'btn', disabled: true }, '✓ موافق');
  const refresh = () => { rows.forEach((r, it) => r.classList.toggle('heard', heard.has(it.sid))); const all = need.length && need.every(x => heard.has(x.sid)); bar.disabled = !all; bar.classList.toggle('gold', !!all); };
  const playItem = async it => {
    for (let i = 0; i < Math.max(1, it.n); i++) {
      if (!it.n) break; now.textContent = `الآن: ${it.k.name} — ${it.label}${it.n > 1 ? ` (${i + 1}/${it.n})` : ''}`;
      let b; try { b = await fetchRec(it, i); } catch (e) { toast(`تعذّر: ${it.k.name} ${it.label}`); continue; }
      try { if (typeof Rec !== 'undefined') await Rec.save({ id: `par_${it.sid}_${i}`, kidId: 'p:' + it.k.id, label: it.label + (i ? ` — المقطع ${i + 1}` : ''), date: it.date || '', kind: 'parent', t: Date.now(), mime: b.type }, b); } catch (_) {}
      audio.hidden = false; audio.src = URL.createObjectURL(b);
      await new Promise(done => { audio.onended = done; audio.onerror = () => { toast(`تعذّر تشغيل ${it.k.name} ${it.label}`); done(); }; audio.play().catch(() => done()); });
    }
    heard.add(it.sid); refresh();
  };
  const playAll = el('button', { class: 'btn gold', onclick: async () => { playAll.disabled = true; for (const it of items) if (it.n) await playItem(it); now.textContent = 'انتهى الاستماع.'; playAll.disabled = false; } }, items.some(x => x.n) ? `▶ استمع (${items.filter(x => x.n).length})` : '');
  const listRows = items.map(it => { const r = el('div', { class: 'rvrow' }, el('div', { class: 'grow' }, el('b', {}, `${it.k.name} — ${it.kind === 'review' ? 'مراجعة: ' : ''}${it.label}`), el('div', { class: 'mute' }, it.date + (it.pend ? ' · ينتظر قرارك' : ''))),
    it.n ? el('button', { class: 'btn sm ghost', onclick: () => playItem(it) }, '▶') : el('span', { class: 'mute' }, 'بلا تسجيل'),
    it.pend ? [it.n ? '' : el('button', { class: 'btn sm', onclick: () => confirmSession(it.k, { sid: it.sid }, true) }, '✓ صح'), el('button', { class: 'btn sm ghost', onclick: () => confirmSession(it.k, { sid: it.sid }, false) }, '↻ يعيد')] : ''); rows.set(it, r); return r; });
  bar.onclick = async () => { bar.disabled = true; try { const hb = new Map(); for (const it of need) { if (it.habit) { const key = it.k.id + '|' + it.habit; hb.set(key, [...(hb.get(key) || []), it.rid]); continue; } await api(it.pend ? `v2/kids/${it.k.id}/confirm` : `v2/kids/${it.k.id}/sessions/${it.sid}/heard`, 'POST', it.pend ? { sid: it.sid, ok: true } : {}); }
      for (const [key, rids] of hb) { const [kid, habit] = key.split('|'); await api(`v2/kids/${kid}/habit-heard`, 'POST', { habit, rids }); } toast('تم'); blockEl.replaceWith(el('div', { class: 'chip ok glnone' }, ic('check', ''), 'تم التأكيد')); } catch (e) { toast(errMsg(e)); bar.disabled = false; } };
  refresh();
  const blockEl = el('div', { class: 'review' }, items.some(x => x.n) ? playAll : '', now, audio, ...listRows, need.length ? el('div', { class: 'stickybar' }, bar) : '');
  return blockEl;
}
const HLAB = { ayah: 'آية', word: 'كلمات', read: 'قراءة', read_en: 'قراءة EN' };
function kidHome(k, i, hs, hDone) {   // بطاقة واحدة لكل ولد: حالته، ثم «▶ استمع» و«✓ موافق» أمامه مباشرة
  const d = hDone(k), n = hs(k).length, st = d.length === n ? 'ok' : d.length ? 'part' : 'none', rv = reviewBlock([k]), pts = k.points || {};
  return el('div', { class: 'card kidhome ' + st },
    el('div', { class: 'row tap', onclick: () => go('kid/' + k.id) }, avatar(k.name, i), el('div', { class: 'grow' }, el('h2', { style: 'margin:0' }, k.name), el('div', { class: 'glchips' }, hs(k).map(h => el('span', { class: 'chip ' + (d.includes(h) ? 'ok' : 'gray') }, d.includes(h) ? ic('check', '') : '○', HLAB[h] || h)))),
      el('div', { class: 'glst' }, el('b', {}, `${d.length}/${n}`), el('span', {}, st === 'ok' ? 'أنجز' : st === 'part' ? 'جزئي' : 'لم يبدأ'))),
    rv || el('div', { class: 'mute glnone' }, 'لا تسجيلات بانتظارك'),
    el('div', { class: 'mute', style: 'font-size:.8rem;margin-top:6px' }, `${k.streak} يوم متواصل · ${k.memorized} آية محفوظة · ${Math.round(pts.points || 0)} نقطة`));
}
function homeTab() {
  guardianShell('home', 'الرئيسية', f => {
    if (!f.kids.length) return empty('seed', 'أضف ولدك الأول', 'أكمل رحلة الإعداد لتبدأ العادات.', el('button', { class: 'btn', onclick: () => { ls.set('ayah_j', '1'); route(); } }, 'إكمال الإعداد'));
    const hs = k => (k.habits && k.habits.length ? k.habits : ['ayah']), hDone = k => hs(k).filter(h => (k.habitsDone || {})[h] || (h === 'ayah' && k.newToday));
    const allDone = k => hDone(k).length === hs(k).length, done = f.kids.filter(allDone).length;
    return el('div', {}, el('div', { class: 'hero' }, el('div', { class: 'ringwrap' }, ring(done, f.kids.length, `${done}/${f.kids.length}`), el('div', {}, el('div', { class: 'mute' }, todayAr()), el('h1', { style: 'margin:2px 0' }, f.family.name), el('div', { class: 'mute' }, done === f.kids.length ? 'أنجز الجميع اليوم، ما شاء الله' : 'أنجزوا عاداتهم اليوم')))),
      ...(checklistCard(f) ? [checklistCard(f)] : []), ...f.kids.map((k, i) => kidHome(k, i, hs, hDone)));
  });
}
function kidsTab() {
  guardianShell('kids', 'الأولاد', f => el('div', {}, f.kids.length ? f.kids.map((k, i) => el('div', { class: 'card tap', onclick: () => go('kid/' + k.id) },
    el('div', { class: 'row' }, avatar(k.name, i), el('div', { class: 'grow' }, el('h2', { style: 'margin:0' }, k.name, k.self ? ' (أنت)' : ''), el('div', { class: 'mute' }, `${k.age} سنة · ${(k.habits || []).length} عادة`)), k.self ? '' : inviteChip(k)))) : empty('users', 'لا يوجد أولاد بعد', 'أضف ولدك الأول لتبدأ.'),
    f.kids.length >= 8 ? el('p', { class: 'mute' }, 'وصلت إلى الحد الأقصى (8 أعضاء). افتح عضواً واحذفه لإضافة آخر.') : el('button', { class: 'btn', onclick: () => go('kid/new') }, ic('plus'), 'إضافة ولد'),
    ME.selfKidId ? '' : el('div', { class: 'card', style: 'margin-top:12px' }, el('h2', {}, 'خطتي أنا'), el('p', { class: 'mute' }, 'احفظ واقرأ أنت أيضاً بحسابك نفسه: تظهر لك خطة يومية بالنقاط نفسها.'),
      el('button', { class: 'btn gold', onclick: async () => { try { const r = await api('v2/self', 'POST', {}); await refreshMe(); toast('أُضيفت خطتك'); go('kid/' + r.kidId); } catch (e) { toast(errMsg(e)); } } }, 'أحفظ وأقرأ أنا أيضاً'))));
}
function habitsTab() {
  guardianShell('habits', 'العادات', f => el('div', {},
    el('div', { class: 'card' }, el('div', { class: 'row' }, el('div', { class: 'avatar av0' }, ic('habits')), el('div', { class: 'grow' }, el('h2', { style: 'margin:0' }, 'آية اليوم'), el('div', { class: 'mute' }, 'استماع وترديد وتسميع في صفحة المصحف، ومراجعة متباعدة'))),
      f.kids.length ? el('div', { style: 'margin-top:8px' }, f.kids.map(k => el('div', { class: 'sw' }, el('span', {}, k.name), el('span', { class: 'chip ' + ((k.habits || []).includes('ayah') ? 'ok' : 'gray') }, (k.habits || []).includes('ayah') ? 'مُسندة' : 'غير مُسندة')))) : el('p', { class: 'mute' }, 'أضف ولداً أولاً.')),
    el('div', { class: 'card' }, el('div', { class: 'row' }, el('div', { class: 'avatar av2' }, ic('star')), el('div', { class: 'grow' }, el('h2', { style: 'margin:0' }, 'كلماتي'), el('div', { class: 'mute' }, 'حفظ كلمة إنجليزية يومياً بمراجعة متباعدة')), el('span', { class: 'chip gray' }, 'قريباً'))),
    el('p', { class: 'mute' }, 'تُسنَد العادات لكل ولد من صفحته، وتُضاف عادات جديدة لاحقاً: جدول الضرب والقراءة.')));
}
function progressTab() {
  guardianShell('progress', 'التقدّم', f => f.kids.length ? el('div', {}, f.kids.map((k, i) => {
    const p = k.points || {};
    return el('div', { class: 'card' }, el('div', { class: 'row' }, avatar(k.name, i), el('div', { class: 'grow' }, el('h2', { style: 'margin:0' }, k.name), el('div', { class: 'mute' }, k.finished ? 'أتمّ خطته' : `الآية التالية: ${k.current}`))),
      el('div', { class: 'dots' }, k.last14.map(on => el('i', { class: 'dot' + (on ? ' on' : '') }))),
      el('div', { class: 'stats' }, [[k.streak, 'متواصلة'], [k.memorized, 'محفوظ'], [k.weekNew + '/7', 'الأسبوع']].map(([v, l]) => el('div', { class: 'stat' }, el('b', {}, v), el('span', {}, l)))),
      k.avgNewSecs ? el('p', { class: 'mute' }, `متوسط درس الآية الجديدة: ${(k.avgNewSecs / 60).toFixed(1)} دقيقة (آخر 7 دروس)`) : '',
      el('div', { style: 'margin-top:10px' }, el('div', { class: 'row sb' }, el('span', { class: 'mute' }, 'نقاط الدورة'), el('b', {}, `${Math.round(p.points)} / ${p.maxPoints}`)), el('div', { class: 'bar' }, el('i', { style: `width:${Math.min(100, Math.round(100 * p.points / p.maxPoints))}%` })),
        weekBars(k.recent || []), p.mode !== 'none' ? el('div', { class: 'mute' }, `يستحق حتى الآن: ${p.earned} من ${p.amount} ريال`) : el('p', { class: 'mute' }, 'لم تُحدَّد مكافأة بعد (من صفحة الولد).')));
  })) : empty('chart', 'لا يوجد تقدّم بعد', 'أضف ولداً ليبدأ التقدّم بالظهور.'));
}
function profileTab() {
  guardianShell('profile', 'البروفايل', f => {
    const name = el('input', { value: f.family.name, maxlength: 40, 'aria-label': 'اسم العائلة' });
    return el('div', {}, el('div', { class: 'hero', style: 'text-align:center' }, el('div', { class: 'avatar av0', style: 'margin:0 auto 10px;width:70px;height:70px;font-size:2rem;background:#ffffff26' }, initial(f.family.name)), el('h1', {}, f.family.name),
      el('div', { class: 'mute' }, `${f.kids.length} أولاد · ${f.guardians} ${f.guardians > 1 ? 'أوصياء' : 'وصيّ'}`)),
      el('div', { class: 'card' }, el('label', {}, 'اسم العائلة'), name, el('button', { class: 'btn ghost', onclick: async () => { try { await api('v2/family', 'PUT', { name: name.value }); toast('تم الحفظ'); profileTab(); } catch (e) { toast(errMsg(e)); } } }, 'حفظ الاسم')),
      el('div', { class: 'card' }, el('h2', {}, 'الأولاد'), f.kids.length ? f.kids.map((k, i) => el('div', { class: 'kidmini', style: 'cursor:pointer', onclick: () => go('kid/' + k.id) }, avatar(k.name, i, 40), el('div', { class: 'grow' }, el('h3', {}, k.name)), inviteChip(k))) : el('p', { class: 'mute' }, 'لا يوجد أولاد بعد.'), el('button', { class: 'btn ghost', onclick: () => go('kid/new') }, ic('plus'), 'إضافة ولد')),
      el('button', { class: 'btn ghost', onclick: () => go('guide') }, ic('book'), 'دليل الأب'),
      el('button', { class: 'btn ghost', onclick: () => go('settings') }, ic('gear'), 'الإعدادات'));
  });
}
function reminderCard() {
  const saved = ls.get('ayah_rem'), t = el('input', { type: 'time', value: saved || '06:30' }), m = el('div', { class: 'mute' }, saved ? `التذكير اليومي: ${saved}` : '');
  return el('div', { class: 'card' }, el('h2', {}, 'تذكير يومي'), t, el('button', { class: 'btn ghost', onclick: async () => { m.textContent = (await setDailyReminder(t.value)) ? `✓ سأذكّرك كل يوم ${t.value}` : 'اسمح بالإشعارات من إعدادات الجوال'; } }, saved ? 'تغيير الوقت' : 'فعّل التذكير'), m);
}
function roundsCard() {   // منبّه الجولة بعد الصلاة (إعداد الجهاز): يذكّر الولد بثبات وكلماتي وانطلاقة بعد أن يعود من المسجد
  const R = window.Rounds; if (!R) return null;
  const c = R.get(), box = el('div', { class: 'card' }), msg = el('div', { class: 'mute' });
  const save = async () => { R.set(c); const r = await R.schedule(); msg.textContent = !c.on ? 'المنبّه متوقف' : r.ok ? (r.next ? `✓ أقرب تنبيه: ${r.next.at.toLocaleString('ar', { weekday: 'long', hour: 'numeric', minute: '2-digit' })}` : '✓ فُعّل') : 'اسمح بالإشعارات من إعدادات الجوال'; };
  const draw = () => {
    const sw = el('button', { class: 'toggle' + (c.on ? ' on' : ''), 'aria-label': 'منبّه الجولة', onclick: async () => { c.on = !c.on; await save(); draw(); } });
    const city = el('select', { 'aria-label': 'المدينة', onchange: async e => { const x = R.CITIES[+e.target.value]; c.city = { name: x[0], lat: x[1], lon: x[2] }; await save(); } }, R.CITIES.map((x, i) => el('option', { value: i, selected: x[0] === c.city.name }, x[0])));
    box.replaceChildren(el('h2', {}, 'منبّه الجولة بعد الصلاة'), el('p', { class: 'mute' }, 'بعد أن يعود الولد من المسجد ينبّهه الجوال لجولة ثبات وكلماتي وانطلاقة. اختر الصلوات التي يصلّيها في المسجد.'),
      el('div', { class: 'sw' }, el('span', {}, 'تفعيل المنبّه'), sw),
      c.on ? el('div', {}, el('label', {}, 'المدينة'), city,
        R.PR.map(([k, nm]) => { const on = c.prayers.includes(k);
          return el('div', { class: 'sw' }, el('span', {}, `بعد ${nm}`), on ? el('span', { class: 'mute' }, el('input', { type: 'number', min: 10, max: 120, value: c.off[k], style: 'width:64px', 'aria-label': 'دقائق بعد الأذان', onchange: async e => { c.off[k] = Math.max(10, Math.min(120, +e.target.value || 40)); await save(); } }), ' د بعد الأذان') : '',
            el('button', { class: 'toggle' + (on ? ' on' : ''), 'aria-label': nm, onclick: async () => { c.prayers = on ? c.prayers.filter(x => x !== k) : [...c.prayers, k]; if (!c.prayers.length) c.prayers = [k]; await save(); draw(); } })); }),
        el('p', { class: 'mute' }, 'الدقائق = مدة الإقامة والصلاة والرجوع للبيت بعد وقت الأذان.')) : '', msg);
  };
  draw(); if (c.on) R.schedule().then(r => { if (r.ok && r.next) msg.textContent = `✓ أقرب تنبيه: ${r.next.at.toLocaleString('ar', { weekday: 'long', hour: 'numeric', minute: '2-digit' })}`; });
  return box;
}
function diagCard() {   // إيقاف التقارير المجهولة عن هذا الجهاز (تُرسل الأعطال ونوع الجهاز فقط، بلا نص أو صوت أو بريد)
  const off = () => ls.get('ayah_diag_off') === '1';
  const sw = el('button', { class: 'toggle' + (off() ? '' : ' on'), 'aria-label': 'تقارير الأعطال', onclick: () => { ls.set('ayah_diag_off', off() ? '0' : '1'); sw.classList.toggle('on', !off()); } });
  return el('div', { class: 'card' }, el('h2', {}, 'تقارير الأعطال'), el('p', { class: 'mute' }, 'ترسل لنا نوع الجهاز وما تعطّل فقط ليُصلَح لك ولغيرك، بلا أسماء ولا نصوص ولا صوت. أوقفها إن أحببت (يسري بعد إعادة فتح التطبيق).'), el('div', { class: 'sw' }, el('span', {}, 'إرسال تقارير الأعطال'), sw));
}
function updateCard() {   // نسخة الواجهة المعروضة + تحديث يدوي فوري (للتطبيق فقط)
  const ver = el('span', { class: 'chip gray' }, '…'), msg = el('div', { class: 'mute', style: 'margin:6px 0' });
  fetch('/bver.json', { cache: 'no-store' }).then(r => r.json()).then(j => { ver.textContent = String(j.version || '').slice(0, 8) || 'غير معروفة'; }).catch(() => { ver.textContent = 'غير معروفة'; });
  const btn = el('button', { class: 'btn ghost', onclick: async () => {
    btn.disabled = true; msg.textContent = 'جارٍ التحقق من آخر نسخة…';
    try {
      const r = String(window.liveCheck ? await window.liveCheck() : 'skip');
      if (r.startsWith('ready') && window.liveApply) { try { sessionStorage.removeItem('live_try'); } catch (_) {} msg.textContent = 'نُزّلت النسخة الجديدة، جارٍ التفعيل…'; if (await window.liveApply()) { location.href = '/'; return; } msg.textContent = 'نُزّلت النسخة الجديدة. أغلق التطبيق تماماً وافتحه لتعمل.'; }
      else msg.textContent = ({ current: 'أنت على آخر نسخة ✓', skip: 'تعذّر التحقق (لا اتصال)', disabled: 'التحديث الحي موقوف', failed: 'تعذّر تنزيل التحديث. جرّب على شبكة أفضل.', error: 'تعذّر الاتصال بالخادم' })[r.split(':')[0]] || r;
    } catch (_) { msg.textContent = 'تعذّر التحديث، حاول مرة أخرى.'; }
    btn.disabled = false;
  } }, 'تحديث الآن');
  return el('div', { class: 'card' }, el('div', { class: 'sw' }, el('b', {}, 'نسخة الواجهة'), ver), msg, btn);
}
function settingsScreen() {
  const guard = ME.account.role === 'guardian';
  const body = el('div', {},
    el('div', { class: 'card' }, el('h2', {}, 'الحساب'), el('p', { class: 'mute' }, personal() ? 'حسابك' : guard ? 'حساب أب/أم' : 'حساب ابن')),
    diagCard(),
    window.NATIVE && !(window.Coach && Coach.active(ME.selfKidId)) ? updateCard() : null,
    window.NATIVE && !(window.Coach && Coach.active(ME.selfKidId)) ? roundsCard() : null,
    window.NATIVE && !guard ? reminderCard() : null,
    el('div', { class: 'card' }, el('a', { class: 'btn ghost', href: '/privacy' }, 'سياسة الخصوصية'), el('button', { class: 'btn ghost', onclick: logout }, 'تسجيل الخروج'),
      personal() ? null : el('button', { class: 'btn danger', onclick: async () => {
        if (!(await confirmTyped(guard ? 'سيُحذف حسابك وعائلتك وكل أولادك وسجلاتهم نهائياً ولا يمكن التراجع. متابعة؟' : 'سيُفك ارتباط حسابك بملفك ويُحذف حسابك. متابعة؟'))) return;
        try { await api('v2/account', 'DELETE', { confirm: 'حذف' }); ['ayah_session', 'ayah_j'].forEach(ls.del); location.href = '/app'; } catch (e) { toast(errMsg(e)); }
      } }, guard ? 'حذف حسابي وكل بيانات العائلة' : 'حذف حسابي')));
  const solo = personal();
  mount([header('الإعدادات', solo ? {} : { back: guard ? 'profile' : 'me' }), body]); root.append(tabbar(guard ? gtabs() : STABS, solo ? 'settings' : guard ? 'profile' : 'me'));
}
async function kidForm(k) {   // نموذج تعديل بيانات الولد: يرجع قائمة عقد
  const names = await surahNames();
  const name = el('input', { value: k.name, maxlength: 30, 'aria-label': 'اسم الولد' }), age = el('select', {}, [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18].map(a => el('option', { value: a, selected: a === k.age }, `${a} سنة`)));
  const start = el('select', {}, names.map(s => el('option', { value: s.n, selected: s.n === k.start }, `${s.name} (${s.n})`)));
  const habitSet = new Set(k.habits || ['ayah']);
  const wt = el('button', { class: 'toggle' + (habitSet.has('word') ? ' on' : ''), 'aria-label': 'كلماتي', onclick: () => { habitSet.has('word') ? habitSet.delete('word') : habitSet.add('word'); wt.classList.toggle('on', habitSet.has('word')); } });
  const wordRow = CFG.kalimati ? el('div', { class: 'sw' }, el('span', {}, 'كلماتي (كلمات إنجليزية)'), wt) : el('div', { class: 'sw' }, el('span', {}, 'كلماتي (كلمات إنجليزية)'), el('span', { class: 'chip gray' }, 'قريباً'));
  const rt = el('button', { class: 'toggle' + (habitSet.has('read') ? ' on' : ''), 'aria-label': 'انطلاقة', onclick: () => { habitSet.has('read') ? habitSet.delete('read') : habitSet.add('read'); rt.classList.toggle('on', habitSet.has('read')); } });
  const readRow = CFG.talaqa ? el('div', { class: 'sw' }, el('span', {}, 'انطلاقة (القراءة العربية)'), rt) : '';
  const ret = el('button', { class: 'toggle' + (habitSet.has('read_en') ? ' on' : ''), 'aria-label': 'انطلاقة إنجليزي', onclick: () => { habitSet.has('read_en') ? habitSet.delete('read_en') : habitSet.add('read_en'); ret.classList.toggle('on', habitSet.has('read_en')); } });
  const rp0 = (k.readPages !== undefined ? k.readPages : (k.member || {}).readPages) || 0;
  const tl = el('button', { class: 'toggle' + (habitSet.has('tilawa') ? ' on' : ''), 'aria-label': 'التلاوة', onclick: () => { habitSet.has('tilawa') ? habitSet.delete('tilawa') : habitSet.add('tilawa'); tl.classList.toggle('on', habitSet.has('tilawa')); pgs.hidden = !habitSet.has('tilawa'); } });
  const pgSel = el('select', { 'aria-label': 'صفحات التلاوة اليومية' }, [1, 2, 3, 4, 5, 10].map(n => el('option', { value: n, selected: n === (rp0 || 1) }, `${n} ${n === 1 ? 'صفحة' : 'صفحات'} يومياً`)));
  const pgs = el('div', { hidden: !habitSet.has('tilawa') }, el('div', { class: 'mute' }, 'تقرأ من المصحف عدداً من الصفحات كل يوم مع التصحيح باللمس، وتُحتسب مع نقاط اليوم.'), pgSel);
  const tilRow = el('div', {}, el('div', { class: 'sw' }, el('span', {}, 'التلاوة (قراءة من المصحف)'), tl), pgs);
  const readEnRow = CFG.talaqa ? el('div', { class: 'sw' }, el('span', {}, 'انطلاقة (القراءة الإنجليزية)'), ret) : '';
  return [el('label', {}, 'الاسم'), name, el('label', {}, 'العمر'), age, el('label', {}, 'الخطة تبدأ من سورة'), start, el('div', { class: 'sw' }, el('span', {}, 'آية اليوم'), el('button', { class: 'toggle on', 'aria-label': 'آية اليوم', disabled: true })), wordRow, readRow, readEnRow, tilRow,
    el('button', { class: 'btn', onclick: async () => { try { await api('v2/kids/' + k.id, 'PUT', { name: name.value, age: +age.value, start: +start.value, habits: [...habitSet], readPages: habitSet.has('tilawa') ? +pgSel.value : 0 }); toast('تم الحفظ'); kidDetail(k.id); } catch (e) { toast(errMsg(e)); } } }, 'حفظ البيانات')];
}
function skillsCard(k) {   // مهارات الولد (كلماتي، انطلاقة): آخر 7 أيام وآخر نتيجة وتسجيلات يسمعها الأب
  const sk = k.skills || []; if (!sk.length) return '';
  const stat = s => { const l = s.last; if (!l) return 'لم يبدأ بعد'; const st = l.stats || {}, bits = [`آخر مرة ${l.date}`]; if (l.units) bits.push(s.habit === 'word' ? `${l.units} كلمات` : `${l.units} قطعة`); if (l.secs) bits.push(`${Math.max(1, Math.round(l.secs / 60))} د`);
    if (st.text) bits.push(String(st.text)); else Object.entries(st).slice(0, 3).forEach(([a, b]) => bits.push(`${a}: ${b}`)); return bits.join(' · '); };
  return el('div', { class: 'card' }, el('h2', {}, 'مهارات إضافية'), ...sk.map(s => { const slot = el('div');
    return el('div', { style: 'padding:8px 0;border-bottom:1px solid var(--line)' }, el('div', { class: 'row sb' }, el('b', {}, s.name), el('span', { class: 'row', style: 'gap:3px' }, s.days.map(d => el('i', { title: d.date, style: `width:10px;height:10px;border-radius:50%;display:inline-block;background:${d.done ? 'var(--ok,#2e7d32)' : 'var(--line,#ddd)'}` })))),
      el('div', { class: 'mute', style: 'margin:2px 0 6px' }, stat(s)),
      s.recs.length ? [el('div', { class: 'row', style: 'flex-wrap:wrap;gap:6px' }, s.recs.map(r => el('button', { class: 'btn sm ghost', onclick: () => playHabitRec(k, s.habit, r, slot) }, `▶ ${r.label || r.date}${r.secs ? ` (${r.secs}ث)` : ''}`))), slot] : el('div', { class: 'mute' }, 'لا تسجيلات بعد.')); }));
}
async function playHabitRec(k, habit, r, slot) {
  try { const x = await fetch(`/api/v2/kids/${k.id}/habit-rec?habit=${habit}&rid=${encodeURIComponent(r.rid)}`, { headers: { 'X-Session': ls.get('ayah_session') || '' } }); if (!x.ok) throw new Error((await x.json().catch(() => ({}))).error || 'لا يوجد تسجيل'); const b = await x.blob(); slot.replaceChildren(el('audio', { controls: true, autoplay: true, src: URL.createObjectURL(b), style: 'width:100%;margin-top:6px' })); } catch (e) { toast(errMsg(e)); }
}
const LEVEL_CARDS = [[1, 'مبتدئ', 'آية جديدة يومياً وحتى 3 مراجعات. مناسب للبداية والصغار.'], [2, 'ثابت', 'آيتان يومياً وحتى 5 مراجعات. لمن ثبّت عادته.'], [3, 'نشيط', '3 آيات يومياً وحتى 7 مراجعات.'], [4, 'مجتهد', '4 آيات يومياً وحتى 10 مراجعات. للأقوى حفظاً.']];
function levelCard(k) {   // مستوى الحفظ: كم آية جديدة ومراجعة كل يوم، مع تقدير زمنه من متوسط ولدك الفعلي
  const cur = k.level || 1, mins = (n, r) => { const a = k.avgNewSecs, b = k.avgReviewSecs; return a ? Math.max(1, Math.round((a * n + (b || a * .5) * Math.min(r, k.reviewsDue || r)) / 60)) : null; };
  const list = el('div', { class: 'levels' }, LEVEL_CARDS.map(([v, name, desc]) => { const per = v, rev = [0, 3, 5, 7, 10][v], m = mins(per, rev);
    return el('button', { class: 'lvl' + (v === cur ? ' on' : ''), onclick: async e => { try { await api('v2/kids/' + k.id, 'PUT', { level: v }); [...list.children].forEach(c => c.classList.remove('on')); e.currentTarget.classList.add('on'); toast('تم ضبط المستوى'); } catch (er) { toast(errMsg(er)); } } },
      el('b', {}, name), el('span', { class: 'mute' }, desc), m ? el('span', { class: 'chip' }, `≈ ${m} دقيقة يومياً (من متوسط ${k.name})`) : ''); }));
  const sg = k.suggestion, sgCard = sg && el('div', { class: 'note', style: 'margin-bottom:10px' }, el('b', {}, sg.dir === 'up' ? `اقتراح: ارفع ${k.name} إلى «${LEVEL_CARDS[sg.to - 1][1]}»` : `اقتراح: خفّف على ${k.name} إلى «${LEVEL_CARDS[sg.to - 1][1]}»`), el('div', { class: 'mute' }, sg.why + '. القرار لك.'),
    el('div', { class: 'row', style: 'margin-top:6px' }, el('button', { class: 'btn sm', onclick: async () => { try { await api('v2/kids/' + k.id, 'PUT', { level: sg.to }); toast('تم تغيير المستوى'); route(); } catch (er) { toast(errMsg(er)); } } }, 'اعتمد'),
      el('button', { class: 'btn sm ghost', onclick: async () => { try { await api('v2/kids/' + k.id, 'PUT', { dismissSuggestion: true }); toast('سنذكّرك بعد أسبوع'); route(); } catch (er) { toast(errMsg(er)); } } }, 'ليس الآن')));
  const pl = k.placement, sug = pl && LEVEL_CARDS.find(c => c[0] === pl.suggested);
  const test = el('div', { style: 'margin-top:10px' }, el('button', { class: 'btn sm ghost', onclick: () => { location.href = `/lesson/${k.id}?placement=1`; } }, 'اختبار المستوى (6 آيات «أكمل من هذه الآية»)'),
    pl ? el('div', { class: 'note', style: 'margin-top:8px' }, `آخر اختبار (${pl.date}): أكمل ${pl.passed} من ${pl.total} — يقترح التطبيق مستوى «${sug ? sug[1] : ''}». هذا يقيس ما يحفظه الآن لا طاقته؛ والقرار لك.`, pl.suggested !== cur ? el('button', { class: 'btn sm', style: 'margin-inline-start:8px', onclick: async () => { try { await api('v2/kids/' + k.id, 'PUT', { level: pl.suggested }); toast('اعتُمد المستوى'); route(); } catch (er) { toast(errMsg(er)); } } }, 'اعتمد المقترح') : '') : '');
  return el('div', { class: 'card' }, el('h2', {}, 'مستوى الحفظ'), el('p', { class: 'mute' }, 'اختر ما يناسب ولدك الآن؛ يمكنك رفعه أو خفضه في أي وقت. تُحسب نقاط الحفظ كاملة عند إتمام عدد آيات يومه.'), sgCard || '', list, test);
}
const AR_N = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const MEMO_OPTS = { ayat: [['آيات', [1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30]], 'آية', 'آيات'], lines: [['أسطر', [1, 2, 3, 5, 8, 10, 15, 20, 30, 45]], 'سطر', 'سطراً'], pages: [['صفحات', [0.5, 1, 1.5, 2, 2.5, 3]], 'صفحة', 'صفحة'] };
function memoCard(k) {   // كمية الحفظ اليومية يحدّدها الأب/المستخدم: آيات أو أسطر أو صفحات؛ يقصّ التطبيق عند نهاية آية
  let type = k.memoSet ? k.memoType : 'lines', amount = k.memoSet ? k.memoAmount : 1;
  const sum = el('div', { class: 'note', style: 'margin-top:8px' }), types = el('div', { class: 'seg' }), amts = el('div', { class: 'seg', style: 'flex-wrap:wrap' });
  const fmt = n => String(n).replace('.5', n < 1 ? '½' : ' ونصف').replace(/^0$/, '');
  const draw = () => {
    types.replaceChildren(...['ayat', 'lines', 'pages'].map(t => el('button', { class: t === type ? 'on' : '', onclick: () => { if (t === type) return; type = t; amount = MEMO_OPTS[t][0][1][0]; draw(); } }, MEMO_OPTS[t][0][0])));
    amts.replaceChildren(...MEMO_OPTS[type][0][1].map(v => el('button', { style: 'flex:0 0 22%', class: v === amount ? 'on' : '', onclick: () => { amount = v; draw(); } }, fmt(v))));
    const same = k.memoSet && k.memoType === type && k.memoAmount === amount;
    sum.replaceChildren(same && k.passage && k.passage.length ? `اليوم: ${k.passage.length} آية — من ${k.passage[0].name} ${k.passage[0].i} إلى ${k.passage[k.passage.length - 1].i}` : `الكمية: ${fmt(amount)} ${MEMO_OPTS[type][type === 'ayat' ? 2 : 1]}. تُقصّ دائماً عند نهاية آية، فقد تزيد قليلاً أو تنقص.`,
      el('div', { style: 'margin-top:6px' }, el('button', { class: 'btn sm', disabled: same, onclick: async () => { try { await api('v2/kids/' + k.id, 'PUT', { memoType: type, memoAmount: amount }); toast('تم ضبط كمية الحفظ'); route(); } catch (e) { toast(errMsg(e)); } } }, same ? 'محفوظة' : 'احفظ الكمية')));
  };
  draw();
  const mk = (title, on, fn) => { const t = el('button', { class: 'toggle' + (on ? ' on' : ''), 'aria-label': title, onclick: async () => { const v = !t.classList.contains('on'); try { await fn(v); t.classList.toggle('on', v); } catch (e) { toast(errMsg(e)); } } }); return el('div', { class: 'sw', style: 'margin-top:12px' }, el('div', {}, el('b', {}, title)), t); };
  const extra = [
    personal() && k.self ? '' : el('div', { class: 'sw', style: 'margin-top:12px' }, el('b', {}, 'نوع العضو'), el('div', { class: 'seg', style: 'margin:0' }, [['child', 'ولد'], ['adult', 'بالغ']].map(([v, t]) => el('button', { class: (k.kind || 'child') === v ? 'on' : '', onclick: async e => { try { await api('v2/kids/' + k.id, 'PUT', { kind: v, age: v === 'adult' ? Math.max(19, k.age || 30) : Math.min(18, k.age || 8) }); k.kind = v; [...e.target.parentNode.children].forEach(c => c.classList.toggle('on', c === e.target)); toast('تم'); } catch (er) { toast(errMsg(er)); } } }, t)))),
    mk('الشاشة المبسّطة (خط كبير، مناسبة للوالدة)', !!k.simple, async v => { await api('v2/kids/' + k.id, 'PUT', { simple: v }); k.simple = v; })];
  return el('div', { class: 'card' }, el('h2', {}, 'كمية الحفظ اليومية'), el('p', { class: 'mute' }, 'اختر كم يحفظ يومياً: آيات أو أسطراً من المصحف أو صفحات. يمرّ على كل آية بحلقتها، وتُحتسب النقاط كاملة عند إتمام الكمية.'), types, amts, sum, ...extra);
}
function repeatsCard(k) {   // عدد التكرارات لكل مقطع صوتي (استماعاً ثم ترديداً)
  const cur = k.repeats || 10, d = el('div', { class: 'seg' }, [[10, '10 (الأكمل)'], [7, '7'], [5, '5'], [3, '3'], [2, '2'], [1, '1 (للتجربة)']].map(([v, t]) => el('button', { class: v === cur ? 'on' : '', onclick: async e => { try { await api('v2/kids/' + k.id, 'PUT', { repeats: v }); [...d.children].forEach(c => c.classList.toggle('on', c === e.target)); toast('تم ضبط التكرار'); } catch (er) { toast(errMsg(er)); } } }, t)));
  return el('div', { class: 'card' }, el('h2', {}, 'تكرار الحلقة'), el('p', { class: 'mute' }, (personal() ? 'كم مرة تستمع ثم تردد كل مقطع من الآية. الأكمل 10.' : 'كم مرة يستمع ولدك ثم يردد كل مقطع من الآية. الأكمل 10، وللأصغر أو الآيات الطويلة اختر أقل ليقصر الدرس.')), d);
}
function speedCard(k) {   // سرعة تشغيل القارئ: تسرّع الإيقاع مع بقاء الوقفات عند علامات الوقف
  const cur = k.speed || 1, d = el('div', { class: 'seg' }, [[1, '1× (الأبطأ)'], [1.15, '1.15×'], [1.25, '1.25× (الأسرع)']].map(([v, t]) => el('button', { class: v === cur ? 'on' : '', onclick: async e => { try { await api('v2/kids/' + k.id, 'PUT', { speed: v }); [...d.children].forEach(c => c.classList.toggle('on', c === e.target)); toast('تم ضبط السرعة'); } catch (er) { toast(errMsg(er)); } } }, t)));
  return el('div', { class: 'card' }, el('h2', {}, 'سرعة القارئ'), el('p', { class: 'mute' }, personal() ? 'تسريع الصوت مع بقاء نبرته ووقفاته.' : 'تسريع الصوت مع بقاء نبرته ووقفاته. للأصغر 1×، وللأكبر 1.25× ليكون الدرس أنشط.'), d);
}
function kidDetail(id) {
  const mine = personal() && id === ME.selfKidId;
  guardianShell(mine ? 'myplan' : 'kids', mine ? 'خطتي' : 'ملف الولد', f => {
    const idx = f.kids.findIndex(x => x.id === id), k = f.kids[idx];
    if (idx < 0) return empty('users', 'غير موجود', 'ربما حُذف هذا الملف.', el('button', { class: 'btn', onclick: () => go('kids') }, 'رجوع'));
    const rw = rewardEditor(k, { onSaved: () => { toast('تم حفظ المكافأة'); kidDetail(id); } });
    const inv = el('div', { class: 'card' }, el('div', { class: 'row sb' }, el('h2', { style: 'margin:0' }, 'الدعوة'), inviteChip(k)),
      el('p', { class: 'mute' }, k.invite && k.invite.status === 'claimed' ? 'ربط ولدك حسابه بملفه.' : 'أرسل الرابط ليفتحه ولدك ويسجّل دخوله فيرتبط بملفه.'),
      k.invite && k.invite.url ? el('button', { class: 'btn', onclick: () => shareInvite(k.name, k.invite.url) }, ic('share'), 'مشاركة رابط الدعوة') : '',
      el('button', { class: 'btn ghost', onclick: async () => { if (k.invite && k.invite.status === 'claimed' && !confirm('تجديد الدعوة يفصل حساب ولدك الحالي عن ملفه. متابعة؟')) return; try { await api(`v2/kids/${k.id}/invite`, 'POST', {}); toast('جُدّدت الدعوة'); kidDetail(id); } catch (e) { toast(errMsg(e)); } } }, 'تجديد الدعوة'));
    const edit = el('div', { class: 'card' }, el('h2', {}, 'البيانات والعادات'), skeleton(1));
    kidForm(k).then(form => edit.replaceChildren(el('h2', {}, 'البيانات والعادات'), ...form)).catch(() => edit.replaceChildren(errorBox(() => kidDetail(id))));
    return el('div', {}, mine ? '' : el('div', { class: 'row', style: 'margin-bottom:12px' }, avatar(k.name, idx, 56), el('div', { class: 'grow' }, el('h1', { style: 'margin:0' }, k.name), statusChip(k))),
      mine ? surahCard(k) : '', ...(!mine && pendingBox(k) ? [pendingBox(k)] : []), mine ? '' : kidRecordingsCard(k), k.self ? '' : inv,
      mine ? '' : el('div', { class: 'card' }, el('h2', {}, 'المكافأة والنقاط'), el('p', { class: 'mute' }, 'كل يوم كامل = 100 نقطة. التطبيق لا يدفع؛ أنت تسلّم المكافأة.'), rw.node, el('button', { class: 'btn', onclick: async () => { try { await rw.save(); } catch (e) { toast(errMsg(e)); } } }, 'حفظ المكافأة')),
      mine ? '' : skillsCard(k),
      memoCard(k),
      mine ? '' : levelCard(k),
      repeatsCard(k),
      speedCard(k),
      el('div', { class: 'card' }, el('div', { class: 'sw' }, el('div', {}, el('h2', { style: 'margin:0' }, 'تسجيل التسميع'), el('div', { class: 'mute' }, mine ? 'يُسجَّل صوتك أثناء التسميع لتسمع نفسك وتحكم، وتبقى التسجيلات على جوالك 14 يوماً.' : 'يُسجَّل صوت ولدك أثناء التسميع ويبقى على جهازه 14 يوماً. وإن لم يتحقق التطبيق من تسميعه تصلك نسخة مؤقتة لتسمعها (تُحذف بعد قرارك أو بعد 72 ساعة).')),
        (() => { const t = el('button', { class: 'toggle' + (k.recordVoice !== false ? ' on' : ''), 'aria-label': 'تسجيل التسميع', onclick: async () => { const on = !t.classList.contains('on'); try { await api('v2/kids/' + k.id, 'PUT', { recordVoice: on }); t.classList.toggle('on', on); toast(on ? 'فُعّل التسجيل' : 'أُوقف التسجيل'); } catch (e) { toast(errMsg(e)); } } }); return t; })())),
      edit, mine ? '' : el('button', { class: 'btn danger', onclick: async () => { if (await confirmTyped(`حذف ${k.name} وكل سجله نهائياً؟`)) { try { await api('v2/kids/' + k.id, 'DELETE'); go('kids'); } catch (e) { toast(errMsg(e)); } } } }, 'حذف الولد'));
  }, personal() && id === ME.selfKidId ? {} : { back: 'kids' });
}
function newKid() { ls.set('ayah_j', '1'); jKids(); }

// ───── الابن ─────
const STABS = [['today', 'اليوم', 'today'], ['achv', 'إنجازي', 'star'], ['me', 'البروفايل', 'user']];
const curKid = () => ME.profiles[0] || (ME.account.role === 'guardian' && ME.selfKidId ? { kidId: ME.selfKidId, name: 'أنا' } : null);   // الأب بخطته الخاصة = ملف «أنا»   // حساب الابن = ملف واحد؛ لا تبديل بين الإخوة
function studentShell(tab, title, build, tabs) {
  const p = curKid(); if (!p) return mount([empty('mail', 'لا يوجد ملف مرتبط', 'افتح رابط الدعوة الذي أرسله لك أبوك.')], true);
  const act = '';
  mount([header(title, { actions: act }), skeleton(3)]);
  api(`v2/kids/${p.kidId}/state`).then(s => { KS = s; document.body.classList.toggle('simple', !!s.simple); root.replaceChildren(el('div', { class: 'screen' }, header(title, { actions: act }), build(s, p)), tabbar(tabs || STABS, tab)); window.scrollTo(0, 0); })
    .catch(e => { if (e.status === 401) { ls.del('ayah_session'); return boot(); } root.replaceChildren(el('div', { class: 'screen' }, header(title), errorBox(() => studentShell(tab, title, build, tabs))), tabbar(tabs || STABS, tab)); });
}
const RM = () => { try { return window.Capacitor && Capacitor.getPlatform && Capacitor.getPlatform() === 'android' && Capacitor.Plugins && Capacitor.Plugins.ReadModules || null; } catch (_) { return null; } };   // وحدتا انطلاقة والتلاوة الأصليتان (أندرويد)
const lessonUrl = (id, kind, key, extra) => `/lesson/${id}?kind=${kind}${key ? '&key=' + key : ''}${extra ? '&extra=1' : ''}`;
// احتفال الولد: خبر تثبيت الأب («ثبتت نجومك») + أول رؤية لإنجاز عادة خارجية (كلماتي/انطلاقة) أُنجزت في وحدتها
function fxToday(s, p) {
  if (!window.Fx || !p) return;
  const NM = { ayah: 'آية اليوم', word: 'كلماتي', read: 'انطلاقة', read_en: 'انطلاقة EN' }, key = 'fx_seen_' + p.kidId;
  if ((s.news || []).length) {
    const tot = s.news.reduce((a, n) => a + (n.pts || 0), 0), names = [...new Set(s.news.map(n => NM[n.habit] || n.habit))].join(' و');
    Fx.celebrate({ emoji: '🔒🌟', lock: true, title: 'أبوك سمعك!', sub: `ثبتت نجوم ${names}`, pts: tot, btn: 'الحمد لله! 🎉', onClose: () => api(`v2/kids/${p.kidId}/ack-news`, 'POST', {}).catch(() => {}) });
    return;
  }
  let seen = {}; try { seen = JSON.parse(ls.get(key) || '{}'); } catch (_) {}
  const d = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10), have = new Set(seen[d] || []), hd = s.habitsDone || {}, hp = s.habitsPending || {}, fresh = [];
  for (const h of ['word', 'read', 'read_en']) if ((hd[h] || hp[h]) && !have.has(h)) fresh.push(h);
  const first = !Object.keys(seen).length;   // أول تشغيل: لا نحتفل بما سبق
  seen = { [d]: [...have, ...fresh] }; ls.set(key, JSON.stringify(seen));
  if (first || !fresh.length) return;
  const pt = fresh.reduce((a, h) => a + ((s.habitPts || {})[h] || 0), 0), pend = fresh.some(h => hp[h] && !hd[h]);
  Fx.celebrate({ emoji: '🎉', title: `أنجزتَ ${fresh.map(h => NM[h]).join(' و')}!`, sub: s.streak > 1 ? `🔥 ${s.streak} أيام متواصلة` : 'بداية رائعة', pts: pt, pending: pend ? 'نجومك تنتظر أباك، وتثبت عندما يسمعك' : '', btn: 'يا سلام! 🎉' });
}
function todayTab(tab, tabs) {
  tab = tab || 'today';
  studentShell(tab, window.Coach && Coach.active((curKid() || {}).kidId) ? 'يومي' : tab === 'plan' ? 'خطتي' : 'اليوم', (s, p) => {
    if (window.Coach && Coach.active(p.kidId)) return Coach.card(s, {
      ayah: () => { if (s.next) location.href = lessonUrl(p.kidId, 'new'); },
      word: async () => { try { const r = await api(`v2/kids/${p.kidId}/habit-token?habit=word`); location.href = (window.HU || (x => x))(r.url); } catch (e) { toast(errMsg(e)); } },
      read: async () => { try { const r = await api(`v2/kids/${p.kidId}/habit-token?habit=read`); if (RM()) { await RM().openReading({ url: r.url }); location.reload(); return; } location.href = (window.HU || (x => x))(r.url); } catch (e) { toast(errMsg(e)); } } }, {
      reviews: (s.reviews || []).map(u => ({ label: `راجع: ${u.name} ${u.i}`, fn: () => { location.href = lessonUrl(p.kidId, 'review', u.key); } })),
      pending: (s.pending || []).map(x => ({ date: x.date, label: x.label, hasRec: x.hasRec, n: x.nRec || 1,
        play: (slot, i) => playRec({ id: p.kidId }, x, slot, i), judge: ok => confirmSession({ id: p.kidId }, x, ok) })) });
    const pts = s.points || {}, cards = [];
    const srOk = !!(window.SpeechRecognition || window.webkitSpeechRecognition) || window.NATIVE;
    if (!srOk) cards.push(el('div', { class: 'note', style: 'margin-bottom:12px' }, 'هذا المتصفح لا يدعم سماع التسميع بالصوت. افتح ثبات من Chrome (أندرويد أو كمبيوتر) أو من تطبيق ثبات، وإلا سيحتاج تسميعك إلى أن يسمعك أبوك ويؤكد.'));
    cards.push(el('div', { class: 'hero' }, el('div', { class: 'ringwrap' }, ring(Math.round(pts.pointsToday), 100, Math.round(pts.pointsToday)),
      el('div', {}, el('div', { class: 'mute' }, `السلام عليكم يا ${s.name}`), el('h1', { style: 'margin:2px 0' }, `نقاط اليوم: ${Math.round(pts.pointsToday)} من 100`), el('div', { class: 'mute' }, `${s.streak} ${s.streak === 1 ? 'يوم متواصل' : 'أيام متواصلة'}`)))));
    const hs = s.habits || [], hd = s.habitsDone || {}, hp = s.habitPts || {}, chips = [];
    if (!s.finished) chips.push(['hb-ayah', 'آية اليوم', !!s.newToday, hp.ayah]);
    if (hs.includes('word') && CFG.kalimati) chips.push(['hb-word', 'كلماتي', !!hd.word, hp.word]);
    if (hs.includes('read') && CFG.talaqa) chips.push(['hb-read', 'انطلاقة', !!hd.read, hp.read]);
    if (hs.includes('read_en') && CFG.talaqa) chips.push(['hb-read_en', 'انطلاقة EN', !!hd.read_en, hp.read_en]);
    const hpend = s.habitsPending || {}, pendOf = id => hpend[id.replace('hb-', '')] || (id === 'hb-ayah' && (s.pending || []).length > 0 && !hd.ayah);
    try { fxToday(s, p); } catch (_) {}
    try { if (window.Rounds && window.NATIVE && Rounds.get().on) Rounds.schedule(s.habits); } catch (_) {}
    if (pts.pendingToday) cards.push(el('div', { class: 'pendnote' }, `⏳ ${pts.pendingToday} نقطة بانتظار أبيك لتثبت`));
    if (chips.length > 1) cards.push(el('div', { class: 'hstrip' }, chips.map(([id, nm, dn, pt]) => el('button', { class: 'hchip' + (dn ? ' done' : '') + (!dn && pendOf(id) ? ' pend' : ''), 'aria-label': nm + (dn ? ' منجز' : ' غير منجز'), onclick: () => { const t = document.getElementById(id); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, el('span', { class: 'hm' }, dn ? '✓' : pendOf(id) ? '⏳' : '○'), nm, pt != null ? el('span', { class: 'hpt' }, `${dn ? pt : 0}/${pt}`) : '')), el('div', { class: 'mute hcount' }, `أنجزتَ ${chips.filter(c => c[2]).length} من ${chips.length} · ${chips.reduce((a, c) => a + (c[2] ? (c[3] || 0) : 0), 0)} نقطة من 100`)));
    if (!s.finished) {
      if (s.newToday) cards.push(el('div', { class: 'card', id: 'hb-ayah' }, el('div', { class: 'row' }, el('div', { class: 'avatar av0' }, ic('check')), el('div', { class: 'grow' }, el('h2', { style: 'margin:0' }, 'أحسنت! أتممت آية اليوم'), el('div', { class: 'mute' }, s.pending.length ? 'بانتظار تأكيد أبيك' : 'ثبّتها بالتدريب إن أردت'))),
        s.target > 1 && (s.passage || []).filter(x => x.done).length > 1 ? el('button', { class: 'btn gold', onclick: () => { location.href = lessonUrl(p.kidId, 'link'); } }, `اربط مقطع اليوم (${(s.passage || []).filter(x => x.done).length} آيات)`) : '',
        s.todayUnit ? el('button', { class: 'btn ghost', onclick: () => { location.href = lessonUrl(p.kidId, 'practice'); } }, `درّب ${s.todayUnit.name} ${s.todayUnit.i}`) : '',
        s.next && s.todayCount < Math.max(4, (s.target || 1) + 3) ? el('button', { class: 'btn gold', onclick: () => { location.href = lessonUrl(p.kidId, 'new', null, true); } }, `آية إضافية: ${s.next.name} ${s.next.i}`) : ''));
      else cards.push(el('div', { class: 'ayahcard', id: 'hb-ayah' }, el('div', { class: 'tag' }, `آية اليوم${s.target > 1 ? ` (${s.todayCount + 1} من ${s.target})` : ''} · سورة ${s.next.name} — ${s.next.i}`), el('div', { class: 'q' }, s.next.t), el('button', { class: 'btn gold', onclick: () => { location.href = lessonUrl(p.kidId, 'new'); } }, 'ابدأ الآن')));
    } else cards.push(empty('star', 'ما شاء الله! أتممت خطتك', 'اطلب من أبيك خطة جديدة.'));
    if ((s.habits || []).includes('word') && CFG.kalimati) {   // كلماتي (كلماتي): تُفتح برمز موقّع قصير العمر، والإنجاز يصلنا تلقائياً
      const wd = s.habitsDone && s.habitsDone.word;
      cards.push(el('div', { class: 'card', id: 'hb-word' }, el('div', { class: 'row' }, el('div', { class: 'avatar av2' }, wd ? ic('check') : ic('star')), el('div', { class: 'grow' }, el('h2', { style: 'margin:0' }, 'كلماتي'), el('div', { class: 'mute' }, wd ? 'أحسنت! أتممت كلمات اليوم' : 'تعلّم كلمات إنجليزية جديدة وراجع السابقة'))),
        el('button', { class: wd ? 'btn ghost' : 'btn gold', onclick: async () => { try { const r = await api(`v2/kids/${p.kidId}/habit-token?habit=word`); location.href = (window.HU || (x => x))(r.url); } catch (e) { toast(errMsg(e)); } } }, wd ? 'راجع مرة أخرى' : 'ابدأ كلماتي')));
    }
    if ((s.habits || []).includes('read') && CFG.talaqa) {   // انطلاقة (طلاقة): الوحدة تقيس قراءة الولد بنفسها وتبلّغنا بالإنجاز
      const rd = s.habitsDone && s.habitsDone.read;
      cards.push(el('div', { class: 'card', id: 'hb-read' }, el('div', { class: 'row' }, el('div', { class: 'avatar av2' }, rd ? ic('check') : ic('star')), el('div', { class: 'grow' }, el('h2', { style: 'margin:0' }, 'انطلاقة'), el('div', { class: 'mute' }, rd ? 'أحسنت! أتممت انطلاقة اليوم' : 'اقرأ قطعة بصوت عالٍ وسيسمعك التطبيق'))),
        el('button', { class: rd ? 'btn ghost' : 'btn gold', onclick: async () => { try { const r = await api(`v2/kids/${p.kidId}/habit-token?habit=read`); if (RM()) { await RM().openReading({ url: r.url }); location.reload(); return; } location.href = (window.HU || (x => x))(r.url); } catch (e) { toast(errMsg(e)); } } }, rd ? 'اقرأ مرة أخرى' : 'ابدأ القراءة')));
    }
    if ((s.habits || []).includes('read_en') && CFG.talaqa) {   // انطلاقة بالإنجليزية: مهارة منفصلة بإنجازها الخاص
      const re = s.habitsDone && s.habitsDone.read_en;
      cards.push(el('div', { class: 'card', id: 'hb-read_en' }, el('div', { class: 'row' }, el('div', { class: 'avatar av2' }, re ? ic('check') : ic('star')), el('div', { class: 'grow' }, el('h2', { style: 'margin:0' }, 'انطلاقة (إنجليزي)'), el('div', { class: 'mute' }, re ? 'Great! أتممت قراءة اليوم' : 'اقرأ قطعة إنجليزية بصوت عالٍ وسيسمعك التطبيق'))),
        el('button', { class: re ? 'btn ghost' : 'btn gold', onclick: async () => { try { const r = await api(`v2/kids/${p.kidId}/habit-token?habit=read_en`); if (RM()) { await RM().openReading({ url: r.url }); location.reload(); return; } location.href = (window.HU || (x => x))(r.url); } catch (e) { toast(errMsg(e)); } } }, re ? 'اقرأ مرة أخرى' : 'ابدأ القراءة بالإنجليزية')));
    }
    if ((s.habits || []).includes('tilawa') && s.reading && s.reading.target) {   // تلاوة اليوم: صفحات المصحف بعدد يومي
      const r = s.reading;
      if (RM() && window.TILAWA_LOCK !== false) {   // التلاوة مقفلة في تطبيق أندرويد مؤقتاً حتى يُحلّ انقطاع الاستماع (قرار المالك 2026-11-21)؛ الويب لا يتأثر
        cards.push(el('div', { class: 'card', id: 'hb-tilawa' }, el('div', { class: 'row' }, el('div', { class: 'avatar av2' }, '🔒'), el('div', { class: 'grow' }, el('h2', { style: 'margin:0' }, 'التلاوة مقفلة مؤقتاً'), el('div', { class: 'mute' }, 'نحسّن الاستماع ونعود إليها قريباً إن شاء الله')))));
      } else
      cards.push(el('div', { class: r.complete ? 'card' : 'ayahcard', id: 'hb-tilawa' }, el('div', { class: 'row' }, el('div', { class: 'avatar av2' }, r.complete ? ic('check') : ic('star')), el('div', { class: 'grow' }, el('h2', { style: 'margin:0' }, r.complete ? 'أتممت تلاوة اليوم' : `تلاوة اليوم: ${AR_N(r.done)} من ${AR_N(r.target)} صفحات`), el('div', { class: 'mute' }, r.complete ? 'بارك الله لك' : 'اقرأ الصفحة ثم اضغط «أتممتها»'))),
        el('button', { class: r.complete ? 'btn ghost' : 'btn gold', onclick: async () => { if (RM()) { try { const sv = await api('v2/kids/' + p.kidId + '/state'); await RM().openTilawa({ kid: p.kidId, sess: (() => { try { return localStorage.getItem('ayah_session') || ''; } catch (_) { return ''; } })(), origin: 'https://thabat.wardyat.net', page: +sv.readPage || 1 }); location.reload(); } catch (e) { toast(errMsg(e)); } return; } location.href = lessonUrl(p.kidId, 'tilawa'); } }, r.complete ? 'اقرأ المزيد' : 'ابدأ التلاوة')));
    }
    if (s.reviews.length) cards.push(el('div', { class: 'card' }, el('h2', {}, 'مراجعة اليوم'), s.reviews.map(u => el('button', { class: 'btn ghost', onclick: () => { location.href = lessonUrl(p.kidId, 'review', u.key); } }, `راجع: ${u.name} ${u.i}`))));
    if (tab === 'plan') cards.push(el('button', { class: 'btn ghost', onclick: () => go('kid/' + p.kidId) }, 'إعدادات خطتي'));
    return el('div', {}, cards);
  }, tabs);
}
const weekBars = recent => el('div', { class: 'week' }, recent.map(d => { let l = ''; try { l = new Date(d.date + 'T00:00:00Z').toLocaleDateString('ar', { weekday: 'short', timeZone: 'UTC' }); } catch (_) {}
  return el('div', { class: 'b' }, el('span', { class: 'v' }, Math.round(d.pts)), el('i', { style: `height:${Math.max(4, Math.round(d.pts * 0.62))}px;${d.pts ? '' : 'background:var(--line)'}` }), el('span', { class: 'd' }, l)); }));
function recordingsCard() {   // تسجيلاتي: محفوظة على هذا الجهاز فقط 14 يوماً
  const box = el('div', { class: 'card' }, el('h2', {}, 'تسجيلاتي'), el('p', { class: 'mute' }, 'تُحفظ على هذا الجهاز فقط 14 يوماً ثم تُحذف.'));
  const p = curKid(); if (!p || typeof Rec === 'undefined' || !Rec.supported()) return '';
  Rec.purge().catch(() => {}).then(() => Rec.list(p.kidId)).then(list => {
    if (!list.length) { box.append(el('p', { class: 'mute' }, 'لا توجد تسجيلات بعد.')); return; }
    list.forEach(r => { const row = el('div', { class: 'kidmini' }, el('div', { class: 'grow' }, el('h3', {}, r.label), el('div', { class: 'mute' }, r.date)),
      el('button', { class: 'btn sm ghost', onclick: () => { const a = el('audio', { controls: true, autoplay: true, src: URL.createObjectURL(r.blob), style: 'width:100%' }); row.after(a); } }, '▶'),
      el('button', { class: 'btn sm danger', onclick: async () => { await Rec.remove(r.id); row.remove(); } }, 'حذف')); box.append(row); });
  }).catch(() => box.append(el('p', { class: 'mute' }, 'تعذّر قراءة التسجيلات.')));
  return box;
}
function achvTab() {
  studentShell('achv', 'إنجازي', s => {
    const pts = s.points || {};
    return el('div', {}, el('div', { class: 'card' }, el('div', { class: 'stats' }, [[s.memorized, 'آية محفوظة'], [s.streak, 'أيام متواصلة'], [s.weekNew + '/7', 'هذا الأسبوع']].map(([v, l]) => el('div', { class: 'stat' }, el('b', {}, v), el('span', {}, l)))), el('div', { class: 'dots' }, s.last14.map(on => el('i', { class: 'dot' + (on ? ' on' : '') })))),
      el('div', { class: 'card' }, el('h2', {}, 'نقاط آخر 7 أيام'), el('p', { class: 'mute' }, 'اليوم الكامل = 100 نقطة'), weekBars(s.recent || [])),
      recordingsCard(),
      el('div', { class: 'card' }, el('h2', {}, 'نقاط هذه الدورة'), el('div', { class: 'pts' }, el('b', {}, Math.round(pts.points)), el('span', { class: 'mute' }, `من ${pts.maxPoints}`)), el('div', { class: 'bar' }, el('i', { style: `width:${Math.min(100, Math.round(100 * pts.points / pts.maxPoints))}%` })),
        pts.mode !== 'none' && pts.showMoney ? el('p', { class: 'mute' }, `مكافأتك حتى الآن: ${pts.earned} من ${pts.amount} ريال`) : el('p', { class: 'mute' }, 'استمر كل يوم لتصل إلى أعلى نقاطك.')));
  });
}
function meTab() {
  studentShell('me', 'البروفايل', (s, p) => el('div', {}, el('div', { class: 'hero', style: 'text-align:center' }, el('div', { class: 'avatar av0', style: 'margin:0 auto 10px;width:70px;height:70px;font-size:2rem;background:#ffffff26' }, initial(s.name)), el('h1', {}, s.name), el('div', { class: 'mute' }, `عائلة ${p.family}`)),
    window.NATIVE ? reminderCard() : '', el('button', { class: 'btn ghost', onclick: () => go('settings') }, ic('gear'), 'الإعدادات')));
}

// ───── التوجيه والإقلاع ─────

// ───── دليل الأب: كيف تدير أولادك برحلة تعليمية ─────
const GUIDE = [
  ['ابدأ في خمس دقائق', ['أضف ولدك باسمه وعمره فقط، فالخطة تُضبط بحسب عمره.', 'حدّد المكافأة إن أردت، أو تجاوزها وعُد لها لاحقاً من صفحته.', 'أرسل له رابط الدعوة من جواله، فيفتحه ويسجّل دخوله ويرتبط بملفه تلقائياً.', 'اجلس معه في أول يوم مدة خمس دقائق ليرى أن الأمر خفيف وليس عبئاً.']],
  ['أول ثلاثة أيام: اجلس بجانبه', ['دعه يستمع للآية ويردد خلف القارئ كما في الحلقة، ولا تكثر التصحيح.', 'امدح التزامه قبل إتقانه: «جاء وقتك وبدأتَ بنفسك» أنفع من «أخطأتَ هنا».', 'إن تعثّر في كلمة فاتركها لحلقة الغد، فالمراجعة المتباعدة تعالج الكلمات الضعيفة.', 'ثلاثة أيام متواصلة تبني العادة أكثر من يوم طويل واحد.']],
  ['كيف تؤكد التسميع', ['عندما لا يستطيع التطبيق سماع ولدك ويطلب تأكيدك، تجد بطاقة «تسميع ينتظر تأكيدك» في الرئيسية.', 'اضغط ▶ واستمع للتسجيل. إن سمعتَ الآية صحيحة فاضغط «سمعتُه وصحّ».', 'إن لم تسمع أو لم تكن الآية صحيحة فاضغط «لم أسمعه»، فيعيدها ولا تُحسب نقاطه.', 'إن سُجّل التسميع على ولد خطأً فاختر أخاه وانقله بزر «نقل».']],
  ['اليوم الفائت بلا عقاب', ['يفوت اليوم أحياناً: مرض أو سفر أو انشغال. لا تجعلها معركة.', 'يوم الراحة الأسبوعي وإجازات الشهر لا تدخل حساب النقاط، فلا يُظلَم ولدك.', 'ابدأ الغد كأن شيئاً لم يكن؛ المهم أن تعود العادة، لا أن لا تنقطع أبداً.', 'خفّف الخطة مؤقتاً إن رأيتَ ثقلاً: آية أقصر خير من ترك كامل.']],
  ['المكافأة: كيف تقدّمها وتتحدث عنها', ['قرّر المبلغ قبل بدء الشهر واشرح لولدك القاعدة: كل يوم كامل يقرّبه من المبلغ كله.', 'التطبيق يحسب ما يستحقه ولا يدفع، فسلّمه في موعده كما وعدتَه ولو كان أقل من السقف.', 'اجعل الحديث عن المكافأة تقديراً لجهده، وعن الحفظ نفسه فضلاً ونعمة، حتى لا يصير المال هو الغاية.', 'يمكنك إخفاء المبلغ عن ولدك وإظهار نقاطه فقط.']],
  ['متى ترفع الصعوبة', ['بعد أسبوعين من الالتزام السهل يمكنك البدء بسورة أطول أو آية أطول.', 'لا تقفز بولد صغير؛ الثبات على القليل أنفع من البدء بالكثير ثم الترك.', 'راقب زمن الدرس في «التقدّم»: إن طال كثيراً فالخطة أثقل مما ينبغي.', 'غيّر سورة البداية من صفحة الولد متى شئت.']],
  ['بعد الشهر الأول', ['اجلس مع ولدك وراجعوا معاً ما حفظ وكم يوماً التزم، وهنّئه.', 'سلّمه مكافأته، ثم اتفقوا على هدف الشهر التالي.', 'أضف عادة ثانية حين تثبت الأولى، فلا تحمّله عادتين في أسبوع واحد.', 'ثباتك أنت في المتابعة أهم من أي إعداد في التطبيق.']],
];
function guideScreen() {
  const idx = +(here().split('/')[1] || -1);
  if (idx >= 0 && GUIDE[idx]) { const [t, pts] = GUIDE[idx];
    mount([header(t, { back: 'guide' }), el('div', { class: 'card' }, el('ol', { style: 'margin:0;padding-inline-start:20px;line-height:2' }, pts.map(x => el('li', {}, x)))),
      idx < GUIDE.length - 1 ? el('button', { class: 'btn', onclick: () => go('guide/' + (idx + 1)) }, 'التالي: ' + GUIDE[idx + 1][0]) : el('button', { class: 'btn', onclick: () => go('home') }, 'إلى الرئيسية')]); root.append(tabbar(gtabs(), 'profile')); return; }
  mount([header('دليل الأب', { back: 'profile' }), el('p', { class: 'lead' }, 'سبع بطاقات قصيرة تعينك على إدارة رحلة أولادك بهدوء.'), GUIDE.map(([t, pts], i) => el('div', { class: 'card tap', onclick: () => go('guide/' + i) }, el('div', { class: 'row' }, el('div', { class: 'avatar av' + (i % 5) }, i + 1), el('div', { class: 'grow' }, el('h2', { style: 'margin:0' }, t), el('div', { class: 'mute' }, pts[0]))))) ]);
  root.append(tabbar(gtabs(), 'profile'));
}
function checklistCard(f) {   // «ابدأ في 5 دقائق»: تظهر حتى تكتمل
  const k = f.kids, steps = [['سمِّ العائلة', true, () => go('profile')], ['أضف ولداً', k.length > 0, () => go('kid/new')], ['حدّد المكافأة', k.some(x => x.points && x.points.mode !== 'none'), () => k[0] ? go('kid/' + k[0].id) : go('kid/new')],
    ['أرسل الدعوة وليرتبط ولدك', k.some(x => x.invite && x.invite.status === 'claimed'), () => k[0] ? go('kid/' + k[0].id) : go('kid/new')], ['أول درس لولدك', k.some(x => x.memorized > 0 || x.streak > 0), () => go('guide/0')]];
  if (ls.get('ayah_chk_done') || steps.every(x => x[1])) { if (steps.every(x => x[1])) ls.set('ayah_chk_done', '1'); return null; }
  const done = steps.filter(x => x[1]).length;
  return el('div', { class: 'card' }, el('div', { class: 'row sb' }, el('h2', { style: 'margin:0' }, 'ابدأ في 5 دقائق'), el('span', { class: 'chip' }, `${done}/5`)), el('div', { class: 'bar' }, el('i', { style: `width:${done * 20}%` })),
    steps.map(([t, ok, fn]) => el('div', { class: 'sw tap', style: 'cursor:pointer', onclick: fn }, el('span', { style: ok ? 'color:var(--mute);text-decoration:line-through' : 'font-weight:700' }, t), ok ? el('span', { class: 'chip ok' }, ic('check', '')) : el('span', { class: 'chip warn' }, 'الآن'))),
    el('button', { class: 'link', onclick: () => go('guide') }, 'اقرأ دليل الأب'));
}
function surahCard(k) {   // أول ما في «خطتي»: أي سورة أحفظ؟ (المصحف كله)
  const sel = el('select', { 'aria-label': 'السورة' }), msg = el('div', { class: 'mute' });
  surahNames().then(names => sel.append(...names.map(s => el('option', { value: s.n, selected: s.n === k.start }, `${s.n}. ${s.name}`)))).catch(() => { msg.textContent = 'تعذّر تحميل السور'; });
  return el('div', { class: 'card' }, el('h2', {}, 'السورة التي أحفظها'), sel,
    el('button', { class: 'btn gold', onclick: async () => { try { const r = await api('v2/kids/' + k.id, 'PUT', { start: +sel.value }); k.start = +sel.value; msg.textContent = r.next ? `✓ آيتك التالية: ${r.next.name} ${r.next.i}` : '✓ حُفظت (أتممت هذه السورة)'; } catch (e) { msg.textContent = errMsg(e); } } }, 'ابدأ هذه السورة'), msg);
}
function myProgress() {   // تقدّمي: درجاتي وحفظي وصوتي
  studentShell('mine', 'تقدّمي', s => el('div', {},
    Coach.history(),
    el('div', { class: 'card' }, el('h2', {}, 'حفظي'), el('div', { class: 'stats' }, [[s.memorized, 'آية محفوظة'], [s.streak, 'أيام متواصلة'], [s.weekNew + '/7', 'هذا الأسبوع']].map(([v, l]) => el('div', { class: 'stat' }, el('b', {}, v), el('span', {}, l)))),
      s.next ? el('p', { class: 'mute' }, `الآية التالية: ${s.next.name} ${s.next.i}`) : ''),
    recordingsCard()), gtabs());
}
function guardianRoute() {
  if (trial() && (here() === 'to-me' || here() === 'to-kids')) return Coach.setMode(here() === 'to-me' ? 'me' : 'guardian');   // تبويبا الانتقال بين الوضعين
  if (personal() && !['plan', 'myplan', 'mine', 'settings'].includes(here())) history.replaceState(null, '', '#/plan');
  if (trial() && !personal() && here() === 'plan') history.replaceState(null, '', '#/home');
  if (personal() && here() === 'myplan') return kidDetail(ME.selfKidId);
  if (personal() && here() === 'mine') return myProgress();
  const h = here(), m = /^kid\/(.+)$/.exec(h);
  if (h === 'guide' || /^guide\/\d+$/.test(h)) return guideScreen();
  if (m && m[1] === 'new') return newKid();
  if (m) return kidDetail(m[1]);
  if (h === 'plan') return ME.selfKidId ? todayTab('plan', gtabs()) : homeTab();
  ({ home: homeTab, kids: kidsTab, habits: habitsTab, progress: progressTab, profile: profileTab, settings: settingsScreen }[h] || homeTab)();
}
function route() {
  if (!ME) return;
  const ob = ME.onboarding;
  if (ME.account.role !== 'student' && (ob === 'family' || ob === 'kid' || ls.get('ayah_j'))) return journey();
  if (ob === 'invite') return iAmKid();
  if (ME.account.role === 'guardian') return guardianRoute();
  if (here() === 'settings') return settingsScreen();
  ({ today: todayTab, achv: achvTab, me: meTab }[here()] || todayTab)();
}
async function boot() {
  for (let i = 0; i < 3; i++) { try { CFG = await api('auth/config'); break; } catch (_) { if (i === 2) CFG = { google: true, apple: true, reviewer: false, cfgFailed: true }; else await new Promise(r => setTimeout(r, 700 * (i + 1))); } }   // فشل جلب الإعداد لا يعني «غير مفعّل»: نعيد المحاولة ثم نُظهر الزرّين (الخادم يرفض بنفسه إن لم يكونا مفعّلين)
  const m = /^\/i\/([\w-]+)/.exec(location.pathname);
  if (m) { ls.set('ayah_invite', m[1]); ls.set('ayah_kind', 'student'); history.replaceState(null, '', '/app'); }   // معروف أنه ابن: لا نسأله «أب أم ابن؟» بعد الآن
  const jm = /^\/r\/([\w-]+)/.exec(location.pathname);
  if (jm) { ls.set('ayah_join', jm[1]); history.replaceState(null, '', '/app'); }
  const inv = ls.get('ayah_invite');
  if (!ls.get('ayah_session')) {
    if (inv) { try { return signin(await api('v2/invites/' + inv)); } catch (_) { ls.del('ayah_invite'); return inviteProblem('الدعوة غير صالحة', 'قد تكون أُلغيت أو استُخدمت. اطلب من أبيك دعوة جديدة.'); } }
    if (ls.get('ayah_join')) { ls.set('ayah_want', 'guardian'); return signin(null, 'guardian'); }
    if (await referrerInvite()) return;
    if (await deferredInvite()) return;
    if (await clipboardInvite()) return;   // جاء من رابط دعوة نُسخ للحافظة (صفحة الدعوة تنسخه عند «حمّل»): لا نسأله «من أنت؟»
    if (ls.get('ayah_kind') === 'student') return signin(null, 'student');   // جهاز ابن معروف: دخول مباشر بلا سؤال الدور
    return chooser();
  }
  try { await refreshMe(); } catch (e) { if (e.status === 401) { ls.del('ayah_session'); return boot(); } return mount([errorBox(boot)], true); }
  const want = ls.get('ayah_want'); if (want) ls.del('ayah_want');
  if (want === 'student' && !inv && !ME.account.role) { try { await api('v2/role', 'POST', { role: 'student' }); await refreshMe(); } catch (_) {} }   // اختار «أنا ابن» قبل الدخول: حسابه ابن فلا تبدأ له رحلة أب
  if (inv) return claimInvite(inv);
  if (ls.get('ayah_join')) return joinAccept(ls.get('ayah_join'));
  route();
}
window.addEventListener('coach-change', () => { if (ME && here() === 'plan') route(); });
window.addEventListener('hashchange', () => { if (ME) route(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && ME && ME.account.role === 'guardian' && !/^(kid\/|settings|myplan)/.test(here()) && !ls.get('ayah_j')) route(); });
boot();

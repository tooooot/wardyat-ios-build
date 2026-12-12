#!/usr/bin/env python3
"""معلم: رحلة الدعوة كاملة على محاكي أندرويد بالتطبيق الحقيقي.

يشغّل (كل نوع دعوة): ينشئ الخادم مدعواً تجريبياً وجلسته ← يفتح الرابط على التطبيق كما يفعل النظام ← يسجّل فيديو الشاشة
وكل نصوص الواجهة كل ~400ms (فتُلتقط الصفحة العابرة) ← يحقن جلسة المدعو (بدل نافذة Google) ← ينتظر الربط ← يحكم.
الجلسة تُحقن من الخارج عبر مصحّح WebView: لا كود اختبار داخل التطبيق ولا في نسخة المتجر.

البيئة: LAB_SECRET (سرّ المختبر)، BASE، APK، API، KINDS (مفصولة بفواصل)، OUT.
"""
import json, os, re, subprocess, sys, threading, time, urllib.request

import websocket  # pip install websocket-client

BASE = os.environ.get('BASE', 'https://moallem.wardyat.net')
SECRET = os.environ['LAB_SECRET']
APK = os.environ['APK']
API = int(os.environ.get('API', '35'))
KINDS = [k for k in os.environ.get('KINDS', 'owner-sup,owner-worker,area-shop,shop-worker').split(',') if k]
OUT = os.environ.get('OUT', 'shots'); os.makedirs(OUT, exist_ok=True)
PKG = 'net.wardyat.dalleni'
FORBID = ['هل أرسل لك أحد دعوة', 'جاءتني دعوة من معلم', 'تعذّر فتح الرابط', 'انتهت صلاحية', 'الرابط غير صالح']


def sh(*a, check=False, t=60):
    r = subprocess.run(['adb', *a], capture_output=True, text=True, timeout=t)
    return r.stdout


def http(path, method='POST'):
    req = urllib.request.Request(f'{BASE}/lab5/{SECRET}/e2e/{path}', method=method, data=b'' if method == 'POST' else None)
    req.add_header('User-Agent', 'curl/8')   # Cloudflare يرفض UA بايثون الافتراضي (403)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def focus():
    o = sh('shell', 'dumpsys', 'activity', 'activities')
    m = re.search(r'(?:topResumedActivity|mResumedActivity)=ActivityRecord\{[^ ]+ [^ ]+ ([^ }]+)', o)
    if m: return m.group(1)
    o = sh('shell', 'dumpsys', 'window')
    m = re.search(r'mCurrentFocus=.*?\{[^ ]+ [^ ]+ ([^ }]+)', o)
    return m.group(1) if m else '?'


def cdp_pages():
    pid = sh('shell', 'pidof', PKG).strip().split(' ')[0]
    socks = re.findall(r'@(webview_devtools_remote_\d+)', sh('shell', 'cat', '/proc/net/unix'))
    pick = [s for s in socks if pid and s.endswith('_' + pid)] or socks
    if not pick:
        return None
    subprocess.run(['adb', 'forward', 'tcp:9222', 'localabstract:' + pick[-1]], capture_output=True)
    with urllib.request.urlopen('http://localhost:9222/json', timeout=5) as r:
        return [p for p in json.load(r) if p.get('type') == 'page']


PROBE = r"""(function(){var ph=document.querySelector('flt-semantics-placeholder');
if(ph&&!document.querySelector('flt-semantics-host flt-semantics')){try{ph.click();ph.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));ph.dispatchEvent(new Event('focus'))}catch(e){}}
var seen={},out=[];function add(l){l=(l||'').replace(/\s+/g,' ').trim().slice(0,80);if(l&&!seen[l]){seen[l]=1;out.push(l)}}
document.querySelectorAll('[aria-label]').forEach(function(e){add(e.getAttribute('aria-label'))});
document.querySelectorAll('flt-semantics').forEach(function(e){add(e.textContent)});
return JSON.stringify({u:location.href.slice(0,140),t:out.slice(0,60),b:(document.body&&document.body.innerText||'').slice(0,240)})})()"""


def cdp_eval(expr, timeout=6):
    pages = cdp_pages()
    if not pages:
        return None
    ws = websocket.create_connection(pages[0]['webSocketDebuggerUrl'], timeout=timeout, suppress_origin=True)
    try:
        ws.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate', 'params': {'expression': expr, 'returnByValue': True}}))
        while True:
            m = json.loads(ws.recv())
            if m.get('id') == 1:
                return m.get('result', {}).get('result', {}).get('value')
    finally:
        ws.close()


class Recorder(threading.Thread):
    """يلتقط كل نصف ثانية: التركيز (أي تطبيق في المقدمة) ونصوص الواجهة. الصفحة التي تظهر ثانية تُسجَّل."""
    def __init__(self, t0):
        super().__init__(daemon=True); self.t0 = t0; self.rows = []; self.stop = False

    def run(self):
        while not self.stop:
            row = {'s': round(time.time() - self.t0, 1)}
            try:
                row['focus'] = focus()
            except Exception as e:
                row['focus'] = 'err'
            try:
                v = cdp_eval(PROBE, 3)
                row['dom'] = json.loads(v) if v else None
            except Exception as e:
                row['dom'] = None
            self.rows.append(row); time.sleep(0.25)


def text_of(row):
    d = row.get('dom') or {}
    return ' | '.join(d.get('t', [])) + ' ' + d.get('b', '')


def run_kind(kind, idx):
    res = {'kind': kind, 'api': API, 'ok': False, 'notes': []}
    d = f'{OUT}/{kind}'; os.makedirs(d, exist_ok=True)
    try:
        new = http(f'new?kind={kind}')
        if not new.get('ok'):
            res['notes'].append('الخادم رفض إنشاء الدعوة: ' + str(new)); return res
        res['inviteId'] = new['inviteId']
        wv = sh('shell', 'dumpsys', 'webviewupdate'); m = re.search(r'Current WebView package \(name, version\): \(([^,]+), ([^)]+)\)', wv); res['webview'] = m.group(2) if m else '?'
        # بداية نظيفة: التطبيق مثبّت حديثاً بلا بيانات (مدعو لم يفتح التطبيق قبلاً)
        sh('shell', 'pm', 'clear', PKG); sh('shell', 'am', 'force-stop', PKG)
        sh('shell', 'rm', '-f', '/sdcard/e2e.mp4')
        rec_p = subprocess.Popen(['adb', 'shell', 'screenrecord', '--time-limit', '170', '--bit-rate', '2500000', '/sdcard/e2e.mp4'])
        t0 = time.time(); rec = Recorder(t0); rec.start()
        url = BASE + new['link']
        # الفتح كما يفعل واتساب: نية VIEW ضمنية (يقرر النظام أي تطبيق)، مع اعتبار الدومين موثَّقاً
        sh('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-c', 'android.intent.category.BROWSABLE', '-d', url)
        # التركيز: قد يكون لحظياً «؟» أثناء الانتقال، فنعيد القراءة
        fo = '?'
        for _ in range(8):
            time.sleep(3); fo = focus()
            if fo != '?' and 'Launcher' not in fo: break
        res['focus_after_open'] = fo
        # انتظار جاهزية الواجهة (أول تشغيل بعد التثبيت: تنزيل الحزمة ثم الرسم) حتى 150 ثانية؛ زمنها نفسه قياس لتجربة المستخدم الجديد
        ready_at = None
        for _ in range(75):
            try:
                ok = cdp_eval("!!document.querySelector('flt-glass-pane, flt-semantics-placeholder')", 4)
            except Exception:
                ok = None
            if ok:
                ready_at = round(time.time() - t0, 1); break
            time.sleep(2)
        res['ui_ready_s'] = ready_at
        if ready_at is None: res['notes'].append('الواجهة لم تجهز خلال 150 ثانية من فتح الرابط')
        time.sleep(4)
        open(f'{d}/1_after_open.png', 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
        # الدخول: حقن جلسة المدعو بدل نافذة Google/Apple، ثم إعادة تحميل الواجهة كأنه عاد من نافذة الدخول
        inj = cdp_eval("localStorage.setItem('flutter.token', JSON.stringify(%s)); location.reload(); 'ok'" % json.dumps(new['token']), 8)
        res['inject'] = inj
        t_inj = time.time() - t0
        bound_at = None
        for _ in range(45):
            time.sleep(2)
            st = http(f"state?id={new['inviteId']}", 'GET')
            if st.get('bound'):
                bound_at = time.time() - t0; break
        time.sleep(10)
        open(f'{d}/2_final.png', 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
        st = http(f"state?id={new['inviteId']}", 'GET')
        rec.stop = True; time.sleep(1)
        rec_p.terminate(); time.sleep(3)
        sh('pull', '/sdcard/e2e.mp4', f'{d}/video.mp4')
        # لوحات صور من الفيديو (إطاران في الثانية): تُراجَع عيناً لالتقاط ما يظهر ويختفي
        try:
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', f'{d}/video.mp4', '-vf', 'fps=2,scale=216:-1,tile=10x4', f'{d}/sheet_%02d.png'], capture_output=True)
        except Exception as e:
            res['notes'].append('تعذّر استخراج الإطارات: %s' % e)
        res['state'] = st
        res['bound_after_inject_s'] = None if bound_at is None else round(bound_at - t_inj, 1)
        # الحكم
        seen = [(r['s'], text_of(r)) for r in rec.rows]
        bad = sorted({(f, s) for s, tx in seen for f in FORBID if f in tx})
        res['forbidden'] = [{'text': f, 'first_s': min(s for s2, tx in seen for s in [s2] if f in tx)} for f in sorted({f for f, _ in bad})]
        foc = [r.get('focus', '?') for r in rec.rows]
        res['browser_seen'] = any(('chrome' in f or 'browser' in f.lower() or 'sbrowser' in f) for f in foc)
        res['app_seen'] = any(PKG in f for f in foc)
        # خط زمني مضغوط: كل تغيّر في الشاشة
        tl = []; last = None
        for r in rec.rows:
            sig = (r.get('focus'), (r.get('dom') or {}).get('t', [])[:4] and tuple((r['dom']['t'])[:4]) or (r.get('dom') or {}).get('b', '')[:60])
            if sig != last:
                tl.append({'s': r['s'], 'focus': r.get('focus'), 'text': text_of(r)[:160]}); last = sig
        json.dump(tl, open(f'{d}/timeline.json', 'w'), ensure_ascii=False, indent=1)
        res['screens'] = len(tl)
        if not st.get('bound'):
            res['notes'].append('لم يرتبط الحساب بالدعوة بعد الدخول (90 ثانية)')
        if not res['app_seen']:
            res['notes'].append('التطبيق لم يظهر في المقدمة أبداً')
        if res['focus_after_open'] and PKG not in res['focus_after_open']:
            res['notes'].append('الرابط لم يفتح التطبيق مباشرة: ' + res['focus_after_open'])
        if res['forbidden']:
            res['notes'].append('ظهرت صفحات ممنوعة: ' + '، '.join(f"{x['text']} (ث{x['first_s']})" for x in res['forbidden']))
        res['ok'] = not res['notes']
    except Exception as e:
        res['notes'].append('استثناء: %s' % e)
    finally:
        try:
            http('clean' + (f"?id={res['inviteId']}" if res.get('inviteId') else ''))
        except Exception as e:
            res['notes'].append('تعذّر التنظيف: %s' % e)
    return res


def main():
    sh('wait-for-device')
    # الدومين موثَّق للتطبيق (يحاكي ما يفعله Play بعد التحقق من assetlinks؛ نسخة المحاكي موقّعة بمفتاح تطوير)
    sh('install', '-r', APK, t=240)
    sh('shell', 'pm', 'grant', PKG, 'android.permission.POST_NOTIFICATIONS')
    if API >= 31:
        sh('shell', 'pm', 'set-app-links', '--package', PKG, '2', 'moallem.wardyat.net')
        sh('shell', 'pm', 'set-app-links-user-selection', '--user', 'cur', '--package', PKG, 'true', 'moallem.wardyat.net')
    else:
        sh('shell', 'pm', 'set-app-link', PKG, 'always')
    out = []
    for i, k in enumerate(KINDS):
        r = run_kind(k, i); out.append(r)
        print(json.dumps(r, ensure_ascii=False), flush=True)
    json.dump(out, open(f'{OUT}/result.json', 'w'), ensure_ascii=False, indent=1)
    bad = [r for r in out if not r['ok']]
    print(f'API {API}: {len(out) - len(bad)}/{len(out)} نجح')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()

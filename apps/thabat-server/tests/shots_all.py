#!/usr/bin/env python3
"""صور كل شاشات ثبات وشاشات المنبّه للنقد البصري (على GitHub). تُطبع JPEG بصيغة base64 في السجل (لا تعتمد على حصة الملفات).
يرسم شريط أندرويد العلوي (32) والسفلي (48) فوق الصفحة كما يحدث في أندرويد 15 (edge-to-edge)."""
import base64, json, os, subprocess, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); B = 'http://127.0.0.1:3100'
ALARM = os.environ.get('ALARM_HTML', ROOT + '/tests/alarm.html')
tmp = tempfile.mkdtemp()
srv = subprocess.Popen(['node', ROOT + '/server/server.js'], env=dict(os.environ, DATA_DIR=tmp, PORT='3100', TEST_AUTH='1', WEB_OPEN='1'), stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT); time.sleep(2)
def call(path, body=None, sess=None, method=None):
    h = {'Content-Type': 'application/json'}; sess and h.update({'X-Session': sess})
    return json.load(urllib.request.urlopen(urllib.request.Request(B + path, data=None if body is None else json.dumps(body).encode(), headers=h, method=method)))
BARS = """(()=>{const add=()=>{if(!document.body||document.getElementById('sysnav'))return;const n=document.createElement('div');n.id='sysnav';n.style.cssText='position:fixed;left:0;right:0;bottom:0;height:48px;background:rgba(0,0,0,.82);z-index:2147483647;pointer-events:none;color:#fff;display:flex;justify-content:space-around;align-items:center;font:18px sans-serif';n.innerHTML='<span>|||</span><span>◯</span><span>‹</span>';
const t=document.createElement('div');t.style.cssText='position:fixed;left:0;right:0;top:0;height:32px;background:rgba(0,0,0,.55);z-index:2147483647;pointer-events:none';document.documentElement.append(n,t)};setInterval(add,200)})();"""
HIDDEN = """()=>{const H=innerHeight-48,out=[];for(const b of document.querySelectorAll('button,a.btn,.tab,.btn')){const r=b.getBoundingClientRect();if(!r.width||!r.height)continue;const s=getComputedStyle(b);if(s.visibility==='hidden')continue;
if(r.top<innerHeight&&r.bottom>H+4)out.push((b.innerText||b.getAttribute('aria-label')||'?').replace(/\\s+/g,' ').slice(0,30)+' ['+Math.round(r.bottom-H)+'px]')}return {under:out.slice(0,8),scroll:document.documentElement.scrollHeight,h:innerHeight}}"""
def emit(pg, name):
    pg.wait_for_timeout(900)
    info = pg.evaluate(HIDDEN)
    data = pg.screenshot(type='jpeg', quality=45, scale='css')
    print('INFO', name, json.dumps(info, ensure_ascii=False), flush=True)
    s = base64.b64encode(data).decode()
    for i in range(0, len(s), 4000): print('IMG', name, s[i:i + 4000], flush=True)
def shot(pg, name):
    try: emit(pg, name)
    except Exception as e: print('ERR', name, str(e).splitlines()[0][:200], flush=True)
try:
    G = call('/api/auth/test', {'ident': 'shots-dad'})['session']; call('/api/v2/role', {'role': 'guardian'}, G)
    call('/api/v2/family', {'name': 'عائلتي'}, G)
    me = call('/api/v2/self', {'name': 'أنا'}, G)['kidId']
    kid = call('/api/v2/kids', {'name': 'ماهر', 'age': 12, 'start': 114, 'habits': ['ayah', 'word', 'read']}, G)
    call('/api/v2/kids', {'name': 'زياد', 'age': 9, 'start': 114}, G)
    call(f'/api/v2/kids/{kid["id"]}', {'plan': {'mode': 'allowance', 'amount': 300}}, G, 'PUT')
    S = call('/api/auth/test', {'ident': 'shots-kid'})['session']; call('/api/v2/invites/' + kid['invite']['url'].split('/i/')[1] + '/claim', {}, S)
    coach = open(ROOT + '/site/coach.js', encoding='utf-8').read()
    a = 'const active = kidId => !!(window.NATIVE && CA() && TRIAL.includes(kidId));'; assert a in coach
    coach = coach.replace(a, 'const active = kidId => !!window.__coach;')
    with sync_playwright() as p:
        br = p.chromium.launch()
        for tag, vp in (('s24', {'width': 384, 'height': 832}), ('small', {'width': 360, 'height': 640})):
            def page(sess, coachOn=False):
                ctx = br.new_context(viewport=vp, locale='ar-SA', timezone_id='Asia/Riyadh', is_mobile=True, has_touch=True)
                js = BARS + (f"localStorage.setItem('ayah_session','{sess}');" if sess else '') + ('window.__coach=true;' if coachOn else '')
                ctx.add_init_script(js)
                if coachOn: ctx.route('**/coach.js*', lambda r: r.fulfill(status=200, content_type='application/javascript', body=coach))
                pg = ctx.new_page(); pg.set_default_timeout(15000); pg.on('dialog', lambda d: d.dismiss()); return ctx, pg
            def go(pg, hashv):
                pg.goto(B + '/app' + ('#/' + hashv if hashv else '')); pg.wait_for_timeout(1800)
            ctx, pg = page(None); go(pg, ''); shot(pg, tag + '-signin'); ctx.close()
            ctx, pg = page(G)
            for h in ('home', 'kids', 'habits', 'progress', 'profile', 'settings', 'kid/' + kid['id'], 'kid/' + me, 'guide'):
                go(pg, h); name = tag + '-dad-' + h.split('/')[0] + ('-me' if h.endswith(me) else '')
                shot(pg, name)
                if h.startswith('kid/') or h in ('settings', 'home'):
                    pg.evaluate('window.scrollTo(0,document.body.scrollHeight)'); shot(pg, name + '-end')
            ctx.close()
            ctx, pg = page(S)
            for h in ('today', 'achv', 'me', 'settings'): go(pg, h); shot(pg, tag + '-kid-' + h)
            try:
                pg.goto(B + '/lesson/' + kid['id']); pg.wait_for_timeout(2000); shot(pg, tag + '-lesson-start')
                pg.click('text=ابدأ الدرس'); pg.wait_for_selector('.mpage .mw.f'); shot(pg, tag + '-lesson-listen')
            except Exception as e: print('ERR lesson', str(e).splitlines()[0][:200])
            ctx.close()
            ctx, pg = page(G, True)
            for h in ('plan', 'myplan', 'mine', 'settings'):
                go(pg, h); shot(pg, tag + '-coach-' + h)
                if h == 'plan': pg.evaluate('window.scrollTo(0,document.body.scrollHeight)'); shot(pg, tag + '-coach-plan-end')
            ctx.close()
            base = {'name': 'الظهر', 'prayer': 'dhuhr', 'sound': True, 'left': [{'name': 'آية'}, {'name': 'كلمة'}]}
            for kind, extra in (('adhan', {}), ('pre', {'sound': False}), ('ask', {'kind': 'coach2'}), ('nudge', {'sound': False}), ('prayed', {'kind': 'coach2', 'prayed': True}), ('go', {'kind': 'adhan'})):
                info = dict(base, kind=extra.get('kind', kind), **{k: v for k, v in extra.items() if k != 'kind'})
                ctx = br.new_context(viewport=vp, locale='ar-SA', is_mobile=True, has_touch=True)
                ctx.add_init_script(BARS + 'window.A={info:()=>' + json.dumps(json.dumps(info, ensure_ascii=False)) + ',act:()=>{},quiet:()=>{}};')
                pg = ctx.new_page(); pg.goto('file://' + ALARM); pg.wait_for_timeout(600)
                if kind == 'go': pg.evaluate("document.querySelector('.btn.go').click()"); pg.wait_for_timeout(1500)
                shot(pg, tag + '-alarm-' + kind); ctx.close()
        br.close()
finally:
    srv.terminate()

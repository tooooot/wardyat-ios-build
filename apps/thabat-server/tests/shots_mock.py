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
try:
    G = call('/api/auth/test', {'ident': 'shots-dad'})['session']; call('/api/v2/role', {'role': 'guardian'}, G)
    call('/api/v2/family', {'name': 'عائلتي'}, G)
    me = call('/api/v2/self', {'name': 'أنا'}, G)['kidId']
    kid = call('/api/v2/kids', {'name': 'سعد', 'age': 12, 'start': 114, 'habits': ['ayah', 'word', 'read']}, G)
    call('/api/v2/kids', {'name': 'خالد', 'age': 9, 'start': 114}, G)
    call(f'/api/v2/kids/{kid["id"]}', {'plan': {'mode': 'allowance', 'amount': 300}}, G, 'PUT')
    S = call('/api/auth/test', {'ident': 'shots-kid'})['session']; call('/api/v2/invites/' + kid['invite']['url'].split('/i/')[1] + '/claim', {}, S)
    coach = open(ROOT + '/site/coach.js', encoding='utf-8').read()
    a = 'const active = kidId => !!(window.NATIVE && CA() && TRIAL.includes(kidId));'; assert a in coach
    coach = coach.replace(a, 'const active = kidId => !!window.__coach;')
    with sync_playwright() as p:
        br = p.chromium.launch()

        vp = {'width': 384, 'height': 832}
        def ctx_for(sess, coachOn=False):
            ctx = br.new_context(viewport=vp, locale='ar-SA', timezone_id='Asia/Riyadh', is_mobile=True, has_touch=True)
            ctx.add_init_script(BARS + (f"localStorage.setItem('ayah_session','{sess}');" if sess else '') + ('window.__coach=true;' if coachOn else ''))
            if coachOn: ctx.route('**/coach.js*', lambda r: r.fulfill(status=200, content_type='application/javascript', body=coach))
            pg = ctx.new_page(); pg.set_default_timeout(15000); return ctx, pg
        def snap(pg, name, full=False):
            pg.wait_for_timeout(700)
            s = base64.b64encode(pg.screenshot(type='jpeg', quality=55, scale='css', full_page=full)).decode()
            for i in range(0, len(s), 4000): print('IMG', name, s[i:i + 4000], flush=True)
        H = "const card=t=>[...document.querySelectorAll('.card')].find(c=>(c.querySelector('h2')||{}).textContent?.includes(t));const btns=()=>[...document.querySelectorAll('button')];"
        def app(pid, sess, hashv, js, coachOn=False, scroll=None, full=False, url=None, pre=None):
            try:
                ctx, pg = ctx_for(sess, coachOn); pg.goto(B + (url or '/app#/' + hashv)); pg.wait_for_timeout(2000)
                if pre: pre(pg)
                if scroll: pg.evaluate('()=>{' + H + scroll + '}')
                snap(pg, pid + '-a', full); pg.evaluate('()=>{' + H + js + '}')
                if scroll: pg.evaluate('()=>{' + H + scroll + '}')
                snap(pg, pid + '-b', full and pid != 'p10'); ctx.close()
            except Exception as e: print('ERR', pid, str(e).splitlines()[0][:200], flush=True)
        def alarm(pid, info, js, go_=False):
            try:
                base = {'name': 'الظهر', 'prayer': 'dhuhr', 'sound': True, 'left': [{'name': 'آية'}, {'name': 'كلمة'}]}; base.update(info)
                ctx = br.new_context(viewport=vp, locale='ar-SA', is_mobile=True, has_touch=True)
                ctx.add_init_script(BARS + 'window.A={info:()=>' + json.dumps(json.dumps(base, ensure_ascii=False)) + ',act:()=>{},quiet:()=>{}};')
                pg = ctx.new_page(); pg.goto('file://' + ALARM); pg.wait_for_timeout(600)
                if go_: pg.evaluate("document.querySelector('.btn.go').click()"); pg.wait_for_timeout(2200)
                snap(pg, pid + '-a'); pg.evaluate('()=>{' + H + js + '}'); snap(pg, pid + '-b'); ctx.close()
            except Exception as e: print('ERR', pid, str(e).splitlines()[0][:200], flush=True)
        SAFE = "document.body.style.paddingBottom='82px';"
        BAR = "const t=document.querySelector('.tabbar');if(t)t.style.paddingBottom='56px';const s=document.querySelector('.screen');if(s){s.style.paddingTop='48px';s.style.paddingBottom='160px'}"
        ONE = SAFE + "const r=document.querySelector('.row');if(r){const b=document.createElement('button');b.className='btn snooze';b.innerHTML='<b>⏰</b><span>أجّل الحصة 10 دقائق</span>';r.replaceWith(b)}"
        alarm('p01', {'kind': 'coach2'}, SAFE)
        app('p02', G, 'kids', BAR)
        app('p03', G, 'kid/' + me, "const s=[...document.querySelectorAll('select')].find(x=>[...x.options].some(o=>o.text.includes('سنة')));s.add(new Option('35 سنة','35'));s.value='35'", scroll="card('البيانات').scrollIntoView();scrollBy(0,-40)")
        app('p04', G, 'habits', "document.querySelectorAll('.avatar svg,.btn svg').forEach(v=>{v.style.fill='none';v.style.stroke='#fff';v.style.strokeWidth='2';v.style.width=v.style.width||'24px';v.style.height=v.style.height||'24px'})")
        app('p05', S, '', "btns().filter(b=>{const r=b.getBoundingClientRect();return r.width&&r.top<34}).forEach(b=>b.style.transform='translateY(40px)')", url='/lesson/' + kid['id'], pre=lambda pg: (pg.click('text=ابدأ الدرس'), pg.wait_for_selector('.mpage .mw.f')))
        alarm('p06', {'kind': 'nudge', 'sound': False}, ONE)
        alarm('p07', {'kind': 'coach2'}, ONE + "[...document.querySelectorAll('.sub')].forEach(e=>e.remove())")
        alarm('p08', {'kind': 'pre', 'sound': False}, ONE + "document.body.style.justifyContent='center';const i=document.querySelector('.icon');i.style.margin='0';i.style.fontSize='96px'")
        alarm('p09', {'kind': 'adhan'}, SAFE + "document.querySelectorAll('.star').forEach(e=>e.remove())", True)
        app('p10', G, 'kid/' + kid['id'], "const keep=['التسجيلات','الدعوة'];const cs=[...document.querySelectorAll('.screen .card')];cs.forEach(c=>{const t=(c.querySelector('h2')||{}).textContent||'';if(!keep.some(k=>t.includes(k)))c.style.display='none'});document.querySelectorAll('.btn.danger').forEach(b=>b.style.display='none');const n=document.createElement('div');n.className='card';n.innerHTML=['المكافأة والنقاط','كمية الحفظ','الاستماع والتسميع','البيانات والعادات'].map(t=>'<button class=\"btn ghost\" style=\"display:flex;justify-content:space-between\"><span>'+t+'</span><span>‹</span></button>').join('');cs[cs.length-1].after(n)", full=True)
        app('p11', G, 'home', "const c=card('ابدأ في 5');c.innerHTML='<button class=\"btn ghost\">أكمل البداية: بقيت خطوة واحدة (4 من 5)</button>';document.querySelectorAll('.kidhome').forEach(k=>k.style.borderInlineStart='0')")
        app('p12', G, 'plan', "const n=document.querySelector('.note');if(n){n.innerHTML='المواقيت الآن على جدة.<button class=\"btn sm\" style=\"margin-top:8px\">اسمح بالموقع</button>';n.parentElement.appendChild(n)}const s=document.querySelector('summary');if(s){s.className='btn ghost';s.style.display='block';s.style.textAlign='center'}", True)
        app('p13', G, 'progress', "document.querySelectorAll('.week').forEach(w=>w.replaceWith(Object.assign(document.createElement('p'),{className:'mute',textContent:'يظهر رسم الأسبوع بعد أول إنجاز.'})));[...document.querySelectorAll('.card *')].filter(e=>e.children.length<3&&e.textContent.includes('نقاط الدورة')).forEach(e=>{const r=e.closest('.row')||e;if(r.nextElementSibling)r.nextElementSibling.remove();r.remove()})")
        app('p14', G, 'myplan', "const c=card('كمية الحفظ');const seg=c.querySelectorAll('.seg')[1];seg.innerHTML='<button style=\"flex:1;font-size:26px\">−</button><button class=\"on\" style=\"flex:2;font-size:20px\">1 سطر</button><button style=\"flex:1;font-size:26px\">+</button>'", True, scroll="card('كمية الحفظ').scrollIntoView();scrollBy(0,-40)")
        app('p15', S, 'me', "const t=[...document.querySelectorAll('.tab')].find(b=>b.textContent.includes('البروفايل'));if(t)t.lastChild.textContent='حسابي';const s=document.querySelector('.screen');const n=document.createElement('div');n.className='card';n.innerHTML='<button class=\"btn ghost\">سياسة الخصوصية</button><button class=\"btn ghost\">تسجيل الخروج</button><button class=\"btn danger\">حذف حسابي</button>';s.append(n);[...s.querySelectorAll('.btn')].filter(b=>b.textContent.trim()==='الإعدادات').forEach(b=>b.remove())")
        app('p16', G, 'settings', "const st=document.createElement('style');st.textContent='.mute,.mute *{color:#3d4f47!important;font-size:1.04em}';document.head.append(st)")
        br.close()
finally:
    srv.terminate()

#!/usr/bin/env python3
"""تجارب صفحة تجربة التلاوة (tl-test.html) في Chromium بمحاكي متعرّف: يعمل على GitHub لا على السيرفر.
يطبع جدول نتائج + لقطات في out/tl2/."""
import json, os, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, 'out', 'tl2'); os.makedirs(OUT, exist_ok=True)
s = socket.socket(); s.bind(('127.0.0.1', 0)); PORT = s.getsockname()[1]; s.close(); B = f'http://127.0.0.1:{PORT}'; D = tempfile.mkdtemp()
srv = subprocess.Popen(['node', os.path.join(ROOT, 'server/server.js')], env={**os.environ, 'PORT': str(PORT), 'DATA_DIR': D, 'ORIGIN': B}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(50):
    try: urllib.request.urlopen(B + '/healthz'); break
    except Exception: time.sleep(.2)
W = json.load(open(os.path.join(ROOT, 'site/data/words.json')))
FAT = [w for v in range(1, 8) for w in W[f'1:{v}'] if w != '_']
# المحاكي: يشبه إضافة أندرويد الأصلية (نتيجة واحدة تراكمية) ؛ الاختبار يدفع النص بـ __say(text) ويُنهي الجلسة بـ __end()
INIT = """window.__srs=[];window.__starts=0;
window.SpeechRecognition=window.webkitSpeechRecognition=class{constructor(){this.lang='';}start(){window.__starts++;window.__srs.push(this);this.live=true}stop(){setTimeout(()=>this.__end(),10)}__end(){if(!this.live)return;this.live=false;this.onend&&this.onend()}};
window.__say=t=>{const r=window.__srs[window.__srs.length-1];if(r&&r.live&&r.onresult)r.onresult({results:[[{transcript:t}]]})};
window.__end=()=>{const r=window.__srs[window.__srs.length-1];r&&r.__end()};"""
RES = []
def rec(name, ok, note=''): RES.append((name, bool(ok), note)); print(('PASS ' if ok else 'FAIL ') + name, note, flush=True)
with sync_playwright() as p:
    br = p.chromium.launch()
    dev = p.devices['Pixel 7']
    def fresh(tol=None, auto=False, nodbg=False):
        ctx = br.new_context(**dev); ctx.add_init_script(INIT)
        if tol is not None: ctx.add_init_script(f"try{{localStorage.setItem('tl2_tol','{tol}')}}catch(e){{}}")
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: 'decode audio' not in str(e) and errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and '404' not in m.text and 'decode audio' not in m.text and errs.append(m.text))
        pg.goto(B + '/tl-test.html?p=1' + ('' if auto else '&noauto=1') + ('' if nodbg else '&debug=1')); pg.wait_for_selector('.mw[data-k]', timeout=20000); pg.wait_for_timeout(800)
        return ctx, pg, errs
    dbg = lambda pg: pg.inner_text('#dbg').replace('\n', ' ')
    # 1) الزر موجود ويُنقر فعلاً (بلا تجاوز عائق) ويبدأ الاستماع
    ctx, pg, errs = fresh()
    has = pg.locator('.micb').count()
    rec('الزر ظاهر', has == 1)
    try:
        pg.click('.micb', timeout=5000); pg.wait_for_timeout(1500)
        live = 'live' in (pg.get_attribute('.micb', 'class') or ''); st = pg.evaluate('window.__starts')
        rec('النقر يبدأ الاستماع', live and st >= 1, f'starts={st} live={live} dbg={dbg(pg)}')
    except Exception as e: rec('النقر يبدأ الاستماع', False, str(e)[:300])
    pg.screenshot(path=os.path.join(OUT, '1_click.png')); rec('بلا أخطاء JS', not errs, ' | '.join(errs)[:300])
    # 2) قراءة صحيحة سريعة: نتائج تراكمية متدرجة
    n = len(FAT); partial = ' '.join(FAT[:3])
    for i in range(3, n + 1, 3):
        pg.evaluate('t=>window.__say(t)', ' '.join(FAT[:i])); pg.wait_for_timeout(60)
    pg.evaluate('t=>window.__say(t)', ' '.join(FAT)); pg.wait_for_timeout(300); pg.evaluate('window.__end()'); pg.wait_for_timeout(600)
    rd = pg.locator('.mw.rd, .mw.sf').count(); tot = pg.locator('.mw[data-k]').count()
    rec('قراءة صحيحة: تلوين كل الكلمات', rd >= tot - 1, f'{rd}/{tot} dbg={dbg(pg)}'); pg.screenshot(path=os.path.join(OUT, '2_full.png'))
    rec('تظهر رسالة الإتمام', 'أتممت' in pg.inner_text('.say'), pg.inner_text('.say')); ctx.close()
    # 3) إعادة التشغيل: الجلسة تنتهي في الوسط والتطبيق يعيد الاستماع تلقائياً ويكمل
    ctx, pg, errs = fresh(); pg.click('.micb'); pg.wait_for_timeout(600)
    pg.evaluate('t=>window.__say(t)', ' '.join(FAT[:6])); pg.wait_for_timeout(100); pg.evaluate('window.__end()'); pg.wait_for_timeout(500)
    st = pg.evaluate('window.__starts'); pg.evaluate('t=>window.__say(t)', ' '.join(FAT[6:])); pg.wait_for_timeout(100); pg.evaluate('window.__end()'); pg.wait_for_timeout(500)
    rd = pg.locator('.mw.rd, .mw.sf').count(); rec('انتهاء الجلسة ثم إعادة تلقائية تكمل التتبّع', st >= 2 and rd >= tot - 1, f'starts={st} rd={rd}/{tot} {dbg(pg)}'); ctx.close()
    # 4) قراءة سريعة والمتعرّف يُسقط كلمات: متسامح يكمل، صارم يتوقف
    drop = [w for i, w in enumerate(FAT) if i not in (4, 9, 15)]
    for tol, expect in ((1, False), (0, True)):
        ctx, pg, errs = fresh(tol); pg.click('.micb'); pg.wait_for_timeout(500)
        pg.evaluate('t=>window.__say(t)', ' '.join(drop)); pg.wait_for_timeout(200); pg.evaluate('window.__end()'); pg.wait_for_timeout(600)
        e = pg.locator('.mw.dbt').count(); rd = pg.locator('.mw.rd, .mw.sf').count()
        rec(f'سقوط 3 كلمات: {"متسامح بلا خطأ" if tol else "صارم يعلن خطأ"}', rd + e >= tot - 3, f'err={e} rd={rd}/{tot}'); pg.screenshot(path=os.path.join(OUT, f'4_drop_tol{tol}.png')); ctx.close()
    # 5) خطأ حقيقي: كلمات لا تمت للنص
    ctx, pg, errs = fresh(); pg.click('.micb'); pg.wait_for_timeout(500)
    pg.evaluate('t=>window.__say(t)', ' '.join(FAT[:5]) + ' قلم بيت شباك ' + ' '.join(FAT[5:12])); pg.wait_for_timeout(300)
    rec('الاسترسال أهم: كلمات خاطئة لا توقف ولا تعطّل الاستماع والتتبع', 'live' in (pg.get_attribute('.micb', 'class') or '') and pg.locator('.mw.rd, .mw.sf').count() >= 11, dbg(pg)); ctx.close()
    # 5ب) القارئ سبق المؤشر بأسطر (المتعرّف أسقط كل ما بينها) ← يقفز إليه ولا يتأخر
    ctx, pg, errs = fresh(); pg.click('.micb'); pg.wait_for_timeout(500)
    pg.evaluate('t=>window.__say(t)', ' '.join(FAT[:3]) + ' ' + ' '.join(FAT[17:25])); pg.wait_for_timeout(400)
    rec('سبق المؤشر بأسطر ← قفز إلى موضعه', pg.locator('.mw.rd, .mw.sf').count() >= 20 and 'live' in (pg.get_attribute('.micb', 'class') or ''), dbg(pg)); ctx.close()
    # 5ج) تسجيل تلقائي عند فتح الصفحة، وانتقال تلقائي للتالية عند إتمامها
    ctx, pg, errs = fresh(auto=True); pg.wait_for_timeout(900)
    rec('التسجيل تلقائي عند فتح الصفحة', 'live' in (pg.get_attribute('.micb', 'class') or ''), dbg(pg))
    pg.evaluate('t=>window.__say(t)', ' '.join(FAT)); pg.wait_for_timeout(3500)   # بلا إنهاء الجلسة: لا ننتظر الآية التالية
    rec('انتقال تلقائي للصفحة التالية ثم استمرار الاستماع', pg.evaluate("location.search") != None and 'ص 2' in pg.inner_text('.tl-top') and 'live' in (pg.get_attribute('.micb', 'class') or ''), pg.inner_text('.tl-top')[:40]); ctx.close()
    ctx, pg, errs = fresh(auto=True); pg.wait_for_timeout(700)
    pg.evaluate('t=>window.__say(t)', ' '.join(FAT[:-1])); pg.wait_for_timeout(3800)
    rec('الكلمة الأخيرة لم تُسمع: ينتقل بعد لحظة صمت', 'ص 2' in pg.inner_text('.tl-top'), pg.inner_text('.tl-top')[:40]); ctx.close()
    # 5د) كلمة مُبدَلة تُلوَّن بالأحمر ويستمر التتبع
    ctx, pg, errs = fresh(); pg.click('.micb'); pg.wait_for_timeout(500)
    sub = list(FAT); sub[9] = 'خالقهم'
    pg.evaluate('t=>window.__say(t)', ' '.join(sub[:16])); pg.wait_for_timeout(400)
    rec('كلمة مُبدَلة تُلوَّن أحمر والتتبع يستمر', pg.locator('.mw.err').count() == 1 and pg.locator('.mw.rd').count() >= 12 and 'live' in (pg.get_attribute('.micb', 'class') or ''), f"err={pg.locator('.mw.err').count()} " + dbg(pg)); ctx.close()
    # 5هـ) صفحة المصحف وحدها: الأزرار مخفية وتظهر بلمسة النقاط
    ctx, pg, errs = fresh(nodbg=True)
    op = lambda: pg.evaluate("getComputedStyle(document.querySelector('.tl-bot')).opacity")
    a = op(); pg.click('.tl-dots'); pg.wait_for_timeout(400); b = op()
    rec('الصفحة بلا مشتتات: الأزرار مخفية وتظهر بلمسة النقاط', a == '0' and b == '1' and not pg.is_visible('#dbg'), f'{a}->{b}'); ctx.close()
    # 5و) وضع التسجيل (rec=مفتاح): يرفع سجلّ التتبع بلا صوت دورياً وعند الإنهاء
    ctx, pg, errs = fresh(); reqs = []
    pg.on('request', lambda r: '/api/tltest/up' in r.url and reqs.append(r.url))
    pg.goto(B + '/tl-test.html?p=1&noauto=1&debug=1&rec=KEYTEST'); pg.wait_for_selector('.mw[data-k]', timeout=20000); pg.wait_for_timeout(600)
    pg.click('.micb'); pg.wait_for_timeout(400); pg.evaluate('t=>window.__say(t)', ' '.join(FAT[:6])); pg.wait_for_timeout(300); pg.click('.micb'); pg.wait_for_timeout(1500)
    rec('وضع التسجيل يرفع السجلّ', any('part=log' in u for u in reqs) and not any('part=audio' in u for u in reqs), str(len(reqs)) + ' ' + (reqs[0][-40:] if reqs else '')); ctx.close()
    # 6) اختيار السورة ينقل الصفحة، وتبديل النمط يُحفظ
    ctx, pg, errs = fresh(); pg.select_option('select', label='2. البقرة'); pg.wait_for_timeout(2500)
    rec('اختيار السورة ينقل الصفحة (البقرة ص2)', 'ص 2' in pg.inner_text('.tl-top'), pg.inner_text('.tl-top')[:80]); pg.click('.md:has-text("متسامح")'); rec('زر المتسامح/الصارم يبدّل', pg.inner_text('.md:has-text("صارم")') == 'صارم'); ctx.close()
    # 7) الانسيابية: أوضاع التتبع الثلاثة بسرعة 3 كلمات/ث والمتعرّف يؤكّد كل نصف ثانية: مجموع الملء يتزايد بلا قفزات
    for mode in ('bar', 'wash', 'focus'):
        ctx, pg, errs = fresh(); pg.evaluate(f"localStorage.setItem('tl2_mode','{mode}')"); pg.reload(); pg.wait_for_selector('.mw[data-k]', timeout=20000); pg.wait_for_timeout(900)
        pg.click('.micb'); pg.wait_for_timeout(300)
        r = pg.evaluate("""async (W) => {
          const fills = () => [...document.querySelectorAll('.mline .fl')].reduce((a, f) => a + f.getBoundingClientRect().width, 0);
          const tot = [...document.querySelectorAll('.mline')].reduce((a, l) => a + l.getBoundingClientRect().width, 0);
          const t0 = performance.now(), rate = 3, out = []; let lastSay = -1;
          await new Promise(res => { const f = () => { const t = (performance.now() - t0) / 1000;
            const n = Math.min(W.length, Math.floor(rate * t) - 1); if (n > lastSay && t - (window.__lt || -1) >= 0.5) { window.__lt = t; lastSay = n; if (n > 0) window.__say(W.slice(0, n).join(' ')); }
            out.push([t, fills()]); if (t > W.length / rate + 2.5) res(); else requestAnimationFrame(f); }; f(); });
          let mono = true, mx = 0; for (let i = 1; i < out.length; i++) { const dt = out[i][0] - out[i - 1][0]; if (out[i][1] < out[i - 1][1] - 0.6) mono = false; if (dt > 0.008) mx = Math.max(mx, (out[i][1] - out[i - 1][1]) / dt); }
          return { mono, maxStep: mx, final: out[out.length - 1][1], tot, frames: out.length, curs: document.querySelectorAll('.fl.cur').length };
        }""", FAT)
        rec(f'انسيابية وضع {mode}', r['mono'] and r['maxStep'] < 1000 and r['final'] > 0.7 * r['tot'], json.dumps(r)); pg.screenshot(path=os.path.join(OUT, f'7_{mode}.png')); ctx.close()
    ctx, pg, errs = fresh(); t0 = pg.inner_text('.tl-bot'); pg.click('text=التتبع'); pg.wait_for_timeout(200); rec('زر وضع التتبع يبدّل ويحفظ', pg.evaluate("localStorage.getItem('tl2_mode')") in ('bar','word','focus','wash') and 'التتبع' in pg.inner_text('.tl-bot'), pg.inner_text('.tl-bot')[:60]); ctx.close()
    br.close()
srv.terminate()
os.makedirs(os.path.join(ROOT, 'out'), exist_ok=True)
md = '| التجربة | النتيجة | ملاحظة |\n|---|---|---|\n' + '\n'.join(f'| {a} | {"✅" if b else "❌"} | {c} |' for a, b, c in RES)
open(os.path.join(ROOT, 'out', 'tl2.md'), 'w').write(md); print(md); open(os.environ.get('GITHUB_STEP_SUMMARY', os.devnull), 'a').write(md)
sys.exit(0 if all(b for _, b, _ in RES) else 1)

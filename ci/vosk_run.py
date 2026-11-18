#!/usr/bin/env python3
"""اختبار شامل لمحرك Vosk الأصلي على محاكي أندرويد: يفتح صفحة الاختبار (تحمّل النموذج وتبدأ الاستماع)، ثم يحقن
تلاوة قطعة «b07» بوقفة صمت 4 ثوانٍ في وسطها في الميكروفون، ويقيس أن النص يصل مستمراً عبر الوقفة وكم كلمة صحيحة."""
import json, subprocess, sys, time, threading, re, difflib, os, signal
EXP = 'دخلت المتجر مع اخي اردنا شراء حذاء رياضي وجدنا حذاء جميلا بسعر مناسب'.split()
def sh(*a): return subprocess.run(a, capture_output=True, text=True).stdout
sh('adb', 'logcat', '-c'); sh('adb', 'shell', 'am', 'force-stop', 'net.wardyat.thabat'); sh('adb', 'shell', 'am', 'start', '-n', 'net.wardyat.thabat/.MainActivity')
p = subprocess.Popen(['adb', 'logcat', '-v', 'time', 'chromium:I', 'Capacitor/Console:I', '*:S'], stdout=subprocess.PIPE, text=True, errors='ignore')
ev = []; started = threading.Event(); t0 = time.time()
def dump(): json.dump(ev, open('ci/out/vosk_events.json', 'w'), ensure_ascii=False)
def inject():
    started.wait(); time.sleep(0)   # صعب: نحقن الصوت فور فتح الميكروفون والنموذج ما زال يُحمَّل (إقلاع بارد)
    print('INJECT start', round(time.time() - t0), flush=True); ev.append({'k': 'inject_start', 't': time.time()})
    subprocess.run(['python3', 'ci/inject.py', 'ci/vosk_test/b07_gap.wav', '0'], capture_output=True)
    ev.append({'k': 'inject_end', 't': time.time()}); print('INJECT end', flush=True)
threading.Thread(target=inject, daemon=True).start()
def onalarm(*a): print('TIMEOUT'); finish(); os._exit(0)
def finish():
    dump(); texts = [e for e in ev if e.get('k') == 'text']
    last = texts[-1]['v'] if texts else ''
    heard = last.split(); sm = difflib.SequenceMatcher(None, EXP, heard); hit = sum(b.size for b in sm.get_matching_blocks())
    ie = [e['t'] for e in ev if e.get('k') == 'inject_end']; endt = ie[0] if ie else time.time()
    print('VKRESULT', json.dumps({'status': [e['v'] for e in ev if e.get('k') == 'status'], 'prepared': [e['v'] for e in ev if e.get('k') == 'prepared'], 'started': any(e.get('k') == 'started' for e in ev),
        'errors': [e['v'] for e in ev if e.get('k') in ('error', 'exception', 'sterror')], 'text_events': len(texts), 'words_hit': hit, 'words_expected': len(EXP), 'first_words_ok': heard[:2]==EXP[:2], 'audio_bytes': ([e['v'] for e in ev if e.get('k')=='audio'] or [0])[0], 'final_text': last}, ensure_ascii=False), flush=True)
signal.signal(signal.SIGALRM, onalarm); signal.alarm(840)
done_at = None
for line in p.stdout:
    m = re.search(r'VKLOG (\{.*\})', line)
    if not m: continue
    try: e = json.loads(m.group(1))
    except Exception: continue
    e['t'] = time.time(); ev.append(e)
    if e['k'] != 'text': print(e['k'], e['v'], flush=True)
    else: print('text:', e['v'], flush=True)
    if e['k'] == 'started': started.set()
    if e['k'] in ('error', 'exception', 'sterror'): break
    ie = [x['t'] for x in ev if x.get('k') == 'inject_end']
    if ie and time.time() - ie[0] > 25: break
time.sleep(1); p.kill(); finish()

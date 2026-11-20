#!/usr/bin/env python3
"""يعيد تشغيل تسجيل المالك الحقيقي على شاشة التلاوة ويسجّل تقدّم المؤشر بالزمن (من سجل LABN)."""
import subprocess, time, os, re
OUT = 'ci/out'; os.makedirs(OUT, exist_ok=True)
PAGE = os.environ.get('PAGE', '60')
def sh(*a): return subprocess.run(a, capture_output=True, text=True).stdout
def shot(n): open(f'{OUT}/{n}.png', 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
sh('adb', 'logcat', '-c'); sh('adb', 'shell', 'am', 'force-stop', 'net.wardyat.thabat')
print(sh('adb', 'shell', 'am', 'start', '-n', 'net.wardyat.thabat/net.wardyat.labn.Tilawa', '--ei', 'page', PAGE, '--es', 'kid', 'tk1', '--es', 'sess', 'x', '--es', 'origin', 'http://10.0.2.2:4555'), flush=True); time.sleep(8); shot('own-0')
p = subprocess.Popen(['python3', 'ci/inject.py', 'ci/labn_audio/owner.wav', '1']); t0 = time.time(); k = 0
while time.time() - t0 < 140:
    time.sleep(10); k += 1; shot(f'own-{k}')
    log = sh('adb', 'logcat', '-d', '-s', 'LABN:D')
    last = re.findall(r'tilawa cur=(\d+)/(\d+) G(\d+)Y(\d+)R(\d+)', log)
    print(f't={int(time.time()-t0)}s', last[-1] if last else 'no-progress', flush=True)
    if 'tilawa done' in log or (p.poll() is not None and time.time() - t0 > 70): break
time.sleep(3); shot('own-end')
open(f'{OUT}/owner_log.txt', 'w').write(sh('adb', 'logcat', '-d', '-s', 'LABN:D', 'AndroidRuntime:E'))

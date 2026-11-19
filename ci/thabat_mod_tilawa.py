#!/usr/bin/env python3
"""يشغّل شاشة التلاوة على صفحة 604 ويحقن صوت الشيخ كقارئ، ويلتقط شاشات متتابعة ويقرأ سجل LABN."""
import subprocess, time, os
OUT = 'ci/out'; os.makedirs(OUT, exist_ok=True)
def sh(*a): return subprocess.run(a, capture_output=True, text=True).stdout
def shot(n): open(f'{OUT}/{n}.png', 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
sh('adb', 'logcat', '-c'); sh('adb', 'shell', 'am', 'force-stop', 'net.wardyat.thabat')
print(sh('adb', 'shell', 'am', 'start', '-n', 'net.wardyat.thabat/net.wardyat.labn.Tilawa', '--ei', 'page', '604', '--es', 'kid', 'tk1', '--es', 'sess', 'x', '--es', 'origin', 'http://10.0.2.2:4555'), flush=True); time.sleep(7); shot('mt-0')
p = subprocess.Popen(['python3', 'ci/inject.py', 'ci/labn_audio/t604.wav', '0']); t0 = time.time(); k = 0
while time.time() - t0 < 150:
    time.sleep(8); k += 1; shot(f'mt-{k}')
    log = sh('adb', 'logcat', '-d', '-s', 'LABN:D')
    if 'tilawa done' in log: break
time.sleep(2); shot('mt-end')
sh('adb', 'shell', 'input', 'tap', '540', '1100'); time.sleep(3)
sh('adb', 'shell', 'input', 'swipe', '540', '1100', '540', '1100', '800'); time.sleep(3); shot('mt-tap')
open(f'{OUT}/mod_tilawa_log.txt', 'w').write(sh('adb', 'logcat', '-d', '-s', 'LABN:D', 'AndroidRuntime:E'))

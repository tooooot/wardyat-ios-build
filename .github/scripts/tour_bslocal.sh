#!/bin/bash
# العالم المعزول المزروع (full) يبقى حيّاً على المشغّل، ونفق BrowserStack Local يوصل الجوال الحقيقي به، ثم الجولة بسكربت براوزستاك نفسه
mkdir -p /tmp/vis out
KEEP_FILE=/tmp/keep SHELL3=1 nohup python3 apps/dalleni-scenario/visual.py apps/dalleni-server /tmp/vis/out full > /tmp/vis/run.log 2>&1 &
for i in $(seq 1 1500); do [ -f /tmp/keep.ready ] && break; sleep 2; done
echo "world ready: $(cat /tmp/keep.ready 2>/dev/null)"; curl -s -o /dev/null -w 'healthz %{http_code}\n' http://127.0.0.1:8080/healthz
curl -sL https://www.browserstack.com/browserstack-local/BrowserStackLocal-linux-x64.zip -o /tmp/bsl.zip && (cd /tmp && unzip -oq bsl.zip)
nohup /tmp/BrowserStackLocal --key "$BS_KEY" --force-local --daemon-off > out/bslocal.log 2>&1 &
for i in $(seq 1 30); do grep -q "You can now access" out/bslocal.log && break; sleep 2; done
tail -2 out/bslocal.log | sed "s/$BS_KEY/…/g"
BSLOCAL=1 python3 .github/scripts/dalleni_tour_bs.py
touch /tmp/keep.done

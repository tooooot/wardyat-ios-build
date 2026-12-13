import json, os, subprocess, time, urllib.request, glob
BASE='https://moallem.wardyat.net'; S=os.environ['LAB_SECRET']; BID='net.wardyat.dalleni'
os.makedirs('shots',exist_ok=True)
def sh(*a,t=120):
    r=subprocess.run(a,capture_output=True,text=True,timeout=t); return (r.stdout+r.stderr).strip()
def http(p):
    q=urllib.request.Request(f'{BASE}/lab5/{S}/e2e/{p}',method='POST',data=b''); q.add_header('User-Agent','curl/8')
    return json.load(urllib.request.urlopen(q,timeout=30))
d=json.loads(sh('xcrun','simctl','list','devices','available','-j'))['devices']
devs=[x for k,v in d.items() if 'iOS' in k for x in v if 'iPhone' in x['name']]
U=([x for x in devs if 'Pro' in x['name']] or devs)[-1]['udid']
print(sh('xcrun','simctl','boot',U)); print(sh('xcrun','simctl','bootstatus',U,'-b'))
APP='DD/Build/Products/Debug-iphonesimulator/App.app'
print(sh('xcrun','simctl','install',U,APP))
new=http('new?kind=owner-sup'); print({k:v for k,v in new.items() if k!='token'})
url=BASE+new['link']
sh('xcrun','simctl','launch',U,BID); time.sleep(25)  # create storage
print('launchctl', [l for l in sh('xcrun','simctl','spawn',U,'launchctl','list').split('\n') if 'UIKitApplication' in l][:8])
sh('xcrun','simctl','io',U,'screenshot','shots/0_first.png')
sh('xcrun','simctl','terminate',U,BID)
c=sh('xcrun','simctl','get_app_container',U,BID,'data'); print('container',c)
print(sh('bash','-c',f'find "{c}/Library" -iname "*local*" -o -iname "*.sqlite3" | head -30'))
print(sh('xcrun','simctl','openurl',U,url)); 
for i in range(6):
    time.sleep(4); sh('xcrun','simctl','io',U,'screenshot',f'shots/1_open_{i}.png')
    print(i,[l.split()[-1] for l in sh('xcrun','simctl','spawn',U,'launchctl','list').split('\n') if 'UIKitApplication' in l])
http('clean?id=%s'%new['inviteId'])

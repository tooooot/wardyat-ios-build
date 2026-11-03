// عامل خدمة بسيط: لا تخزين مؤقت للمحتوى (دائماً من الشبكة). يخزّن صفحة «لا اتصال» فقط ليعرضها عند انقطاع الشبكة.
var OFF='offline-v1';
self.addEventListener('install',function(e){self.skipWaiting();e.waitUntil(caches.open(OFF).then(function(c){return c.add('/offline.html')}).catch(function(){}))});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim())});
self.addEventListener('fetch',function(e){if(e.request.method!=='GET')return;
  e.respondWith(fetch(e.request).catch(function(){
    if(e.request.mode==='navigate')return caches.match('/offline.html').then(function(r){return r||new Response('لا اتصال بالإنترنت',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})});
    return new Response('',{status:503})}))});

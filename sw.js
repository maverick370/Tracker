var CACHE='bfq-v17';
var FILES=['./','index.html','app.css','app.js','config.js','manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png',
'fonts/barlow-condensed-latin-600-normal.woff2','fonts/barlow-condensed-latin-700-normal.woff2',
'fonts/barlow-condensed-latin-ext-600-normal.woff2','fonts/barlow-condensed-latin-ext-700-normal.woff2',
'fonts/inter-latin-wght-normal.woff2','fonts/inter-latin-ext-wght-normal.woff2'];
self.addEventListener('install',function(e){e.waitUntil(caches.open(CACHE).then(function(c){return Promise.all(FILES.map(function(f){return c.add(new Request(f,{cache:'reload'}))}))}).then(function(){return self.skipWaiting()}))});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k!==CACHE}).map(function(k){return caches.delete(k)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('fetch',function(e){
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;
  e.respondWith(caches.open(CACHE).then(function(c){return c.match(e.request).then(function(hit){
    var net=fetch(e.request.url,{cache:'no-cache'}).then(function(res){if(res&&res.ok)c.put(e.request,res.clone());return res}).catch(function(){return hit});
    return hit||net;
  })}));
});

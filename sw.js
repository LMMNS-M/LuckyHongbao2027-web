/* Public assets only. Authentication, saves and API responses never enter Cache Storage. */
const CACHE='hongbao-static-ef5ad5bd2bedee405d40';
const FILES=["/LuckyHongbao2027-web/", "/LuckyHongbao2027-web/index.html", "/LuckyHongbao2027-web/assets/app.js", "/LuckyHongbao2027-web/assets/art/arrow.webp", "/LuckyHongbao2027-web/assets/art/aud-toast-blue.webp", "/LuckyHongbao2027-web/assets/art/background-game.webp", "/LuckyHongbao2027-web/assets/art/background-home-red.webp", "/LuckyHongbao2027-web/assets/art/background-home.webp", "/LuckyHongbao2027-web/assets/art/bitcoin.webp", "/LuckyHongbao2027-web/assets/art/blossom.webp", "/LuckyHongbao2027-web/assets/art/bonus-card.webp", "/LuckyHongbao2027-web/assets/art/bonus-flap-closed.webp", "/LuckyHongbao2027-web/assets/art/bonus-flap-open.webp", "/LuckyHongbao2027-web/assets/art/bonus-frame-red.png", "/LuckyHongbao2027-web/assets/art/bonus-frame.webp", "/LuckyHongbao2027-web/assets/art/bonus-pocket.webp", "/LuckyHongbao2027-web/assets/art/bonus-title.png", "/LuckyHongbao2027-web/assets/art/button-primary.webp", "/LuckyHongbao2027-web/assets/art/button-secondary.webp", "/LuckyHongbao2027-web/assets/art/cabinet.webp", "/LuckyHongbao2027-web/assets/art/confirm-hongbao.webp", "/LuckyHongbao2027-web/assets/art/confirm-question.webp", "/LuckyHongbao2027-web/assets/art/festival-star.png", "/LuckyHongbao2027-web/assets/art/goat.webp", "/LuckyHongbao2027-web/assets/art/hongbao.webp", "/LuckyHongbao2027-web/assets/art/ingot.webp", "/LuckyHongbao2027-web/assets/art/jackpot-title.png", "/LuckyHongbao2027-web/assets/art/lantern.webp", "/LuckyHongbao2027-web/assets/art/lever-axle.webp", "/LuckyHongbao2027-web/assets/art/lever-ball.webp", "/LuckyHongbao2027-web/assets/art/lever-stem.webp", "/LuckyHongbao2027-web/assets/art/lever.webp", "/LuckyHongbao2027-web/assets/art/mandarin.webp", "/LuckyHongbao2027-web/assets/art/pineapple.webp", "/LuckyHongbao2027-web/assets/art/popup-jackpot.webp", "/LuckyHongbao2027-web/assets/art/popup-win.webp", "/LuckyHongbao2027-web/assets/art/sound-off.webp", "/LuckyHongbao2027-web/assets/art/sound-on.webp", "/LuckyHongbao2027-web/assets/art/title-logo.webp", "/LuckyHongbao2027-web/assets/art/win-toast-red.webp", "/LuckyHongbao2027-web/assets/art.css", "/LuckyHongbao2027-web/assets/audio/ambience.wav", "/LuckyHongbao2027-web/assets/audio/big-win.wav", "/LuckyHongbao2027-web/assets/audio/button-start.mp3", "/LuckyHongbao2027-web/assets/audio/coin.wav", "/LuckyHongbao2027-web/assets/audio/jackpot.wav", "/LuckyHongbao2027-web/assets/audio/jazz-lofi.mp3", "/LuckyHongbao2027-web/assets/audio/lever.wav", "/LuckyHongbao2027-web/assets/audio/reels.wav", "/LuckyHongbao2027-web/assets/audio/small-win.wav", "/LuckyHongbao2027-web/assets/audio/soft-empty-buzzer.mp3", "/LuckyHongbao2027-web/assets/audio/stop.wav", "/LuckyHongbao2027-web/assets/audio.js", "/LuckyHongbao2027-web/assets/bonus.css", "/LuckyHongbao2027-web/assets/bonus.js", "/LuckyHongbao2027-web/assets/celebration.css", "/LuckyHongbao2027-web/assets/celebration.js", "/LuckyHongbao2027-web/assets/finale.css", "/LuckyHongbao2027-web/assets/gameplay.js", "/LuckyHongbao2027-web/assets/mobile.css", "/LuckyHongbao2027-web/assets/private-game.js", "/LuckyHongbao2027-web/assets/scenery.js", "/LuckyHongbao2027-web/assets/session.js", "/LuckyHongbao2027-web/assets/statistics.js", "/LuckyHongbao2027-web/assets/style.css", "/LuckyHongbao2027-web/assets/sw-register.js", "/LuckyHongbao2027-web/assets/symbols.svg", "/LuckyHongbao2027-web/assets/transport.js", "/LuckyHongbao2027-web/assets/withdrawal.css", "/LuckyHongbao2027-web/assets/withdrawal.js"];
const allowed=new Set(FILES.map(file=>new URL(file,self.location).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  for(let i=0;i<FILES.length;i+=6)await cache.addAll(FILES.slice(i,i+6));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('hongbao-static-')&&key!==CACHE)await caches.delete(key);
  await self.clients.claim();
})()));
async function cachedResponse(request){
  const cache=await caches.open(CACHE),url=new URL(request.url);url.search='';
  const cached=await cache.match(url.href);
  if(!cached)return fetch(request);
  // Safari's streamed audio uses Range requests, including when offline.
  const range=request.headers.get('Range');
  if(!range)return cached;
  const match=/^bytes=(\d*)-(\d*)$/.exec(range);
  if(!match||(!match[1]&&!match[2]))return fetch(request);
  const bytes=await cached.arrayBuffer(),size=bytes.byteLength;
  const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
  const end=match[1]?(match[2]?Math.min(Number(match[2]),size-1):size-1):size-1;
  if(start>=size||start>end)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${size}`}});
  const headers=new Headers(cached.headers);headers.set('Content-Range',`bytes ${start}-${end}/${size}`);
  headers.set('Content-Length',String(end-start+1));headers.set('Accept-Ranges','bytes');
  return new Response(bytes.slice(start,end+1),{status:206,headers});
}
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);url.search='';
  if(allowed.has(url.href))event.respondWith(cachedResponse(event.request));
});

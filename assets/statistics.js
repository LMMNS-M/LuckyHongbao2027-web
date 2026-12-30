'use strict';
window.HongbaoStats=(()=>{
  const KEY='hongbao-statistics-v1', QUEUE='hongbao-statistics-queue-v1';
  const uid=()=>crypto.randomUUID();
  const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
  const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{}};
  let preference=read(KEY,null);
  if(!preference||typeof preference.enabled!=='boolean')preference={enabled:true,browser_id:uid(),secret:uid()};
  write(KEY,preference);
  const ua=navigator.userAgent,ipad=/iPad/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
  const visit=uid(),info={
    device:ipad?'tablet':/Mobi|iPhone|Android/.test(ua)?'smartphone':'computer',
    os:ipad||/iPhone/.test(ua)?'iOS':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':/Mac/.test(ua)?'macOS':/Linux/.test(ua)?'Linux':'unknown',
    browser:/Edg/.test(ua)?'Edge':/Firefox|FxiOS/.test(ua)?'Firefox':/Chrome|CriOS/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'unknown'
  };
  let mode='home', queue=read(QUEUE,[]), busy=false, retry=0, timer,last=performance.now(),wasVisible=!document.hidden;
  if(!Array.isArray(queue))queue=[];
  function context(){return preference.enabled?{browser_id:preference.browser_id,secret:preference.secret,visit_id:visit,...info}:null;}
  function trim(){queue=queue.filter(item=>item.body?.event?.occurred>Date.now()/1000-7*86400).slice(-600);write(QUEUE,queue);}
  async function flush(){
    if(!preference.enabled||busy||!queue.length)return;
    busy=true;trim();
    try{
      while(queue.length&&preference.enabled){
        const item=queue[0],controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),6000);
        let response;
        try{response=await HongbaoTransport.fetch('statistics',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(item.body),tokenOverride:item.token,signal:controller.signal,keepalive:true});}
        finally{clearTimeout(timeout);}
        if(!response.ok&&![400,401,403].includes(response.status))throw Error('Retry presence later');
        queue=queue.filter(entry=>entry.body.event.id!==item.body.event.id);trim();
      }
      retry=0;
    }catch{clearTimeout(timer);timer=setTimeout(flush,Math.min(60000,2000*2**Math.min(retry++,5)));}
    finally{busy=false;}
  }
  function track(kind,extra={}){
    const now=performance.now(),elapsed=Math.max(0,Math.min(60,(now-last)/1000)),active=wasVisible?elapsed:0;
    last=now;wasVisible=!document.hidden;
    if(!preference.enabled)return;
    queue.push({body:{...context(),event:{id:uid(),kind,occurred:Date.now()/1000,elapsed,active,visible:!document.hidden,mode,...extra}},token:mode==='demo'?null:HongbaoTransport.token()});
    trim();flush();
  }
  const toggle=document.querySelector('#statistics-enabled');
  toggle.checked=preference.enabled;
  toggle.addEventListener('change',()=>{
    if(!toggle.checked)track('visit_end');
    preference.enabled=toggle.checked;write(KEY,preference);last=performance.now();
    if(!preference.enabled){queue=[];write(QUEUE,queue);clearTimeout(timer);}
    else{preference.browser_id||=uid();preference.secret||=uid();write(KEY,preference);track('page_view');}
  });
  setInterval(()=>{if(!document.hidden)track('presence');},10000);
  document.addEventListener('visibilitychange',()=>track('visibility'));
  window.addEventListener('pagehide',()=>track('visit_end'));
  window.addEventListener('pageshow',event=>{if(event.persisted)track('presence');});
  window.addEventListener('online',()=>{retry=0;flush();});
  const api={context,track,setMode:value=>{mode=value;}};
  // Defer until transport and the game can read the initialized statistics interface.
  queueMicrotask(()=>track(performance.getEntriesByType('navigation')[0]?.type==='reload'?'page_reload':'page_view'));
  return api;
})();

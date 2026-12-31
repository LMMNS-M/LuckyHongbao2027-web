'use strict';
window.HongbaoTransport=(()=>{
  const origin=document.querySelector('meta[name="hongbao-api"]')?.content?.replace(/\/$/,'')||location.origin;
  const crossOrigin=origin!==location.origin, key='hongbao-auth-v1';
  let token=null;
  try{token=localStorage.getItem(key);}catch{}
  const save=value=>{token=value;try{if(value)localStorage.setItem(key,value);else localStorage.removeItem(key);}catch{}};
  // Rendering and local games never wait for the Ubuntu server.
  const ready=Promise.resolve();
  async function fetchAPI(path,options={}){
    const {tokenOverride,timeoutMs=5000,...init}=options;
    const headers=new Headers(init.headers||{});
    const auth=tokenOverride===undefined?token:tokenOverride;
    if(auth)headers.set('Authorization','Bearer '+auth);
    if(init.method==='POST')headers.set('X-Hongbao','1');
    if(path==='login')headers.set('X-Hongbao-Client','pages');
    const context=window.HongbaoStats?.context();
    if(context)headers.set('X-Hongbao-Visit',JSON.stringify(context));
    const controller=new AbortController(),abort=()=>controller.abort();
    init.signal?.addEventListener('abort',abort,{once:true});
    if(init.signal?.aborted)controller.abort();
    const timeout=setTimeout(abort,timeoutMs);
    try{
      const response=await fetch(origin+'/api/'+path,{...init,headers,signal:controller.signal,cache:'no-store',credentials:crossOrigin||path==='statistics'?'omit':'same-origin'});
      const session=response.headers.get('X-Hongbao-Token');
      if(response.ok&&path==='login'&&session)save(session);
      if(response.ok&&path==='logout')save(null);
      return response;
    }finally{clearTimeout(timeout);init.signal?.removeEventListener('abort',abort);}
  }
  async function checkReset(){
    try{
      const response=await fetchAPI('info',{timeoutMs:2500}),data=await response.json();
      if(!response.ok||typeof data.reset_version!=='string')return;
      const previous=localStorage.getItem('hongbao-reset-version');
      localStorage.setItem('hongbao-reset-version',data.reset_version);
      if(previous&&previous!==data.reset_version){
        localStorage.removeItem('hongbao-demo-v1');localStorage.removeItem('hongbao-view');
        window.dispatchEvent(new CustomEvent('hongbao-reset'));
      }
    }catch{}
  }
  queueMicrotask(checkReset);window.addEventListener('online',checkReset);
  return {fetch:fetchAPI,token:()=>token,ready,origin};
})();

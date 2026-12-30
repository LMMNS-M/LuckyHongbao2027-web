'use strict';
window.HongbaoTransport=(()=>{
  const origin=document.querySelector('meta[name="hongbao-api"]')?.content?.replace(/\/$/,'')||location.origin;
  const crossOrigin=origin!==location.origin, key='hongbao-auth-v1';
  let token=null;
  try{token=localStorage.getItem(key);}catch{}
  const save=value=>{token=value;try{if(value)localStorage.setItem(key,value);else localStorage.removeItem(key);}catch{}};
  const ready=(async()=>{
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),6000);
    try{
      const response=await fetch(origin+'/api/info',{credentials:'omit',cache:'no-store',signal:controller.signal});
      if(!response.ok)return;
      const data=await response.json();
      if(typeof data.reset_version!=='string')return;
      if(localStorage.getItem('hongbao-reset-version')!==data.reset_version){
        save(null);localStorage.removeItem('hongbao-demo-v1');localStorage.removeItem('hongbao-view');
        localStorage.setItem('hongbao-reset-version',data.reset_version);
      }
    }catch{}finally{clearTimeout(timeout);}
  })();
  async function fetchAPI(path,options={}){
    await ready;
    const {tokenOverride,...init}=options;
    const headers=new Headers(init.headers||{});
    const auth=tokenOverride===undefined?token:tokenOverride;
    if(auth)headers.set('Authorization','Bearer '+auth);
    if(init.method==='POST')headers.set('X-Hongbao','1');
    if(path==='login')headers.set('X-Hongbao-Client','pages');
    const context=window.HongbaoStats?.context();
    if(context)headers.set('X-Hongbao-Visit',JSON.stringify(context));
    const response=await fetch(origin+'/api/'+path,{...init,headers,credentials:crossOrigin||path==='statistics'?'omit':'same-origin'});
    const session=response.headers.get('X-Hongbao-Token');
    if(response.ok&&path==='login'&&session)save(session);
    if(response.ok&&path==='logout')save(null);
    if(response.status===401&&path==='state')save(null);
    return response;
  }
  return {fetch:fetchAPI,token:()=>token,ready};
})();

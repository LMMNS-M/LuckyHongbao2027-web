'use strict';
// Only the self-contained Pages export has a service worker and asset manifest.
if(document.querySelector('meta[name="hongbao-api"]')&&'serviceWorker' in navigator){
  const worker=new URL('../sw.js',document.currentScript.src);
  navigator.serviceWorker.register(worker,{scope:new URL('./',worker).pathname,updateViaCache:'none'}).catch(()=>{});
}

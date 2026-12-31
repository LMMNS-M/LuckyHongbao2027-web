'use strict';
window.HongbaoSession=(()=>{
  const dbPromise=new Promise((resolve,reject)=>{
    const request=indexedDB.open('hongbao-private-v1',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('save');
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
  // Serial read/write transactions also protect two tabs sharing this browser.
  async function edit(update){
    const db=await dbPromise;
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('save','readwrite'),store=tx.objectStore('save');let value;
      tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(tx.error||Error('無法儲存本機進度，請檢查儲存空間。'));tx.onerror=()=>{};
      const get=store.get('active');get.onsuccess=()=>{
        try{const answer=update(get.result||null);value=answer.value;if(answer.record)store.put(answer.record,'active');else if(answer.record===null)store.delete('active');
          if(answer.conflict)store.put(answer.conflict,'last-conflict');
        }catch(error){value=null;tx.abort();reject(error);}
      };
    });
  }
  const read=()=>edit(record=>({value:record}));
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('hongbao-save'):null;
  let working=null,online=true,warning='',pendingCount=0,hasSave=false;
  function announce(record,changed=false){
    pendingCount=record?.queue.length||0;hasSave=!!record;
    window.dispatchEvent(new CustomEvent('hongbao-sync',{detail:{changed}}));
    if(changed)channel?.postMessage('changed');
  }
  channel?.addEventListener('message',async()=>{announce(await read());window.dispatchEvent(new CustomEvent('hongbao-sync',{detail:{changed:true}}));});
  function status(){return {online,pending:pendingCount,hasSave,warning};}
  async function state(){const record=await read();announce(record);return record?HongbaoPrivateGame.project(record):null;}
  async function json(path,options={}){
    const response=await HongbaoTransport.fetch(path,options),data=await response.json();
    if(!response.ok){const error=Error(data.error||'暫時無法連線。');error.status=response.status;error.data=data;throw error;}
    return data;
  }
  async function install(data,auth){
    const record=await edit(old=>{
      if(old?.queue.length&&old.id!==data.state.id)throw Error('另一份紅包仍有待同步進度，請先恢復連線並同步。');
      const same=old?.id===data.state.id&&old.reset===data.reset_version;
      const next=same?{...old,auth,rules:data.rules}:{id:data.state.id,auth,rules:data.rules,reset:data.reset_version,base:data.state,queue:[]};
      if(!next.queue.length)next.base=data.state;
      return {record:next,value:next};
    });
    online=true;warning='';announce(record,true);return HongbaoPrivateGame.project(record);
  }
  async function login(code){
    await sync();
    try{
      await json('login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})});
      const auth=HongbaoTransport.token(),data=await json('package',{tokenOverride:auth});
      await install(data,auth);await sync();return state();
    }catch(error){if(!error.status)throw Error('首次驗證幸運碼需要連線。你仍可選擇 Play for fun，或繼續已儲存的紅包。');throw error;}
  }
  async function resume(){
    const cached=await state();
    if(cached){void sync();return cached;}
    if(!HongbaoTransport.token())return null;
    try{return await install(await json('package'),HongbaoTransport.token());}
    catch{online=false;announce(null);return null;}
  }
  async function mutate(path,body,gameId){
    const answer=await edit(record=>{
      if(!record||record.id!==gameId)throw Error('紅包已在另一個分頁更新，請重新開啟。');
      if(record.queue.some(action=>action.body.action_id===body.action_id))return {value:{state:HongbaoPrivateGame.project(record),replay:true},record};
      if(record.queue.length>=40)throw Error('請先連線同步已儲存的進度。');
      const before=HongbaoPrivateGame.project(record),action={path,body:{version:body.version,action_id:body.action_id,...(path==='bonus/open'?{slot:body.slot}:{})}};
      const reply=HongbaoPrivateGame.apply(before,record.rules,action);
      record.queue.push(action);return {record,value:reply};
    });
    announce(await read());void sync();return answer;
  }
  async function reconcile(remote,expectedId,reason){
    const next=await edit(record=>{
      if(!record||record.id!==expectedId)return {value:record};
      const conflict=record.queue.length?{...record,reason,at:Date.now()}:null;
      const updated=remote?{...record,base:remote,queue:[]}:null;
      return {record:updated,value:updated,conflict};
    });
    warning=reason;announce(next,true);
  }
  async function synchronize(){
    let record=await read();if(!record)return;
    try{
      const info=await json('info');online=true;
      if(info.reset_version!==record.reset){await reconcile(null,record.id,'紅包已重設，請重新輸入幸運碼。');return;}
      while((record=await read())?.queue.length){
        const action=record.queue[0];
        let reply;
        try{reply=await json(action.path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(action.body),tokenOverride:record.auth});}
        catch(error){
          if(error.status===409){await reconcile(error.data.state,record.id,'已同步另一台裝置的進度；重複操作未重複計入。');return;}
          if(error.status===429)return; // Existing pacing rules apply to the replay too.
          throw error;
        }
        if(reply.state.id!==record.id||reply.state.version!==action.body.version+1){
          await reconcile(reply.state.id===record.id?reply.state:null,record.id,'已恢復伺服器的最新紅包進度。');return;
        }
        const updated=await edit(current=>{
          if(current?.id!==record.id)return {value:current};
          // Another tab may already have acknowledged this same action.
          if(current.queue[0]?.body.action_id!==action.body.action_id)return {value:current};
          current.base=reply.state;current.queue.shift();return {record:current,value:current};
        });
        warning='';announce(updated,true);
      }
      if(!record)return;
      const data=await json('package',{tokenOverride:record.auth});
      if(data.state.id!==record.id||data.reset_version!==record.reset){await reconcile(null,record.id,'紅包已重設，請重新輸入幸運碼。');return;}
      const updated=await edit(current=>{
        if(current?.id!==record.id||current.queue.length)return {value:current};
        current.base=data.state;current.rules=data.rules;return {record:current,value:current};
      });
      warning='';announce(updated,true);
    }catch(error){
      online=!!error.status&&error.status<500;
      if(error.status===401)warning='請連線後重新驗證幸運碼；本機進度仍保留。';
      else if(error.status&&error.status!==429)warning='伺服器暫時無法同步；本機進度已保留。';
      announce(await read());
    }
  }
  function sync(){if(working)return working;working=synchronize().catch(()=>{warning='本機儲存暫時無法使用。';}).finally(()=>{working=null;});return working;}
  // No waiting loop owns the game clock. Recover on connection, visibility or retry.
  setInterval(()=>{if(!document.hidden)void sync();},5000);
  window.addEventListener('online',()=>void sync());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void sync();});
  void state().catch(()=>{});
  return {login,resume,state,mutate,sync,status};
})();

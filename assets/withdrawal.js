'use strict';
window.WithdrawalUI=(()=>{
  const $=id=>document.getElementById(id), modal=$('withdrawal');
  let busy=false,timer=null,last=null,session=null;
  const names={ready:'請選擇領取方式。',queued:'已收到發票，正在等待付款。',sending:'付款確認中，請勿重複送出。',unknown:'正在向錢包確認付款結果，請稍後查看。',failed:'付款未成功，請建立新的 Lightning 發票。',manual_pending:'已收到 Bitcoin 主網提款要求，等待主辦人處理。',manual_sending:'主辦人正在處理，等待 Bitcoin 網路確認。',paid:'比特幣獎金已付款完成！'};
  async function api(path,body){
    const response=await HongbaoTransport.fetch('withdrawal'+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const data=await response.json();if(!response.ok)throw Error(data.error||'暫時無法連線，請稍後再試。');return data;
  }
  function display(data){
    last=data;const p=data.payout,available=!p||['ready','failed'].includes(p.state);
    $('withdraw-status').textContent=p?names[p.state]||'要求已收到。':data.enabled?'選擇你的比特幣錢包。':'領取功能準備中，紅包已保留，尚未付款。';
    $('withdraw-amount').textContent=new Intl.NumberFormat('en-US').format(p?.amount??session.amount)+' satoshis';
    $('withdraw-start').disabled=!data.enabled||!available||busy;
    $('invoice-send').disabled=!data.enabled||!available||busy;
    $('address-send').disabled=!available||busy;
    $('withdraw-options').hidden=!available;
    if(p&&['queued','sending','unknown','manual_pending','manual_sending','paid'].includes(p.state))$('withdraw-wallet').hidden=true;
    if(p?.txid)$('withdraw-reference').textContent='BTC transaction: '+p.txid;
  }
  async function refresh(){
    if(!modal.open||busy||document.hidden)return;
    try{display(await api(''));}catch{$('withdraw-status').textContent='伺服器暫時無法連線。領取要求保留中，請稍後查看。';}
  }
  async function action(fn){
    if(busy)return;busy=true;$('withdraw-error').textContent='';if(last)display(last);
    try{await fn();}catch(e){$('withdraw-error').textContent=e.message||'暫時無法連線，請稍後再試。';}
    finally{busy=false;if(last)display(last);}
  }
  $('withdraw-start').addEventListener('click',()=>action(async()=>{
    const data=await api('/lnurl',{});
    $('withdraw-link').href='lightning:'+data.lnurl;
    $('withdraw-lnurl').value=data.lnurl;$('withdraw-wallet').hidden=false;
  }));
  $('withdraw-copy').addEventListener('click',()=>action(async()=>{
    try{await navigator.clipboard.writeText($('withdraw-lnurl').value);$('withdraw-error').textContent='已複製領取連結。';}
    catch{$('withdraw-lnurl').focus();$('withdraw-lnurl').select();}
  }));
  $('invoice-form').addEventListener('submit',e=>{e.preventDefault();action(async()=>{
    const data=await api('/invoice',{invoice:$('withdraw-invoice').value.trim()});display({...last,...data});$('withdraw-invoice').value='';
  });});
  $('address-form').addEventListener('submit',e=>{e.preventDefault();action(async()=>{
    const data=await api('/onchain',{address:$('withdraw-address').value.trim()});display({...last,...data});
  });});
  $('withdraw-close').addEventListener('click',()=>modal.close());
  modal.addEventListener('close',()=>{clearInterval(timer);timer=null;$('withdraw-lnurl').value='';$('withdraw-link').removeAttribute('href');});
  async function open(context){
    session=context;last=null;$('withdraw-wallet').hidden=true;$('withdraw-options').hidden=true;
    $('withdraw-error').textContent='';$('withdraw-reference').textContent='';$('withdraw-status').textContent='正在確認伺服器上的獎金…';
    $('withdraw-amount').textContent=new Intl.NumberFormat('en-US').format(context.amount)+' satoshis';
    if(!modal.open)modal.showModal();
    await action(async()=>{
      await HongbaoSession.sync();
      if(HongbaoSession.status().pending)throw Error('遊戲進度尚未同步。請保持連線，完成後再開啟領取畫面。');
      display(await api(''));
    });
    clearInterval(timer);timer=setInterval(refresh,5000);
  }
  return {open};
})();

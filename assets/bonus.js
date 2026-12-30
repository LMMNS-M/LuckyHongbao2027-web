'use strict';
window.BonusUI=(()=>{
  const dialog=document.getElementById('bonus'),row=document.getElementById('bonus-envelopes');
  const total=document.getElementById('bonus-total'),aud=document.getElementById('bonus-aud');
  const reveal=document.getElementById('bonus-reveal'),progress=document.getElementById('bonus-progress');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Coordinates use the original 1122 × 1402 artwork, so the halos scale with it.
  for(const [x,y] of [[158,307],[239,295],[322,286],[405,281],[724,281],[805,288],[887,298],[967,309]]){
    const light=document.createElement('i');light.style.left=`${x/1122*100}%`;light.style.top=`${y/1402*100}%`;
    dialog.querySelector('.bonus-bulbs').append(light);
  }
  let options,opening=false,shakeTimer,finishTimer,shake,epoch=0;
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function stopShake(){clearTimeout(shakeTimer);shake?.cancel();}
  function scheduleShake(){
    clearTimeout(shakeTimer);if(reduced||!dialog.open||document.hidden||opening||options.getState().bonus.complete)return;
    shakeTimer=setTimeout(()=>{
      const closed=[...row.querySelectorAll('button:not(.is-open)')];
      if(closed.length){const target=closed[Math.floor(Math.random()*closed.length)].querySelector('.envelope-art');
        shake=target.animate([{transform:'rotate(0)'},{transform:'rotate(-2deg)'},{transform:'rotate(2deg)'},{transform:'rotate(0)'}],{duration:240+Math.random()*120});}
      scheduleShake();
    },1500+Math.random()*1500);
  }
  function paint(restored=false){
    const state=options.getState(),bonus=state.bonus;
    for(const button of row.children){
      const item=bonus.opened.find(item=>item.slot===Number(button.dataset.slot));
      if(restored)button.classList.add('restored');
      button.classList.toggle('is-open',!!item);button.classList.toggle('unchosen',bonus.complete&&!item);
      button.disabled=!!item;
      button.querySelector('.envelope-value').textContent=item?options.format(item.gain):'';
      button.setAttribute('aria-label',item?`紅包 ${Number(button.dataset.slot)+1}：${options.format(item.gain)} SATS`:`開啟紅包 ${Number(button.dataset.slot)+1}`);
    }
    progress.textContent=`${bonus.opened.length}/3`;
    document.getElementById('bonus-balance').textContent=`${options.demo?'虛擬餘額':'紅包餘額'} ${options.format(state.balance)} SATS`;
    document.getElementById('bonus-claim').hidden=options.demo;
  }
  async function count(from,to,token){
    const start=performance.now(),duration=reduced?0:650;
    await new Promise(resolve=>{
      function frame(now){
        if(token!==epoch){resolve();return;}
        const t=duration?Math.min(1,(now-start)/duration):1;
        const value=Math.round(from+(to-from)*(1-(1-t)**3));
        total.textContent=options.format(value);options.showAud(aud.id,value);
        if(t<1)requestAnimationFrame(frame);else resolve();
      }requestAnimationFrame(frame);
    });
  }
  function effects(gain){
    const layer=document.getElementById('bonus-effects');layer.replaceChildren();
    if(reduced||document.hidden||!gain)return;
    const amount=gain>=12000?36:24;
    for(let i=0;i<amount;i++){
      const particle=document.createElement('i');particle.className=i%3===0?'bonus-coin bitcoin-face':'bonus-spark';
      particle.style.left=(i%2?88:12)+'%';particle.style.top='42%';
      particle.style.setProperty('--dx',`${(Math.random()-.5)*150}px`);
      particle.style.setProperty('--dy',`${-30-Math.random()*65}px`);
      particle.style.setProperty('--spin',`${180+Math.random()*540}deg`);
      particle.style.setProperty('--delay',`${Math.random()*700}ms`);layer.append(particle);
    }
  }
  function completed(){
    if(!options.getState().bonus.complete)return;
    reveal.textContent=`${options.demo?'虛擬獎勵':'紅包獎勵'} ＋${options.format(options.getState().bonus.total)} SATS`;
    clearTimeout(finishTimer);
    finishTimer=setTimeout(()=>{if(document.hidden)return;const finish=options.onFinish;close();finish();},1900);
  }
  async function pick(slot){
    if(opening||!options.getState().bonus.can_open||options.getState().bonus.opened.some(item=>item.slot===slot))return;
    opening=true;stopShake();const token=epoch,from=options.getState().bonus.total;
    options.sound.stopEffects();document.getElementById('bonus-effects').replaceChildren();
    row.setAttribute('aria-busy','true');reveal.textContent='紅包開啟中…';
    try{
      await options.onPick(slot);
      if(token!==epoch)return;
      const item=options.getState().bonus.opened.find(item=>item.slot===slot);
      if(!item){paint(true);return;}
      const button=row.children[slot];button.classList.remove('restored');
      options.sound.play('stop',{volume:.12,rate:1.6});
      paint();await wait(reduced?0:380);
      if(token!==epoch)return;
      reveal.textContent=`${item.gain?'＋':''}${options.format(item.gain)} SATS`;
      if(item.gain){options.sound.play(item.gain>=12000?'big-win':'small-win',{volume:.38});options.sound.play('coin',{volume:.22,delay:.15});effects(item.gain);}
      else options.sound.play('empty',{volume:.4});
      await count(from,options.getState().bonus.total,token);
      if(options.getState().bonus.complete)completed();
    }catch(error){
      reveal.textContent=error.message||'連線暫時中斷，請再點一次。';paint(true);
      total.textContent=options.format(options.getState().bonus.total);options.showAud(aud.id,options.getState().bonus.total);
      if(options.getState().bonus.complete)completed();
    }finally{opening=false;row.setAttribute('aria-busy','false');scheduleShake();}
  }
  function show(settings){
    if(dialog.open){
      if(!opening){paint(true);total.textContent=options.format(options.getState().bonus.total);options.showAud(aud.id,options.getState().bonus.total);completed();}
      return;
    }
    options=settings;opening=false;epoch++;row.replaceChildren();
    for(let slot=0;slot<5;slot++){
      const button=document.createElement('button');button.type='button';button.className='bonus-envelope';button.dataset.slot=slot;
      button.innerHTML='<span class="envelope-art"><img class="envelope-flap-open" src="/LuckyHongbao2027-web/assets/art/bonus-flap-open.webp" alt=""><span class="envelope-card"><img src="/LuckyHongbao2027-web/assets/art/bonus-card.webp" alt=""><strong class="envelope-value"></strong></span><img class="envelope-pocket" src="/LuckyHongbao2027-web/assets/art/bonus-pocket.webp" alt=""><img class="envelope-flap-closed" src="/LuckyHongbao2027-web/assets/art/bonus-flap-closed.webp" alt=""></span>';
      button.addEventListener('click',()=>pick(slot));row.append(button);
    }
    const bonus=options.getState().bonus;
    paint(true);total.textContent=options.format(bonus.total);options.showAud(aud.id,bonus.total);
    reveal.textContent=bonus.opened.length?`${options.format(bonus.opened.at(-1).gain)} SATS`:'每次開啟都免費';
    document.getElementById('bonus-fairness').textContent=options.demo?'五份獎勵已隨機分配，選擇三個紅包。':'這份紅包心意已安排好，選哪個都一樣幸運。';
    dialog.showModal();row.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
    CelebrationFX.mount(dialog);
    CelebrationFX.stars(dialog);
    scheduleShake();completed();
  }
  function close(){const wasOpen=dialog.open;epoch++;stopShake();clearTimeout(finishTimer);document.getElementById('bonus-effects').replaceChildren();dialog.close();if(wasOpen)CelebrationFX.stop();}
  document.getElementById('bonus-leave').addEventListener('click',()=>{if(!opening){const leave=options.onLeave;close();leave();}});
  document.getElementById('bonus-claim').addEventListener('click',()=>{if(!opening){const claim=options.onClaim;close();claim();}});
  dialog.addEventListener('cancel',event=>{event.preventDefault();if(!opening){const leave=options.onLeave;close();leave();}});
  document.addEventListener('visibilitychange',()=>{stopShake();if(!document.hidden&&dialog.open){scheduleShake();completed();}});
  return {show,close,get isOpen(){return dialog.open;}};
})();

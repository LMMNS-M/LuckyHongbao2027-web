'use strict';
const $ = id => document.getElementById(id);
const sound=window.AudioFX;
const gameplay=window.HongbaoGameplay;
const symbols = ['bitcoin','hongbao','goat','pineapple','mandarin','ingot','blossom','lantern'];
const symbolAsset = symbol => ({bar:'lantern',coin:'mandarin'}[symbol] || symbol);
const labels = {pineapple:'鳳梨',mandarin:'橘子',blossom:'梅花',lantern:'燈籠',bar:'燈籠',hongbao:'紅包',ingot:'元寶',coin:'金幣',goat:'羊',bitcoin:'比特幣'};
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let state = null, demo = false, busy = false, confirmStep = 0, pending = null, displayBalance = null;
const fmt = value => value.toLocaleString('zh-TW');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const demoSaveKey='hongbao-demo-v1';
function saveDemo(){
  if(!demo||!state)return;
  try{localStorage.setItem(demoSaveKey,JSON.stringify(state));localStorage.setItem('hongbao-view','demo');}catch{}
}
function readDemo(){
  try{
    const saved=JSON.parse(localStorage.getItem(demoSaveKey));
    if(!saved||!Number.isSafeInteger(saved.balance)||saved.balance<0||!Number.isInteger(saved.version))return null;
    if(saved.bonus){
      const b=saved.bonus;
      if(JSON.stringify([...b.values].sort((a,b)=>a-b))!==JSON.stringify([0,3000,12000,15000,20000])||b.opened.length>3)return null;
      if(new Set(b.opened.map(item=>item.slot)).size!==b.opened.length||b.opened.some(item=>b.values[item.slot]!==item.gain))return null;
      if(b.total!==50000+b.opened.reduce((sum,item)=>sum+item.gain,0))return null;
    }
    return saved;
  }catch{return null;}
}
function openPendingBonus(){
  if(!state?.bonus||state.claim_status==='requested'||state.jackpot||(!demo&&!state.bonus.can_open))return;
  setSymbols(['hongbao','hongbao','hongbao']);
  BonusUI.show({getState:()=>state,demo,format:fmt,showAud,sound,
    onPick:async slot=>{
      if(demo){
        const bonus=state.bonus;
        if(bonus.complete||bonus.opened.some(item=>item.slot===slot))return;
        const gain=bonus.values[slot];bonus.opened.push({slot,gain});bonus.total+=gain;
        bonus.complete=bonus.opened.length===3;bonus.can_open=!bonus.complete;
        state.balance+=gain;state.version++;saveDemo();
        HongbaoStats.track('demo_envelope',{gain,slot,balance:state.balance,turn:state.turn||0,cost:0});
      }else{
        const data=await api('bonus/open',{slot,version:state.version,action_id:crypto.randomUUID()});state=data.state;
      }
      render();
    },
    onLeave:home,
    onClaim:()=> $('claim').click(),
    onFinish:async()=>{
      if(demo){state.bonus=null;state.active=state.balance>=2000;state.next_cost=state.active?2000:null;saveDemo();render();message('紅包獎勵已加入虛擬餘額，繼續轉出好運！');}
      else if(state.jackpot){busy=true;render();try{await celebrateJackpot(state.bonus.total,state.balance,state.balance);reward();}finally{busy=false;render();}}
    }
  });
}
// The quote affects labels only, never the integer-satoshi game state.
let quote = null, rateBusy = false;
const rateRefreshMs = 5 * 60 * 1000;
const audFormatter = new Intl.NumberFormat('en-AU',{minimumFractionDigits:2,maximumFractionDigits:2});
try {
  const cached=JSON.parse(localStorage.getItem('hongbao-btc-aud'));
  if(validQuote(cached)) quote={...cached,estimated:true};
} catch {}
function validQuote(value) {
  return value && Number.isFinite(value.rate) && value.rate>0 && Number.isFinite(value.fetched_at) && value.fetched_at>0;
}
function showAud(id,sats) {
  const element=$(id);
  element.dataset.sats=String(sats);
  const stale=!quote || quote.estimated || Date.now()-quote.fetched_at*1000>=rateRefreshMs;
  element.dataset.rateStatus=quote?(stale?'estimated':'live'):'unavailable';
  element.textContent=quote?`≈ A$${audFormatter.format(sats/100000000*quote.rate)}${stale?(id==='win-aud'?' ·估':' · 估計'):''}`:(id==='win-aud'?'AUD 暫無':'AUD 匯率暫時無法取得');
  element.title=quote?`Coinbase · ${new Date(quote.fetched_at*1000).toLocaleString('zh-TW')}${stale?' · 使用最近一次匯率':''}`:'等待 BTC/AUD 匯率';
}
function refreshAudLabels() {
  document.querySelectorAll('.aud-value[data-sats]').forEach(element=>showAud(element.id,Number(element.dataset.sats)));
}
async function refreshRate(onOpening=false) {
  if(rateBusy) return;
  rateBusy=true;
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),6000);
  try {
    let latest;
    try {
      const response=await fetch('https://api.coinbase.com/v2/prices/BTC-AUD/spot',{signal:controller.signal,cache:'no-store',credentials:'omit'});
      if(!response.ok)throw Error('Rate unavailable');
      const price=await response.json();
      if(price.data?.currency!=='AUD')throw Error('Invalid currency');
      latest={rate:Number(price.data.amount),fetched_at:Date.now()/1000,estimated:false,source:'Coinbase'};
    } catch {
      const response=await HongbaoTransport.fetch('rate',{timeoutMs:2500,headers:onOpening?{'X-Hongbao-Refresh':'1'}:{}});
      if(!response.ok)throw Error('Rate unavailable');latest=await response.json();
    }
    if(!validQuote(latest)) throw new Error('Invalid rate');
    quote=latest;
    try { localStorage.setItem('hongbao-btc-aud',JSON.stringify(quote)); } catch {}
  } catch { if(quote) quote={...quote,estimated:true}; }
  finally {clearTimeout(timeout);rateBusy=false;refreshAudLabels();}
}
function message(text) { $('message').textContent = text; }
async function api(path, body) {
  if(path==='login')return HongbaoSession.login(body.code);
  if(path==='state'){
    const saved=await HongbaoSession.resume();
    if(saved)return saved;
    const error=Error('首次開啟專屬紅包需要連線驗證幸運碼。');error.status=401;throw error;
  }
  return HongbaoSession.mutate(path,body,state?.id);
}

function render() {
  const playing = !!state;
  HongbaoStats.setMode(demo?'demo':playing?'private':'home');
  sound.setScene(playing?'game':'home');
  $('start').disabled=busy;
  $('demo').disabled=busy;
  document.body.classList.toggle('is-home', !playing);
  $('welcome-art').hidden = playing || HongbaoSession.status().hasSave;
  $('resume-private').hidden = playing || !HongbaoSession.status().hasSave;
  $('machine').hidden = !playing;
  $('mode').hidden = !playing;
  $('welcome').hidden = playing;
  $('controls').hidden = !playing;
  $('mode').textContent = !playing?'獻給你的新年小驚喜':demo?'Play for fun・虛擬獎勵':`${state.name}，這份好運送給你`;
  if(playing&&!demo){const save=HongbaoSession.status();if(save.pending)$('mode').textContent+=' · 本機已儲存，待同步';else if(!save.online)$('mode').textContent+=' · 離線模式';}
  $('payment-note').textContent=HongbaoSession.status().pending?'領取要求已儲存在此裝置，等待連線確認；尚未付款。':'紅包已為你保留。請選擇領取方式或查看付款進度。';
  $('balance-label').textContent = demo?'虛擬 $atoshis':playing?'紅包 · $atoshis':'新年祝福';
  $('balance').textContent = playing?fmt(displayBalance ?? state.balance):'好運滿滿';
  if(playing) showAud('balance-aud',displayBalance ?? state.balance);
  $('unit').textContent = playing?(demo?'虛擬 $atoshis':'$atoshis'):'福氣轉進來';
  $('cost').textContent = !playing || state.next_cost === 0?'免費':state.next_cost === null?'已完成':fmt(state.next_cost);
  $('cost-unit').hidden = !playing || !state.next_cost;
  $('lever').disabled = !playing || !state.active || busy;
  $('machine').classList.toggle('is-ready',!$('lever').disabled);
  $('lever-cue').hidden = !playing || !state.active;
  $('hint').hidden = !playing || !state.active;
  $('claim').hidden = demo;
  $('replay').hidden = !demo || !state || state.active || !!state.bonus;
  $('replay').disabled = busy;
  $('claim').disabled = busy || !playing || state.balance <= 0;
  $('home').disabled = busy;
  $('notice').textContent = demo?'體驗模式僅供娛樂，所有獎勵皆為虛擬，無法領取。':'這是送給你的新年小遊戲，不需要付費或儲值！';
}
function reward() {
  if (demo || !state) return;
  BonusUI.close();
  $('reward-title').textContent = `恭喜你，${state.name}！`;
  $('reward-wish').textContent = '羊年快樂！';
  $('final-gain').hidden = !state.jackpot;
  $('final-gain-amount').textContent=state.jackpot?`＋${fmt(state.jackpot_gain)}`:'';
  $('show-payout').hidden = !state.jackpot;
  $('payment-details').hidden = state.jackpot;
  $('reward').classList.remove('payment-view');
  $('reward-balance').textContent = fmt(state.balance);
  $('reward-unit').textContent = state.jackpot?' SATS':' $atoshis';
  showAud('reward-aud',state.balance);
  $('btc').textContent = `${state.jackpot?'= ':''}${(state.balance / 100000000).toFixed(8)} BTC`;
  $('jackpot-banner').hidden = !state.jackpot;
  $('reward').classList.toggle('is-jackpot', state.jackpot);
  $('celebration').replaceChildren();
  if (!$('reward').open) {
    $('reward').showModal();
    if(state.jackpot) {bitcoinRain();CelebrationFX.start($('reward'),7000);}
  }
  if(state.jackpot)CelebrationFX.stars($('reward'));
}
function symbolImage(symbol) {
  return `<img class="reel-symbol" src="/LuckyHongbao2027-web/assets/art/${symbolAsset(symbol)}.webp" alt="" width="256" height="256">`;
}
function setSymbols(values) {
  document.querySelectorAll('.reel').forEach((reel,i) => {
    reel.innerHTML=symbolImage(values[i]);
    reel.setAttribute('aria-label',labels[values[i]]);
  });
}
const reelMotion=new Map();
function startReels() {
  document.querySelectorAll('.reel').forEach((reel,i)=> {
    syncReelSize(reel);
    const offset=(i*2+Math.floor(Math.random()*symbols.length))%symbols.length;
    const sequence=Array.from({length:symbols.length*2},(_,j)=>symbols[(offset+j)%symbols.length]);
    reel.innerHTML=`<div class="reel-track">${sequence.map(s=>`<div class="reel-cell">${symbolImage(s)}</div>`).join('')}</div>`;
    reel.classList.add('spinning');
    if(!reduced){
      const animation=reel.firstElementChild.animate([{transform:'translateY(0)'},{transform:'translateY(-50%)'}],{duration:570+i*35,iterations:Infinity});
      animation.playbackRate=.18;
      reelMotion.set(reel,animation);
      const start=performance.now();
      function accelerate(now){
        if(reelMotion.get(reel)!==animation)return;
        const t=Math.max(0,Math.min(1,(now-start)/650));animation.playbackRate=.18+.82*(1-(1-t)**2);
        if(t<1)requestAnimationFrame(accelerate);
      }
      requestAnimationFrame(accelerate);
    }
  });
}
async function stopReel(reel, symbol, index) {
  const running=reelMotion.get(reel);reelMotion.delete(reel);
  sound.slowRoll(index);
  if(running) {
    const start=performance.now(), speed=running.playbackRate;
    await new Promise(resolve=> {
      function brake(now){const t=Math.max(0,Math.min(1,(now-start)/340));running.playbackRate=speed*(1-.82*t);if(t<1)requestAnimationFrame(brake);else resolve();}
      requestAnimationFrame(brake);
    });
    running.cancel();
  }
  reel.classList.remove('spinning');
  const previous=symbols[(symbols.indexOf(symbolAsset(symbol))+symbols.length-1)%symbols.length];
  reel.innerHTML=`<div class="reel-track stopping"><div class="reel-cell">${symbolImage(previous)}</div><div class="reel-cell">${symbolImage(symbol)}</div></div>`;
  if(!reduced) {
    const height=reel.getBoundingClientRect().height;
    await reel.firstElementChild.animate([
      {transform:'translateY(0)',offset:0},
      {transform:`translateY(-${height+5}px)`,offset:.78},
      {transform:`translateY(-${height}px)`,offset:1}
    ],{duration:360,easing:'cubic-bezier(.15,.7,.25,1)',fill:'forwards'}).finished;
  }
  reel.innerHTML=symbolImage(symbol);reel.setAttribute('aria-label',labels[symbol]);
  sound.play('stop',{volume:.4,rate:1+index*.025});
  reel.classList.add('landed');setTimeout(()=>reel.classList.remove('landed'),350);
}
async function animateCount(from,to,duration=1100,chimes=true) {
  if(reduced) { $('balance').textContent=fmt(to); showAud('balance-aud',to); return; }
  const started=performance.now();
  // Schedule against the audio clock so an expensive frame cannot skip a chime.
  for(let i=0;chimes && i<7;i++) {
    const progress=i/7;
    sound.play('coin',{volume:.12,rate:.95+progress*.35,delay:duration/1000*progress});
  }
  await new Promise(resolve=> {
    function tick(now) {
      const t=Math.max(0,Math.min(1,(now-started)/duration));
      const shown=Math.round(from+(to-from)*(1-(1-t)**3));
      $('balance').textContent=fmt(shown);
      showAud('balance-aud',shown);
      if(t<1) requestAnimationFrame(tick); else resolve();
    }
    requestAnimationFrame(tick);
  });
}
let rainTimer,counterGlow;
const winCollectionDuration=gain=>[3000,3200,3400,3600][gameplay.winTier(gain)];
function clearCoinLayer(layer) {
  layer.getAnimations({subtree:true}).forEach(animation=>animation.cancel());
  layer.replaceChildren();
}
function bitcoinCoin() {
  const coin=document.createElement('span');
  coin.className='flying-coin';
  const face=document.createElement('span');
  face.className='bitcoin-face';
  face.setAttribute('aria-hidden','true');
  coin.append(face);
  return coin;
}
function burstBitcoin(gain,jackpot=false) {
  if(reduced || document.hidden) return;
  const layer=$('coin-burst');
  clearCoinLayer(layer);
  const source=$('reels').getBoundingClientRect();
  const target=$('balance').getBoundingClientRect();
  const x=source.left+source.width/2, y=source.top+source.height*.65;
  const endX=target.left+target.width/2-x, endY=target.top+target.height/2-y;
  const count=jackpot?48:[18,22,28,34][gameplay.winTier(gain)];
  const collectionDuration=winCollectionDuration(gain);
  for(let i=0;i<count;i++) {
    const coin=bitcoinCoin();
    const spread=(Math.random()-.5)*Math.min(innerWidth*.8,300);
    const lift=jackpot?65+Math.random()*110:20+Math.random()*Math.max(0,source.height*.6-20);
    const scale=.65+Math.random()*.55;
    coin.style.left=x+'px'; coin.style.top=y+'px';
    coin.style.setProperty('--spin-duration',`${.5+Math.random()*.5}s`);
    layer.append(coin);
    const flight=coin.animate([
      {transform:'translate3d(-12px,0,0) scale(.25)',opacity:0,offset:0},
      {transform:`translate3d(${spread*.55}px,${-lift*.7}px,0) scale(${scale})`,opacity:1,offset:.2},
      {transform:`translate3d(${spread}px,${-lift}px,0) scale(${scale})`,opacity:1,offset:.48},
      ...(jackpot?[]:[{transform:`translate3d(${endX-12+(spread-endX)*.3}px,${endY-35}px,0) scale(${scale*.7})`,opacity:.95,offset:.84}]),
      {transform:`translate3d(${endX-12}px,${endY-12}px,0) scale(.35)`,opacity:0,offset:1}
    ],{duration:jackpot?900+Math.random()*450:1800+Math.random()*400,
      delay:jackpot?Math.random()*200:i/(count-1)*(collectionDuration-2200),easing:'ease-in-out',fill:'both'});
    flight.finished.then(()=>{
      const collected=coin.isConnected&&!document.hidden;
      coin.remove();
      // Quiet chimes at actual arrivals, never after leaving or starting another spin.
      if(!jackpot&&collected&&i%Math.ceil(count/7)===0)sound.play('coin',{volume:.12,rate:.95+i/count*.35});
    },()=>coin.remove());
  }
  counterGlow?.cancel();
  counterGlow=$('balance').animate([{color:'#ffdf83'},{color:'#fffbea',textShadow:'0 0 12px #ffd267'},{color:'#ffdf83'}],{duration:600,iterations:jackpot?1:Math.ceil(collectionDuration/600)});
}
function bitcoinRain() {
  const layer=$('bitcoin-rain');
  layer.replaceChildren();clearTimeout(rainTimer);
  if(reduced || document.hidden) return;
  // Fixed particle budget, transform/opacity only; no physics loop on the main thread.
  for(let i=0;i<16;i++) {
    const coin=bitcoinCoin();
    coin.classList.add('rain-coin');
    coin.style.setProperty('--x',`${i%2?84+Math.random()*9:2+Math.random()*9}%`);
    coin.style.setProperty('--drift',`${(Math.random()-.5)*18}px`);
    coin.style.setProperty('--duration',`${3.2+Math.random()*1.4}s`);
    coin.style.setProperty('--delay',`${Math.random()*.8}s`);
    coin.style.setProperty('--fall-distance',`${layer.clientHeight+55}px`);
    coin.style.setProperty('--coin-scale',`${.8+Math.random()*.45}`);
    coin.style.setProperty('--spin-duration',`${.6+Math.random()*.6}s`);
    layer.append(coin);
  }
  rainTimer=setTimeout(()=>layer.replaceChildren(),6000);
}
function clearCoins() {
  clearCoinLayer($('coin-burst'));clearCoinLayer($('bitcoin-rain'));clearTimeout(rainTimer);counterGlow?.cancel();
}
$('reward').addEventListener('close',()=>{clearCoins();CelebrationFX.stop();});
$('payout').addEventListener('click',()=>{if(state&&!demo)WithdrawalUI.open({amount:state.balance});});
$('show-payout').addEventListener('click',async()=> {
  if(busy||!state||demo)return;
  busy=true;$('show-payout').disabled=true;
  try{
    if(state.claim_status!=='requested'){
      const data=await api('claim',{version:state.version,action_id:crypto.randomUUID()});state=data.state;
    }
    $('payment-details').hidden=false; $('show-payout').hidden=true;
    $('reward').classList.add('payment-view'); clearCoins();CelebrationFX.stop();
  }catch(error){message(error.message);}
  finally{busy=false;$('show-payout').disabled=false;render();}
});
// The artwork scales proportionally; each strip cell matches its window at every width.
function syncReelSize(reel) {
  const height=reel.getBoundingClientRect().height;
  if(height) reel.style.setProperty('--cell-height',height+'px');
}
const reelSizer=new ResizeObserver(entries=>entries.forEach(({target})=>syncReelSize(target)));
window.addEventListener('resize',()=>document.querySelectorAll('.reel').forEach(syncReelSize));
document.querySelectorAll('.reel').forEach(reel=>reelSizer.observe(reel));
for(const symbol of symbols) { const image=new Image(); image.src=`/LuckyHongbao2027-web/assets/art/${symbol}.webp`; }
let toastFadeTimer, toastEndTimer;
function hideWinToast() {
  clearTimeout(toastFadeTimer);clearTimeout(toastEndTimer);
  $('win-popup').hidden=true;
  $('win-popup').classList.remove('toast-leaving');
  $('win-effects').replaceChildren();
}
function toastFireworks(tier) {
  const layer=$('win-effects');
  if(reduced) return;
  // Successive bursts stay around the banner edges, above the reels and behind the text.
  const bursts=Math.min(6,4+tier);
  const origins=[[10,16],[91,14],[18,87],[94,62],[12,42],[86,36]];
  for(let burst=0;burst<bursts;burst++) {
    const [x,y]=origins[burst];
    const delay=burst/(bursts-1)*3000;
    const flash=document.createElement('i');flash.className='toast-flash';
    flash.style.setProperty('--origin-x',`${x}%`);flash.style.setProperty('--origin-y',`${y}%`);
    flash.style.setProperty('--delay',`${delay}ms`);layer.append(flash);
    for(let i=0;i<12;i++) {
      const spark=document.createElement('i');
      const angle=Math.PI*2*i/12;
      spark.className=i%3===0?'toast-spark star':'toast-spark';
      spark.style.setProperty('--origin-x',`${x}%`);
      spark.style.setProperty('--origin-y',`${y}%`);
      spark.style.setProperty('--dx',`${Math.cos(angle)*(30+tier*4)}px`);
      spark.style.setProperty('--dy',`${Math.sin(angle)*(30+tier*4)}px`);
      spark.style.setProperty('--spark-color',['#ffe38b','#e84936','#69cbd6'][i%3]);
      spark.style.setProperty('--delay',`${delay}ms`);
      layer.append(spark);
    }
  }
  for(let i=0;i<36+tier*12;i++) {
    const bit=document.createElement('i');bit.className='toast-confetti';
    bit.style.left=`${Math.random()*100}%`;
    bit.style.top=`${Math.random()*28}%`;
    bit.style.setProperty('--paper-width',`${3+Math.random()*4}px`);
    bit.style.setProperty('--paper-height',`${6+Math.random()*5}px`);
    bit.style.setProperty('--spark-color',['#ffcf68','#e84936','#69cbd6'][i%3]);
    bit.style.setProperty('--dx',`${(Math.random()-.5)*70}px`);
    bit.style.setProperty('--delay',`${i%4*650+Math.random()*180}ms`);
    layer.append(bit);
  }
  for(let i=0;i<4+Math.min(4,tier*2);i++) {
    const coin=bitcoinCoin();coin.classList.add('toast-coin');
    coin.style.left=`${i%2?86+i:2+i}%`;
    coin.style.top=`${30+(i%3)*15}%`;
    coin.style.setProperty('--delay',`${i%4*650}ms`);
    layer.append(coin);
  }
}
function celebrate(gain) {
  hideWinToast();
  const tier=gameplay.winTier(gain);
  sound.play(tier===3?'big-win':'small-win',{volume:.4+tier*.04});
  $('win-title').textContent='太棒了！';
  $('win-amount').textContent=`＋${fmt(gain)}`;
  $('win-unit').textContent='SATS';
  showAud('win-aud',gain);
  $('win-popup').hidden=false;
  toastFireworks(tier);
  // The counter unlocks the next spin while the final decorative wave fades away.
  toastFadeTimer=setTimeout(()=> $('win-popup').classList.add('toast-leaving'),4450);
  toastEndTimer=setTimeout(hideWinToast,4800);
}
async function celebrateJackpot(gain,from,to) {
  $('machine').classList.add('jackpot-machine');
  const stage=$('jackpot-stage');
  $('jackpot-gain').textContent=fmt(gain);
  showAud('jackpot-aud',gain);
  CelebrationFX.start(document.body,10000);
  CelebrationFX.stars(document.body);
  stage.hidden=false;
  sound.play('jackpot',{volume:.62});
  burstBitcoin(gain,true);
  let bursts;
  if(!reduced)bursts=setInterval(()=>burstBitcoin(gain,true),1600);
  try {
    await Promise.all([animateCount(from,to,reduced?0:5200),sleep(reduced?1600:7800)]);
  } finally {
    clearInterval(bursts);stage.hidden=true;$('stage-confetti').replaceChildren();
    $('machine').classList.remove('jackpot-machine');
  }
}
async function spin() {
  if(busy || !state?.active) return;
  hideWinToast();clearCoins();sound.stopEffects();
  sound.unlock();sound.play('lever',{volume:.55});sound.startRoll();
  const before=state.balance;
  const cost=state.next_cost;
  // Immediate visual debit; the server remains the authority for private balances.
  displayBalance=before-cost;
  busy=true; $('machine').classList.add('in-motion');render(); message(cost?`本次轉動 −${fmt(cost)} $atoshis`:'FREE SPIN · 第一轉免費！');
  const reels=[...document.querySelectorAll('.reel')];
  startReels();
  $('lever').classList.add('lever-pulling');
  $('lever').style.setProperty('--pull','48px');
  $('lever').style.setProperty('--pull-ratio','1');
  setTimeout(()=> { $('lever').classList.remove('lever-pulling'); $('lever').style.setProperty('--pull','0px'); $('lever').style.setProperty('--pull-ratio','0'); },220);
  const started=performance.now();
  try {
    let data;
    if(demo) {
      const gain=gameplay.demoGain(!state.played);
      const bonus=gain===50000?gameplay.newBonus():null;
      const balance=before-cost+gain;
      data={state:{...state,turn:(state.turn||0)+1,balance,bonus,next_cost:!bonus&&balance>=2000?2000:null,active:!bonus&&balance>=2000,played:true,version:state.version+1},
        result:{gain,cost,symbols:gameplay.reelSymbols(gain,Math.random,!!bonus),bonus:!!bonus}};
      state=data.state;saveDemo();
      HongbaoStats.track('demo_spin',{gain,cost,balance,turn:state.turn});
      if(bonus)HongbaoStats.track('demo_bonus',{gain:0,cost:0,balance,turn:state.turn});
    } else {
      if(!pending) pending={version:state.version,action_id:crypto.randomUUID()};
      data=await api('spin',pending);
      pending=null;
    }
    await sleep(Math.max(0,(reduced?150:950)-(performance.now()-started)));
    const values=data.result?.symbols || (data.state.bonus?['hongbao','hongbao','hongbao']:['bitcoin','goat','lantern']);
    for(let i=0;i<3;i++) {
      await stopReel(reels[i],values[i],i);
    }
    sound.stopRoll();
    state=data.state;
    const debited=displayBalance;
    displayBalance=null;
    if(data.result?.gain) {
      message(`${demo?'虛擬獎勵':'好運來了'}！＋${fmt(data.result.gain)} $atoshis`);
      $('machine').classList.add('win');
      if(state.bonus){
        sound.play('big-win',{volume:.4});await animateCount(debited,state.balance);
        // Only a freshly awarded bonus gets the reveal. Resuming a saved game opens it directly.
        if(data.result.bonus)await CelebrationFX.intro();
      }
      else if(state.jackpot) await celebrateJackpot(data.result.gain,debited,state.balance);
      else {
        burstBitcoin(data.result.gain);
        celebrate(data.result.gain);
        await animateCount(debited,state.balance,winCollectionDuration(data.result.gain),false);
      }
      $('machine').classList.remove('win');
    } else {
      if(data.result?.gain===0)sound.play('empty',{volume:.4});
      $('balance').textContent=fmt(state.balance);
      message(data.replay?'已恢復你最新的紅包進度。':demo&&!state.active?'這次的好運先休息一下，再玩一次吧！':'差一點點！下一轉再接好運。');
    }
    if(state.jackpot || state.claim_status==='requested') reward();
  } catch(error) {
    if(error.status) pending=null;
    message(error.message || '連線暫時中斷，請再試一次以恢復進度。');
    setSymbols(['bar','goat','hongbao']);
  } finally { sound.stopRoll();$('machine').classList.remove('in-motion');for(const animation of reelMotion.values())animation.cancel();reelMotion.clear();displayBalance=null; reels.forEach(r=>r.classList.remove('spinning')); busy=false; render(); }
  openPendingBonus();
}
$('login').addEventListener('submit',async event=> {
  event.preventDefault(); if(busy) return;
  busy=true; render();
  const intro=sound.launchGame();
  try {
    state=await api('login',{code:$('code').value});
    $('code').value=''; $('code').blur(); demo=false; pending=null;
    try{localStorage.removeItem('hongbao-view');}catch{}
    message(state.played?'歡迎回來，你的好運都在這裡。':'第一轉免費，拉下拉桿，開啟新年好運！');
    render();await intro;
    if(state.jackpot || state.claim_status==='requested') reward();
  } catch(error) { message(error.message); }
  finally { await intro;busy=false;render();openPendingBonus(); }
});
async function startDemo(restart=false) {
  if(busy) return;
  busy=true;
  const intro=sound.launchGame();
  demo=true; pending=null;
  const saved=restart?null:readDemo();
  state=saved||{balance:0,next_cost:0,active:true,played:false,version:0,turn:0,bonus:null};saveDemo();
  HongbaoStats.setMode('demo');HongbaoStats.track(saved?.bonus?'demo_resume':'demo_start',{balance:state.balance,turn:state.turn||0});
  $('code').value=''; setSymbols(['bitcoin','hongbao','goat']); render(); message('第一轉免費！之後每次轉動 2,000 虛擬 $atoshis。');
  try {await intro;} finally {busy=false;render();openPendingBonus();}
}
$('demo').addEventListener('click',()=>startDemo());
$('replay').addEventListener('click',()=>startDemo(true));
async function home() {
  if(busy) return;
  // Returning home keeps the authenticated offline save on this device.
  if(!demo)void HongbaoSession.sync();
  if(demo){saveDemo();HongbaoStats.track('demo_end',{balance:state.balance,turn:state.turn||0});}
  try{localStorage.removeItem('hongbao-view');}catch{}
  BonusUI.close();hideWinToast();sound.stopEffects();clearCoins(); $('reward').close(); state=null; demo=false; pending=null; render();
  setSymbols(['bitcoin','hongbao','goat']); message('一轉好運，迎接新的一年。');
}
$('home').addEventListener('click',home); $('reward-home').addEventListener('click',home);
for(const name of ['confirm-question','confirm-hongbao']) {const image=new Image();image.src=`/LuckyHongbao2027-web/assets/art/${name}.webp`;}
let confirmAnimation;
function showConfirmation(step) {
  confirmStep=step;
  const second=step===2;
  $('confirm').dataset.step=String(step);
  $('confirm').setAttribute('aria-describedby',second?'confirm-text confirm-extra':'confirm-text');
  $('confirm-art').src=`/LuckyHongbao2027-web/assets/art/${second?'confirm-hongbao':'confirm-question'}.webp`;
  $('confirm-art').width=second?1274:1179;
  $('confirm-art').height=second?1042:1065;
  $('confirm-title').textContent=second?'真的決定好了嗎？':'咩～現在就要領取紅包嗎？';
  $('confirm-text').textContent=second?'領取成功後，這次紅包遊戲就結束囉！':'還有新年驚喜等著你喔！';
  $('confirm-extra').hidden=!second;
  $('confirm-claim').textContent=second?'確定領取':'我要領取';
  if(!$('confirm').open)$('confirm').showModal();
  $('continue').focus({preventScroll:true});
  confirmAnimation?.cancel();
  if(!reduced)confirmAnimation=$('confirm').querySelector('.confirm-panel').animate([
    {opacity:0,transform:'scale(.94)'},{opacity:1,transform:'scale(1)'}
  ],{duration:240,easing:'cubic-bezier(.2,.8,.25,1)'});
}
$('claim').addEventListener('click',()=> {
  if(busy || demo || !state || state.balance<=0) return;
  if(state.jackpot || state.claim_status==='requested') { reward(); return; }
  hideWinToast();
  showConfirmation(1);
});
$('continue').addEventListener('click',()=> $('confirm').close());
$('confirm').addEventListener('cancel',event=>{if(busy)event.preventDefault();});
$('confirm').addEventListener('close',()=>{confirmStep=0;confirmAnimation?.cancel();openPendingBonus();});
$('confirm-claim').addEventListener('click',async()=> {
  if(confirmStep===1) {
    showConfirmation(2);return;
  }
  if(busy || confirmStep!==2) return;
  busy=true; $('confirm-claim').disabled=true; $('continue').disabled=true;
  try {
    const data=await api('claim',{version:state.version,action_id:crypto.randomUUID()});
    state=data.state; $('confirm').close(); reward();
  } catch(error) { $('confirm').close(); message(error.message); }
  finally { busy=false; $('confirm-claim').disabled=false; $('continue').disabled=false; render(); }
});
// Pointer Events work with touch, mouse and pen. Only the lever blocks scrolling.
let drag=null, ignoreClick=false;
$('lever').addEventListener('pointerdown',event=> {
  if($('lever').disabled) return;
  sound.unlock();
  $('lever').classList.add('dragging');
  drag={y:event.clientY,moved:0}; $('lever').setPointerCapture(event.pointerId);
});
$('lever').addEventListener('pointermove',event=> {
  if(!drag) return;
  drag.moved=Math.max(0,Math.min(55,event.clientY-drag.y));
  $('lever').style.setProperty('--pull',drag.moved+'px');
  $('lever').style.setProperty('--pull-ratio',drag.moved/55);
});
$('lever').addEventListener('pointerup',()=> {
  if(!drag) return;
  $('lever').classList.remove('dragging');
  drag=null; ignoreClick=true; spin(); setTimeout(()=>ignoreClick=false,350);
});
$('lever').addEventListener('pointercancel',()=> {
  $('lever').classList.remove('dragging');
  drag=null; $('lever').style.setProperty('--pull','0px'); $('lever').style.setProperty('--pull-ratio','0');
});
$('lever').addEventListener('click',()=> {if(!ignoreClick) spin();});
async function resume() {
  await HongbaoTransport.ready;
  if(busy || demo) return;
  try{
    if(!state&&localStorage.getItem('hongbao-view')==='demo'){
      const saved=readDemo();if(saved){state=saved;demo=true;render();HongbaoStats.track('demo_resume',{balance:state.balance,turn:state.turn||0});openPendingBonus();return;}
    }
  }catch{}
  try {
    const latest=await api('state'); if(busy||demo)return;state=latest; render();
    message('歡迎回來，你的好運都在這裡。');
    if(state.jackpot || state.claim_status==='requested') reward();
    else openPendingBonus();
  } catch(error) {
    if(error.status===401 && state) {state=null; render(); message('請重新輸入專屬幸運碼以繼續。');}
    else if(error.status!==401) message('本機進度仍保留，也可選擇 Play for fun。');
  }
}
document.addEventListener('visibilitychange',()=> {
  if(!document.hidden) {resume();refreshRate(true);} else {clearCoins();hideWinToast();}
});
window.addEventListener('pageshow',event=> {if(event.persisted) resume();});
window.addEventListener('hongbao-reset',()=>{if(demo&&!busy){state=null;demo=false;BonusUI.close();render();message('遊戲已重設，可以重新開始。');}});
$('resume-private').addEventListener('click',()=>{sound.unlock();resume();});
let syncRefreshNeeded=false;
window.addEventListener('hongbao-sync',event=>{
  if(event.detail.changed)syncRefreshNeeded=true;
  if(!busy)render();
});
setInterval(async()=>{
  if(!syncRefreshNeeded||busy||demo||!state)return;
  syncRefreshNeeded=false;
  const saved=await HongbaoSession.state();if(busy||demo)return;
  state=saved;render();
  const warning=HongbaoSession.status().warning;
  if(warning){message(warning);BonusUI.close();$('reward').close();}
  if(state&&(state.jackpot||state.claim_status==='requested')&&!$('reward').open)reward();
  if(!state){BonusUI.close();$('reward').close();}
  else if(state.bonus&&!state.jackpot)openPendingBonus();
},500);
render(); resume(); refreshRate(true);
setInterval(refreshRate,rateRefreshMs);

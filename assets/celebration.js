'use strict';
// One bounded canvas follows the active dialog into Safari's top layer.
// Decorative effects never own balances, saved progress or envelope choices.
window.CelebrationFX=(()=>{
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const canvas=document.createElement('canvas'),context=canvas.getContext('2d');
  canvas.id='festival-confetti';canvas.setAttribute('aria-hidden','true');
  const introDialog=document.getElementById('jackpot-intro');
  const colors=['#ffe9a4','#f9bf39','#ef5a46','#65cad0','#fff2cc','#df838e'];
  let particles=[],sparks=[],frameId=0,last=0,elapsed=0,emission=0,nextBurst=0,burstIndex=0,width=0,height=0;
  let introRemaining=0,finishIntro=null;
  let starHost=null,fallingStars=[],starTime=0,nextStar=0,nextProtection=0,protectedAreas=[];
  const starImage=new Image(),starSprite=document.createElement('canvas'),trailSprite=document.createElement('canvas');
  starSprite.width=96;starSprite.height=91;trailSprite.width=16;trailSprite.height=48;
  let starReady=false;
  starImage.onload=()=>{
    // Sample the painted star, excluding the large transparent PNG margins.
    starSprite.getContext('2d').drawImage(starImage,255,267,739,699,0,0,96,91);starReady=true;
  };
  starImage.src='/LuckyHongbao2027-web/assets/art/festival-star.png';
  const trail=trailSprite.getContext('2d'),gradient=trail.createLinearGradient(0,0,0,48);
  gradient.addColorStop(0,'#ffd56a00');gradient.addColorStop(1,'#ffe9a480');
  trail.fillStyle=gradient;trail.beginPath();trail.moveTo(8,0);trail.lineTo(13,48);trail.lineTo(3,48);trail.closePath();trail.fill();
  function resize(){
    const previousWidth=width;
    width=innerWidth;height=innerHeight;
    if(previousWidth)fallingStars.forEach(star=>{star.x*=width/previousWidth;});
    const ratio=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    context.setTransform(ratio,0,0,ratio,0,0);
  }
  function paper(prefill=false){
    return {x:Math.random()*width,y:prefill?Math.random()*height:-20-Math.random()*100,
      vx:(Math.random()-.5)*60,vy:75+Math.random()*115,w:4+Math.random()*5,h:6+Math.random()*7,
      angle:Math.random()*Math.PI*2,spin:(Math.random()-.5)*5,phase:Math.random()*6.28,
      color:colors[Math.floor(Math.random()*colors.length)]};
  }
  function firework(){
    const x=width*(burstIndex++%2?.84:.16),y=height*(.18+Math.random()*.55);
    for(let i=0;i<32;i++){
      const angle=Math.PI*2*i/32,speed=65+Math.random()*80;
      sparks.push({x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,life:1.35,color:colors[i%colors.length]});
    }
    sparks=sparks.slice(-96);
  }
  function mount(host=document.body){if(canvas.parentElement!==host)host.append(canvas);}
  function makeStar(prefill=false){
    const life=8+Math.random()*5,size=12+Math.random()*17;
    const lane=Math.random(),x=width*(lane<.3?.03+Math.random()*.15:lane>.7?.82+Math.random()*.15:Math.random());
    return {x,life,size,age:prefill?Math.random()*life*.72:0,drift:(Math.random()-.5)*60,
      phase:Math.random()*6.28,angle:Math.random()*6.28,spin:(Math.random()<.5?-1:1)*(.35+Math.random()*.65)};
  }
  function stars(host){
    if(reduced.matches||!context||starHost===host)return;
    starHost=host;starTime=0;nextStar=.2+Math.random()*.6;nextProtection=0;
    mount(host);resize();fallingStars=Array.from({length:6},()=>makeStar(true));queue();
  }
  function measureProtectedAreas(){
    const selectors=starHost.id==='bonus'
      ?'#bonus-title,.bonus-counter,#bonus-aud,#bonus-instruction,#bonus-envelopes,#bonus-reveal,.bonus-meta,.bonus-actions'
      :starHost.id==='reward'
        ?'#jackpot-banner,#final-gain,#reward-title,#reward-wish,.reward-amount,#show-payout'
        :'#jackpot-stage h2,#jackpot-stage p,#jackpot-aud';
    protectedAreas=[...starHost.querySelectorAll(selectors)].map(element=>{
      const box=element.getBoundingClientRect();
      return {left:box.left-5,right:box.right+5,top:box.top-(element.id==='bonus-envelopes'?32:5),bottom:box.bottom+5,width:box.width};
    }).filter(box=>box.width>0);
  }
  function clearance(x,y){
    return protectedAreas.reduce((distance,box)=>Math.min(distance,Math.hypot(Math.max(box.left-x,0,x-box.right),Math.max(box.top-y,0,y-box.bottom))),Infinity);
  }
  function drawStars(dt){
    starTime+=dt;
    if(starTime>=nextProtection){measureProtectedAreas();nextProtection=starTime+.35;}
    if(starTime>=nextStar){
      if(fallingStars.length<18)fallingStars.push(makeStar());
      nextStar=starTime+.45+Math.random()*.9;
    }
    fallingStars=fallingStars.filter(star=>star.age<star.life);
    for(const star of fallingStars){
      star.age+=dt;
      const x=star.x+Math.sin(star.age*.55+star.phase)*star.drift;
      const y=-star.size+(height+star.size*2)*star.age/star.life;
      const space=Math.min(clearance(x,y),clearance(x,y-star.size/2-22));
      const alpha=.9*Math.min(1,star.age/.9,(star.life-star.age)/1.3)*Math.max(0,Math.min(1,(space-star.size*.55)/14));
      if(alpha<=0||!starReady)continue;
      context.save();context.translate(x,y);context.globalAlpha=alpha*.6;
      context.drawImage(trailSprite,-8,-star.size/2-36,16,40);
      for(let i=0;i<3;i++){
        context.globalAlpha=alpha*(.2+.45*(1+Math.sin(star.age*6+i*2))/2);
        context.fillStyle='#fff0b5';context.beginPath();context.arc(Math.sin(star.age*2+i)*3,-star.size/2-7-i*9,1.3-i*.2,0,Math.PI*2);context.fill();
      }
      context.globalAlpha=alpha;context.rotate(star.angle+star.age*star.spin);
      context.drawImage(starSprite,-star.size/2,-star.size*91/192,star.size,star.size*91/96);context.restore();
    }
  }
  function start(host=document.body,duration=9000){
    stop();
    if(reduced.matches||document.hidden||!context)return;
    mount(host);resize();emission=duration/1000;elapsed=0;nextBurst=0;burstIndex=0;
    particles=Array.from({length:width<600?240:320},()=>paper(true));
    queue();
  }
  function stop(){
    particles=[];sparks=[];fallingStars=[];starHost=null;protectedAreas=[];canvas.remove();
    if(!finishIntro){cancelAnimationFrame(frameId);frameId=0;last=0;}
  }
  function queue(){if(!frameId&&!document.hidden)frameId=requestAnimationFrame(tick);}
  function tick(now){
    frameId=0;
    const visibleDelta=last?(now-last)/1000:0,dt=Math.min(visibleDelta,.05);last=now;
    if(finishIntro){
      introRemaining-=visibleDelta;
      if(introRemaining<=0){const done=finishIntro;finishIntro=null;introDialog.close();if(particles.length)mount();done();}
    }
    if(particles.length||starHost)context.clearRect(0,0,width,height);
    if(particles.length){
      elapsed+=dt;
      if(elapsed<emission&&elapsed>=nextBurst){firework();nextBurst+=.8;}
      const fade=Math.min(1,Math.max(0,(emission+3.5-elapsed)/1.5));
      const overFrame=canvas.parentElement!==document.body&&canvas.parentElement!==introDialog;
      for(const p of particles){
        p.y+=p.vy*dt;p.x+=(p.vx+Math.sin(elapsed*1.6+p.phase)*22)*dt;p.angle+=p.spin*dt;
        if(p.y>height+25&&elapsed<emission)Object.assign(p,paper());
        if(p.x<-20)p.x=width+10;if(p.x>width+20)p.x=-10;
        context.save();context.translate(p.x,p.y);context.rotate(p.angle);
        // Keep amounts and choices readable beneath the full-screen shower.
        const overCopy=overFrame&&p.x>width*.16&&p.x<width*.84&&p.y>height*.16&&p.y<height*.86;
        context.globalAlpha=(overCopy?.28:.9)*fade;context.fillStyle=p.color;
        context.scale(1,Math.max(.16,Math.abs(Math.cos(elapsed*3+p.phase))));
        context.fillRect(-p.w/2,-p.h/2,p.w,p.h);context.restore();
      }
      sparks=sparks.filter(p=>p.life>0);
      for(const p of sparks){
        p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=65*dt;
        context.globalAlpha=Math.max(0,p.life/1.35)*fade;context.fillStyle=p.color;
        context.fillRect(p.x,p.y,3,3);
      }
      context.globalAlpha=1;
      if(elapsed>=emission+3.5){particles=[];sparks=[];}
    }
    if(starHost)drawStars(dt);
    if(!particles.length&&!starHost)canvas.remove();
    if(particles.length||starHost||finishIntro)queue();else last=0;
  }
  function intro(){
    if(finishIntro)return Promise.resolve();
    introDialog.showModal();start(introDialog,9000);
    introRemaining=reduced.matches?1.2:3.2;
    return new Promise(resolve=>{finishIntro=resolve;last=0;queue();});
  }
  introDialog.addEventListener('cancel',event=>event.preventDefault());
  window.addEventListener('resize',()=>{if(canvas.isConnected){resize();nextProtection=0;}});
  document.addEventListener('visibilitychange',()=>{
    cancelAnimationFrame(frameId);frameId=0;last=0;
    document.body.classList.toggle('celebration-paused',document.hidden);
    if(introDialog.open)introDialog.getAnimations({subtree:true}).forEach(animation=>document.hidden?animation.pause():animation.play());
    if(!document.hidden&&(particles.length||starHost||finishIntro))queue();
  });
  reduced.addEventListener('change',()=>{
    if(reduced.matches){stop();return;}
    const host=document.querySelector('#bonus[open],#reward.is-jackpot[open]:not(.payment-view)');
    if(host)stars(host);
    else if(!document.getElementById('jackpot-stage').hidden)stars(document.body);
  });
  return {start,mount:host=>{if(particles.length||starHost)mount(host);},stars,stop,intro};
})();

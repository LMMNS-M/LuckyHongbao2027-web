'use strict';
// Art-space coordinates: both supplied backgrounds are 941 × 1672.
// A single cover transform keeps every lantern attached to its painted position.
(()=> {
  const scene=document.getElementById('scenery');
  const plane=scene.querySelector('.scene-plane');
  const lanterns={
    home:[[146,171,140,126],[837,211,114,100],[153,706,48,48],[838,676,48,48],[927,646,46,46],[776,714,30,27]],
    game:[[118,153,132,110],[841,199,122,104],[167,616,40,40],[222,654,26,26],[260,676,18,20],[288,703,14,16],[808,627,56,48],[906,616,58,50],[708,667,25,26],[674,675,22,22],[616,712,14,17]]
  };
  for(const [mode,points] of Object.entries(lanterns)) {
    const layer=plane.querySelector('.scene-'+mode+'-lights');
    points.forEach(([x,y,w,h],i)=> {
      const glow=document.createElement('i');glow.className='lantern-glow';
      glow.dataset.artX=x;glow.dataset.artY=y;
      glow.style.left=x/941*100+'%';glow.style.top=y/1672*100+'%';
      glow.style.width=w/941*100+'%';glow.style.height=h/1672*100+'%';
      glow.style.setProperty('--flicker-duration',`${2.4+Math.random()*1.8}s`);
      glow.style.setProperty('--flame-duration',`${1.1+Math.random()*.7}s`);
      glow.style.setProperty('--flicker-phase',`${-Math.random()*5}s`);
      layer.append(glow);
    });
  }
  const particles=plane.querySelector('.scene-particles');
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const motes=[];
  let viewport={width:0,height:0,left:0};
  const between=(min,max)=>min+Math.random()*(max-min);
  const fireflyCount=40,sparkleCount=4;
  for(let i=0;i<fireflyCount+sparkleCount;i++) {
    const sparkle=i<sparkleCount;
    const dot=document.createElement('i');dot.className=sparkle?'scene-sparkle':'scene-firefly';
    particles.append(dot);
    motes.push({dot,sparkle,animation:null,x:0,y:0});
  }
  function place(mote) {
    mote.dot.style.left=`${-viewport.left+mote.x*viewport.width}px`;
    mote.dot.style.top=`${mote.y*viewport.height}px`;
  }
  function drift(mote,initial=false) {
    if(reducedMotion.matches || document.hidden)return;
    const {dot,sparkle}=mote;
    // Sample the visible crop, not the off-screen parts of the cover image.
    // Most motes float at the sides, where the machine and cards cannot hide them.
    const side=Math.random()<.78;
    const x=side?(Math.random()<.5?between(.025,.11):between(.89,.975)):between(.15,.85);
    const y=side?between(.12,.94):between(.22,.40);
    mote.x=x;mote.y=y;place(mote);
    const depth=Math.random();
    const size=sparkle?between(5,8):1.6+depth*depth*4;
    dot.style.width=dot.style.height=`${size}px`;
    const dx=between(-16,16),rise=between(26,62),sway=between(-9,9);
    const frames=sparkle?[
      {opacity:0,transform:'scale(.4)',offset:0},
      {opacity:.72,transform:'scale(1)',offset:.38},
      {opacity:.22,transform:'scale(.7)',offset:.56},
      {opacity:.48,transform:'scale(.9)',offset:.68},
      {opacity:0,transform:'scale(.3)',offset:1}
    ]:[
      {opacity:0,transform:'translate3d(0,0,0) scale(.7)',offset:0},
      {opacity:.65,transform:`translate3d(${sway}px,${-rise*.18}px,0) scale(1)`,offset:.22},
      {opacity:.9,transform:`translate3d(${dx*.4}px,${-rise*.5}px,0) scale(.85)`,offset:.5},
      {opacity:.48,transform:`translate3d(${dx-sway}px,${-rise*.8}px,0) scale(1)`,offset:.76},
      {opacity:0,transform:`translate3d(${dx}px,${-rise}px,0) scale(.6)`,offset:1}
    ];
    // Composited opacity/transform only; recycle a fixed pool, without a frame loop.
    const animation=dot.animate(frames,{
      duration:sparkle?between(1600,2400):between(6500,10500),
      delay:initial?between(0,1800):sparkle?between(3500,7500):between(500,2600),
      easing:'ease-in-out',fill:'both'
    });
    mote.animation=animation;
    animation.onfinish=()=>{
      animation.cancel();mote.animation=null;
      drift(mote);
    };
  }
  function syncMotion() {
    scene.classList.toggle('scene-paused',document.hidden);
    for(const mote of motes) {
      if(reducedMotion.matches) {
        mote.animation?.cancel();mote.animation=null;
      } else if(document.hidden) {
        mote.animation?.pause();
      } else if(mote.animation) {
        mote.animation.play();
      } else drift(mote,true);
    }
  }
  function fit() {
    const {width,height}=scene.getBoundingClientRect();
    const scale=Math.max(width/941,height/1672);
    plane.style.width=941*scale+'px';plane.style.height=1672*scale+'px';
    plane.style.left=(width-941*scale)/2+'px';
    viewport={width,height,left:(width-941*scale)/2};
    motes.forEach(place);
    scene.dataset.ready='true';
  }
  new ResizeObserver(fit).observe(scene);
  window.addEventListener('resize',fit,{passive:true});
  window.visualViewport?.addEventListener('resize',fit,{passive:true});
  document.addEventListener('visibilitychange',syncMotion);
  reducedMotion.addEventListener('change',syncMotion);
  fit();
  syncMotion();
})();

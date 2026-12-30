'use strict';
// Original Sound effects and the user's supplied jazz recording, all served locally.
window.AudioFX=(()=> {
  const names=['lever','reels','stop','small-win','big-win','coin','jackpot','ambience','launch','empty'];
  const masterLevel=.8, ambienceVolume=.28, ambienceDucked=.10;
  const music=document.getElementById('background-music');
  const musicLevels={idle:.16,rolling:.08,win:.05};
  let enabled=true, context, master, musicGain, rolling, ambience, loadPromise, interacted=false, winUntil=0, mixTimer;
  let scene='home', launching=false;
  const buffers=new Map(), active=new Set();
  try {enabled=localStorage.getItem('hongbao-sound')!=='off';} catch {}
  function setup() {
    if(context) return;
    const AudioContext=window.AudioContext||window.webkitAudioContext;
    if(!AudioContext) return;
    context=new AudioContext();
    master=context.createGain();master.gain.value=enabled?masterLevel:0;
    const limiter=context.createDynamicsCompressor();
    limiter.threshold.value=-12;limiter.knee.value=12;limiter.ratio.value=8;
    limiter.attack.value=.003;limiter.release.value=.15;
    master.connect(limiter);limiter.connect(context.destination);
    // Stream the full stereo MP3 instead of decoding minutes of audio into RAM.
    musicGain=context.createGain();musicGain.gain.value=0;
    context.createMediaElementSource(music).connect(musicGain);musicGain.connect(master);
    context.addEventListener('statechange',()=> {if(context.state==='running')startBackground();updateButton();});
  }
  function preload() {
    if(loadPromise) return loadPromise;
    try {setup();} catch {return Promise.resolve();}
    if(!context) return Promise.resolve();
    // Keep successful buffers and retry missing clips on the next gesture.
    loadPromise=Promise.allSettled(names.filter(name=>!buffers.has(name)).map(async name=> {
      const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8000);
      try {
        const response=await fetch(`/LuckyHongbao2027-web/assets/audio/${({launch:'button-start.mp3',empty:'soft-empty-buzzer.mp3'})[name]||name+'.wav'}`,{signal:controller.signal});
        if(!response.ok) return;
        const bytes=await response.arrayBuffer();
        const buffer=await new Promise((resolve,reject)=>context.decodeAudioData(bytes,resolve,reject));
        buffers.set(name,buffer);
        if(name==='ambience')startAmbience();
      } finally {clearTimeout(timeout);}
    })).finally(()=> {loadPromise=null;updateButton();});
    return loadPromise;
  }
  function unlock() {
    interacted=true;
    try {
      setup();
      if(!context||!enabled)return Promise.resolve();
      // Called directly from a gesture, before any asynchronous work (iOS Safari).
      const resumed=context.resume().then(()=>{startBackground();updateButton();}).catch(()=>{});
      startMusic(); // HTML media also needs its play() call inside the iPhone gesture.
      const silent=context.createBufferSource();silent.buffer=context.createBuffer(1,1,context.sampleRate);
      silent.connect(master);silent.start();
      const loaded=preload();
      return Promise.all([resumed,loaded]);
    } catch {return Promise.resolve();}
  }
  function play(name,{volume=.4,rate=1,loop=false,delay=0}={}) {
    if(!enabled||document.hidden||context?.state!=='running'||!buffers.has(name)||(launching&&name!=='launch'))return null;
    const source=context.createBufferSource(), gain=context.createGain();
    source.buffer=buffers.get(name);source.playbackRate.value=rate;source.loop=loop;
    gain.gain.value=volume;source.connect(gain);gain.connect(master);
    const voice={source,gain};active.add(voice);
    source.onended=()=>{active.delete(voice);if(ambience===voice)ambience=null;source.disconnect();gain.disconnect();};
    if(['small-win','big-win','jackpot'].includes(name))duckMusic(Math.max(0,delay)+source.buffer.duration/rate+.35);
    source.start(context.currentTime+Math.max(0,delay));return voice;
  }
  function musicLevel(){
    if(!musicGain)return;
    const level=context.currentTime<winUntil?musicLevels.win:rolling?musicLevels.rolling:musicLevels.idle;
    musicGain.gain.cancelScheduledValues(context.currentTime);
    if(launching)musicGain.gain.setValueAtTime(0,context.currentTime);
    else musicGain.gain.setTargetAtTime(level,context.currentTime,.25);
  }
  function duckMusic(seconds){
    winUntil=Math.max(winUntil,context.currentTime+seconds);musicLevel();
    clearTimeout(mixTimer);
    mixTimer=setTimeout(musicLevel,(winUntil-context.currentTime+.05)*1000);
  }
  function startMusic(){
    if(!interacted||!enabled||document.hidden||!context)return;
    musicLevel();
    if(music.paused){
      if(music.error)music.load();
      music.play().catch(()=>{}); // A later touch retries if the browser blocks it.
    }
  }
  function startBackground(){startAmbience();startMusic();}
  function startAmbience(){
    if(scene!=='game'||launching||ambience||!interacted||!enabled||document.hidden||context?.state!=='running')return;
    ambience=play('ambience',{volume:0,loop:true});
    if(ambience)ambience.gain.gain.linearRampToValueAtTime(ambienceVolume,context.currentTime+1.2);
  }
  function stopAmbience(){
    if(!ambience)return;
    const voice=ambience;ambience=null;
    try{voice.source.stop();}catch{}
  }
  function setScene(next){
    if(scene===next)return;
    scene=next;
    if(scene==='home')stopAmbience();
    startBackground();
  }
  async function launchGame(){
    launching=true;stopAll();musicLevel();
    try{
      // Prime HTML playback silently in the gesture, so Safari can keep playing
      // when the intro ends. The jazz is inaudible throughout the button effect.
      await Promise.race([unlock(),new Promise(resolve=>setTimeout(resolve,250))]);
      const voice=play('launch',{volume:.9});
      await new Promise(resolve=>setTimeout(resolve,(voice?voice.source.buffer.duration:1.032)*1000));
    } finally {
      launching=false;
      music.pause();
      try{music.currentTime=0;}catch{}
      startBackground();
    }
  }
  function ambienceLevel(value){if(ambience)ambience.gain.gain.setTargetAtTime(value,context.currentTime,.25);}
  function stopEffects(){for(const voice of active){if(voice!==ambience){try{voice.source.stop();}catch{}}}rolling=null;winUntil=0;clearTimeout(mixTimer);ambienceLevel(ambienceVolume);musicLevel();}
  function startRoll(){stopRoll();ambienceLevel(ambienceDucked);rolling=play('reels',{volume:.38,loop:true,rate:.7});musicLevel();if(rolling)rolling.source.playbackRate.linearRampToValueAtTime(1.08,context.currentTime+.55);}
  function slowRoll(index){if(rolling)rolling.source.playbackRate.linearRampToValueAtTime(.9-index*.17,context.currentTime+.5);}
  function stopRoll(){ambienceLevel(ambienceVolume);if(rolling){const voice=rolling;rolling=null;try{voice.gain.gain.linearRampToValueAtTime(0,context.currentTime+.07);voice.source.stop(context.currentTime+.08);}catch{}}musicLevel();}
  function stopAll(){rolling=null;ambience=null;music.pause();winUntil=0;clearTimeout(mixTimer);for(const voice of active){try{voice.source.stop();}catch{}}active.clear();}
  function toggle(){
    // The first tap on a speaker that is waiting for permission enables audio;
    // it must not immediately mute the context that the same tap just unlocked.
    if(!enabled || !interacted || context?.state!=='running' || buffers.size===0) {
      enabled=true;
      if(master)master.gain.setTargetAtTime(masterLevel,context.currentTime,.015);
      unlock().then(()=>play('coin',{volume:.2}));
    } else {enabled=false;if(master)master.gain.setTargetAtTime(0,context.currentTime,.015);stopAll();}
    try{localStorage.setItem('hongbao-sound',enabled?'on':'off');}catch{}
    updateButton();
  }
  function updateButton(){
    const button=document.getElementById('sound-toggle');
    const playing=enabled&&interacted&&context?.state==='running'&&buffers.size>0;
    button.textContent=enabled?'♪ 音效開啟':'♪ 音效關閉';button.setAttribute('aria-pressed',String(enabled));
    button.setAttribute('aria-label',playing?'關閉音效':'開啟音效');
    button.title=playing?'Sound on · Tap to mute':enabled?'Tap for sound':'Sound off · Tap to enable';
    button.dataset.audioState=!enabled?'muted':playing?'playing':buffers.size<names.length?'loading':'waiting';
  }
  document.getElementById('sound-toggle').addEventListener('click',toggle);
  document.addEventListener('visibilitychange',()=> {if(document.hidden){stopAll();context?.suspend().catch(()=>{});}else if(interacted&&enabled){context?.resume().then(startBackground).catch(()=>{});}});
  function activate(event){
    if(event.target.closest?.('#sound-toggle,#start,#demo,#replay'))return;
    if(!interacted||context?.state!=='running'||buffers.size<names.length||(enabled&&music.paused))unlock();
  }
  document.addEventListener('pointerdown',activate);
  document.addEventListener('pointerup',activate);
  document.addEventListener('keydown',activate);
  updateButton();preload();
  return {unlock,play,startRoll,slowRoll,stopRoll,stopAll,stopEffects,setScene,launchGame,get ambiencePlaying(){return !!ambience;},get musicPlaying(){return !launching&&!music.paused&&music.readyState>=2&&context?.state==='running'&&!document.hidden;},get enabled(){return enabled;},get ready(){return buffers.size===names.length;}};
})();

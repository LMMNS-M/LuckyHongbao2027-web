'use strict';
window.HongbaoGameplay=(()=>{
  const symbols=['bitcoin','hongbao','goat','pineapple','mandarin','ingot','blossom','lantern'];
  function demoGain(first=false,random=Math.random){
    if(first)return 8000;
    const roll=random(); // One fresh, independent draw per paid turn.
    return roll<.60?0:roll<.93?2500:roll<.98?3000:roll<.99?5000:50000;
  }
  function reelSymbols(gain,random=Math.random,bonus=false){
    if(bonus)return ['hongbao','hongbao','hongbao'];
    const pick=list=>list[Math.floor(random()*list.length)];
    if(gain)return Array(3).fill(pick(symbols.filter(symbol=>symbol!=='hongbao')));
    const first=pick(symbols),second=pick(symbols.filter(symbol=>symbol!==first));
    return [first,second,pick(symbols)];
  }
  function winTier(gain){return gain>=12000?3:gain>=8000?2:gain>=5000?1:0;}
  function newBonus(random=Math.random){
    const values=[0,3000,12000,15000,20000];
    for(let i=values.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[values[i],values[j]]=[values[j],values[i]];}
    return {total:50000,opened:[],complete:false,can_open:true,values};
  }
  return {demoGain,reelSymbols,winTier,newBonus};
})();

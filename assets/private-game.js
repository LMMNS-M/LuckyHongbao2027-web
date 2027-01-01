'use strict';
// Pure local projection. Only action IDs, versions and envelope choices are sent
// back: the server independently validates costs/results and owns actual credits.
window.HongbaoPrivateGame=(()=>{
  function apply(previous,rules,action){
    const state=structuredClone(previous),body=action.body;
    if(!body||body.version!==state.version)throw Error('進度已更新，請再試一次。');
    let result=null;
    if(action.path==='spin'){
      if(!state.active||!rules.turns[state.turn])throw Error('這份新年驚喜已完成。');
      const [cost,gross]=rules.turns[state.turn];
      if(cost>state.balance)throw Error('餘額不足。');
      state.turn++;state.played=true;
      const last=state.turn===rules.turns.length,bonus=last&&rules.has_bonus;
      const gain=bonus?rules.bonus_base:gross;
      state.balance+=gain-cost;
      state.jackpot=last&&!bonus;
      if(bonus)state.bonus={total:gain,opened:[],complete:false,can_open:true};
      result={cost,gain,bonus,symbols:HongbaoGameplay.reelSymbols(gain,Math.random,bonus)};
      if(last&&rules.final_symbols)result.symbols=[...rules.final_symbols];
    }else if(action.path==='bonus/open'){
      const slot=body.slot,bonus=state.bonus;
      if(!bonus?.can_open||!Number.isInteger(slot)||slot<0||slot>=5||bonus.opened.some(item=>item.slot===slot))throw Error('請選擇尚未開啟的紅包。');
      const gain=rules.bonus_openings[bonus.opened.length];
      bonus.opened.push({slot,gain});bonus.total+=gain;bonus.complete=bonus.opened.length===3;
      state.balance+=gain;state.jackpot=bonus.complete;
      result={cost:0,gain,slot};
    }else if(action.path==='claim'){
      if(state.balance<=0||state.claim_status!=='none'||state.payment_status!=='unpaid')throw Error('目前無法領取獎勵。');
      state.claim_status='requested';
    }else throw Error('Unknown local action');
    state.version++;
    const available=state.claim_status==='none'&&state.payment_status==='unpaid';
    if(state.bonus)state.bonus.can_open=available&&!state.bonus.complete;
    state.active=available&&!state.bonus&&!state.jackpot;
    state.next_cost=state.active?rules.turns[state.turn][0]:null;
    state.jackpot_gain=state.jackpot?(state.bonus?.total??rules.turns.at(-1)[1]):null;
    return {state,result};
  }
  function project(record){return record.queue.reduce((s,action)=>apply(s,record.rules,action).state,record.base);}
  return {apply,project};
})();

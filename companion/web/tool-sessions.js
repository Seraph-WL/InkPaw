'use strict';
// The visible cue and its short performance have separate lifetimes. An
// unanswered request outlives a cup tap and takes precedence over a different
// session finishing. Session keys are opaque and never leave this map.
window.InkToolSessions = function() {
  const sessions=new Map();
  const priority={waiting:4,error:3,thinking:2,coding:2,working:2,done:1};
  const validId=/^[a-z]{1,16}$/, validSession=/^[0-9a-f]{24}$/;
  let next=Infinity,selected=null;
  function choose(t) {
    selected=null;
    next=Infinity;
    for(const [key,s] of sessions){
      if(s.until<=t){ sessions.delete(key);continue; }
      next=Math.min(next,s.until);
      if(!selected || priority[s.state]>=priority[selected.state])selected=s;
    }
    return selected;
  }
  function update(value,t) {
    const {state,source,session}=value;
    if(state!=='idle' && !Object.hasOwn(priority,state))return selected;
    if(value.reset || state==='idle' && value.immediate){sessions.clear();return choose(t);}
    if(source!==undefined && (typeof source!=='string' || !validId.test(source)))return selected;
    if(source && session===undefined && state==='idle'){
      for(const [key,s] of sessions)if(s.source===source)sessions.delete(key);
      return choose(t);
    }
    if(source && (typeof session!=='string' || !validSession.test(session)))return selected;
    const key=source?source+'/'+session:'manual';
    const old=sessions.get(key);
    sessions.delete(key);
    if(state!=='idle'){
      // Expire abandoned clients even if their process dies without a final event.
      const hold=state==='waiting' ? (source?900:4)
        : state==='done'||state==='error' ? 4 : source?1800:Infinity;
      const same=old?.state===state && t<old.until;
      const current=same?old:{source,state,played:false};
      current.until=t+hold;
      sessions.set(key,current);
    }
    if(sessions.size>32){
      let least=Infinity,evict;
      for(const [key,s] of sessions)if(priority[s.state]<least){least=priority[s.state];evict=key;}
      sessions.delete(evict);
    }
    return choose(t);
  }
  return {update,choose,get next(){return next;},get size(){return sessions.size;},
    summary(source) {
      let count=0,cue=null;
      for(const current of sessions.values())if(current.source===source){
        if(current.state!=='done')count++;
        if(!cue || priority[current.state]>=priority[cue.state])cue=current;
      }
      return {state:cue?.state,count};
    },
    get source(){return selected?.source||'';}};
};

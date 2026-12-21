(() => {
  "use strict";
  const $=id=>document.getElementById(id), runs=new WeakMap();
  const key="coneDuty.pending.v1", maxAge=75*60*1000, maxEvents=5000;
  let result=null, pending=null, shown=null, from=null, busy=false;
  const valid=value=>Number.isSafeInteger(value?.score)&&value.score>0&&Number.isSafeInteger(value.duration)&&value.duration>=2700&&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value.run?.id||"")&&Date.now()-value.run.startedAt<maxAge&&
    Number.isFinite(value.run.startedAt)&&Array.isArray(value.run.events)&&value.run.events.length<=maxEvents;
  function save(value){
    pending=value;
    try{if(value)localStorage.setItem(key,JSON.stringify(value));else localStorage.removeItem(key)}catch{}
    $("postPending").hidden=!pending;
  }
  try{const raw=localStorage.getItem(key);if(raw&&raw.length<140000){const value=JSON.parse(raw);if(valid(value))pending=value;else localStorage.removeItem(key)}}catch{}
  $("postPending").hidden=!pending;
  try{$("nickname").value=localStorage.getItem("coneDuty.nickname")||localStorage.getItem("cartNarc.nickname")||""}catch{}
  async function request(body){
    const c=new AbortController(),timer=setTimeout(()=>c.abort(),8000);
    try{const r=await fetch("/api/cone-of-duty",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:c.signal});
      const data=await r.json();if(!r.ok)throw Error(data.error||"Leaderboard unavailable.");return data;
    }finally{clearTimeout(timer)}
  }
  function retain(value){if(valid(value)&&(!valid(pending)||value.score>=pending.score)){const {id,startedAt,events}=value.run;save({score:value.score,duration:value.duration,run:{id,startedAt,events}})}}
  function refresh(){
    const button=$("submitScore");button.disabled=true;
    if(!shown?.score){$("scoreStatus").textContent="Score points to join the leaderboard.";return}
    $("postingScore").textContent=shown.score.toLocaleString("en-US");
    if(shown.run?.pending){$("scoreStatus").textContent="Connecting to Cone Command…";return}
    if(shown.posted){$("scoreStatus").textContent="Score posted. View the leaderboard.";return}
    if(!valid(shown)){$("scoreStatus").textContent="This run is unavailable for posting. Your personal best remains saved.";return}
    if(!busy){button.disabled=false;$("scoreStatus").textContent=""}
  }
  window.coneBoard={
    start(game){
      result=null;
      const run={id:null,startedAt:Date.now(),events:[],pending:true};runs.set(game,run);
      request({action:"start"}).then(data=>{run.id=data.id}).catch(()=>{}).finally(()=>{run.pending=false;if(run.finished){retain(run.finished);if(shown===run.finished)refresh()}});
    },
    wave(game,wave){
      const run=runs.get(game);if(run&&run.events.length<=maxEvents)run.events.push([Math.round(game.t*1000),wave.id,(wave.close?1:0)|(wave.orderDone?2:0)]);
    },
    end(game){
      result={run:runs.get(game),score:game.score,duration:Math.round(game.t*1000)};if(result.run)result.run.finished=result;retain(result);$("postRun").disabled=!result.score;
    }
  };
  function open(value,source){shown=value;from=source;busy=false;$(source).hidden=true;$("scorePanel").hidden=false;refresh();$("nickname").focus()}
  $("postRun").addEventListener("click",()=>{if(result?.score)open(result,"end")});
  $("postPending").addEventListener("click",()=>{if(valid(pending))open(pending,"menu");else save(null)});
  $("closeScore").addEventListener("click",()=>{$("scorePanel").hidden=true;if(from)$(from).hidden=false;shown=null;from=null;busy=false});
  $("scoreForm").addEventListener("submit",async e=>{
    e.preventDefault();if(busy||!valid(shown)||shown.posted)return;
    const current=shown,nickname=$("nickname").value.trim();
    if(!/^[A-Za-z0-9][A-Za-z0-9 _-]{1,19}$/.test(nickname)){$("scoreStatus").textContent="Use 2 to 20 letters, numbers, spaces, hyphens or underscores.";return}
    busy=true;$("submitScore").disabled=true;$("scoreStatus").textContent="Posting score…";
    try{await request({action:"submit",id:current.run.id,nickname,duration:current.duration,score:current.score,events:current.run.events});current.posted=true;if(pending?.run.id===current.run.id)save(null);
      try{localStorage.setItem("coneDuty.nickname",nickname)}catch{}
      if(shown===current){busy=false;refresh()}
    }catch(error){if(shown===current){busy=false;$("submitScore").disabled=false;$("scoreStatus").textContent=error.name==="AbortError"||error instanceof TypeError?"Could not connect. Please try again.":error.message}}
  });
})();

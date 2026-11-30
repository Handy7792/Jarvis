// @ts-nocheck
/* Jarvis screen: the living orb, ported from the Claude artifact. Plain DOM and canvas for speed. */
export const MARKUP = '<canvas id="scene" aria-label="Jarvis, a living orb, with active agents orbiting it"></canvas>\n<header><b>Jarvis</b><span id="clock" class="num">Waking up</span></header>\n<nav id="top">\n  <button class="pill" id="goalBtn" title="Sign ups this month"><span class="lbl">Sign ups</span><b class="num" id="gNum">0/100</b><span class="m"><i id="gBar" style="width:0"></i></span></button>\n  <button class="pill" id="agentsBtn">Agents</button>\n  <button class="pill" id="actBtn">Activity</button>\n  <button class="pill" id="micBtn">Mic</button>\n  <button class="pill" id="voiceBtn">Voice on</button>\n</nav>\n<div id="say" aria-live="polite"><div id="sayMain">Waking up.</div><div id="saySub" class="num"></div></div>\n<div id="dock">\n  <div id="sugs"></div>\n  <button id="talk" aria-label="Talk to Jarvis"><i><svg viewBox="0 0 24 24" fill="none" stroke="#5ee7ff" stroke-width="2.2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></i><span id="talkTxt">Tap to talk</span></button>\n  <form id="typeRow" autocomplete="off"><input id="cmd" placeholder="Type to Jarvis and press Enter" aria-label="Type to Jarvis"></form>\n</div>\n<section id="sheet" aria-live="polite"></section>\n';

export function startJarvis(deps){

const $=id=>document.getElementById(id);
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
const COL={running:"#ffb547",passed:"#3ddc97",failed:"#ff4d5e",stalled:"#ff4d5e",skipped:"#7f97b3",waiting:"#6b8099",paused:"#8c9bb0",approval:"#b48cff"};
const LBL={running:"Working",passed:"Done",failed:"Failed",stalled:"Gone quiet",skipped:"Nothing to do",waiting:"Not run yet",paused:"Paused",approval:"Waiting for you"};
const AGENTS=[
 {id:"scout",name:"Trend Scout",where:"Cloud",sched:{d:[4],h:[6],m:37},max:30,desc:"Finds outlier posts and fresh news in your niche every Thursday."},
 {id:"writer",name:"Script Writer",where:"Cloud",sched:{d:[4],h:[9],m:13},max:60,desc:"Writes next week's 14 reels and 3 carousels from the trends and the Analyst's advice."},
 {id:"producer",name:"Producer",where:"Laptop",sched:{d:[0,1,2,3,4,5,6],h:[8,10,12,14,16,18,20,22],m:23},max:90,desc:"Makes one reel or carousel per run. HeyGen first, your ElevenLabs voice when HeyGen credits run out."},
 {id:"publisher",name:"Publisher",where:"Cloud",sched:{d:[0],h:[17],m:41},max:240,desc:"Sends you the week's approval pack and schedules only what you approve."},
 {id:"analyst",name:"Analyst",where:"Cloud",sched:{d:[0,1,2,3,4,5,6],h:[7],m:47},max:30,desc:"Reads yesterday's numbers every morning and says what to change."},
 {id:"levelup",name:"Level Up",where:"Cloud",paused:true,desc:"Level Up course episode production."}
];
const TRIG_FALLBACK={scout:"trig_011M2LRJmngrT4MneSB1c1gx",writer:"trig_01M9ZUvMWW5Ky2w9rErwWTwE",producer:"trig_01Umd5NrSWRCgiG9aZ7X1qFg",analyst:"trig_01AiLS2fnLhocvnfP6YCRM7R",publisher:"trig_019iUV2PokMWNiJwjPSn4Ejy",levelup:"trig_01T45zimztNLwVPuaoG1D3Du"};
const byId=Object.fromEntries(AGENTS.map(a=>[a.id,a]));
const KEY={scout:"trend scout",writer:"script writer",producer:"producer",publisher:"publisher",analyst:"analyst",levelup:"level up"};
let events=[],reports=[],summary=null,posts=null,agentRows=null,dbLive=false,lastCheck=0;
const T=s=>{const t=Date.parse(s);return isNaN(t)?0:t};
const MATCH=e=>{const s=String(e.agent||"").toLowerCase();for(const a of AGENTS){if(KEY[a.id]&&s.includes(KEY[a.id].split(" ")[0]))return a.id}return "core"};
const hm=ms=>new Date(ms).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/London"});
const when=ms=>{const d=new Date(ms),n=new Date();if(d.toDateString()===n.toDateString())return "today "+hm(ms);const y=new Date(n-864e5);if(d.toDateString()===y.toDateString())return "yesterday "+hm(ms);const tm=new Date(+n+864e5);if(d.toDateString()===tm.toDateString())return "tomorrow "+hm(ms);return d.toLocaleDateString("en-GB",{weekday:"long",timeZone:"Europe/London"})+" "+hm(ms)};
const ago=ms=>{const m=Math.round((Date.now()-ms)/6e4);if(m<1)return "just now";if(m<60)return m+" min ago";const h=Math.round(m/60);if(h<36)return h+" h ago";return Math.round(h/24)+" days ago"};
const words=ms=>{const m=Math.max(0,Math.round((ms-Date.now())/6e4));if(m<1)return "any moment";if(m<60)return "in "+m+" minute"+(m===1?"":"s");const h=Math.floor(m/60),r=m%60;if(h<24)return "in "+h+" hour"+(h===1?"":"s")+(r?" "+r+" min":"");return when(ms)};
const clockTo=ms=>{let s=Math.max(0,Math.floor((ms-Date.now())/1000));const h=Math.floor(s/3600);s%=3600;const m=Math.floor(s/60);s%=60;return (h?h+":"+String(m).padStart(2,"0"):m)+":"+String(s).padStart(2,"0")};
function trig(a){if(!agentRows)return null;const r=agentRows.find(x=>x.id===a.id);return r?{id:r.id,enabled:r.enabled,next_run_at:r.next_run_at,runs_on:r.runs_on}:null}
function ldnOff(){const d=new Date();const p=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",hour:"2-digit",hourCycle:"h23",minute:"2-digit"}).formatToParts(d);let o=(+p.find(x=>x.type==="hour").value*60+ +p.find(x=>x.type==="minute").value)-(d.getUTCHours()*60+d.getUTCMinutes());if(o>720)o-=1440;if(o<-720)o+=1440;return o*6e4}
function nextRun(a){const tg=trig(a);if(tg){if(tg.enabled===false)return null;const n=T(tg.next_run_at);if(n>Date.now())return n}if(!a.sched||a.paused)return null;const off=ldnOff(),now=Date.now(),w=new Date(now+off);
  for(let k=0;k<8;k++){const d=new Date(Date.UTC(w.getUTCFullYear(),w.getUTCMonth(),w.getUTCDate()+k));if(!a.sched.d.includes(d.getUTCDay()))continue;for(const h of a.sched.h){const t=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),h,a.sched.m)-off;if(t>now)return t}}return null}
function state(a){
  if(a.id==="posts"){if(!posts)return {st:"waiting",msg:"Waiting for vidIQ",hist:[]};const c=posts.c;return {st:c.failed?"failed":c.inProgress?"running":c.completed?"passed":"waiting",msg:`${c.scheduled} scheduled, ${c.completed} live${c.failed?", "+c.failed+" failed":""}`,next:posts.next,hist:[]}}
  const ev=events.filter(e=>e._a===a.id).sort((x,y)=>y._t-x._t),last=ev[0],next=nextRun(a),tg=trig(a);
  const base={last,next,hist:ev.filter(e=>e.result&&!/running/i.test(e.result)).slice(0,14)};
  if(tg&&tg.enabled===false)return {...base,st:"paused",msg:"Switched off"};
  if(tg&&tg.enabled)a.paused=false;
  const lr=tg&&tg.last_run;if(lr&&/FAIL/.test(lr.status||"")&&(!last||T(lr.fired_at)>last._t))return {...base,st:"failed",msg:"Its scheduled run did not start"};
  if(a.paused&&!last)return {...base,st:"paused",msg:"Not scheduled to run"};
  if(!last)return {...base,st:"waiting",msg:next?"First run "+words(next):"No runs yet"};
  const r=String(last.result).toLowerCase(),age=(Date.now()-last._t)/6e4;
  if(r==="running"){if(a.id==="publisher"&&age>10&&age<a.max)return {...base,st:"approval",msg:"Your approval pack is waiting in its run",p:.7};
    if(age>a.max)return {...base,st:"stalled",msg:"Started "+ago(last._t)+" and has gone quiet"};
    return {...base,st:"running",msg:(last.what&&last.what!=="started"?last.what+", started ":"Started ")+ago(last._t),p:Math.min(.95,age/a.max)}}
  if(r==="fail")return {...base,st:"failed",msg:last.problems||last.what||"Failed"};
  if(r==="skipped")return {...base,st:"skipped",msg:last.what||"Nothing to do"};
  return {...base,st:"passed",msg:last.what||"Done"}}
/* which agents are moons right now */
function matters(a,S){if(["running","failed","stalled","approval"].includes(S.st))return 3;if(S.last&&Date.now()-S.last._t<3*36e5)return 2;if(S.next&&S.next-Date.now()<3*36e5)return 2;if(a.id==="posts"&&posts&&posts.next&&posts.next-Date.now()<12*36e5)return 1;return 0}
function moonSet(){const L=AGENTS.map(a=>({a,S:state(a)})).map(o=>({...o,w:matters(o.a,o.S)}));let m=L.filter(o=>o.w>0);
  if(m.length<2){const nx=L.filter(o=>o.w===0&&o.S.next).sort((x,y)=>x.S.next-y.S.next).slice(0,2-m.length);m=m.concat(nx.map(o=>({...o,w:.5})))}return m.sort((x,y)=>y.w-x.w).slice(0,5)}
function health(){const wk=Date.now()-7*864e5;const e=events.filter(x=>x._t>wk&&/^(pass|fail)$/i.test(x.result));const p=e.filter(x=>/pass/i.test(x.result)).length;const st=AGENTS.filter(a=>["stalled","failed"].includes(state(a).st)).length;return Math.max(0,Math.round(100*(e.length?p/e.length:1))-12*st)}

/* ===== the orb ===== */
const cv=$("scene"),c=cv.getContext("2d");let W,H,CX,CY,R,dpr;
function size(){dpr=Math.min(2,devicePixelRatio||1);W=innerWidth;H=innerHeight;cv.width=W*dpr;cv.height=H*dpr;c.setTransform(dpr,0,0,dpr,0,0);CX=W/2;CY=H*(W<600?.40:.40);R=W<600?Math.min(W*.22,H*.12):Math.max(70,Math.min(W*.2,H*.19));
  $("say").style.top=(CY+R*.95+34)+"px"}
addEventListener("resize",size);size();
const N=reduce?500:1300,PTS=[];for(let i=0;i<N;i++){const y=1-2*(i+.5)/N,r=Math.sqrt(1-y*y),th=i*2.39996;PTS.push([Math.cos(th)*r,y,Math.sin(th)*r,Math.random()*6.28])}
const dust=Array.from({length:120},()=>({x:Math.random(),y:Math.random(),z:Math.random(),s:Math.random()*.4+.1}));
let mode="idle",energy=0,ripples=[],tt=0,lastF=performance.now(),speakChars=0,moons=[],hover=null;
const MOODC={idle:[94,231,255],listening:[94,231,255],thinking:[180,140,255],speaking:[130,240,255]};
let col=[94,231,255];
function ripple(color){ripples.push({t:0,c:color||[94,231,255]})}
function frame(now){const dt=Math.max(0,Math.min(.05,(now-lastF)/1000));lastF=now;tt+=dt;
  c.fillStyle="#02050b";c.fillRect(0,0,W,H);
  const g=c.createRadialGradient(CX,CY,0,CX,CY,Math.max(W,H)*.7);g.addColorStop(0,"rgba(20,44,70,.55)");g.addColorStop(1,"rgba(2,5,11,0)");c.fillStyle=g;c.fillRect(0,0,W,H);
  for(const d of dust){if(!reduce){d.y-=dt*.004*d.s;if(d.y<0)d.y=1}c.fillStyle=`rgba(160,200,255,${.12+.25*d.z})`;c.fillRect(d.x*W,d.y*H,1+d.z,1+d.z)}
  // mood colour
  const target=MOODC[mode];col=col.map((v,i)=>v+(target[i]-v)*Math.min(1,dt*2));
  energy=Math.max(0,energy-dt*.6);if(conv){try{const v=mode==="speaking"?conv.getOutputVolume():conv.getInputVolume();energy=Math.max(energy,Math.min(1,v*2.2));speakChars+=dt*15}catch(e){}}
  // ripples
  for(let i=ripples.length-1;i>=0;i--){const r=ripples[i];r.t+=dt*.55;if(r.t>1){ripples.splice(i,1);continue}c.strokeStyle=`rgba(${r.c.join(",")},${(1-r.t)*.5})`;c.lineWidth=1.5;c.beginPath();c.arc(CX,CY,R*(1.05+r.t*2.2),0,7);c.stroke()}
  // glow
  const breath=reduce?0:Math.sin(tt*(mode==="idle"?.9:2.4));const gr=c.createRadialGradient(CX,CY,R*.1,CX,CY,R*2.4);gr.addColorStop(0,`rgba(${col.map(Math.round).join(",")},${.22+.06*breath+.15*energy})`);gr.addColorStop(1,`rgba(${col.map(Math.round).join(",")},0)`);c.fillStyle=gr;c.beginPath();c.arc(CX,CY,R*2.4,0,7);c.fill();
  // moons behind
  placeMoons(dt);moons.filter(m=>m.z<0).forEach(drawMoon);
  // particles
  const rot=reduce?0:tt*(mode==="thinking"?.9:mode==="speaking"?.35:.18),ca=Math.cos(rot),sa=Math.sin(rot),tilt=.35,ct=Math.cos(tilt),st=Math.sin(tilt);
  const amp=mode==="listening"?.1+.22*energy:mode==="speaking"?.08+.1*Math.abs(Math.sin(tt*6+speakChars*.3)):mode==="thinking"?.07:.035+.02*breath;
  const freq=mode==="speaking"?5:mode==="listening"?4:3;
  c.globalCompositeOperation="lighter";
  for(const p of PTS){let [x,y,z,ph]=p;
    const n=Math.sin(x*freq+tt*1.7+ph*.15)*Math.cos(y*freq*.8-tt*1.3)+(mode==="speaking"?Math.sin(y*9-tt*8)*.6:0);
    const k=1+amp*n;let X=(x*ca+z*sa)*k,Z=(-x*sa+z*ca)*k,Y=y*k;const Y2=Y*ct-Z*st,Z2=Y*st+Z*ct;
    if(mode==="thinking"&&!reduce){const sw=Math.sin(tt*2+ph)*.04;X+=sw}
    const persp=1/(1.9-Z2*.5),sx=CX+X*R*persp*1.25,sy=CY+Y2*R*persp*1.25,a=.12+.6*(Z2+1)/2,s=1+1.8*(Z2+1)/2;
    const mix=(Y2+1)/2;c.fillStyle=`rgba(${Math.round(col[0]*(1-mix*.3)+180*mix*.3)},${Math.round(col[1]*(1-mix*.25)+140*mix*.25)},${Math.round(col[2])},${a})`;c.fillRect(sx-s/2,sy-s/2,s,s)}
  c.globalCompositeOperation="source-over";
  // core
  const cg=c.createRadialGradient(CX,CY,0,CX,CY,R*.55);cg.addColorStop(0,`rgba(255,255,255,${.35+.2*energy+.08*breath})`);cg.addColorStop(1,"rgba(255,255,255,0)");c.fillStyle=cg;c.beginPath();c.arc(CX,CY,R*.55,0,7);c.fill();
  moons.filter(m=>m.z>=0).forEach(drawMoon);
  requestAnimationFrame(frame)}
function placeMoons(dt){const set=moonSet();const ids=set.map(o=>o.a.id);
  for(const m of moons)if(!ids.includes(m.id))m.out=true;
  set.forEach((o,i)=>{let m=moons.find(x=>x.id===o.a.id);if(!m){m={id:o.a.id,ang:i*(6.283/Math.max(3,set.length))+.6,vis:0,out:false};moons.push(m)}m.out=false;m.S=o.S;m.a=o.a;m.w=o.w});
  for(let i=moons.length-1;i>=0;i--){const m=moons[i];m.vis+=((m.out?0:1)-m.vis)*Math.min(1,dt*2.5);if(m.out&&m.vis<.02){moons.splice(i,1);continue}
    const SL=[-158,-22,-122,-58,-90][set.findIndex(o=>o.a.id===m.id)<0?0:set.findIndex(o=>o.a.id===m.id)]*Math.PI/180;if(m.base==null)m.base=SL;if(!m.out)m.base+= (SL-m.base)*Math.min(1,dt*2);const sw=reduce?0:Math.sin(tt*.5+m.id.length)*.07;const a=m.base+sw,ox=R*(W<600?1.7:2.05),oy=R*(W<600?1.75:1.3);m.x=CX+Math.cos(a)*ox;m.y=CY+Math.sin(a)*oy+(reduce?0:Math.sin(tt*.8+m.id.length*2)*4);m.z=1;m.r=Math.max(14,R*.15)*(hover===m.id?1.15:1)}}
function drawMoon(m){const S=m.S;if(!S)return;const colr=COL[S.st],v=m.vis*(m.w<1?.6:1);c.globalAlpha=v;
  const hot=["running","failed","stalled","approval"].includes(S.st);
  // tether
  c.strokeStyle=`rgba(94,231,255,${.12*v})`;c.lineWidth=1;c.beginPath();c.moveTo(CX,CY);c.lineTo(m.x,m.y);c.stroke();
  if(hot&&!reduce){for(let j=0;j<3;j++){const u=((tt*.5+j/3)%1);const px=m.x+(CX-m.x)*u,py=m.y+(CY-m.y)*u;c.fillStyle=colr;c.globalAlpha=v*(1-u);c.beginPath();c.arc(px,py,2.4,0,7);c.fill()}c.globalAlpha=v}
  const gl=c.createRadialGradient(m.x,m.y,0,m.x,m.y,m.r*3.2);gl.addColorStop(0,hexA(colr,hot?.45:.2));gl.addColorStop(1,hexA(colr,0));c.fillStyle=gl;c.beginPath();c.arc(m.x,m.y,m.r*3.2,0,7);c.fill();
  const b=c.createRadialGradient(m.x-m.r*.35,m.y-m.r*.4,m.r*.1,m.x,m.y,m.r);b.addColorStop(0,"#ffffff");b.addColorStop(.25,colr);b.addColorStop(1,"#08121f");c.fillStyle=b;c.beginPath();c.arc(m.x,m.y,m.r,0,7);c.fill();
  if(S.st==="running"&&!reduce){c.strokeStyle=colr;c.lineWidth=2.5;c.beginPath();c.arc(m.x,m.y,m.r+6,tt*2.5,tt*2.5+Math.PI*2*Math.max(.2,S.p||.3));c.stroke()}
  if(S.st==="stalled"&&!reduce&&Math.sin(tt*12)>0){c.strokeStyle=colr;c.lineWidth=2;c.beginPath();c.arc(m.x,m.y,m.r+6,0,7);c.stroke()}
  c.textAlign="center";c.fillStyle="#eaf4ff";c.font='500 15px "Inter Tight",sans-serif';const ly=m.y+m.r+22;c.fillText(m.a.name,m.x,ly);
  c.font='400 13px "JetBrains Mono",monospace';c.fillStyle=colr;
  let sub=LBL[S.st];if(m.id==="posts"&&S.next){sub=S.next-Date.now()<864e5?"next post "+clockTo(S.next):"next post "+hm(S.next)}else if((S.st==="waiting"||S.st==="passed"||S.st==="skipped"||m.w<1)&&S.next&&S.next-Date.now()<36e5)sub="starts in "+clockTo(S.next);else if((S.st==="waiting"||m.w<1)&&S.next)sub="next "+hm(S.next);
  c.fillText(sub,m.x,ly+18);c.globalAlpha=1}
function hexA(h,a){const n=parseInt(h.slice(1),16);return `rgba(${n>>16},${n>>8&255},${n&255},${a})`}
requestAnimationFrame(frame);
function hit(e){for(const m of moons){if(m.vis>.5&&Math.hypot(e.clientX-m.x,e.clientY-m.y)<m.r+18)return m.id}if(Math.hypot(e.clientX-CX,e.clientY-CY)<R*1.1)return "core";return null}
cv.addEventListener("mousemove",e=>{const h=hit(e);hover=h&&h!=="core"?h:null;cv.style.cursor=h?"pointer":"default"});
cv.addEventListener("click",e=>{const h=hit(e);if(h==="core")toggleListen();else if(h)openAgent(h);else closeSheet()});

/* ===== narration: one sentence at a time ===== */
let holdUntil=0,fi=0,lastSaid="",interacted=false;
function say(text,sub,you){const el=$("sayMain");el.classList.toggle("you",!!you);el.textContent=text;$("saySub").textContent=sub||"";lastSaid=text}
function sayWords(text){const el=$("sayMain");el.classList.remove("you");el.innerHTML=text.split(/(\s+)/).map(w=>/\s/.test(w)?w:`<span class="w">${esc(w)}</span>`).join("");$("saySub").textContent="";lastSaid=text}
function lightWords(n){const ws=$("sayMain").querySelectorAll(".w");let acc=0;ws.forEach(w=>{acc+=w.textContent.length+1;w.classList.toggle("on",acc<=n+6)})}
function facts(){const L=[],now=Date.now();const all=AGENTS.map(a=>({a,S:state(a)}));
  for(const o of all){const s=o.S.st;if(s==="failed")L.push([`${o.a.name} failed: ${o.S.msg}.`,"Tap it to see why",9]);if(s==="stalled")L.push([`${o.a.name} has gone quiet. ${o.S.msg}.`,"",9]);if(s==="approval")L.push(["The Publisher is waiting for your approval in its run.","Open the Publisher run in Claude to approve",8]);if(s==="running")L.push([`${o.a.name} is working: ${o.S.msg}.`,"",7])}
  const nx=all.filter(o=>o.S.next&&o.a.id!=="posts").sort((x,y)=>x.S.next-y.S.next)[0];if(nx)L.push([`${nx.a.name} runs ${words(nx.S.next)}.`,"countdown",4,nx.S.next]);
  if(posts&&posts.next){const p=posts.list.find(d=>T(d.scheduledFor)===posts.next);L.push([`Next post goes out ${when(posts.next)} on ${p?p.platform.charAt(0)+p.platform.slice(1).toLowerCase():"social"}.`,"countdown",4,posts.next])}
  const lastE=events.slice().sort((a,b)=>b._t-a._t)[0];if(lastE)L.push([`Last heard from the ${lastE.agent} ${ago(lastE._t)}: ${String(lastE.what||lastE.result).replace(/[.\s]+$/,"")}.`,"",3]);
  const sg=summary&&summary.signups,m=new Date().toISOString().slice(0,7);L.push([`Sign ups this month: ${sg&&sg.month===m?sg.count||0:0} of 100.`,"",2]);
  const pc=summary&&summary.pipeline;if(pc&&Object.keys(pc).length)L.push(["Pipeline: "+Object.entries(pc).map(([k,v])=>`${v} ${k.toLowerCase()}`).join(", ")+".","",2]);
  const rep=reports.slice().sort((a,b)=>T(b.date)-T(a.date))[0];if(rep&&rep.recommendation)L.push([`The ${rep.agent} suggests: ${String(rep.recommendation).replace(/[.\s]+$/,"")}.`,"",2]);
  if(!interacted)L.push(["Tap me and ask: what needs me today?","Or hold Space and speak",5]);
  return L.sort((a,b)=>b[2]-a[2])}
let cur=null;
function narrate(){if(Date.now()<holdUntil||mode!=="idle")return;const L=facts();if(!L.length){say("All quiet. I'm watching your agents.");return}
  const urgent=L.filter(f=>f[2]>=7);const pool=urgent.length?L.slice(0,Math.max(urgent.length,3)):L;cur=pool[fi%pool.length];fi++;say(cur[0],cur[1]==="countdown"?"":cur[1]);holdUntil=Date.now()+7000}
function tickSub(){if(cur&&cur[1]==="countdown"&&mode==="idle"&&$("sayMain").textContent===cur[0])$("saySub").textContent=clockTo(cur[3])}
setInterval(()=>{narrate();tickSub()},1000);

/* ===== voice (ElevenLabs, always on while connected) ===== */
let voicePath="",conv=null,voiceOn=true,listening=false,connecting=false,history=[];
try{voiceOn=localStorage.getItem("jarvis-voice")!=="off"}catch(e){}
const setVoice=()=>{$("voiceBtn").textContent=voiceOn?"Voice on":"Voice off"};setVoice();
$("voiceBtn").onclick=()=>{voiceOn=!voiceOn;try{localStorage.setItem("jarvis-voice",voiceOn?"on":"off")}catch(e){}setVoice();if(conv)try{conv.setVolume({volume:voiceOn?1:0})}catch(e){}};
function talkUI(){$("talk").classList.toggle("live",!!conv);$("talkTxt").textContent=conv?"Talking. Tap to end":connecting?"Connecting":"Tap to talk"}
async function startListen(){interacted=true;if(conv||connecting)return;connecting=true;talkUI();say("Connecting to Jarvis.","",true);
  try{const creds=await deps.signedUrl();if(!creds||(!creds.token&&!creds.signedUrl))throw new Error("Voice is not set up yet");
    const inputDeviceId=micId()||undefined;
    const handlers={inputDeviceId,clientTools:clientTools(),
      onModeChange:({mode:m})=>{mode=m==="speaking"?"speaking":"listening"},
      onMessage:({message,source,role})=>{const who=role||(source==="ai"?"agent":"user");if(who==="user"){say(message,"",true)}else{sayWords(message);lightWords(1e6)}holdUntil=Date.now()+15000;history.push({role:who==="user"?"user":"assistant",content:message});history=history.slice(-8)},
      onStatusChange:({status})=>{if(status==="disconnected"){conv=null;mode="idle";talkUI();holdUntil=Date.now()+3000}},
      onError:(m)=>{say("Voice error: "+String(m).slice(0,120));holdUntil=Date.now()+8000}};
    conv=null;
    if(creds.token){try{conv=await deps.startVoice({...handlers,conversationToken:creds.token,connectionType:"webrtc"});voicePath="webrtc"}catch(e){console.warn("webrtc failed, falling back",e);conv=null}}
    if(!conv&&creds.signedUrl){conv=await deps.startVoice({...handlers,signedUrl:creds.signedUrl,connectionType:"websocket"});voicePath="websocket"}
    if(!conv)throw new Error("Could not open a voice connection");
    if(!voiceOn)try{conv.setVolume({volume:0})}catch(e){}
    mode="listening";ripple();holdUntil=Date.now()+6e4;say("I'm listening.","Speak any time. Tap to end. ("+voicePath+")",true);watchSilence()}
  catch(e){say(String(e&&e.message||e).includes("set up")?"Voice is not set up yet. Type to me instead.":"I couldn't start voice: "+String(e&&e.message||e).slice(0,100));$("typeRow").classList.add("on");holdUntil=Date.now()+8000}
  finally{connecting=false;talkUI()}}
async function stopListen(){if(conv){try{await conv.endSession()}catch(e){}conv=null;mode="idle";talkUI()}}
function toggleListen(){conv?stopListen():startListen()}
$("talk").onclick=toggleListen;
function clientTools(){const T=deps.tools;return {
  get_agents:async()=>JSON.stringify(await T.get_agents()),
  get_events:async(p)=>JSON.stringify(await T.get_events(p||{})),
  get_reports:async(p)=>JSON.stringify(await T.get_reports(p||{})),
  get_pipeline:async()=>JSON.stringify(await T.get_pipeline()),
  get_trends:async()=>JSON.stringify(await T.get_trends()),
  prepare_request:async(p)=>{const a=AGENTS.find(x=>String((p&&p.agent)||"").toLowerCase().includes(x.name.toLowerCase().split(" ")[0].toLowerCase()));if(!a)return "Unknown agent";openRequest(a.id,String(p.message||""));return "Shown to Henry with a Send button. Ask him to check it and tap Send."}}}
addEventListener("keydown",e=>{const typing=["cmd","rqM"].includes(document.activeElement&&document.activeElement.id);
  if(e.code==="Space"&&!typing&&!e.repeat&&document.activeElement.tagName!=="TEXTAREA"&&document.activeElement.tagName!=="SELECT"){e.preventDefault();toggleListen()}
  else if(e.key==="Escape"){closeSheet()}
  else if(e.key==="/"&&!typing){e.preventDefault();$("typeRow").classList.add("on");$("cmd").focus()}});
$("typeRow").addEventListener("submit",e=>{e.preventDefault();const q=$("cmd").value.trim();if(!q)return;$("cmd").value="";interacted=true;ask(q)});

/* ===== ask (typed) ===== */
let busy=false;
function local(q){const l=q.toLowerCase().replace(/[^a-z ]/g,"").trim();
  if(/^(brief|brief me|status|update me)$/.test(l)){brief();return true}
  if(/^(show|open)( the)? agents$|^all agents$/.test(l)){openAgents();return true}
  if(/^(show|open)( the)? activity$/.test(l)){openActivity();return true}
  const m=l.match(/^(open|show)( the)? (.+)$/);if(m){const a=AGENTS.find(a=>a.name.toLowerCase().includes(m[3].split(" ")[0]));if(a){openAgent(a.id);return true}}return false}
async function speak(text){sayWords(text);lightWords(1e6)}
async function ask(q){if(local(q)){mode="idle";return}if(conv){try{conv.sendUserMessage(q)}catch(e){}return}
  if(busy)return;busy=true;mode="thinking";holdUntil=Date.now()+12e4;say(q,"thinking",true);ripple([180,140,255]);history.push({role:"user",content:q});history=history.slice(-8);
  try{const r=await deps.ask(history);const t=(r.text||"I don't have an answer to that yet.").trim();history.push({role:"assistant",content:t});mode="idle";await speak(t);holdUntil=Date.now()+15000;
    if(r.request){const a=AGENTS.find(x=>String(r.request.agent).toLowerCase().includes(x.name.toLowerCase().split(" ")[0].toLowerCase()));if(a)openRequest(a.id,r.request.message)}setSugs(true)}
  catch(e){history.pop();mode="idle";say("I couldn't answer that just now. "+String(e&&e.message||"").slice(0,80));holdUntil=Date.now()+6000}
  finally{busy=false}}
function briefText(){const all=AGENTS.map(a=>({a,S:state(a)}));const day=Date.now()-864e5;const rec=events.filter(e=>e._t>day&&e.result&&!/running/i.test(e.result));
  const pass=rec.filter(e=>/pass/i.test(e.result)).length,fail=rec.filter(e=>/fail/i.test(e.result)).length;
  const bad=all.filter(o=>["failed","stalled"].includes(o.S.st)),wait=all.find(o=>o.S.st==="approval"),run=all.filter(o=>o.S.st==="running");
  const nx=all.filter(o=>o.S.next&&o.a.id!=="posts").sort((x,y)=>x.S.next-y.S.next)[0];
  let t=`In the last day your agents finished ${pass} run${pass===1?"":"s"}`+(fail?` and ${fail} failed. `:" with no failures. ");
  if(bad.length)t+=bad.map(o=>`${o.a.name} needs you: ${o.S.msg.replace(/[.\s]+$/,"")}.`).join(" ")+" ";
  if(wait)t+="The Publisher is waiting for your approval. ";if(run.length)t+=run.map(o=>o.a.name).join(" and ")+(run.length>1?" are":" is")+" working now. ";
  if(posts)t+=`${posts.c.scheduled} posts are scheduled. `;if(nx)t+=`Next, ${nx.a.name} ${words(nx.S.next)}.`;return t.replace(/\s+/g," ").trim()}
async function brief(){interacted=true;holdUntil=Date.now()+6e4;ripple();if(conv){try{conv.sendUserMessage("Brief me on my agents.")}catch(e){}return}await speak(briefText());holdUntil=Date.now()+20000}
function setSugs(after){const s=after?[["Tell me more",()=>ask("Tell me more.")],["What needs me?",()=>ask("What needs my attention right now?")],["Brief me",brief]]:[["Brief me",brief],["What needs me?",()=>ask("What needs my attention right now?")],["What's next?",()=>ask("What happens next, and when?")],["Ask an agent",()=>openRequest("writer","")],["Type instead",()=>{$("typeRow").classList.add("on");$("cmd").focus()}]];
  const box=$("sugs");box.innerHTML="";s.forEach(([l,f])=>{const b=document.createElement("button");b.className="pill";b.textContent=l;b.onclick=()=>{interacted=true;f()};box.appendChild(b)})}
setSugs(false);

/* ===== sheets ===== */
function openSheet(h){$("sheet").innerHTML=h+`<div class="row"><button class="pill" id="shClose">Close</button></div>`;$("sheet").classList.add("on");$("shClose").onclick=closeSheet}
function closeSheet(){try{stopMeter()}catch(e){}$("sheet").classList.remove("on");sheetFor=null}
let sheetFor=null;
function openAgent(id){sheetFor=id;const a=byId[id],S=state(a);const rep=reports.filter(r=>r._a===id).sort((x,y)=>T(y.date)-T(x.date))[0];const L=S.last;
  let h=`<h3>${esc(a.name)}</h3><p class="st"><span class="dot" style="background:${COL[S.st]}"></span>${esc(LBL[S.st])} · ${esc(a.where)}${S.next?" · next "+esc(when(S.next)):""}</p><p>${esc(S.msg)}</p><p style="color:var(--dim);font-size:14px">${esc(a.desc)}</p>`;
  if(id==="posts"&&posts){h+=`<h4>Coming up</h4>`+(posts.list.filter(d=>d.status==="scheduled").slice(0,8).map(d=>`<p>${esc(when(T(d.scheduledFor)))} · ${esc(d.platform.toLowerCase())}<br><span style="color:var(--dim)">${esc((d.text||"").split("\n")[0].slice(0,90))}</span></p>`).join("")||"<p>Nothing scheduled.</p>")}
  if(S.hist&&S.hist.length)h+=`<h4>Recent runs, oldest to newest</h4><div class="hist">${S.hist.slice().reverse().map(e=>`<i title="${esc(when(e._t)+": "+e.result)}" style="background:${COL[/pass/i.test(e.result)?"passed":/fail/i.test(e.result)?"failed":"skipped"]}"></i>`).join("")}</div>`;
  if(L)h+=`<h4>Last heartbeat, ${esc(when(L._t))}</h4><dl><dt>Result</dt><dd>${esc(L.result)}</dd><dt>What</dt><dd>${esc(L.what)}</dd>${L.credits?`<dt>Credits</dt><dd>${esc(L.credits)}</dd>`:""}${L.problems?`<dt>Problems</dt><dd style="color:var(--bad)">${esc(L.problems)}</dd>`:""}</dl>`;
  if(rep)h+=`<h4>Latest report, ${esc(when(T(rep.date)))}</h4><p><b style="font-weight:600">${esc(rep.headline)}</b></p><dl>${rep.numbers?`<dt>Numbers</dt><dd>${esc(rep.numbers)}</dd>`:""}${rep.best?`<dt>Best</dt><dd>${esc(rep.best)}</dd>`:""}${rep.worst?`<dt>Worst</dt><dd>${esc(rep.worst)}</dd>`:""}${rep.recommendation?`<dt>Advice</dt><dd>${esc(rep.recommendation)}</dd>`:""}</dl>`;
  openSheet(h+`<div class="row">${id!=="posts"?`<button class="pill send" id="shReq">Send a request</button>`:""}<button class="pill" id="shAsk">Ask Jarvis about it</button></div>`);$("shAsk").onclick=()=>ask(`How is the ${a.name} doing, and do I need to do anything?`);if($("shReq"))$("shReq").onclick=()=>openRequest(id,"")}
function openAgents(){sheetFor="agents";openSheet(`<h3>Agents</h3><p class="st">Every agent, whether or not it is in orbit right now.</p>`+AGENTS.map(a=>{const S=state(a);return `<div class="ag" data-id="${a.id}"><i class="dot" style="background:${COL[S.st]}"></i><div>${esc(a.name)}<small>${esc(LBL[S.st])}: ${esc(S.msg)}</small></div><span class="num" style="color:var(--dim);font-size:12px">${S.next?esc(hm(S.next)):""}</span></div>`}).join(""));
  $("sheet").querySelectorAll(".ag").forEach(n=>n.onclick=()=>openAgent(n.dataset.id))}
function openActivity(){sheetFor="activity";const list=events.slice().sort((a,b)=>b._t-a._t).slice(0,60);openSheet(`<h3>Activity</h3><p class="st">Every heartbeat your agents send, newest first.</p>`+(list.map(e=>`<div class="ev"><time class="num">${esc(hm(e._t))}\n${esc(new Date(e._t).toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"Europe/London"}))}</time><div>${esc(e.what||e.result)}<small>${esc(e.agent)} · ${esc(e.result)}${e.credits?" · "+esc(e.credits):""}</small>${e.problems?`<em>${esc(e.problems)}</em>`:""}</div></div>`).join("")||"<p>No heartbeats yet.</p>"))}

function openRequest(id,msg){sheetFor="request";const opts=AGENTS.map(a=>`<option value="${a.id}"${a.id===id?" selected":""}>${esc(a.name)}</option>`).join("");
  openSheet(`<h3>Send a request</h3><p class="st">Your agent gets this with its usual instructions. Its rules still apply, and nothing gets published without your approval in the Publisher's run.</p>
  <h4>To</h4><select id="rqA">${opts}</select><h4>Request</h4><textarea id="rqM" placeholder="For example: write three extra hooks about the Barclays job cuts for next week">${esc(msg)}</textarea>
  <div class="row"><button class="pill send" id="rqSend">Send now</button></div><p class="note" id="rqNote"></p>`);
  const sel=$("rqA");const upd=()=>{const a=byId[sel.value],t=trig(a);$("rqNote").textContent=t&&t.runs_on==="worker"?a.name+" runs in the Jarvis cloud worker and starts within 15 seconds.":a.name+" still runs in Claude, so it picks this up at the start of its next run"+(t&&t.next_run_at?", "+when(Date.parse(t.next_run_at)):"")+"."};sel.onchange=upd;upd();
  $("rqSend").onclick=()=>sendRequest(sel.value,$("rqM").value.trim())}
async function sendRequest(id,msg){const a=byId[id],btn=$("rqSend"),note=$("rqNote");
  if(!msg){note.textContent="Write what you want the "+a.name+" to do.";note.className="note err";return}
  btn.disabled=true;btn.textContent="Sending";
  const {error}=await deps.db.from("requests").insert({agent_id:id,message:msg});
  if(error){btn.disabled=false;btn.textContent="Send now";note.className="note err";note.textContent="It did not send: "+error.message;return}
  await deps.db.from("events").insert({agent:"Henry",agent_id:id,result:"Request",what:`To ${a.name}: ${msg}`.slice(0,400)});
  btn.textContent="Sent";note.className="note";ripple([94,231,255]);energy=1;say(`Sent to the ${a.name}.`,msg.slice(0,90));holdUntil=Date.now()+9000}

/* ===== microphone picker, level meter and silence warning ===== */
const micId=()=>{try{return localStorage.getItem("jarvis-mic")||""}catch(e){return ""}};
let heardAt=0,silenceTimer=0;
function watchSilence(){heardAt=0;clearInterval(silenceTimer);const t0=Date.now();
  silenceTimer=setInterval(()=>{if(!conv){clearInterval(silenceTimer);return}let v=0;try{v=conv.getInputVolume()}catch(e){}if(v>0.02)heardAt=Date.now();
    if(!heardAt&&Date.now()-t0>7000){clearInterval(silenceTimer);say("I can't hear your microphone.","Tap Mic at the top to choose the right one");holdUntil=Date.now()+15000;openMic()}},250)}
let meterStream=null,meterRaf=0;
function stopMeter(){cancelAnimationFrame(meterRaf);if(meterStream){meterStream.getTracks().forEach(t=>t.stop());meterStream=null}}
async function openMic(){sheetFor="mic";stopMeter();
  let devices=[];try{const s=await navigator.mediaDevices.getUserMedia({audio:true});s.getTracks().forEach(t=>t.stop());devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==="audioinput")}
  catch(e){openSheet(`<h3>Microphone</h3><p class="err">The browser blocked the microphone (${esc(e&&e.name||"error")}).</p><p>Click the icon at the left of the address bar, set Microphone to Allow, then reload. On Windows also check Settings, Privacy and security, Microphone: Microphone access and Let desktop apps access your microphone must both be on.</p>`);return}
  const cur=micId();
  openSheet(`<h3>Microphone</h3><p class="st">Pick the one you speak into, then talk: the bar should move.</p><select id="micSel">${devices.map(d=>`<option value="${esc(d.deviceId)}"${d.deviceId===cur||(!cur&&d.deviceId==="default")?" selected":""}>${esc(d.label||"Microphone")}</option>`).join("")}</select>
  <h4>Level</h4><div style="height:14px;border-radius:7px;background:#1d2a3c;overflow:hidden"><i id="micLvl" style="display:block;height:100%;width:0;background:linear-gradient(90deg,#5ee7ff,#3ddc97);transition:width .08s"></i></div>
  <p class="note" id="micNote">Speak now.</p><div class="row"><button class="pill send" id="micUse">Use this microphone</button></div>`);
  const sel=$("micSel");
  const meter=async()=>{stopMeter();try{meterStream=await navigator.mediaDevices.getUserMedia({audio:{deviceId:sel.value?{exact:sel.value}:undefined,echoCancellation:true}});
    const ctx=new AudioContext(),an=ctx.createAnalyser();an.fftSize=512;ctx.createMediaStreamSource(meterStream).connect(an);const buf=new Uint8Array(an.fftSize);let peak=0;
    const loop=()=>{if(!$("micLvl")){stopMeter();ctx.close();return}an.getByteTimeDomainData(buf);let m=0;for(const b of buf)m=Math.max(m,Math.abs(b-128));const v=Math.min(1,m/60);peak=Math.max(peak*0.97,v);$("micLvl").style.width=Math.round(v*100)+"%";
      $("micNote").textContent=peak>0.08?"Hearing you. This one works.":"Nothing yet. If the bar stays still while you talk, pick another microphone.";meterRaf=requestAnimationFrame(loop)};loop()}
    catch(e){$("micNote").textContent="Couldn't open that microphone: "+(e&&e.name||"error")}};
  sel.onchange=meter;meter();
  $("micUse").onclick=async()=>{try{localStorage.setItem("jarvis-mic",sel.value)}catch(e){}stopMeter();closeSheet();
    if(conv){try{await conv.changeInputDevice({inputDeviceId:sel.value});watchSilence();say("Microphone switched. Go ahead.","",true);holdUntil=Date.now()+8000}catch(e){say("Couldn't switch live. Tap to end, then tap to talk again.")}}
    else say("Microphone saved. Tap to talk.")}}
$("micBtn").onclick=openMic;
$("agentsBtn").onclick=openAgents;$("actBtn").onclick=openActivity;$("goalBtn").onclick=()=>ask("How are sign ups tracking against the goal this month?");

/* ===== data (Supabase, live) ===== */
const toEv=r=>({...r,_id:r.id,_t:Date.parse(r.ts),_a:r.agent_id||MATCH(r)});
function onNewEvent(r){if(events.some(e=>e._id===r.id))return;const f=toEv(r);events.push(f);lastCheck=Date.now();
  const good=/pass/i.test(f.result),bad=/fail/i.test(f.result);ripple(bad?[255,77,94]:good?[61,220,151]:[255,181,71]);energy=1;
  if(mode==="idle"){say(`${f.agent}: ${String(f.what||f.result).replace(/[.\s]+$/,"")}.`,f.problems||"just now");holdUntil=Date.now()+9000}
  if(sheetFor&&byId[sheetFor])openAgent(sheetFor);else if(sheetFor==="activity")openActivity()}
function setState(rows){summary=summary||{};for(const r of rows){if(r.key==="pipeline")summary.pipeline=r.value;if(r.key==="signups")summary.signups=r.value}}
function tick(){const m=new Date().toISOString().slice(0,7),sg=summary&&summary.signups,n=sg&&sg.month===m?Number(sg.count)||0:0;$("gNum").textContent=n+"/100";$("gBar").style.width=Math.min(100,n)+"%";
  const s=lastCheck?Math.round((Date.now()-lastCheck)/1000):null;$("clock").textContent=new Date().toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",second:"2-digit",timeZone:"Europe/London"})+" · "+(dbLive?"watching "+AGENTS.length+" agents":"connecting")+(s!=null?" · last signal "+(s<60?s+"s":s<3600?Math.round(s/60)+"m":Math.round(s/3600)+"h")+" ago":"")}
setInterval(tick,1000);tick();
(async()=>{const db=deps.db;
  const [e,r,st,ag]=await Promise.all([db.from("events").select("*").order("ts",{ascending:false}).limit(300),db.from("reports").select("*").order("date",{ascending:false}).limit(40),db.from("state").select("*"),db.from("agents").select("*")]);
  if(e.error){say("I can't read your agents: "+e.error.message);return}
  events=(e.data||[]).map(toEv);reports=(r.data||[]).map(x=>({...x,_a:x.agent_id||MATCH(x)}));setState(st.data||[]);agentRows=ag.data||[];dbLive=true;lastCheck=events[0]?events[0]._t:0;
  db.channel("jarvis").on("postgres_changes",{event:"INSERT",schema:"public",table:"events"},p=>onNewEvent(p.new))
    .on("postgres_changes",{event:"*",schema:"public",table:"reports"},p=>{if(p.new&&p.new.id){reports=reports.filter(x=>x.id!==p.new.id);reports.push({...p.new,_a:p.new.agent_id||MATCH(p.new)})}})
    .on("postgres_changes",{event:"*",schema:"public",table:"state"},p=>{if(p.new)setState([p.new])})
    .on("postgres_changes",{event:"*",schema:"public",table:"agents"},p=>{if(p.new){agentRows=agentRows.filter(x=>x.id!==p.new.id);agentRows.push(p.new)}})
    .subscribe(s=>{if(s==="SUBSCRIBED")dbLive=true});
})();

}

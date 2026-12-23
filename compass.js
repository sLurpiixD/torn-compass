// ==UserScript==
// @name         Torn Compass
// @namespace    sLurpiixD/TornCompass
// @version      0.6.0
// @downloadURL     https://raw.githubusercontent.com/sLurpiixD/torn-compass/main/Torn-Compass.user.js
// @updateURL       https://raw.githubusercontent.com/sLurpiixD/torn-compass/main/Torn-Compass.user.js
// @homepageURL     https://github.com/sLurpiixD/torn-compass
// @author       sLurpiixD
// @description  Daily tasks, museum exchanges, cash activity and progress tracking for Torn.
// @match        https://www.torn.com/*
// @match        https://torn.com/*
// @noframes
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @connect      api.torn.com
// ==/UserScript==
(() => {
'use strict';
// LOGIC
// API
const flowers = [
 ['UAE','Tribulus Omanense'],['South Africa','African Violet'],['China','Peony'],
 ['Japan','Cherry Blossom'],['UK','Heather'],['Argentina','Ceibo Flower'],
 ['Switzerland','Edelweiss'],['Hawaii','Orchid'],['Canada','Crocus'],
 ['Cayman Islands','Banana Orchid'],['Mexico','Dahlia']
];
const base = ['Check the 24h candy window','Morning candy jump','Train stacked energy · 400E',
 'Refill and train · 150E','Use natural nerve','Train later · 100E','Check education','Prepare the overnight Xanax stack'];
const routines = {Training:base, Cans:['Check booster time before the next jump','Use planned cans',...base.slice(2)],
 War:['Check faction orders','Reserve energy for hits','Check war targets','Log hits and payout','Review cooldowns'],Custom:[]};
const key='compass.v1';
const host=document.createElement('div');
document.body.append(host);
const root=host.attachShadow({mode:'closed'});
const $=sel=>root.querySelector(sel);
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const mark='<svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14" stroke="#75ddc1" fill="none"/><path fill="#75ddc1" d="M24 6 19 19 13 13Z"/><path fill="#fff" d="M8 26 19 19 13 13Z"/></svg>';
root.innerHTML=`<style>/* CSS */</style>
<button id="launch" title="Drag to move" aria-label="Open Torn Compass">${mark} Compass</button>
<section hidden aria-label="Torn Compass">
<header title="Drag to move">${mark}<strong>Torn Compass</strong><small>v0.6.0</small><button id="close" aria-label="Close">×</button></header>
<nav>${['Today','Museum','Progress','Cash','Settings'].map(t=>`<button data-tab="${t}">${t}</button>`).join('')}</nav>
<main></main><footer></footer></section>`;
let tab='Today',state,day,week,record,editing=false,preview=null,busy=false,message='';
const load=()=>GM_getValue(key,{goal:21,counts:Array(11).fill(0),days:{},weeks:{},templates:routines});
function read(){
 state=load();
 const now=new Date();
 day=dayKey(now); week=weekKey(now);
 record=state.days[day]??={mode:'Training',done:[],tasks:[...state.templates.Training]};
 state.weeks[week]??=0;
}
function alive(){
 if(day!==dayKey(new Date()) || state.rev!==load().rev){
   preview=null;editing=false;message='Date or saved data changed. Review and retry.';render();return false;
 }
 return true;
}
function save(note=""){
 state.rev=crypto.randomUUID();
 for(const k of Object.keys(state.days).sort().slice(0,-90)) delete state.days[k];
 GM_setValue(key,state);
 message=note;preview=null;editing=false;render();
}
const meter=(a,b)=>`<progress value="${Math.min(a,b)}" max="${b||1}"></progress>`;
const num=(name,value,min=0,max=99999999)=>`<input type="number" aria-label="${name}" name="${name}" required min="${min}" max="${max}" value="${value}" inputmode="numeric">`;
function route(p){
 const i=[1,0,2,3,6,5,4,7,8,9,10].find(j=>p.needed[j])??-1;
 return !state.updated?'Enter your flower counts to plan a trip.':
 i>=0?`Fly to ${flowers[i][0]} · ${p.needed[i]} more ${flowers[i][1]} needed`:
 p.remaining?`Ready to exchange ${p.remaining} sets this week`:
 `Goal met · Stock up on ${flowers[state.counts.indexOf(p.ready)][1]}`;
}
const places=[['daily','Every day'],['torn','Torn City'],['south-africa','South Africa'],['uae','UAE'],['china','China'],['japan','Japan'],['uk','UK'],['argentina','Argentina'],['switzerland','Switzerland'],['hawaii','Hawaii'],['canada','Canada'],['cayman-islands','Cayman Islands'],['mexico','Mexico']];
function locationCode(){
 const data=document.body.dataset||{};
 if(data.traveling==='true'||data.travelling==='true')return '';
 const country=(data.country||'').trim().toLowerCase().replace(/ +/g,'-');
 if(data.abroad==='false')return 'torn';
 return ({'united-kingdom':'uk','united-arab-emirates':'uae','cayman':'cayman-islands'})[country]||country;
}
function reminders(){
 return state.reminders??=[{id:'race',name:'Racing',where:'daily'},{id:'hunt',name:'Hunting',where:'south-africa'}];
}
function remindersView(){
 const here=locationCode(),checked=record.checkedReminders||[];
 const list=reminders(),active=list.filter(r=>(r.where==='daily'||r.where===here)&&!record.tasks.some(t=>t.toLowerCase()===r.name.toLowerCase()));
 const label=k=>places.find(([v])=>v===k)?.[1]||'';
 return `<div class="line"><b>Reminders</b><small>${active.filter(r=>checked.includes(r.id)).length} / ${active.length} here</small></div>
 ${active.map(r=>`<label class="task"><input type="checkbox" data-reminder="${esc(r.id)}" ${checked.includes(r.id)?'checked':''}><span>${esc(r.name)} &middot; ${label(r.where)}</span></label>`).join('')}
 <details><summary>Add or manage reminders</summary>
 <p>Shared by all routines. Check once per TCT day. Country reminders appear after landing.</p>
 <form id="reminder"><input name="name" aria-label="Reminder name" placeholder="Task name" style="width:100%" maxlength="80" required>
 <div class="line"><select name="where" aria-label="Show reminder">${places.map(([k,l])=>`<option value="${k}">${l}</option>`).join('')}</select><button class="primary">Add</button></div></form>
 <p id="taskNote" role="status"></p>
 ${list.map(r=>`<div class="line"><span style="overflow-wrap:anywhere">${esc(r.name)} &middot; ${label(r.where)}</span><button data-drop="${esc(r.id)}">Remove</button></div>`).join('')}</details>`;
}
function today(p){
 const {mode,tasks,done}=record;
 return `<div class="line"><select aria-label="Daily routine">${Object.keys(routines).map(m=>`<option ${m===mode?'selected':''}>${m}</option>`).join('')}</select>
 <b>${done.length} / ${tasks.length} tasks</b></div>${meter(done.length,tasks.length)}
 <button class="call" data-tab="Museum"><small>FLOWER RUN　↗</small>${route(p)}</button>
 ${editing?`<form id="edit"><p>One task per line. Saves this routine for today and future use.</p><textarea required maxlength="2000" rows="9">${esc(tasks.join('\n'))}</textarea><div class="line"><button class="primary">Save routine</button><button type="button" id="cancel">Cancel</button></div></form>`:
 tasks.map((t,i)=>`<label class="task"><input type="checkbox" data-i="${i}" ${done.includes(t)?'checked':''}><span>${esc(t)}</span></label>`).join('')+
 '<button id="customize">Edit routine</button>'}
 ${editing?'':remindersView()}
 <p>Resets at 00:00 TCT. Enable Activity logs in Settings to check supported tasks. Manual corrections last until reset.</p>
 ${record.activityNote?'<p>'+esc(record.activityNote)+'</p>':''}<p> Each new day starts with Training.</p>`;
}
function museum(p){
 const n=state.weeks[week];
 return `<div class="line"><strong>${n} / ${state.goal} sets</strong><small>WEEK OF ${week}</small></div>${meter(n,state.goal)}
 <div class="line stats">${[['Ready',p.ready],['Still to collect',p.missing],['Surplus',p.surplus]].map(([label,v])=>`<div><strong>${state.updated?v:'—'}</strong>${label}</div>`).join('')}</div>
 <div class="call"><small>LONG TRIPS FIRST</small>${route(p)}</div>
 <p>${prefs().auto&&prefs().training&&savedToken()?'Flower exchanges sync automatically every 15 minutes while Torn is visible.':'Enable auto-sync and Activity logs in Settings for automatic exchanges.'} No manual log needed for recognized exchanges.</p>
 ${state.museumLog?.week===week?`<p>Last exchange check: ${esc(new Date(state.museumLog.at).toLocaleString())}<br>${state.museumLog.events.length} recognized flower exchange events this week.</p>`:''}
 <form id="pullTasks" class="line">${savedToken()?'<small>Using saved key</small>':'<input type="password" required autocomplete="off" placeholder="Torn API key" aria-label="Torn API key">'}<button ${busy?'disabled':''}>${busy?'Reading...':'Sync exchange logs'}</button></form>
 <details><summary>Weekly goal &amp; exchange total</summary>
 <form id="goal"><label class="line">Weekly goal ${num('goal',state.goal,1)}</label><label class="line">Already exchanged ${num('total',n)}</label>
 <p>Correct the weekly total here. This leaves inventory unchanged.</p><button>Save totals</button></form></details>
 ${!preview&&state.updated&&p.ready?`<details><summary>Manually log a missing exchange</summary><form id="log"><div class="line">${num('sets',Math.min(p.ready,p.remaining||1),1,p.ready)}<button>Log exchange</button></div><p>Manual fallback only. Use once before syncing any unrecorded exchange. Subtracts one of each flower per set.</p></form></details>`:''}
 <details ${preview||busy||message?'open':''}><summary>Sync from Torn API</summary>
 <p>Optional. Use a key with user inventory access. Uses the saved key if available. Cached counts may lag behind purchases or exchanges.</p>
 <form id="sync" class="line">${savedToken()?'<small>Using saved key</small>':'<input required type="password" autocomplete="off" placeholder="Torn API key" aria-label="Torn API key">'}<button ${busy?'disabled':''}>${busy?'Reading…':'Preview'}</button></form></details>
 <p role="status">${esc(message|| (state.updated?'Last edit · '+new Date(state.updated).toLocaleString():'Enter all 11 counts or sync above.'))}</p>
 <form id="stock"><div class="flower"><small>FLOWER / COUNTRY</small><small>${preview?'API':'OWNED'}</small><small>NEED</small></div>
 ${flowers.map(([place,f],i)=>`<label class="flower"><span>${f}<small>${place}</small></span>${num('f'+i,(preview||state.counts)[i])}<b>${p.needed[i]||'✓'}</b></label>`).join('')}
 <div class="line"><button class="primary">${preview?'Apply API counts':'Save counts'}</button>${preview?'<button type="button" id="cancel">Discard</button>':''}</div></form>`;
}
function history(){
 return '<h3>Daily checklists</h3>'+Object.entries(state.days).sort().reverse().slice(0,14).map(([d,r])=>`<div class="line"><span>${d} · ${r.mode}</span><b>${r.done.length} / ${r.tasks.length}</b></div>${meter(r.done.length,r.tasks.length)}`).join('')+
 '<h3>Weekly exchanges</h3>'+Object.entries(state.weeks).sort().reverse().slice(0,12).map(([w,v])=>`<div class="line"><span>${w}</span><b>${v} sets</b></div>`).join('')+'<p>Only recorded days and weeks appear. Data stays in this userscript on this browser.</p>';
}
function render(){
 dirty=false;
 read();
 root.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===tab));
 const p=plan((tab==='Museum'&&preview)||state.counts,state.goal,state.weeks[week]);
 $('main').innerHTML=tab==='Settings'?settingsView():tab==='Today'?syncView(false)+today(p)+linksView():tab==='Museum'?museum(p):tab==='Cash'?financeView(state,day,week):syncView(true)+statsView(state,day,preview)+history();
 $('footer').textContent=message&&tab!=='Museum'?message:day+' TCT · Resets 00:00 UTC · Week starts Monday';
}
function show(open){
 $('section').hidden=!open;$('#launch').hidden=open;
 if(open)render();else {dirty=false;preview=null;editing=false}
 positions();
}
root.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.drop!==undefined){
  if(!alive())return;
  if(b.textContent!=='Confirm'){b.textContent='Confirm';return}
  state.reminders=reminders().filter(r=>r.id!==b.dataset.drop);save();return;
 }
 if(b.dataset.acceptcash!==undefined||b.dataset.ignorecash!==undefined){
  if(!alive())return;
  const i=Number(b.dataset.acceptcash??b.dataset.ignorecash),x=state.cashReview?.[i];
  if(!x)return;
  state.cashReview.splice(i,1);
  if(b.dataset.acceptcash!==undefined)(state.ledger??=[]).push(x);
  else state.cashIgnored=[...new Set([...(state.cashIgnored||[]),x.logId])];
  save(b.dataset.acceptcash!==undefined?'Cash entry added.':'Duplicate skipped.');return;
 }
 if(b.dataset.remove!==undefined && alive()){
  if(b.textContent!=='Remove?'){b.textContent='Remove?';return}
  const x=state.ledger[Number(b.dataset.remove)];if(!x)return;
  if(x.logId)state.cashIgnored=[...new Set([...(state.cashIgnored||[]),x.logId])];
  state.ledger.splice(Number(b.dataset.remove),1);save();return;
 }
 if(b.id==='resetPosition'){GM_setValue(layoutKey,{});positions();return}
 if(b.id==='forget'){GM_setValue(secretKey,'');message='Saved key removed.';render();return}
 if(b.id==='export'){exportActivity();return}
 if(b.id==='pull'){if(dirty){$('footer').textContent='Save your settings first.';return}syncAll('manual');return}
 if(b.id==='launch')show(true);
 if(b.id==='close')show(false);
 if(b.dataset.tab||b.id==='cancel'||b.id==='customize'){
  tab=b.dataset.tab||tab;editing=b.id==='customize';message='';preview=null;render();$('main').scrollTop=0;
 }
});
root.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape')show(false)});
root.addEventListener('change',e=>{
 const x=e.target;
 if(!alive())return;
 if(x.matches('[data-reminder]')){
  const ids=new Set(record.checkedReminders||[]);
  if(x.checked)ids.add(x.dataset.reminder);else ids.delete(x.dataset.reminder);
  const skipped=new Set(record.skippedReminders||[]);
  if(x.checked)skipped.delete(x.dataset.reminder);else skipped.add(x.dataset.reminder);
  record.skippedReminders=[...skipped];record.checkedReminders=[...ids];save();return;
 }
 if(x.matches('select[aria-label="Daily routine"]')){
  record.mode=x.value;record.tasks=[...state.templates[x.value]];
  record.done=record.done.filter(t=>record.tasks.includes(t));save();
 }else if(x.matches('[data-i]')){
  const t=record.tasks[Number(x.dataset.i)];
  record.unchecked=x.checked?(record.unchecked||[]).filter(s=>s!==t):[...(record.unchecked||[]),t];
  record.done=x.checked?[...record.done,t]:record.done.filter(s=>s!==t);save();
 }else if(x.closest('#stock')){
  const fields=[...root.querySelectorAll('#stock input')];
  fields.forEach(f=>f.parentNode.querySelector('b').textContent=Math.max(0,state.goal-state.weeks[week]-Number(f.value))||'✓');
 }
});
root.addEventListener('submit',async e=>{
 e.preventDefault();if(e.target.id!=='preferences'&&!alive())return;
 const f=e.target,v=k=>Number(f.elements.namedItem(k).value);
 switch(f.id){
 case 'split':{
  const shares=[0,1,2,3].map(i=>v('share'+i));
  if(shares.some(n=>!Number.isFinite(n)||n<0||n>100)||Math.abs(shares.reduce((a,b)=>a+b,0)-100)>1e-7){
   $('#splitNote').textContent='Target shares must add up to 100%.';return;
  }
  state.split=shares;save('Target shares saved.');return;
 }
 case 'reminder':{
  const name=f.elements.namedItem('name').value.trim(),where=f.elements.namedItem('where').value;
  if(!name||!places.some(([k])=>k===where)){$('#taskNote').textContent='Enter a name and choose when to show it.';return}
  if(reminders().some(r=>r.name.toLowerCase()===name.toLowerCase()&&(r.where===where||r.where==='daily'||where==='daily'))){
   $('#taskNote').textContent='This reminder already exists for that location.';return;
  }
  reminders().push({id:crypto.randomUUID(),name,where});save('Reminder added.');return;
 }
 case 'preferences':saveOptions(f);return;
 case 'cash':{
  const date=f.elements.namedItem('date').value,type=categories[v('category')],amount=v('amount');
  if(!type||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>day||!Number.isSafeInteger(amount)||amount<1)return;
  (state.ledger??=[]).push({date,type,amount});break;
 }
 case 'milestone':{
  const target=parseMilestone(f.elements.namedItem('target').value);
  if(target===null){$('#milestoneNote').textContent='Enter a positive whole-stat goal, such as 10m or 1b.';return}
  const pending=preview;
  state.target=target;save('Milestone saved.');
  if(pending){preview=pending;render()}
  return;
 }
 case 'stats':{
  const values=[0,1,2,3].map(i=>v('s'+i));
  if(!values.some(n=>n>0)){message='Enter at least one nonzero stat.';$('footer').textContent=message;return}
  (state.hold??={}).stats=Date.now();(state.stats??={})[day]=values;break;
 }
 case 'pullCash':
 case 'pullStats':
 case 'pullTasks':{
  if(busy)return;
  const token=f.querySelector('input')?.value.trim()||savedToken(),before=state.rev,origin=tab,date=day,stats=f.id==='pullStats',cash=f.id==='pullCash';
  busy=true;preview=null;message='';render();
  try{
   const result=cash?await syncCash(token,date):stats?await fetchStats(token):await syncTasks(token,date,record.tasks);
   if(before!==load().rev||date!==dayKey(new Date())||origin!==tab){message='Data changed. Try again.';return}
   if(stats){preview=result;message='Review the preview and save your snapshot.'}
   else if(cash){save(applyCash(state,date,result))}
   else {save(applyActivity(state,day,result).note)}
  }catch(err){message=stats?'Check your battle stats permission.':'Check your connection and full access to personal logs.'}
  finally{busy=false;render()}
  return;
 }
 case 'edit':{
  const tasks=[...new Set($('textarea').value.split('\n').map(t=>t.trim()).filter(Boolean))];
  if(!tasks.length)return;
  record.tasks=state.templates[record.mode]=tasks;record.done=record.done.filter(t=>tasks.includes(t));break;
 }
 case 'goal':
  state.goal=v('goal');
  if(v('total')!==state.weeks[week]){
   state.weeks[week]=v('total');
   state.exchangeAnchor={week,after:Math.floor(Date.now()/1000),total:v('total')};
  }
  break;
 case 'log':(state.hold??={}).inventory=Date.now();state.weeks[week]+=v('sets');state.exchangeAnchor={week,after:Math.floor(Date.now()/1000),total:state.weeks[week]};state.counts=state.counts.map(n=>n-v('sets'));state.updated=Date.now();break;
 case 'stock':(state.hold??={}).inventory=Date.now();state.counts=flowers.map((_,i)=>v('f'+i));state.updated=Date.now();break;
 case 'sync':{
  if(busy)return;
  const token=f.querySelector('input')?.value.trim()||savedToken(),rev=state.rev;
  busy=true;preview=null;message='';render();
  try{
   const values=await fetchFlowers(token);
   if(rev===load().rev&&tab==='Museum'){preview=values;message='Preview only. Review all counts below before applying.'}
   else message='Saved data or tab changed. Preview again.';
  }catch(err){message='Sync failed. Check the key, permission and connection. Saved counts unchanged.'}
  finally{busy=false;render()}
  return;
 }
 default:return;
 }
 save();
});
if(typeof MutationObserver!=='undefined'){
 new MutationObserver(()=>{if(tab==='Today'&&!$('section').hidden&&!editing&&!dirty)render()})
 .observe(document.body,{attributes:true,attributeFilter:['data-country','data-abroad','data-traveling','data-travelling']});
}
setupCompass();
setInterval(()=>{if(!$('section').hidden&&day!==dayKey(new Date()))alive()},30000);
})();


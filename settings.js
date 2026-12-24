// Preferences, credentials and movable controls stay outside exported activity.
const optionsKey='tc.options', secretKey='tc.token', layoutKey='tc.position';
const prefs=()=>({auto:true,inventory:true,stats:true,training:true,cash:true,...GM_getValue(optionsKey,{})});
const savedToken=()=>GM_getValue(secretKey,'');
const intervalMs=15*60*1000;
let dirty=false;
function settingsView(){
 const opt=prefs();
 const toggle=(name,label)=>`<label class="task"><input type="checkbox" name="${name}" ${opt[name]?'checked':''}>${label}</label>`;
 return `<h3>Torn API</h3>
 <p>${savedToken()?'Key saved. Leave blank to keep it.':'No key saved. Manual tracking is available.'} Activity logs require full access. For other features use a limited key with the selections below. Stored in Tampermonkey on this profile, outside the export. Requests go only to api.torn.com.</p>
 <form id="preferences"><input aria-label="API key" type="password" name="token" placeholder="${savedToken()?'Replace saved key':'16-character API key'}" autocomplete="off" maxlength="64" style="width:100%">
 ${toggle('auto','Auto-sync every 15 minutes while Torn is visible')}
 ${toggle('inventory','Selected Museum collection · user inventory')}
 ${toggle('stats','Battle stats · user battlestats')}
 ${toggle('training','Activity logs · gym, races, hunts, drugs & Museum')}
 ${toggle('cash','Cash logs · sales, purchases and faction income')}
 <p>Saving with auto-sync on starts a pull. Synced values replace today’s stats and selected Museum counts. Manual edits have a 15-minute hold.</p>
 <div class="line"><button class="primary">Save settings</button>${savedToken()?'<button type="button" id="forget">Forget key</button>':''}</div></form>
 <h3>Data log</h3>
 <div class="line"><button id="pull" class="primary" ${busy||!savedToken()?'disabled':''}>${busy?'Syncing…':'Log data now'}</button><button id="export">Export JSON</button></div>
 <p>Save settings first. Export includes your activity and up to 100 sync records. Keep this file private.</p>
 ${(state.syncLog||[]).slice(0,5).map(x=>`<p><b>${esc(new Date(x.at).toLocaleString())}</b><br>${esc(x.summary)}</p>`).join('')}
 <h3>Position</h3><p>Drag the Compass button or the panel header. Each position is saved separately.</p>
 <button id="resetPosition">Reset positions</button>`;
}
function exportActivity(){
 const {collection,trackers,split,reminders,stats,ledger,cashReview,cashIgnored,cashStatus,museumLog,exchangeAnchor,days,weeks,goal,target,counts,updated,syncLog}=load();
 const blob=new Blob([JSON.stringify({exported:new Date(),flowers,counts,updated,collection,trackers,split,reminders,stats,ledger,cashReview,cashIgnored,cashStatus,museumLog,exchangeAnchor,days,weeks,goal,target,syncLog},null,2)],{type:'application/json'});
 const a=document.createElement('a');
 a.download='Torn-Compass-'+dayKey()+'.json';a.href=URL.createObjectURL(blob);
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
function place(element,xy){
 if(element.hidden)return;
 const w=element.offsetWidth,h=element.offsetHeight;
 const [x,y]=xy||[12,element===$('#launch')?(innerHeight-h)/2:54];
 Object.assign(element.style,{left:Math.max(0,Math.min(x,innerWidth-w))+'px',top:Math.max(0,Math.min(y,innerHeight-h))+'px',bottom:'auto',right:'auto'});
}
function positions(){
 const pos=GM_getValue(layoutKey,{});
 place($('#launch'),pos.launch);place($('section'),pos.panel);
}
function draggable(handle,element,name){
 let start=null,ignoreUntil=0;
 handle.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||e.target.closest('#close'))return;
  const rect=element.getBoundingClientRect();
  start={id:e.pointerId,x:e.clientX,y:e.clientY,left:rect.left,top:rect.top};
  handle.setPointerCapture(e.pointerId);
 });
 handle.addEventListener('pointermove',e=>{
  if(start?.id!==e.pointerId)return;
  const dx=e.clientX-start.x,dy=e.clientY-start.y;
  if(!start.moved&&Math.hypot(dx,dy)<5)return;
  start.moved=true;place(element,[start.left+dx,start.top+dy]);
 });
 const end=e=>{
  if(start?.id!==e.pointerId)return;
  if(start.moved){
   ignoreUntil=Date.now()+350;
   const r=element.getBoundingClientRect();
   GM_setValue(layoutKey,{...GM_getValue(layoutKey,{}),[name]:[r.left,r.top]});
  }
  start=null;
 };
 for(const type of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(type,end);
 handle.addEventListener('click',e=>{if(e.detail&&Date.now()<ignoreUntil){e.stopPropagation();e.preventDefault()}},true);
}
function setupCompass(){
 draggable($('#launch'),$('#launch'),'launch');
 draggable($('header'),$('section'),'panel');
 positions();
 window.addEventListener('resize',positions);
 new ResizeObserver(positions).observe($('section'));
 root.addEventListener('input',()=>{dirty=true});
 document.addEventListener('visibilitychange',()=>syncAll('auto'));
 setInterval(()=>syncAll('auto'),60000);
 syncAll('auto');
}
function saveOptions(form){
 const get=name=>form.elements.namedItem(name);
 const token=get('token').value.trim();
 if(token&&!/^[a-zA-Z0-9]{16}$/.test(token)){$('footer').textContent='Enter a valid 16-character key.';return}
 const opt=Object.fromEntries(['auto','inventory','stats','training','cash'].map(k=>[k,get(k).checked]));
 if(token)GM_setValue(secretKey,token);
 GM_setValue(optionsKey,opt);
 message='Settings saved.';render();
 if(opt.auto&&savedToken())syncAll('save');
}
async function syncAll(reason){
 const token=savedToken(),opt=prefs(),automatic=reason==='auto';
 if(!token||busy||dirty||editing||preview)return;
 if(automatic&&(!opt.auto||document.visibilityState!=='visible'||Date.now()-GM_getValue('tc.at',0)<intervalMs))return;
 if(!opt.inventory&&!opt.stats&&!opt.training&&!opt.cash){$('footer').textContent='Enable a data source in Settings.';return}
 const run=async()=>{
  if(busy||dirty||token!==savedToken()||automatic&&Date.now()-GM_getValue('tc.at',0)<intervalMs)return;
  const start=Date.now(),date=dayKey(),orig=load(),tasks=orig.days[date]?.tasks||orig.templates.Training;
  const selection=selectedSet(orig),stock=tracker(orig);
  GM_setValue('tc.at',start);
  busy=true;
  if(tab==='Settings')render();
  const notes=[],item={at:start},results={};
  let stop=false;
  async function pull(name,fn){
   if(stop||!opt[name]||savedToken()!==token)return;
   if(start-((name==='inventory'?stock:orig).hold?.[name]||0)<intervalMs){notes.push(name+' held after edit');return}
   try{results[name]=await fn()}
   catch(err){
    if(err.invalidKey){if(savedToken()===token)GM_setValue(secretKey,'');stop=true;notes.push('Invalid or disabled key removed')}
    else {notes.push((name==='training'?'Activity logs':name)+' failed · '+err.message);if(err.limit)stop=true}
   }
  }
  try{
   await pull('inventory',()=>fetchInventory(token,selection));
   await pull('stats',()=>fetchStats(token));
   await pull('training',()=>syncTasks(token,date,tasks));
   await pull('cash',()=>syncCash(token,date));
   if(dayKey()!==date||(!stop&&token!==savedToken())||JSON.stringify(opt)!==JSON.stringify(prefs()))return;
   const fresh=load();
   if(results.inventory&&selectedSet(fresh)===selection&&tracker(fresh).updated===stock.updated){
    const target=tracker(fresh);
    target.counts=item.counts=results.inventory;target.updated=start;item.collection=selection;
    notes.push(collections[selection].label+' · '+setPlan(selection,target.counts,0,0).ready+' ready');
   }
   if(results.stats&&JSON.stringify(fresh.stats?.[date])===JSON.stringify(orig.stats?.[date])){
    (fresh.stats??={})[date]=item.stats=results.stats;notes.push('Stats saved');
   }
   if(results.training){
    const applied=applyActivity(fresh,date,results.training);
    item.matched=applied.matched;notes.push(applied.note);
   }
   if(results.cash)notes.push(applyCash(fresh,date,results.cash));
   item.summary=notes.join(' · ')||'No updates';
   fresh.syncLog=[item,...(fresh.syncLog||[])].slice(0,100);
   fresh.rev=crypto.randomUUID();
   if(!dirty&&!editing&&!preview){
    GM_setValue(key,fresh);message=item.summary;
   }else $('footer').textContent='Sync skipped during editing. Save and retry.';
  }finally{
   busy=false;
   if(!dirty&&!editing&&!preview&&!$('section').hidden)render();
  }
 };
 if(navigator.locks)await navigator.locks.request('TornCompassSync',{ifAvailable:true},lock=>lock?run():($('footer').textContent='Another tab is syncing.'));
 else await run();
}

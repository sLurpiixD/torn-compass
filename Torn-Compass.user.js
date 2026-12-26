// ==UserScript==
// @name         Torn Compass
// @namespace    sLurpiixD/TornCompass
// @version      0.9.0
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
function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function weekKey(date = new Date()) {
  const monday = new Date(date.getTime());
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  return dayKey(monday);
}

// Counts follow the travel priority order. Current inventory already excludes exchanges.
function plan(counts, goal, exchanged) {
  const ready = Math.min(...counts);
  const remaining = Math.max(0, goal - exchanged);
  const needed = counts.map(count => Math.max(0, remaining - count));
  return {
    ready,
    remaining,
    missing: Math.max(0, remaining - ready),
    needed,
    next: needed.findIndex(amount => amount > 0),
    surplus: Math.max(0, ready - remaining)
  };
}

// https://wiki.torn.com/wiki/Museum and the linked item pages.
// [Torn item ID, name, purchase location when relevant, units per exchange].
// Preserve the original flower order for saved inventories.
const collections={
 flowers:{label:'Flowers',category:'Flower',points:10,items:[
  [385,'Tribulus Omanense','UAE',1],[282,'African Violet','South Africa',1],
  [276,'Peony','China',1],[277,'Cherry Blossom','Japan',1],[267,'Heather','UK',1],
  [271,'Ceibo Flower','Argentina',1],[272,'Edelweiss','Switzerland',1],
  [264,'Orchid','Hawaii',1],[263,'Crocus','Canada',1],
  [617,'Banana Orchid','Cayman Islands',1],[260,'Dahlia','Mexico',1]
 ]},
 plushies:{label:'Plushies',category:'Plushie',points:10,items:[
  [281,'Lion Plushie','South Africa',1],[384,'Camel Plushie','UAE',1],
  [274,'Panda Plushie','China',1],[273,'Chamois Plushie','Switzerland',1],
  [269,'Monkey Plushie','Argentina',1],[266,'Nessie Plushie','UK',1],
  [268,'Red Fox Plushie','UK',1],[261,'Wolverine Plushie','Canada',1],
  [618,'Stingray Plushie','Cayman Islands',1],[258,'Jaguar Plushie','Mexico',1],
  [215,'Kitten Plushie','Torn City',1],[187,'Teddy Bear Plushie','Torn City',1],
  [186,'Sheep Plushie','Torn City',1]
 ]},
 meteorite:{label:'Meteorite Fragment',category:'Artifact',points:15,items:[[1488,'Meteorite Fragment','Argentina',1]]},
 fossil:{label:'Patagonian Fossil',category:'Artifact',points:20,items:[[1487,'Patagonian Fossil','Argentina',1]]},
 arrowheads:{label:'Arrowheads',category:'Artifact',points:25,items:[
  [1500,'Quartzite Point','South Africa',1],[1503,'Chalcedony Point','Argentina',1],
  [1501,'Chert Point','UK',1],[1502,'Basalt Point','Hawaii',1],
  [1504,'Quartz Point','Canada',1],[1499,'Obsidian Point','Mexico',1]
 ]},
 coins:{label:'Medieval Coins',category:'Artifact',points:100,items:[
  [450,'Leopard Coin','',1],[451,'Florin Coin','',1],[452,'Gold Noble Coin','',1]
 ]},
 buddha:{label:'Vairocana Buddha',category:'Artifact',points:100,items:[[454,'Vairocana Buddha Sculpture','',1]]},
 ganesha:{label:'Ganesha Sculpture',category:'Artifact',points:250,items:[[453,'Ganesha Sculpture','',1]]},
 shabti:{label:'Shabti Sculpture',category:'Artifact',points:500,items:[[458,'Shabti Sculpture','',1]]},
 scripts:{label:'Companion Scripts',category:'Artifact',points:1000,items:[
  [455,'Companion Script : Abdullah','',1],[457,'Companion Script : Ali','',1],
  [456,'Companion Script : Ubay','',1]
 ]},
 senet:{label:'Senet Game',category:'Artifact',points:2000,items:[
  [462,'Senet Board','',1],[460,'White Senet Pawn','',5],[461,'Black Senet Pawn','',5]
 ]},
 amulet:{label:'Egyptian Amulet',category:'Artifact',points:10000,items:[[459,'Egyptian Amulet','',1]]}
};

function selectedSet(s){
 return Object.hasOwn(collections,s.collection)?s.collection:'flowers';
}
function tracker(s,id=selectedSet(s)){
 if(id==='flowers')return s;
 return (s.trackers??={})[id]??={counts:collections[id].items.map(()=>0),goal:1,weeks:{}};
}
function setPlan(id,counts,goal,total){
 const items=collections[id].items;
 const units=items.map(x=>x[3]||1);
 const p=plan(counts.map((n,i)=>Math.floor(n/units[i])),goal,total);
 p.needed=counts.map((n,i)=>Math.max(0,p.remaining*units[i]-n));
 return p;
}
async function fetchInventory(key,id){
  const {items,category}=collections[id];
  const ids=items.map(x=>x[0]);
  const token = String(key || '').trim();
  if (!/^[A-Za-z0-9]{16}$/.test(token)) throw new Error('Enter a 16-character Torn API key.');
  const response = await new Promise((resolve, reject) => {
    const fail = () => reject(new Error('Could not reach Torn. Check your connection and userscript permissions.'));
    try {
      GM_xmlhttpRequest({
        method: 'GET',
        url: 'https://api.torn.com/v2/user/inventory?cat='+encodeURIComponent(category)+'&limit=100&comment=TornCompass',
        headers: { Authorization: 'ApiKey ' + token, Accept: 'application/json' },
        anonymous: true, redirect: 'error', timeout: 15000,
        onload: resolve, ontimeout: fail, onabort: fail, onerror: fail
      });
    } catch { fail(); }
  });
  if (response.status !== 200) throw new Error('Torn inventory request failed. Check your key or try again later.');
  const invalid = () => new Error('Incomplete inventory response. Try syncing again later.');
  let data;
  try { data = JSON.parse(response.responseText); } catch { throw invalid(); }
  if ([1,2,10,13,18].includes(data?.error?.code)) throw Object.assign(new Error('Invalid or disabled key.'),{invalidKey:true});
  if (data?.error?.code===5) throw Object.assign(new Error('Torn API rate limit reached.'),{limit:true});
  if (data?.error) {
    const code = data.error.code;
    if ([1, 2, 7, 13, 16].includes(code)) throw new Error('Check your Torn key and its inventory permission.');
    if (code === 5) throw new Error('Torn API rate limit reached. Wait a minute before syncing.');
    throw new Error('Torn rejected the inventory request. Try again later.');
  }
  const rows = data?.inventory?.items;
  // Never replace inventory with a partial page or follow a response-supplied URL.
  if (!Array.isArray(rows) || data?._metadata?.links?.next) throw invalid();
  const counts = ids.map(() => 0);
  for (const row of rows) {
    if (!Number.isSafeInteger(row?.id) || !Number.isSafeInteger(row.amount) || row.amount < 0) throw invalid();
    const i = ids.indexOf(row.id);
    if (i < 0 || row.faction_owned) continue;
    counts[i] += row.amount;
    if (!Number.isSafeInteger(counts[i])) throw invalid();
  }
  return counts;
}


const manualIncome=['Flower point sales','War pay','Other income'];
const autoIncome=['Point sales','Faction payday','Item sales','Hunting income'];
const incomeTypes=[...manualIncome,...autoIncome];
const costs=['Xanax','Candy','Ecstasy','Energy cans','Refills','Other training','Flower purchases','Other expenses','Point purchases'];
const categories=[...manualIncome,...costs.slice(0,8),...autoIncome,'Point purchases','Faction credits'];
const positiveCash=t=>incomeTypes.includes(t)||t==='Faction credits';
function totals(entries){
 const sum=types=>entries.reduce((n,x)=>n+(types.includes(x.type)?x.amount:0),0);
 const income=sum(incomeTypes),training=sum(costs.slice(0,6)),expenses=sum(costs);
 return {income,training,expenses,net:income-expenses,credits:sum(['Faction credits'])};
}
function financeView(state,day,week){
 const entries=state.ledger||[],list=entries.filter(x=>x.date>=week&&x.date<=day);
 const {income,training,expenses,net,credits}=totals(list);
 const money=n=>(n<0?'-':'')+'$'+Math.abs(n).toLocaleString('en-US');
 const pending=state.cashReview||[],settings=prefs(),status=state.cashStatus;
 return `<small>WEEK OF ${week} &middot; TCT</small>
 <div class="call"><small>NET CASH FLOW</small><strong>${money(net)}</strong>
 <div class="line">Income <b>${money(income)}</b></div>
 <div class="line">Training costs <b>${money(training)}</b></div>
 <div class="line">Other costs <b>${money(expenses-training)}</b></div>
 <div class="line">Faction balance credits (separate) <b>${money(credits)}</b></div></div>
 ${budgetPlan()}
 <p>${settings.auto&&settings.cash&&savedToken()?'Auto-sync on (every 15 min while Torn is visible).':'Enable Cash logs and auto-sync in Settings.'}</p>
 ${status?`<p>Last cash sync: ${esc(new Date(status.at).toLocaleString())}<br>${esc(status.note)}</p>`:''}
 <form id="pullCash" class="line">${savedToken()?'<small>Using saved key</small>':'<input type="password" required autocomplete="off" placeholder="Torn API key" aria-label="Torn API key">'}<button ${busy?'disabled':''}>${busy?'Reading...':'Sync cash now'}</button></form>
 <p>Imports supported transactions from this TCT week, not a complete account balance. Point sales are cash, Museum exchanges are not. Free supplies and transfers are not counted.</p>
 ${pending.length?`<h3>Review possible duplicates (${pending.length})</h3><p>A manual record may overlap. Add the imported entry only if it is additional; otherwise Skip.</p>${pending.map((x,i)=>`<div class="line"><span><small>${esc(x.date)}</small><br>${esc(x.type)} ${money(positiveCash(x.type)?x.amount:-x.amount)}</span><button data-acceptcash="${i}">Add</button><button data-ignorecash="${i}">Skip</button></div>`).join('')}`:''}
 <details><summary>Record a manual transaction</summary>
 <form id="cash"><label class="line">Date <input type="date" required name="date" value="${day}" max="${day}" min="2004-01-01"></label>
 <label class="line">Category <select name="category">${categories.map((t,i)=>`<option value="${i}">${positiveCash(t)?'+':'-'} ${t}</option>`).join('')}</select></label>
 <label class="line">Total in Torn dollars ${num('amount','')}</label>
 <p>Use k, m, b or t. E.g. 850k, 10m, 1.5b.</p>
 <button class="primary">Record transaction</button></form>
 <p>Use manual entries only for transactions missing from the API.</p></details>
 <h3>Transaction history</h3>
 ${entries.map((x,i)=>({x,i})).sort((a,b)=>b.x.date.localeCompare(a.x.date)||b.i-a.i).map(({x,i})=>`<div class="line"><span><small>${esc(x.date)} &middot; ${x.logId?'API':'Manual'}</small><br>${esc(x.type)}</span><b>${money(positiveCash(x.type)?x.amount:-x.amount)}</b><button data-remove="${i}" aria-label="Remove transaction">x</button></div>`).join('')||'<p>No transactions yet.</p>'}`;
}
function syncView(stats){
 return `<details><summary>${stats?'Import battle stats':'Check activity logs'}</summary>
 <p>Optional. Requires ${stats?'user battlestats':'full access to user log and torn logtypes'}. Configure your saved key in Settings. ${stats?'Review before saving.':'Checks gym sessions, Racing, Hunting, candy jumps, drug use and flower exchanges. Review any checked boxes.'}</p>
 <form class="line" id="${stats?'pullStats':'pullTasks'}">${savedToken()?'<small>Using saved key</small>':'<input type="password" autocomplete="off" required placeholder="Torn API key" aria-label="Torn API key">'}<button ${busy?'disabled':''}>${busy?'Reading…':stats?'Preview':'Check logs'}</button></form></details>`;
}


// Use the API's current title catalog. Joining a race or buying an item
// doesn't demonstrate completion. Unknown events stay manual.
function activityCandidate(type) {
  const title = String(type?.title || '').trim();
  if (/\b(?:overdose\w*|fail\w*|cancel\w*|crash\w*|timeout|join\w*|leave|left|abandon\w*|retire\w*|disqualif\w*|withdraw\w*|start\w*|create\w*|upgrade\w*|purchase\w*|dnf)\b/i.test(title)) return false;
  return [2210,2290].includes(type?.id) ||
    /^(?:racing race|race|hunting|hunt|(?:item use|use|consume) (?:candy|drug|xanax|ecstasy)|drug use)\b/i.test(title);
}

function activityType(row) {
  const title = String(row?.details?.title || '').trim().toLowerCase();
  const id = row?.details?.id;
  if (!title || !activityCandidate({id,title})) return '';
  const data = row.data || {};
  if (data.overdose || data.crashed || data.dnf || data.success === false || data.success === 0) return '';
  if (id === 2290 || /^(?:item use|use|consume|drug use) (?:drug )?xanax$/.test(title)) return 'xanax';
  if (id === 2210 || /^(?:item use|use|consume|drug use) (?:drug )?ecstasy$/.test(title)) return 'ecstasy';
  if (/^(?:item use|use|consume) candy$/.test(title)) return 'candy';
  if (/^(?:racing race|race)\b/.test(title)) {
    const position = Number(data.position ?? data.placement ?? data.place);
    if (/\b(?:finish(?:ed)?|completed?|won|win)\b/.test(title) ||
        (data.race_id && Number.isInteger(position) && position > 0)) return 'race';
  }
  if (/^(?:hunting|hunt)\b/.test(title) && !/\b(?:skill|level|license|licence|equipment)\b/.test(title)) {
    if (/\b(?:kill(?:ed)?|success(?:ful)?|completed?|hunt)\b/.test(title) ||
        Number(data.energy_used) > 0 || Number(data.income ?? data.money_gained ?? data.money) > 0) return 'hunt';
  }
  return '';
}

// Accept only identifiable flower exchanges. Points alone can also mean plushies.
function flowerExchange(row) {
  const title = row?.details?.title, data = row?.data;
  if (typeof title !== 'string' || !data || data.success === false || data.success === 0) return 0;
  const clean = s => typeof s === 'string' ? s.trim().toLowerCase().replace(/[ _-]+/g, ' ') : '';
  const event = clean(title);
  const flower = /^(?:exotic )?flowers?(?: sets?)?$/;
  const confirmedId=row.details?.id===7000;
  const generic = /^museum (?:exchange|exchanged)(?: (?:items?|sets?))?$/;
  const specific = /^museum (?:(?:exchange|exchanged) (?:exotic )?flowers?(?: sets?)?|(?:exotic )?flowers?(?: sets?)? exchange)$/;
  if (!confirmedId && !generic.test(event) && !specific.test(event)) return 0;
  const labels = [data.set, data.set_name].filter(v => v !== undefined);
  if (/\b(?:fail\w*|cancel\w*)\b/i.test(title)) return 0;
  if ((!labels.length && !specific.test(event)) || labels.some(v => !flower.test(clean(v)))) return 0;
  const integer = n => Number.isSafeInteger(n) ? n :
    typeof n === 'string' && /^\d{1,5}$/.test(n) ? Number(n) : NaN;
  const quantities = [data.quantity, data.sets, data.set_quantity].filter(v => v !== undefined);
  const count = integer(quantities[0]);
  if (!(count >= 1 && count <= 1000) || quantities.some(v => integer(v) !== count)) return 0;
  for (const pts of [data.points_received, data.points]) {
    if (pts !== undefined && ![count * 10, count * 11].includes(integer(pts))) return 0;
  }
  return count;
}

function makeLogRequest(token){
  token = String(token || '').trim();
  if (!/^[a-zA-Z0-9]{16}$/.test(token)) throw new Error('Enter a 16-character Torn API key.');
  const invalid = () => new Error('Incomplete Torn activity data. Check tasks manually.');
  return async function get(path) {
    const result = await new Promise((resolve, reject) => {
      const fail = () => reject(new Error('Cannot reach Torn. Check your connection and userscript permissions.'));
      try {
        GM_xmlhttpRequest({
          method: 'GET', url: 'https://api.torn.com/v2/' + path + (path.includes('?') ? '&' : '?') + 'comment=TornCompass',
          headers: {Authorization: 'ApiKey ' + token, Accept: 'application/json'},
          anonymous: true, redirect: 'error', timeout: 15000,
          onload: resolve, onerror: fail, ontimeout: fail, onabort: fail
        });
      } catch { fail(); }
    });
    if (result.status !== 200) throw new Error('Activity request failed. Check permissions or retry later.');
    let body;
    try { body = JSON.parse(result.responseText); } catch { throw invalid(); }
    if ([1,2,10,13,18].includes(body?.error?.code)) throw Object.assign(new Error('Invalid or disabled key.'),{invalidKey:true});
  if (body?.error?.code===5) throw Object.assign(new Error('Torn API rate limit reached.'),{limit:true});
  if (body?.error?.code===16) throw new Error('Check permissions. Torn requires full access for personal logs.');
    if (body?.error) throw new Error('Check your API key permissions for user log and torn logtypes.');
    if (!body) throw invalid();
    return body;
  }
}

// Resolve event IDs from Torn instead of downloading unrelated personal logs.
function museumExchange(row){
 const count=flowerExchange(row);
 if(count)return {collection:'flowers',count};
 const d=row.data,title=row.details.title;
 if(!d||d.success===false||d.success===0||/fail|cancel|refund/i.test(title)||
   (row.details.id!==7000&&!/^museum exchange/i.test(title)))return null;
 const clean=x=>String(x).toLowerCase().replace(/[_-]/g,' ').trim().replace(/ +sets?$/,'').replace(/s$/,'');
 const labels=[d.set,d.set_name].filter(x=>x!==undefined).map(clean);
 if(!labels.length||!labels.every(x=>x===labels[0]))return null;
 const key=Object.keys(collections).find(k=>k!=='flowers'&&
  [collections[k].label,...(collections[k].items.length===1?[collections[k].items[0][1]]:[])].some(x=>clean(x)===labels[0]));
 const q=[d.quantity,d.sets,d.set_quantity].filter(x=>x!==undefined);
 if(!key||!q.length||!q.every(x=>/^\d+$/.test(String(x))&&Number(x)===Number(q[0])))return null;
 const n=Number(q[0]),base=collections[key].points;
 if(n<1||n>1000||[d.points_received,d.points].some(x=>x!==undefined&&![base*n,Math.round(base*n*1.1),Math.round(base*1.1)*n].includes(Number(x))))return null;
 return {collection:key,count:n};
}
async function syncTasks(token, day, tasks) {
  const labels = ['Train stacked energy · 400E', 'Refill and train · 150E', 'Train later · 100E'];
  if (day !== new Date().toISOString().slice(0, 10)) throw new Error('Day changed. Refresh and retry.');
  const start = Date.parse(day + 'T00:00:00Z') / 1000;
  const end = Math.floor(Date.now() / 1000);
  const get=makeLogRequest(token);
  const invalid = () => new Error('Incomplete Torn activity data. Check tasks manually.');
  const gym = /^gym train\b/i;
  const refill = /^(?=.*\benergy\b)(?=.*\brefill\b)(?!.*\b(?:fail\w*|nerve|casino|token|coupon)\b)/i;
  const {logtypes} = await get('torn/logtypes');
  if (!Array.isArray(logtypes)) throw invalid();
  const catalog=logtypes.filter(x=>Number.isSafeInteger(x?.id)&&typeof x.title==='string');
  const ids=catalog.filter(x=>gym.test(x.title)||refill.test(x.title)||activityCandidate(x)).map(x=>x.id);
  const museums=catalog.filter(x=>x.id===7000||/\bmuseum\b/i.test(x.title)).map(x=>x.id);
  if(!ids.length&&!museums.length)throw invalid();
  const seen=new Set(),events=[],actions=[],exchanges=[];
  let incomplete=false,museumUnknown=false;
  async function scan(selected,from,isMuseum){
    if(!selected.length)return;
    let cursor='';
    for(let page=0;page<5;page++){
      const data=await get('user/log?log='+selected.join(',')+'&limit=100&from='+from+
        (cursor?'&nanostamp='+encodeURIComponent(cursor):'&to='+end));
      const rows=data.log??data.logs;
      if(!Array.isArray(rows))throw invalid();
      for(const row of rows){
        if(!row?.id||!Number.isFinite(row.timestamp)||!row.details?.title)throw invalid();
        if(seen.has(row.id)||row.timestamp<from||row.timestamp>end||row.timestamp>=start+86400)continue;
        seen.add(row.id);
        const time=row.timestamp;
        if(isMuseum){
          const exchange=museumExchange(row);
          if(exchange)exchanges.push({id:String(row.id),time,...exchange});
          else museumUnknown=true;
          continue;
        }
        const type=activityType(row);
        if(type)actions.push({type,time});
        if(refill.test(row.details.title))events.push({time,refill:true});
        if(gym.test(row.details.title)){
          const energy=row.data?.energy_used;
          if(Number.isSafeInteger(energy)&&energy>0)events.push({time,energy});
          else incomplete=true;
        }
      }
      const next=data._metadata?.nanostamp;
      if(!rows.length||(!data._metadata?.links?.prev&&rows.length<100))break;
      if(!next||next===cursor||page===4){incomplete=true;break}
      cursor=next;
    }
  }
  await scan(ids,start,false);
  if(museums.length)await scan(museums,start-((new Date(start*1000).getUTCDay()+6)%7)*86400,true);
  // A burst of 400E within 15 min is evidence of a stack. Require a
  // separate 150E after a refill, and a later session for the final 100E.
  events.sort((a,b) => a.time - b.time);
  let total = 0, burst = 0, first = 0, refillAt = null, post = 0, later = 0, at550 = null;
  const matched = new Set();
  for (const event of events) {
    if (event.refill) { refillAt = event.time; post = 0; continue; }
    const {time, energy} = event;
    total += energy;
    burst += energy;
    while (time - events[first].time > 900) burst -= events[first++].energy || 0;
    if (burst >= 400 && refillAt === null) matched.add(labels[0]);
    if (refillAt !== null && time > refillAt && time - refillAt <= 900) {
      post += energy;
      if (post >= 150) matched.add(labels[1]);
    }
    if (total >= 550 && at550 === null) at550 = time;
    if (at550 !== null && time - at550 >= 900) later += energy;
    if (later >= 100) matched.add(labels[2]);
  }
  const flags=new Set(actions.map(a=>a.type));
  // Candy followed by Ecstasy and at least 400E trained in the same 15-minute window.
  for(const ec of actions.filter(a=>a.type==='ecstasy')){
    const candy=actions.some(a=>a.type==='candy'&&a.time<=ec.time&&ec.time-a.time<=900);
    const trained=events.reduce((n,e)=>n+(e.time>=ec.time&&e.time-ec.time<=900?e.energy||0:0),0);
    if(candy&&trained>=400)flags.add('jump');
  }
  if(exchanges.some(x=>x.time>=start))flags.add('museum');
  if(exchanges.some(x=>x.time>=start&&x.collection==='flowers'))flags.add('flowerExchange');
  const names=new Map([['racing','race'],['hunting','hunt'],['xanax','xanax'],['take xanax','xanax'],
    ['ecstasy','ecstasy'],['take ecstasy','ecstasy'],['morning candy jump','jump'],['candy jump','jump'],
    ['museum exchange','museum'],['exchange flower sets','flowerExchange']]);
  if(actions.some(a=>a.type==='xanax'&&a.time>=start+10*3600&&a.time<start+16*3600))
    flags.add('night');
  names.set('prepare the overnight xanax stack','night');
  const matches=name=>flags.has(names.get(name.trim().toLowerCase()));
  return {
    done: tasks.filter(t=>matched.has(t)||matches(t)),matches,exchanges,
    note:(incomplete?'Partial logs. At least ':'')+total+'E trained today.'+
      (museumUnknown?' Unrecognized Museum entries skipped.':'')
  };
}

function applyActivity(s,date,result){
 const current=s.days[date]??={mode:'Training',tasks:[...s.templates.Training],done:[]};
 const found=result.done.filter(t=>current.tasks.includes(t)&&!current.unchecked?.includes(t));
 current.done=[...new Set([...current.done,...found])];
 const reminders=s.reminders??[{id:'race',name:'Racing',where:'daily'},{id:'hunt',name:'Hunting',where:'south-africa'}];
 const confirmed=reminders.filter(r=>result.matches(r.name)&&!current.skippedReminders?.includes(r.id)&&
   (r.where==='daily'||r.where==='south-africa'&&r.name.toLowerCase()==='hunting'||r.where==='torn'&&r.name.toLowerCase()==='racing'));
 current.checkedReminders=[...new Set([...(current.checkedReminders||[]),...confirmed.map(r=>r.id)])];
 const w=weekKey(new Date(date+'T00:00:00Z'));
 const keys=new Set(['flowers',...Object.keys(s.trackers||{}),...result.exchanges.map(x=>x.collection||'flowers')]);
 for(const id of keys){
 const target=id==='flowers'?s:tracker(s,id),anchor=target.exchangeAnchor;
 const base=anchor?.week===w?anchor:{after:0,total:0};
 const prior=target.museumLog?.week===w?target.museumLog.events:[];
 const events=new Map(prior.map(x=>[x.id,x]));
 for(const x of result.exchanges)if((x.collection||'flowers')===id)events.set(x.id,x);
 target.museumLog={week:w,at:Date.now(),events:[...events.values()]};
 const observed=target.museumLog.events.reduce((n,x)=>n+(x.time>base.after?x.count:0),base.total);
 target.weeks[w]=Math.max(target.weeks[w]||0,observed);
 }
 const matched=[...new Set([...found,...confirmed.map(r=>r.name)])];
 const note=[result.note,matched.length?'Matched '+matched.join(', ')+'.':'',result.exchanges.length?result.exchanges.length+' Museum events verified.':''].filter(Boolean).join(' ');
 current.activityNote=note;
 return {matched,note};
}

// Personal cash movements from supported Torn log types. Store the log ID
// and derived transaction only; never persist the raw payload.
const cashBuyIds=new Set([1112,1225,4200,4201]);
const cashSellIds=new Set([1113,1226,4210,4211]);
const cashLogIds=new Set([...cashBuyIds,...cashSellIds,5010,5011,6811,6795]);
function cashInt(value){
 if(typeof value==='string'&&/^\d+$/.test(value))value=Number(value);
 return Number.isSafeInteger(value)&&value>0?value:0;
}
function cashCandidate(type){
 return cashLogIds.has(type?.id)||/^hunt(?:ing)?\b/i.test(type?.title||'');
}
function purchaseCategory(id,items){
 const item=items.get(id);
 const kind=String(item?.type||'').toLowerCase().replace(/[^a-z]/g,'');
 const name=String(item?.name||'').toLowerCase();
 if([385,282,276,277,267,271,272,264,263,617,260].includes(id)||kind==='flower'||kind==='flowers')return 'Flower purchases';
 if(name==='xanax'||id===206)return 'Xanax';
 if(name==='ecstasy'||id===197)return 'Ecstasy';
 if(kind==='candy')return 'Candy';
 if(kind==='energydrink'||kind==='energydrinks')return 'Energy cans';
 return 'Other expenses';
}
function cashEntry(row,items=new Map()){
 const id=row?.details?.id,d=row?.data,title=row?.details?.title||'';
 if(!row?.id||!Number.isSafeInteger(row.timestamp)||row.timestamp<0||row.timestamp>8640000000000||!d||d.success===false||d.success===0||
   /\b(?:fail\w*|cancel\w*|refund\w*|listing added)\b/i.test(title))return null;
 let type='',amount=0;
 const total=()=>cashInt(d.cost_total)||cashInt(d.total_cost);
 if(id===5011||id===5010){
  const qty=cashInt(d.quantity),unit=cashInt(d.cost_each);
  amount=total()||cashInt(qty*unit);
  if(!qty)return null;
  type=id===5011?'Point sales':'Point purchases';
 }else if(cashBuyIds.has(id)){
  amount=total();
  const ids=Array.isArray(d.items)?d.items.map(x=>cashInt(x?.id??x?.item??x)):
    [cashInt(d.item??d.item_id)];
  const groups=new Set(ids.map(n=>purchaseCategory(n,items)));
  type=groups.size===1?[...groups][0]:'Other expenses';
 }else if(cashSellIds.has(id)){
  // The current item-market sale total is already net of market fees.
  type='Item sales';amount=total()||([4210,4211].includes(id)?cashInt(d.total_value):0);
 }else if(id===6811){
  type='Faction payday';amount=cashInt(d.money_given);
 }else if(id===6795){
  type='Faction credits';amount=cashInt(d.balance_change);
 }else if(activityType(row)==='hunt'){
  type='Hunting income';amount=cashInt(d.money_gained??d.income);
 }
 if(!type||!amount)return null;
 return {logId:String(row.id),date:new Date(row.timestamp*1000).toISOString().slice(0,10),type,amount};
}
let cashItemCache=null;
async function syncCash(token,day){
 const get=makeLogRequest(token);
 const from=Date.parse(weekKey(new Date(day+'T00:00:00Z'))+'T00:00:00Z')/1000;
 const end=Math.floor(Date.now()/1000);
 const {logtypes}=await get('torn/logtypes');
 if(!Array.isArray(logtypes))throw new Error('Missing log catalog.');
 const ids=[...new Set(logtypes.filter(x=>Number.isSafeInteger(x?.id)&&cashCandidate(x)).map(x=>x.id))];
 if(!ids.length)return {entries:[],note:'No supported cash log types available.'};
 const rows=[],seen=new Set();
 let cursor='',partial=false;
 for(let page=0;page<5;page++){
  const data=await get('user/log?log='+ids.join(',')+'&limit=100&from='+from+
    (cursor?'&nanostamp='+encodeURIComponent(cursor):'&to='+end));
  const list=data.log??data.logs;
  if(!Array.isArray(list))throw new Error('Incomplete cash log response.');
  for(const row of list){
   if(!row?.id||!Number.isSafeInteger(row.timestamp)||!row.details?.id)throw new Error('Incomplete cash log entry.');
   if(seen.has(String(row.id))||row.timestamp<from||row.timestamp>end)continue;
   seen.add(String(row.id));rows.push(row);
  }
  const next=data._metadata?.nanostamp;
  if(!list.length||(!data._metadata?.links?.prev&&list.length<100))break;
  if(!next||next===cursor||page===4){partial=true;break}
  cursor=next;
 }
 let items=new Map(),categoryWarning=false;
 if(rows.some(r=>cashBuyIds.has(r.details.id))){
  if(cashItemCache?.day===day)items=cashItemCache.items;
  else try{
   const data=await get('torn/items');
   if(!Array.isArray(data.items))throw new Error('Item catalog unavailable.');
   items=new Map(data.items.filter(x=>Number.isSafeInteger(x?.id)).map(x=>[x.id,{name:x.name,type:x.type}]));
   cashItemCache={day,items};
  }catch(err){
   if(err.invalidKey||err.limit)throw err;
   categoryWarning=true;
  }
 }
 const entries=rows.map(r=>cashEntry(r,items)).filter(Boolean);
 const missing=rows.filter(r=>cashLogIds.has(r.details.id)&&!cashEntry(r,items)).length;
 return {entries,note:[partial?'Partial cash logs.':'Cash logs checked.',missing?missing+' unsupported amounts skipped.':'',categoryWarning?'Some purchases are uncategorized.':''].filter(Boolean).join(' ')};
}
const cashFamily=type=>type==='Flower point sales'?'Point sales':type==='War pay'?'Faction payday':type;
function applyCash(s,day,result){
 const ledger=s.ledger??=[],pending=s.cashReview??=[],ignored=new Set(s.cashIgnored||[]);
 const seen=new Set([...ledger,...pending].map(x=>x.logId).filter(Boolean));
 let added=0,linked=0,review=0;
 for(const entry of result.entries){
  if(seen.has(entry.logId)||ignored.has(entry.logId))continue;
  seen.add(entry.logId);
  const same=ledger.filter(x=>!x.logId&&x.date===entry.date&&cashFamily(x.type)===cashFamily(entry.type));
  const exact=same.find(x=>x.amount===entry.amount);
  if(exact){exact.logId=entry.logId;linked++}
  else if(same.length){pending.push(entry);review++}
  else{ledger.push(entry);added++}
 }
 s.cashStatus={day,at:Date.now(),note:[result.note,added+' added',linked+' matched manual',review+' to review'].join(' · ')};
 return s.cashStatus.note;
}

async function fetchStats(token) {
  token = String(token || '').trim();
  if (!/^[a-z0-9]{16}$/i.test(token)) throw new Error('Enter a 16-character Torn API key.');
  const response = await new Promise((resolve, reject) => {
    const fail = () => reject(new Error('Could not reach Torn. Check your connection and userscript permissions.'));
    try {
      GM_xmlhttpRequest({
        method: 'GET', url: 'https://api.torn.com/v2/user/battlestats?comment=TornCompass',
        headers: {Authorization: 'ApiKey ' + token, Accept: 'application/json'},
        anonymous: true, redirect: 'error', timeout: 15000,
        onload: resolve, onerror: fail, ontimeout: fail, onabort: fail
      });
    } catch { fail(); }
  });
  if (response.status !== 200) throw new Error('Battle stats unavailable. Check your key or try later.');
  let body;
  try { body = JSON.parse(response.responseText); } catch { throw new Error('Invalid response from Torn.'); }
  if ([1,2,10,13,18].includes(body?.error?.code)) throw Object.assign(new Error('Invalid or disabled key.'),{invalidKey:true});
  if (body?.error?.code===5) throw Object.assign(new Error('Torn API rate limit reached.'),{limit:true});
  if (body?.error?.code === 5) throw new Error('Torn API rate limit reached. Wait a minute and retry.');
  if (body?.error) throw new Error('Check your Torn key and its battle stats permission.');
  const values = ['strength','defense','speed','dexterity'].map(k => body?.battlestats?.[k]?.value);
  if (values.some(n => !Number.isSafeInteger(n) || n < 0)) throw new Error('Incomplete battle stats from Torn.');
  return values;
}

// Parse exact whole-stat milestones without floating-point rounding.
function parseMilestone(input, min=1, max=Number.MAX_SAFE_INTEGER) {
  const text = String(input ?? '').trim();
  if (text.length > 40) return null;
  const match = /^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d+))?\s*([kmbt])?$/i.exec(text);
  if (!match) return null;
  const fraction = match[2] || '';
  const suffix = match[3]?.toLowerCase() || '';
  const zeros = {'':0,k:3,m:6,b:9,t:12}[suffix];
  const divisor = 10n ** BigInt(fraction.length);
  const scaled = BigInt(match[1].replaceAll(',','') + fraction) * 10n ** BigInt(zeros);
  if (scaled % divisor !== 0n) return null;
  const result = scaled / divisor;
  return result >= BigInt(min) && result <= BigInt(Math.min(max,Number.MAX_SAFE_INTEGER)) ? Number(result) : null;
}

function milestoneLabel(n) {
  for (const [unit,suffix] of [[1e12,'t'],[1e9,'b'],[1e6,'m'],[1e3,'k']]) {
    if (n >= unit) {
      const short = (n/unit).toFixed(3).replace(/\.?0+$/,'') + suffix;
      if (parseMilestone(short) === n) return short;
    }
  }
  return n.toLocaleString('en-US');
}

function statsView(state, day, preview = null) {
  const names = ['Strength','Defense','Speed','Dexterity'], split = state.split || [29,37,27,7];
  const fmt = n => n.toLocaleString('en-US',{maximumFractionDigits:1});
  const sum = a => a.reduce((t,n) => t+n,0);
  const target = state.target || 10000000;
  const saved = state.stats || {};
  const dates = Object.keys(saved).filter(d => d <= day).sort().reverse();
  const latest = preview ? day : dates[0];
  const values = preview || saved[latest], total = values ? sum(values) : 0;
  const age = d => (Date.parse(latest) - Date.parse(d))/86400000;
  const prior = dates.filter(d => age(d)>0 && age(d)<=30).pop();
  let pace = 'Save snapshots on two different days within 30 days for a forecast.';
  if (prior) {
    const days = age(prior), gain = total - sum(saved[prior]), rate = gain / days;
    pace = `${gain >= 0 ? '+' : ''}${fmt(gain)} over ${days}d (${fmt(rate)}/day).`;
    if (total < target && rate > 0) {
      const arrival = Date.parse(latest) + Math.ceil((target-total)/rate)*86400000;
      if (arrival <= 8640000000000000) pace += ` At this pace, estimated goal date ${new Date(arrival).toISOString().split('T')[0]}.`;
    }
  }
  return `<h3>Battle stats</h3>
    <div class="line"><strong>${values ? fmt(total) : 'No data'}</strong><small>${preview ? 'UNSAVED PREVIEW' : esc(latest || '')}</small></div>
    ${meter(total,target)}
    <div class="line"><span>Goal ${fmt(target)}</span><b>${total >= target ? 'Goal reached' : fmt(total/target*100)+'%'}</b></div>
    <form id="milestone">
      <div class="line"><label for="milestoneInput">Total goal</label><input type="text" id="milestoneInput" name="target" list="milestones" required maxlength="40" style="width:130px" value="${esc(milestoneLabel(target))}" placeholder="10m"><button>Save goal</button></div>
      <datalist id="milestones">${['1m','5m','10m','20m','50m','100m','250m','500m','1b','10b'].map(v=>`<option value="${v}"></option>`).join('')}</datalist>
      <small>Use k, m, b or t. E.g. 10m, 20m, 100m.</small>
      <p id="milestoneNote" role="status"></p>
    </form>
    <p>${pace}</p>
    ${values ? '<small>CURRENT SHARE / TARGET SHARE</small>' + names.map((name,i) =>
      `<div class="line"><span>${name} &middot; ${fmt(values[i])}</span><b>${total ? (values[i]/total*100).toFixed(1)+'%' : '-'} / ${split[i]}%</b></div>`).join('') : ''}
    <details><summary>Edit target shares</summary>
      <form id="split"><p>Choose your build. Percentages must total 100%. This changes only Compass.</p>
      ${names.map((name,i)=>`<label class="line">${name} (%) <input type="number" required min="0" max="100" step="0.01" name="share${i}" value="${split[i]}"></label>`).join('')}
      <p role="status" id="splitNote"></p><button class="primary">Save target shares</button></form>
    </details>
    <details ${!values || preview ? 'open' : ''}><summary>${preview ? 'Review stats' : 'Enter stats'}</summary>
      <form id="stats"><small>Use k, m, b or t. E.g. 850k, 10m, 1.5b.</small>
      ${names.map((name,i) => `<label class="line">${name} ${num('s'+i,preview?.[i] ?? saved[day]?.[i] ?? '')}</label>`).join('')}
      <p>Use base stats before modifiers. Saving replaces any snapshot for ${esc(day)} TCT.</p>
      <button class="primary">Save snapshot</button></form>
    </details>
    ${dates.length ? '<details><summary>Recent totals</summary>'+dates.slice(0,14).map(d =>
      `<div class="line"><span>${esc(d)}</span><b>${fmt(sum(saved[d]))}</b></div>`).join('')+'</details>' : ''}`;
}


function linksView() {
 const gym = document.querySelector?.('#statsContainer.torn-stats-container');
 const vault = document.querySelector?.('#smart-stocks-root');
 return `<div class="call" aria-label="Companion tools">
 <small>COMPANION TOOLS</small>
 <div class="line"><a href="https://www.torn.com/gym.php">Torn Gym</a><span>${gym?'Tracker loaded':'Plan training'}</span></div>
 <div class="line"><a href="https://www.torn.com/page.php?sid=stocks">VaultPilot</a><span>${vault?'Vault loaded':'Review stocks'}</span></div>
 </div>`;
}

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

// Local scenarios only. Keep estimates separate from ledger and inventory.
const scenarios={
 budget:[
  ['pay','Daily salary',0],['extra','Other weekly income',0],['bills','Weekly costs before cans',0],
  ['reserve','Weekly savings target',0],['price','Price per can',0],['energy','Effective E per can',30,1,1000],
  ['slots','Available can uses per week',0,0,500]
 ],
 travel:[
  ['capacity','Carry capacity',28,1,1000],['airstrip','Private airstrip (1 yes, 0 no)',1,0,1],
  ['donator','Donator (1 yes, 0 no)',1,0,1],['startE','Departure E',0,0,1000],
  ['delay','Extra minutes per round trip',0,0,1440],['fare','Cost per round trip',0],
  ['can','Replacement can price',0],['yieldE','Effective E per can',8,1,1000]
 ],
 halloween:[
  ['pool','Available event E',0,0,10000000],['attack','E per attack',25,1,1000],
  ['success','Win rate %',100,0,100],['chance','Treat chance per win %',35,0,100],
  ['avg','Average treats per drop × 100',100,100,10000],['held','Treats on hand',0,0,10000000],
  ['spent','Treats reserved for upgrades',0,0,10000000],['dark','Dark Power (1 yes, 0 no)',0,0,1]
 ]
};
function scenarioFields(kind,id){
 const fields=scenarios[kind];
 if(kind!=='travel')return fields;
 return [...fields,...collections[id].items.filter(([, ,place])=>Object.hasOwn(flights,place))
  .map(([key,name])=>['margin'+key,name+' margin',0])];
}
const dollars=value=>(value<0?'-':'')+'$'+Math.round(Math.abs(value)).toLocaleString('en-US');
function scenarioForm(kind,title,id,info,result){
 const data=state.scenarios?.[kind]||{};
 return '<details '+(openedPlan===kind?'open':'')+'><summary>'+title+'</summary><p>'+info+'</p>'+
  (state.scenarios?.[kind]?result(data):'')+
  '<form id="'+kind+'">'+scenarioFields(kind,id).map(([key,label,initial])=>
  '<label class="line">'+esc(label)+num(key,esc(data[key]??initial))+'</label>').join('')+
  '<button>Save and calculate</button></form></details>';
}
function budgetPlan(){
 const start=dayKey(new Date(Date.parse(day+'T00:00:00Z')-6*86400000));
 const entries=(state.ledger||[]).filter(x=>x.date>=start&&x.date<=day);
 const observed=totals(entries).net;
 const history=entries.length?'<p>Recorded net, last 7 TCT days including today: '+dollars(observed)+
  ' · '+new Set(entries.map(x=>x.date)).size+'/7 days with entries. Missing transactions affect this total.</p>':'';
 return history+scenarioForm('budget','Income forecast &amp; can budget',null,
  'Independent weekly plan. Include all expected costs except cans. Enter usable can slots after other boosters, and E after bonuses. Use k, m, b or t for cash.',
  ({pay,extra,bills,reserve,price,energy,slots})=>{
   const net=7*pay+extra-bills;
   const count=price?Math.min(slots,Math.floor(Math.max(0,net-reserve)/price)):0;
   const after=net-price*count;
   return '<p>Before cans: '+dollars(net)+'/week. '+(price?
    count+' cans · '+(count*energy)+'E for '+dollars(price*count)+' ('+dollars(price/energy)+'/E).':
    'Enter a can price to calculate affordability.')+'</p>'+
    (after<reserve?'<p>Savings shortfall: '+dollars(reserve-after)+'/week.</p>':'')+
    [['Daily',1],['Weekly',7],['Monthly average',365/12],['Annual',365]].map(([period,days])=>
    '<div class="line">'+period+' net <b>'+dollars(after*days/7)+'</b></div>').join('');
  });
}
// https://wiki.torn.com/wiki/Energy — assume each departure just follows a tick.
function rankTrips(routes,items,q){
 return routes.map(({place,times,items:needed})=>{
  const units=needed.reduce((sum,x)=>sum+x.count,0),trips=Math.ceil(units/q.capacity);
  const minutes=(times[q.airstrip]*2+q.delay)*trips;
  const cap=q.donator?150:100,tick=q.donator?10:15;
  const lost=Math.max(0,Math.floor((times[q.airstrip]*2+q.delay)/tick)*5-Math.max(0,cap-q.startE))*trips;
  let margin=0,known=true;
  for(const x of needed){
   const perUnit=q['margin'+items[x.index][0]];
   if(!perUnit)known=false;
   else margin+=perUnit*x.count;
  }
  const net=margin-trips*q.fare-lost*q.can/q.yieldE;
  const valid=known&&Number.isSafeInteger(margin)&&Number.isSafeInteger(minutes)&&Number.isSafeInteger(lost)&&Number.isSafeInteger(Math.round(net));
  return {place,trips,minutes,lost,rate:valid?net/minutes:null,net};
 }).sort((a,b)=>(b.rate??-Infinity)-(a.rate??-Infinity));
}
function travelPlan(id,p){
 if(preview||!tracker(state).updated)return '';
 const routes=shoppingList(id,p);
 if(!routes.length)return '';
 return scenarioForm('travel','Compare trips for missing items',id,
  'Uses only needed units, sharing capacity at each destination. Enter net resale value less purchase price per item (0 skips ranking). Each trip starts with the same E just after a tick. Lost E is valued proportionally. A zero can price ignores its cost. No live prices or stock.',
  q=>rankTrips(routes,collections[id].items,q).map(r=>'<p><b>'+esc(r.place)+'</b> · '+r.trips+' trips · '+r.minutes+
   ' min · '+r.lost+'E lost<br>'+(r.rate===null?'Check margins or amounts':dollars(r.net)+' adjusted · '+dollars(r.rate)+'/min')+'</p>').join(''));
}
// https://wiki.torn.com/wiki/Halloween — single pass, no recursive spending.
function halloweenPlan(){
 return scenarioForm('halloween','Halloween event planner',null,
  'Enter total attack energy and your basket odds. Use 100 for one treat per drop or 150 for an average of 1.5. Exchange estimate excludes repeat spending, bonus exchanges and energy caps.',
  ({pool,attack,success,chance,avg,held,spent,dark})=>{
   const attempts=Math.floor(pool/attack),expected=attempts*success*chance*avg/1000000;
   const available=Math.max(0,held+Math.floor(expected)-spent);
   return '<p>'+attempts+' attacks · '+expected.toFixed(1)+' expected new treats<br>'+available+
    ' estimated to exchange · '+(dark?5*available:0)+'E from Dark Power</p>';
  });
}

const flowers=collections.flowers.items.map(([id,name,place])=>[place,name]);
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
root.innerHTML=`<style>:host{all:initial;color-scheme:dark;font:14px/1.45 "Segoe UI",sans-serif;color:#eef4f6;--mint:#76e3bf;--line:#303c48}
*{box-sizing:border-box} [hidden]{display:none!important}
#launch,section{position:fixed;z-index:2147483646;bottom:68px;right:14px;background:#121a23;border:1px solid #40505e;box-shadow:0 8px 40px #0007;border-radius:16px}
#launch,header,.line,nav,.task{display:flex;align-items:center;gap:10px}
#launch{border-radius:30px;padding:8px 16px 8px 10px}
section{width:min(395px,96vw);max-height:90dvh;bottom:4dvh;right:min(14px,2vw);display:flex;flex-direction:column;overflow:hidden}
header{padding:12px 16px 6px}strong{font-size:18px;letter-spacing:-.4px}
#close{margin-left:auto;font-size:22px;padding:0 9px;background:none}
nav{gap:0;padding:0 12px;border-bottom:1px solid var(--line)}
nav button{flex:1;background:none;border-radius:0;color:#a6b5c2;padding:11px 0;border-bottom:2px solid transparent}
[aria-pressed=true]{border-color:var(--mint);color:var(--mint)}
main{padding:15px 18px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
footer,p,small{color:#adbecb;font-size:12px}footer{padding:10px;text-align:center;border-top:1px solid var(--line)}
button,select,input,textarea{border:1px solid var(--line);border-radius:8px;font:inherit;color:inherit;background:#0e141c;padding:7px 10px;min-width:0}
button,select,summary,.task{cursor:pointer}button{background:#25313e;font-weight:600;border:0}button:hover,summary:hover{color:var(--mint);background:#31414e}
input[type=number]{width:80px;padding:6px}input[type=password]{flex:1}textarea{width:100%;resize:vertical}
input[type=checkbox]{width:18px;height:18px;margin:0;flex:none;accent-color:var(--mint)}
.task{padding:11px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
:checked+span{color:#94a5b4;text-decoration:line-through}
.line{justify-content:space-between;margin:5px 0;flex-wrap:wrap}
b,summary{color:var(--mint)}summary{padding:10px 0}
progress{display:block;width:100%;height:6px;border:0;margin:10px 0 16px;accent-color:var(--mint)}
progress::-webkit-progress-bar{background:#30404b;border-radius:6px}progress::-webkit-progress-value{background:var(--mint);border-radius:6px}
.call{display:block;text-align:left;width:100%;background:#193532;padding:13px;border:1px solid #305849;border-radius:10px;margin:12px 0;font-weight:600}
.call small{display:block;color:var(--mint);letter-spacing:1.3px;font-size:10px;margin-bottom:5px}
.stats div{font-size:12px;color:#bdcbd5}.stats strong{display:block;color:white;font-size:22px}
.flower{display:grid;grid-template-columns:1fr 80px 50px;align-items:center;gap:6px;border-bottom:1px solid var(--line);padding:7px 0}
.flower small{display:block;font-size:11px}.flower>:last-child{text-align:right}
.primary{background:var(--mint);color:#10221d}#customize,#stock button{margin-top:12px}
@media(max-width:480px){#launch{font-size:0;gap:0;padding:7px}main{padding:10px}}

a{color:var(--mint);text-decoration:underline}nav button{font-size:13px}footer{overflow-wrap:anywhere}#cash button{margin-top:12px}

#launch,header{cursor:grab;touch-action:none;user-select:none}
header:active,#launch:active{cursor:grabbing}
#launch,section{right:auto;bottom:auto;left:12px;top:45vh}
section{top:54px;max-height:92dvh}
nav{padding:0 6px}nav button{font-size:12px}
footer{max-height:5.5em;overflow:auto}
@media(max-width:360px){nav button{font-size:11px}}

</style>
<button id="launch" title="Drag to move" aria-label="Open Torn Compass">${mark} Compass</button>
<section hidden aria-label="Torn Compass">
<header title="Drag to move">${mark}<strong>Torn Compass</strong><small>v0.9.0</small><button id="close" aria-label="Close">×</button></header>
<nav>${['Today','Museum','Progress','Cash','Settings'].map(t=>`<button data-tab="${t}">${t}</button>`).join('')}</nav>
<main></main><footer></footer></section>`;
let openedPlan='';
let tab='Today',state,day,week,record,editing=false,preview=null,busy=false,message='';
const load=()=>GM_getValue(key,{goal:21,counts:Array(11).fill(0),days:{},weeks:{},templates:routines});
function read(){
 state=load();
 const now=new Date();
 day=dayKey(now); week=weekKey(now);
 record=state.days[day]??={mode:'Training',done:[],tasks:[...state.templates.Training]};
 state.weeks[week]??=0;
 tracker(state).weeks[week]??=0;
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
const num=(name,value)=>`<input type="text" autocomplete="off" spellcheck="false" maxlength="40" aria-label="${name}" name="${name}" required value="${value}" style="width:${name==='amount'?155:name.startsWith('s')&&name!=='sets'?145:80}px;padding:6px" title="Use k, m, b or t for whole amounts">`;
// torn-knowledge/data/travel.json · https://wiki.torn.com/wiki/Travel · 2026-12-16
const flights = {"Mexico":[24,17],"Cayman Islands":[33,23],"Canada":[39,27],"Hawaii":[127,89],"UK":[151,106],"Argentina":[158,111],"Switzerland":[166,116],"Japan":[213,149],"China":[229,160],"UAE":[257,180],"South Africa":[282,197]};
function shoppingList(id,p){
 const grouped = new Map();
 collections[id].items.forEach(([,name,place],i)=>{
  if(!p.needed[i]||!Object.hasOwn(flights,place))return;
  if(!grouped.has(place))grouped.set(place,{place,times:flights[place],items:[]});
  grouped.get(place).items.push({name,count:p.needed[i],index:i});
 });
 return [...grouped.values()].sort((a,b)=>b.times[0]-a.times[0]);
}
function tripPlan(id,p,points){
 if(!tracker(state).updated&&!preview)return '';
 const ready=BigInt(Math.min(p.remaining,p.ready))*BigInt(points);
 const routes=shoppingList(id,p);
 return `<p>${preview?'Preview · ':''}${ready.toLocaleString('en-US')} base points ready toward this week’s remaining goal.</p>
 ${routes.length?`<details><summary>Shopping list · ${routes.length} destinations, farthest first</summary>
 <small>Standard / airstrip round trip, one visit each. Check stock and carrying capacity before flying.</small>
 ${routes.map(({place,times,items})=>`<p><strong>${esc(place)}</strong> · ${times.map(n=>Math.floor(2*n/60)+'h '+2*n%60+'m').join(' / ')}<br>${items.map(x=>x.count+' × '+esc(x.name)).join('<br>')}</p>`).join('')}
 </details>`:''}`;
}
function route(p){
 const id=selectedSet(state),t=tracker(state),items=collections[id].items;
 if(!t.updated&&!(tab==='Museum'&&preview))return 'Refresh inventory or enter counts to plan your collection.';
 const i=shoppingList(id,p)[0]?.items[0].index??p.next;
 if(i>=0){
  const [,name,place]=items[i];
  return (place&&place!=='Torn City'?'Fly to '+place+' · ':'')+p.needed[i]+' more '+name+' needed';
 }
 return p.remaining?'Ready to exchange '+p.remaining+' this week':'Weekly goal met';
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
 <button class="call" data-tab="Museum"><small>${esc(collections[selectedSet(state)].label)}　↗</small>${route(p)}</button>
 ${editing?`<form id="edit"><p>One task per line. Saves this routine for today and future use.</p><textarea required maxlength="2000" rows="9">${esc(tasks.join('\n'))}</textarea><div class="line"><button class="primary">Save routine</button><button type="button" id="cancel">Cancel</button></div></form>`:
 tasks.map((t,i)=>`<label class="task"><input type="checkbox" data-i="${i}" ${done.includes(t)?'checked':''}><span>${esc(t)}</span></label>`).join('')+
 '<button id="customize">Edit routine</button>'}
 ${editing?'':remindersView()}
 <p>Resets at 00:00 TCT. Enable Activity logs in Settings to check supported tasks. Manual corrections last until reset.</p>
 ${record.activityNote?'<p>'+esc(record.activityNote)+'</p>':''}<p> Each new day starts with Training.</p>`;
}
function museum(p){
 const id=selectedSet(state),t=tracker(state),{label,items,points}=collections[id],n=t.weeks[week];
 const keyField=savedToken()?'':'<input required type="password" autocomplete="off" placeholder="Torn API key" aria-label="Torn API key" style="width:100%">';

 return `<form id="refresh">
 <label class="line">Collection <select id="collection" aria-label="Museum collection" style="max-width:70%" ${busy?'disabled':''}>${Object.entries(collections).map(([k,c])=>`<option value="${k}" ${k===id?'selected':''}>${esc(c.label)}</option>`).join('')}</select></label>
 ${keyField}<div class="line"><button class="primary" ${busy?'disabled':''}>${busy?'Checking…':'Refresh inventory'}</button><small>${t.updated?'Updated '+new Date(t.updated).toLocaleString():'No counts saved'}</small></div></form>
 <p role="status">${esc(message||'Torn may cache inventory after a purchase or exchange.')}</p>
 <div class="line"><strong>${n} / ${t.goal} ${items.length===1?'items':'sets'}</strong><small>WEEK OF ${week}</small></div>${meter(n,t.goal)}
 <div class="line stats">${[['Ready',p.ready],['Still to collect',p.missing],['Surplus',p.surplus]].map(([label,v])=>`<div><strong>${t.updated||preview?v:'—'}</strong>${label}</div>`).join('')}</div>
 <div class="call"><small>${points} BASE POINTS PER EXCHANGE</small>${route(p)}</div>
 ${tripPlan(id,p,points)}
 ${travelPlan(id,p)}
 <p>${prefs().auto&&prefs().training&&savedToken()?'Recognized exchanges sync automatically every 15 minutes while Torn is visible.':'Enable auto-sync and Activity logs in Settings for automatic exchanges.'} No manual log needed for recognized exchanges.</p>
 ${t.museumLog?.week===week?`<p>Last exchange check: ${esc(new Date(t.museumLog.at).toLocaleString())}<br>${t.museumLog.events.length} recognized ${id==='flowers'?'flower':esc(label)} exchange events this week.</p>`:''}
 <form id="pullTasks" class="line">${savedToken()?'<small>Using saved key</small>':'<input type="password" required autocomplete="off" placeholder="Torn API key" aria-label="Torn API key">'}<button ${busy?'disabled':''}>${busy?'Reading...':'Sync exchange logs'}</button></form>
 <details><summary>Weekly goal &amp; exchange total</summary>
 <form id="goal"><small>Use k, m, b or t. E.g. 1k, 2.5k.</small><label class="line">Weekly goal ${num('goal',t.goal)}</label><label class="line">Already exchanged ${num('total',n)}</label>
 <p>Correct the weekly total here. This leaves inventory unchanged.</p><button>Save totals</button></form></details>
 ${!preview&&t.updated&&p.ready?`<details><summary>Manually log a missing exchange</summary><form id="log"><small>Use k, m, b or t within available stock.</small><div class="line">${num('sets',Math.min(p.ready,p.remaining||1))}<button>Log exchange</button></div><p>Manual fallback only. Use once before syncing any unrecorded exchange. Subtracts the required items from saved counts.</p></form></details>`:''}
 <details ${preview?'open':''}><summary>Preview inventory before applying</summary>
 <p>Optional. Use a key with user inventory access. Uses the saved key if available. Cached counts may lag behind purchases or exchanges.</p>
 <form id="sync" class="line">${savedToken()?'<small>Using saved key</small>':'<input required type="password" autocomplete="off" placeholder="Torn API key" aria-label="Torn API key">'}<button ${busy?'disabled':''}>${busy?'Reading…':'Preview'}</button></form></details>
 <form id="stock"><small>Use k, m, b or t. E.g. 1k, 2.5k.</small><div class="flower"><small>ITEM</small><small>${preview?'API':'OWNED'}</small><small>NEED</small></div>
 ${items.map(([,f,place,qty=1],i)=>`<label class="flower"><span>${esc(f)}<small>${esc(place||'')}${qty>1?' × '+qty+' per set':''}</small></span>${num('f'+i,(preview||t.counts)[i])}<b>${p.needed[i]||'✓'}</b></label>`).join('')}
 <div class="line"><button class="primary">${preview?'Apply API counts':'Save counts'}</button>${preview?'<button type="button" id="cancel">Discard</button>':''}</div></form>`;
}
function history(){
 return '<h3>Daily checklists</h3>'+Object.entries(state.days).sort().reverse().slice(0,14).map(([d,r])=>`<div class="line"><span>${d} · ${r.mode}</span><b>${r.done.length} / ${r.tasks.length}</b></div>${meter(r.done.length,r.tasks.length)}`).join('')+
 '<h3>'+esc(collections[selectedSet(state)].label)+' · Weekly exchanges</h3>'+Object.entries(tracker(state).weeks).sort().reverse().slice(0,12).map(([w,v])=>`<div class="line"><span>${w}</span><b>${v} sets</b></div>`).join('')+'<p>Only recorded days and weeks appear. Data stays in this userscript on this browser.</p>';
}
function render(){
 dirty=false;
 read();
 root.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===tab));
 const t=tracker(state),p=setPlan(selectedSet(state),(tab==='Museum'&&preview)||t.counts,t.goal,t.weeks[week]);
 $('main').innerHTML=tab==='Settings'?settingsView():tab==='Today'?syncView(false)+today(p)+halloweenPlan()+linksView():tab==='Museum'?museum(p):tab==='Cash'?financeView(state,day,week):syncView(true)+statsView(state,day,preview)+history();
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
 if(x.id==='collection'){
  if(busy||!Object.hasOwn(collections,x.value))return render();
  state.collection=x.value;save();return;
 }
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
  fields.forEach((f,i)=>{
   const owned=parseMilestone(f.value,0),t=tracker(state);
   const need=(t.goal-t.weeks[week])*(collections[selectedSet(state)].items[i][3]||1);
   f.parentNode.querySelector('b').textContent=owned===null?'?':Math.max(0,need-owned)||'\u2713';
  });
 }
});
root.addEventListener('submit',async e=>{
 e.preventDefault();if(e.target.id!=='preferences'&&!alive())return;
 const f=e.target,parsed=new Map(),v=k=>parsed.get(k)??Number(f.elements.namedItem(k).value);
 const selection=selectedSet(state),t=tracker(state),items=collections[selection].items;
 // Validate every field before changing any saved data.
 const safe=Number.MAX_SAFE_INTEGER;
 const fields=Object.hasOwn(scenarios,f.id)?scenarioFields(f.id,selection):null;
 const limits={
  cash:[['amount',1,safe]],
  stats:[0,1,2,3].map(i=>['s'+i,0,safe]),
  goal:[['goal',1,Math.floor(safe/Math.max(...items.map(x=>x[3]||1)))],['total',0,safe]],
  log:[['sets',1,Math.min(safe-t.weeks[week],setPlan(selection,t.counts,t.goal,t.weeks[week]).ready)]],
  stock:items.map((_,i)=>['f'+i,0,safe])
 };
 for(const [name,min,max] of fields?.map(([key,,,min=0,max=1e12])=>[key,min,max])||limits[f.id]||[]){
  const input=f.elements.namedItem(name),value=parseMilestone(input.value,min,max);
  if(value===null){
   $('footer').textContent='Enter a whole amount from '+min+' to '+max.toLocaleString('en-US')+'. Try 1k or 1.5m within range.';
   input.focus?.();return;
  }
  parsed.set(name,value);
 }
 if(fields){
  const plans=state.scenarios??={};
  plans[f.id]={...plans[f.id],...Object.fromEntries(parsed)};
  openedPlan=f.id;
  save('Scenario saved. No transactions added.');return;
 }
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
  if(!Number.isSafeInteger(values.reduce((a,b)=>a+b,0))){$('footer').textContent='Combined stats exceed the supported total.';return}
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
  t.goal=v('goal');
  if(v('total')!==t.weeks[week]){
   t.weeks[week]=v('total');
   t.exchangeAnchor={week,after:Math.floor(Date.now()/1000),total:v('total')};
  }
  break;
 case 'log':(t.hold??={}).inventory=Date.now();t.weeks[week]+=v('sets');t.exchangeAnchor={week,after:Math.floor(Date.now()/1000),total:t.weeks[week]};t.counts=t.counts.map((n,i)=>n-v('sets')*(items[i][3]||1));t.updated=Date.now();break;
 case 'stock':(t.hold??={}).inventory=Date.now();t.counts=items.map((_,i)=>v('f'+i));t.updated=Date.now();break;
 case 'refresh':
 case 'sync':{
  if(busy)return;
  const token=f.querySelector('input')?.value.trim()||savedToken(),rev=state.rev,requestDay=day;
  busy=true;preview=null;message='';render();
  try{
   const values=await fetchInventory(token,selection);
   if(rev===load().rev&&selection===selectedSet(state)&&tab==='Museum'&&requestDay===dayKey()&&!dirty){
    if(f.id==='refresh'){
     const fresh=tracker(state,selection);fresh.counts=values;fresh.updated=Date.now();if(fresh.hold)delete fresh.hold.inventory;
     save(collections[selection].label+' refreshed. Torn may cache recent changes.');return;
    }
    preview=values;message='Preview only. Review all counts below before applying.'}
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


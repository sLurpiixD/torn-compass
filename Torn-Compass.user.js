// ==UserScript==
// @name         Torn Compass
// @namespace    sLurpiixD/TornCompass
// @version      0.2.0
// @downloadURL     https://raw.githubusercontent.com/sLurpiixD/torn-compass/main/Torn-Compass.user.js
// @updateURL       https://raw.githubusercontent.com/sLurpiixD/torn-compass/main/Torn-Compass.user.js
// @homepageURL     https://github.com/sLurpiixD/torn-compass
// @author       sLurpiixD
// @description  A daily checklist, weekly flower planner and progress history for Torn.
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

// Counts follow the Museum rows from UAE through Mexico.
async function fetchFlowers(key) {
  const ids = [385, 282, 276, 277, 267, 271, 272, 264, 263, 617, 260];
  const token = String(key || '').trim();
  if (!/^[A-Za-z0-9]{16}$/.test(token)) throw new Error('Enter a 16-character Torn API key.');
  const response = await new Promise((resolve, reject) => {
    const fail = () => reject(new Error('Could not reach Torn. Check your connection and userscript permissions.'));
    try {
      GM_xmlhttpRequest({
        method: 'GET',
        url: 'https://api.torn.com/v2/user/inventory?cat=Flower&limit=100&comment=TornCompass',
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

const incomeTypes=['Flower point sales','War pay','Other income'];
const costs=['Xanax','Candy','Ecstasy','Energy cans','Refills','Other training','Flower purchases','Other expenses'];
const categories=[...incomeTypes,...costs];
function totals(entries){
 const sum=types=>entries.reduce((n,x)=>n+(types.includes(x.type)?x.amount:0),0);
 const income=sum(incomeTypes), training=sum(costs.slice(0,6)), expenses=sum(costs);
 return {income,training,expenses,net:income-expenses};
}
function financeView(state,day,week){
 const entries=state.ledger||[];
 const list=entries.filter(x=>x.date>=week&&x.date<=day);
 const {income,training,expenses,net}=totals(list);
 const money=n=>(n<0?'−':'')+'$'+Math.abs(n).toLocaleString('en-US');
 return `<small>WEEK OF ${week} · TCT</small>
 <div class="call"><small>NET CASH FLOW</small><strong>${money(net)}</strong>
 <div class="line">Income <b>${money(income)}</b></div>
 <div class="line">Training costs <b>${money(training)}</b></div>
 <div class="line">Other costs <b>${money(expenses-training)}</b></div></div>
 <p>${!list.length?'Add transactions to see whether income covers training.':net>=0?'Recorded income covers all logged costs this week.':'Short by '+money(-net)+' across all recorded costs this week.'}</p>
 <form id="cash"><label class="line">Date <input type="date" required name="date" value="${day}" max="${day}" min="2004-01-01"></label>
 <label class="line">Category <select name="category">${categories.map((t,i)=>`<option value="${i}">${i<3?'+':'−'} ${t}</option>`).join('')}</select></label>
 <label class="line">Total in Torn dollars ${num('amount','',1,999999999999).replace('<input ','<input style="width:155px" ')}</label>
 <button class="primary">Record transaction</button></form>
 <p>Log actual cash paid or received. Free faction supplies cost nothing. Exchanging sets alone earns points, so record cash only after selling them.</p>
 <h3>Transactions</h3>
 ${entries.map((x,i)=>`<div class="line"><span><small>${esc(x.date)}</small><br>${esc(x.type)}</span><b>${money(incomeTypes.includes(x.type)?x.amount:-x.amount)}</b><button data-remove="${i}" aria-label="Remove transaction">×</button></div>`).reverse().join('')||'<p>No transactions yet.</p>'}`;
}
function syncView(stats){
 return `<details><summary>${stats?'Import battle stats':'Check gym logs'}</summary>
 <p>Optional. Requires ${stats?'user battlestats':'user log and torn logtypes'}. Keys go to api.torn.com only and are never saved. ${stats?'Review before saving.':'Matches the default 400E, refill and later training tasks. Review any checked boxes.'}</p>
 <form class="line" id="${stats?'pullStats':'pullTasks'}"><input type="password" autocomplete="off" required placeholder="Torn API key" aria-label="Torn API key"><button ${busy?'disabled':''}>${busy?'Reading…':stats?'Preview':'Check logs'}</button></form></details>`;
}

// Resolve event IDs from Torn instead of downloading unrelated personal logs.
async function syncTasks(token, day, tasks) {
  const labels = ['Train stacked energy · 400E', 'Refill and train · 150E', 'Train later · 100E'];
  if (!tasks.some(t => labels.includes(t))) return {done: [], note: 'This routine has no supported gym tasks.'};
  if (day !== new Date().toISOString().slice(0, 10)) throw new Error('Day changed. Refresh and retry.');
  const start = Date.parse(day + 'T00:00:00Z') / 1000;
  const end = Math.floor(Date.now() / 1000);
  token = String(token || '').trim();
  if (!/^[a-zA-Z0-9]{16}$/.test(token)) throw new Error('Enter a 16-character Torn API key.');
  const invalid = () => new Error('Incomplete Torn activity data. Check tasks manually.');
  async function get(path) {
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
    if (body?.error?.code === 5) throw new Error('API limit reached. Retry in a minute.');
    if (body?.error) throw new Error('Check your API key permissions for user log and torn logtypes.');
    if (!body) throw invalid();
    return body;
  }
  const gym = /^gym train\b/i;
  const refill = /^(?=.*\benergy\b)(?=.*\brefill\b)(?!.*\b(?:fail\w*|nerve|casino|token|coupon)\b)/i;
  const {logtypes} = await get('torn/logtypes');
  if (!Array.isArray(logtypes)) throw invalid();
  const ids = logtypes.filter(x => Number.isSafeInteger(x?.id) && (gym.test(x.title) || refill.test(x.title))).map(x => x.id);
  if (!ids.length) throw invalid();
  const seen = new Set(), events = [];
  let cursor = '', incomplete = false;
  for (let page = 0; page < 5; page++) {
    const data = await get('user/log?log=' + ids.join(',') + '&limit=100&from=' + start +
      (cursor ? '&nanostamp=' + encodeURIComponent(cursor) : '&to=' + end));
    const rows = data.log ?? data.logs;
    if (!Array.isArray(rows)) throw invalid();
    for (const row of rows) {
      if (!row?.id || !Number.isFinite(row.timestamp) || !row.details?.title) throw invalid();
      if (seen.has(row.id) || row.timestamp < start || row.timestamp > end || row.timestamp >= start + 86400) continue;
      seen.add(row.id);
      if (refill.test(row.details.title)) events.push({time: row.timestamp, refill: true});
      if (gym.test(row.details.title)) {
        const energy = row.data?.energy_used;
        if (Number.isSafeInteger(energy) && energy > 0) events.push({time: row.timestamp, energy});
        else incomplete = true;
      }
    }
    const next = data._metadata?.nanostamp;
    if (!rows.length || (!data._metadata?.links?.prev && rows.length < 100)) break;
    if (!next || next === cursor || page === 4) { incomplete = true; break; }
    cursor = next;
  }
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
  return {
    done: tasks.filter(t => matched.has(t)),
    note: (incomplete ? 'Partial logs. At least ' : '') + total + 'E trained today. Check other tasks manually.'
  };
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
  if (body?.error?.code === 5) throw new Error('Torn API rate limit reached. Wait a minute and retry.');
  if (body?.error) throw new Error('Check your Torn key and its battle stats permission.');
  const values = ['strength','defense','speed','dexterity'].map(k => body?.battlestats?.[k]?.value);
  if (values.some(n => !Number.isSafeInteger(n) || n < 0)) throw new Error('Incomplete battle stats from Torn.');
  return values;
}

function statsView(state, day, preview = null) {
  const names = ['Strength','Defense','Speed','Dexterity'], split = [29,37,27,7];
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
  const field = (id,v,min) => num(id,v,min,Number.MAX_SAFE_INTEGER).replace('<input ','<input style="width:145px" ');
  return `<h3>Battle stats</h3>
    <div class="line"><strong>${values ? fmt(total) : 'No data'}</strong><small>${preview ? 'UNSAVED PREVIEW' : esc(latest || '')}</small></div>
    ${meter(total,target)}
    <div class="line"><span>Goal ${fmt(target)}</span><b>${total >= target ? 'Goal reached' : fmt(total/target*100)+'%'}</b></div>
    <p>${pace}</p>
    ${values ? '<small>CURRENT SHARE / TARGET SHARE</small>' + names.map((name,i) =>
      `<div class="line"><span>${name} &middot; ${fmt(values[i])}</span><b>${total ? (values[i]/total*100).toFixed(1)+'%' : '-'} / ${split[i]}%</b></div>`).join('') : ''}
    <details ${!values || preview ? 'open' : ''}><summary>${preview ? 'Review stats' : 'Enter stats &amp; goal'}</summary>
      <form id="stats">
      ${names.map((name,i) => `<label class="line">${name} ${field('s'+i,preview?.[i] ?? saved[day]?.[i] ?? '',0)}</label>`).join('')}
      <label class="line">Total goal ${field('target',target,1)}</label>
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
</style>
<button id="launch" aria-label="Open Torn Compass">${mark} Compass</button>
<section hidden aria-label="Torn Compass">
<header>${mark}<strong>Torn Compass</strong><small>v0.2</small><button id="close" aria-label="Close">×</button></header>
<nav>${['Today','Museum','Progress','Cash'].map(t=>`<button data-tab="${t}">${t}</button>`).join('')}</nav>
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
function today(p){
 const {mode,tasks,done}=record;
 return `<div class="line"><select aria-label="Daily routine">${Object.keys(routines).map(m=>`<option ${m===mode?'selected':''}>${m}</option>`).join('')}</select>
 <b>${done.length} / ${tasks.length} tasks</b></div>${meter(done.length,tasks.length)}
 <button class="call" data-tab="Museum"><small>FLOWER RUN　↗</small>${route(p)}</button>
 ${editing?`<form id="edit"><p>One task per line. Saves this routine for today and future use.</p><textarea required maxlength="2000" rows="9">${esc(tasks.join('\n'))}</textarea><div class="line"><button class="primary">Save routine</button><button type="button" id="cancel">Cancel</button></div></form>`:
 tasks.map((t,i)=>`<label class="task"><input type="checkbox" data-i="${i}" ${done.includes(t)?'checked':''}><span>${esc(t)}</span></label>`).join('')+
 '<button id="customize">Edit routine</button>'}
 <p>Check off completed tasks manually. Each new day starts with Training.</p>`;
}
function museum(p){
 const n=state.weeks[week];
 return `<div class="line"><strong>${n} / ${state.goal} sets</strong><small>WEEK OF ${week}</small></div>${meter(n,state.goal)}
 <div class="line stats">${[['Ready',p.ready],['Still to collect',p.missing],['Surplus',p.surplus]].map(([label,v])=>`<div><strong>${state.updated?v:'—'}</strong>${label}</div>`).join('')}</div>
 <div class="call"><small>LONG TRIPS FIRST</small>${route(p)}</div>
 <details><summary>Weekly goal &amp; exchange total</summary>
 <form id="goal"><label class="line">Weekly goal ${num('goal',state.goal,1)}</label><label class="line">Already exchanged ${num('total',n)}</label>
 <p>Correct the weekly total here. This leaves inventory unchanged.</p><button>Save totals</button></form></details>
 ${!preview&&state.updated&&p.ready?`<form id="log"><div class="line">${num('sets',Math.min(p.ready,p.remaining||1),1,p.ready)}<button>Log exchange</button></div><p>After exchanging in Torn, log here before syncing. This subtracts one of each flower per set.</p></form>`:''}
 <details ${preview||busy||message?'open':''}><summary>Sync from Torn API</summary>
 <p>Optional. Use a key with user inventory access. Sent only to api.torn.com and never saved. Cached counts may lag behind purchases or exchanges.</p>
 <form id="sync" class="line"><input required type="password" autocomplete="off" placeholder="Torn API key" aria-label="Torn API key"><button ${busy?'disabled':''}>${busy?'Reading…':'Preview'}</button></form></details>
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
 read();
 root.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===tab));
 const p=plan((tab==='Museum'&&preview)||state.counts,state.goal,state.weeks[week]);
 $('main').innerHTML=tab==='Today'?syncView(false)+today(p)+linksView():tab==='Museum'?museum(p):tab==='Cash'?financeView(state,day,week):syncView(true)+statsView(state,day,preview)+history();
 $('footer').textContent=message&&tab!=='Museum'?message:day+' TCT · Resets 00:00 UTC · Week starts Monday';
}
function show(open){
 $('section').hidden=!open;$('#launch').hidden=open;
 if(open)render();
}
root.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.remove!==undefined && alive()){
  if(b.textContent!=='Remove?'){b.textContent='Remove?';return}
  state.ledger.splice(Number(b.dataset.remove),1);save();return;
 }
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
 if(x.matches('select[aria-label="Daily routine"]')){
  record.mode=x.value;record.tasks=[...state.templates[x.value]];
  record.done=record.done.filter(t=>record.tasks.includes(t));save();
 }else if(x.matches('[data-i]')){
  const t=record.tasks[Number(x.dataset.i)];
  record.done=x.checked?[...record.done,t]:record.done.filter(s=>s!==t);save();
 }else if(x.closest('#stock')){
  const fields=[...root.querySelectorAll('#stock input')];
  fields.forEach(f=>f.parentNode.querySelector('b').textContent=Math.max(0,state.goal-state.weeks[week]-Number(f.value))||'✓');
 }
});
root.addEventListener('submit',async e=>{
 e.preventDefault();if(!alive())return;
 const f=e.target,v=k=>Number(f.elements.namedItem(k).value);
 switch(f.id){
 case 'cash':{
  const date=f.elements.namedItem('date').value,type=categories[v('category')],amount=v('amount');
  if(!type||date>day||!Number.isSafeInteger(amount)||amount<1)return;
  (state.ledger??=[]).push({date,type,amount});break;
 }
 case 'stats':{
  const values=[0,1,2,3].map(i=>v('s'+i));
  if(!values.some(n=>n>0)){message='Enter at least one nonzero stat.';$('footer').textContent=message;return}
  (state.stats??={})[day]=values;state.target=v('target');break;
 }
 case 'pullStats':
 case 'pullTasks':{
  if(busy)return;
  const token=f.querySelector('input').value.trim(),before=state.rev,origin=tab,date=day,stats=f.id==='pullStats';
  busy=true;preview=null;message='';render();
  try{
   const result=stats?await fetchStats(token):await syncTasks(token,day,record.tasks);
   if(before!==load().rev||date!==dayKey(new Date())||origin!==tab){message='Data changed. Try again.';return}
   if(stats){preview=result;message='Review the preview and save your snapshot.'}
   else {record.done=[...new Set([...record.done,...result.done])];save(result.note)}
  }catch(err){message='Could not sync. Check your key, permissions and connection.'}
  finally{busy=false;render()}
  return;
 }
 case 'edit':{
  const tasks=[...new Set($('textarea').value.split('\n').map(t=>t.trim()).filter(Boolean))];
  if(!tasks.length)return;
  record.tasks=state.templates[record.mode]=tasks;record.done=record.done.filter(t=>tasks.includes(t));break;
 }
 case 'goal':state.goal=v('goal');state.weeks[week]=v('total');break;
 case 'log':state.weeks[week]+=v('sets');state.counts=state.counts.map(n=>n-v('sets'));state.updated=Date.now();break;
 case 'stock':state.counts=flowers.map((_,i)=>v('f'+i));state.updated=Date.now();break;
 case 'sync':{
  if(busy)return;
  const token=f.querySelector('input').value.trim(),rev=state.rev;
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
setInterval(()=>{if(!$('section').hidden&&day!==dayKey(new Date()))alive()},30000);
})();

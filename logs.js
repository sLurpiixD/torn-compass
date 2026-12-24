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

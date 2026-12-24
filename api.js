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


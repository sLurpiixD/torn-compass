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
function parseMilestone(input) {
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
  return result > 0n && result <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(result) : null;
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
  const field = (id,v,min) => num(id,v,min,Number.MAX_SAFE_INTEGER).replace('<input ','<input style="width:145px" ');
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
      <form id="stats">
      ${names.map((name,i) => `<label class="line">${name} ${field('s'+i,preview?.[i] ?? saved[day]?.[i] ?? '',0)}</label>`).join('')}
      <p>Use base stats before modifiers. Saving replaces any snapshot for ${esc(day)} TCT.</p>
      <button class="primary">Save snapshot</button></form>
    </details>
    ${dates.length ? '<details><summary>Recent totals</summary>'+dates.slice(0,14).map(d =>
      `<div class="line"><span>${esc(d)}</span><b>${fmt(sum(saved[d]))}</b></div>`).join('')+'</details>' : ''}`;
}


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
    if ([1,2,10,13,18].includes(body?.error?.code)) throw Object.assign(new Error('Invalid or disabled key.'),{invalidKey:true});
  if (body?.error?.code===5) throw Object.assign(new Error('Torn API rate limit reached.'),{limit:true});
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


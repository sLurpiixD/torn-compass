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

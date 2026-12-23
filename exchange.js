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

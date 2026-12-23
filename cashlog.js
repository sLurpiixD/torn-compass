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

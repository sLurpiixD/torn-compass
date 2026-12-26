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

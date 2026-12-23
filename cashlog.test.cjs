const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const source=['logic','activity','logs','cashlog','finance'].map(n=>fs.readFileSync(__dirname+'/'+n+'.js','utf8')).join('\n');
const key='abcdefgh12345678',day='2026-12-23',start=Date.parse(day+'T00:00:00Z')/1000;
class Clock extends Date {constructor(...args){super(...(args.length?args:[Clock.now()]))}static now(){return (start+36000)*1000}}
const create=gm=>Function('GM_xmlhttpRequest','Date',source+';return {cashEntry,applyCash,syncCash,totals}')(gm,Clock);
const row=(id,data,logId='a',timestamp=start+60,title='Test')=>({id:logId,timestamp,details:{id,title},data});
test('cash entries are actual amounts and market fee is not subtracted twice',()=>{
 const {cashEntry}=create();
 assert.deepEqual(cashEntry(row(5011,{quantity:210,cost_each:42000,cost_total:8820000})),{logId:'a',date:day,type:'Point sales',amount:8820000});
 assert.equal(cashEntry(row(5010,{quantity:25,cost_each:42000})).type,'Point purchases');
 assert.equal(cashEntry(row(1113,{cost_total:99000,fee:1000})).amount,99000);
 assert.equal(cashEntry(row(4201,{item:385,cost_total:60000})).type,'Flower purchases');
 assert.equal(cashEntry(row(1112,{item:206,cost_total:850000})).type,'Xanax');
 assert.equal(cashEntry(row(1112,{item:15,cost_total:72000}),new Map([[15,{type:'Candy'}]])).type,'Candy');
 assert.equal(cashEntry(row(1112,{item:16,cost_total:72000}),new Map([[16,{type:'Energy Drink'}]])).type,'Energy cans');
 assert.equal(cashEntry(row(6811,{money_given:10000000})).type,'Faction payday');
 assert.equal(cashEntry(row(6795,{balance_change:10000000})).type,'Faction credits');
 for(const x of [row(7000,{quantity:21,points_received:210}),row(6736,{money:10000000}),row(1112,{item:206,quantity:1}),row(6795,{balance_change:-100}),row(1113,{cost_total:1,success:false})])assert.equal(cashEntry(x),null);
});
test('deduplicate repeated and manual records, review uncertainty and keep credits out of net cash',()=>{
 const {cashEntry,applyCash,totals}=create();
 const entries=[cashEntry(row(5011,{quantity:10,cost_total:400000},'sale')),cashEntry(row(6811,{money_given:900},'pay')),cashEntry(row(1112,{item:206,cost_total:100},'buy')),cashEntry(row(6795,{balance_change:1000},'credit'))];
 const s={ledger:[{date:day,type:'Flower point sales',amount:400000},{date:day,type:'War pay',amount:1000}]};
 const result={entries,note:'Checked'};
 applyCash(s,day,result);applyCash(s,day,result);
 assert.equal(s.ledger.length,4);assert.equal(s.ledger[0].logId,'sale');assert.equal(s.cashReview.length,1);
 assert.deepEqual(totals(s.ledger),{income:401000,expenses:100,training:100,net:400900,credits:1000});
 s.cashIgnored=['pay'];s.cashReview=[];applyCash(s,day,result);assert.equal(s.cashReview.length,0);
});
test('filtered weekly logs, multiple pages, duplicate ids, item catalog and privacy',async()=>{
 const responses=[{logtypes:[{id:5011,title:'Points market sell'},{id:1112,title:'Item market buy'},{id:7000,title:'Museum exchange'}]},
  {log:[row(5011,{quantity:10,cost_total:400000},'sale'),row(1112,{item:15,cost_total:72000},'buy')],_metadata:{links:{prev:'https://untrusted.invalid'},nanostamp:'cursor'}},
  {log:[row(5011,{quantity:10,cost_total:400000},'sale'),row(1112,{item:15,cost_total:1},'old',start-7*86400)]},
  {items:[{id:15,type:'Candy',name:'Candy'}]}];
 const requests=[];
 const {syncCash}=create(o=>{requests.push(o.url);assert.equal(o.headers.Authorization,'ApiKey '+key);assert(!o.url.includes(key));assert(o.url.startsWith('https://api.torn.com/v2/'));o.onload({status:200,responseText:JSON.stringify(responses.shift())})});
 const result=await syncCash(key,day);
 assert.deepEqual(result.entries.map(e=>e.type),['Point sales','Candy']);
 assert(requests[1].includes('log=5011,1112&'));assert(requests[1].includes('from='+Date.parse('2026-12-21T00:00:00Z')/1000));assert(requests[2].includes('nanostamp=cursor'));
 assert.equal(responses.length,0);
});

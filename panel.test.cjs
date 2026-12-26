const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const events={},nodes={};
const storage=new Map(),timer=[],calls=[];
function fake(){return {style:{},offsetWidth:100,offsetHeight:40,addEventListener(t,h){this[t]=h},
 setPointerCapture(){},getBoundingClientRect(){return {left:parseInt(this.style.left),top:parseInt(this.style.top)}}}}
const dataset={country:'torn',abroad:'false'};
let offset=0;
class Clock extends Date {
 constructor(...args){super(...(args.length?args:[Date.now()+offset]))}
 static now(){return Date.now()+offset}
}
let inventoryFixture=null,invalid=false,cashFixture=false;
const root={querySelector:s=>nodes[s]??=fake(),querySelectorAll:()=>[],addEventListener:(e,h)=>events[e]=h};
let saved;
vm.runInNewContext(fs.readFileSync('Torn-Compass.user.js','utf8'),{
 Date:Clock,
 navigator:{},innerWidth:1200,innerHeight:900,window:{addEventListener(){}},ResizeObserver:class{observe(){}},document:{addEventListener(){},visibilityState:"visible",createElement:()=>({attachShadow:()=>root}),body:{dataset,append(){}}},crypto,setInterval(fn,n){if(n===60000)timer.push(fn)},
 GM_getValue:(k,d)=>structuredClone(storage.get(k)??d),GM_setValue:(k,d)=>{storage.set(k,structuredClone(d));if(k==="compass.v1")saved=structuredClone(d)},
 GM_xmlhttpRequest:o=>{calls.push(o.url);let data=invalid?{error:{code:2}}:o.url.includes('battlestats')?{battlestats:Object.fromEntries(['strength','defense','speed','dexterity'].map(k=>[k,{value:42}]))}:{inventory:{items:[{id:276,amount:23}]}};
 if(inventoryFixture&&o.url.includes('user/inventory'))data=inventoryFixture;
 if(cashFixture&&!invalid){
  const museum={id:7000,title:'Museum exchange'},sale={id:5011,title:'Points market sell'},time=Math.floor(Clock.now()/1000);
  if(o.url.includes('torn/logtypes'))data={logtypes:[museum,sale]};
  if(o.url.includes('log=7000&'))data={log:[{id:'plushie-event',timestamp:time,details:museum,data:{set:'Plushie Set',quantity:4,points_received:40}},{id:'museum-event',timestamp:time,details:museum,data:{set:'Flower Set',quantity:2,points_received:20}}]};
  if(o.url.includes('log=5011&'))data={log:[{id:'cash-event',timestamp:time,details:sale,data:{quantity:20,cost_total:800000}}]};
 }
 o.onload({status:200,responseText:JSON.stringify(data)})}
});
const click=(id,tab)=>events.click({target:{closest:()=>({id,dataset:{tab}})}}),html=()=>nodes.main.innerHTML;
const submit=(id,values={})=>events.submit({preventDefault(){},target:{id,elements:{namedItem:k=>({value:values[k],checked:!!values[k]})},querySelector:()=>({value:'0123456789abcdef'})}});
(async()=>{
 const version=fs.readFileSync('Torn-Compass.user.js','utf8').match(/@version +([0-9.]+)/)[1];
 assert(root.innerHTML.includes('<small>v'+version+'</small>'),'Panel and userscript versions must agree');
 click('launch');assert.match(html(),/400E/);
 events.change({target:{matches:x=>x==='[data-i]',dataset:{i:0},checked:true}});assert.match(html(),/1 \/ 8 tasks/);
 assert.match(html(),/data-reminder="race"/);assert.doesNotMatch(html(),/data-reminder="hunt"/);
 Object.assign(dataset,{country:'south-africa',abroad:'true',traveling:'true'});click('','Today');
 assert.doesNotMatch(html(),/data-reminder="hunt"/);
 dataset.traveling='false';click('','Today');assert.match(html(),/data-reminder="hunt"/);
 events.change({target:{matches:x=>x==='[data-reminder]',dataset:{reminder:'hunt'},checked:true}});
 await submit('reminder',{name:'Buy <flowers>',where:'south-africa'});
 assert.match(html(),/Buy &lt;flowers&gt;/);assert.match(html(),/data-reminder="hunt" checked/);
 dataset.country='japan';click('','Today');assert.doesNotMatch(html(),/data-reminder="hunt"/);
 click('customize');nodes.textarea={value:'A <img> task'};await submit('edit');assert.match(html(),/A &lt;img&gt; task/);
 click('', 'Museum');await submit('stock',Object.fromEntries(Array.from({length:11},(_,i)=>['f'+i,i===2?10:25])));
 assert.match(html(),/Fly to China/);
 assert.match(html(),/100 base points ready/);
 assert.match(html(),/7h 38m \/ 5h 20m/);
 assert.match(html(),/11 × Peony/);await submit('log',{sets:5});assert.equal(saved.counts[2],5);
 await submit('sync');assert.match(html(),/value="23"/);assert.equal(saved.counts[2],5);click('cancel');
 click('','Progress');assert.match(html(),/5 sets/);assert(!JSON.stringify(saved).includes('0123456789abcdef'));
 const date=new Date().toISOString().slice(0,10);
 await submit('milestone',{target:'100m'});
 assert.equal(saved.target,100000000);
 assert.equal(saved.stats,undefined);
 await submit('stats',{s0:29,s1:37,s2:27,s3:7});
 assert.deepEqual(saved.stats[date],[29,37,27,7]);
 assert.equal(saved.target,100000000);
 await submit('milestone',{target:'20m'});
 assert.equal(saved.target,20000000);
 assert.deepEqual(saved.stats[date],[29,37,27,7]);
 await submit('milestone',{target:'-1m'});
 assert.equal(saved.target,20000000);
 assert.match(nodes['#milestoneNote'].textContent,/positive whole-stat goal/);
 await submit('split',{share0:30,share1:38,share2:27,share3:6});
 assert.match(nodes['#splitNote'].textContent,/100%/);assert.equal(saved.split,undefined);
 await submit('split',{share0:30,share1:38,share2:27,share3:5});
 assert.deepEqual(saved.split,[30,38,27,5]);assert.match(html(),/29.0% \/ 30%/);
 assert.deepEqual(saved.stats[date],[29,37,27,7]);
 click('','Cash');
 events.change({target:{matches:x=>x==='select',closest:()=>null,value:'3'}});
 await submit('cash',{category:1,amount:10000000,date});
 await submit('cash',{category:3,amount:850000,date});
 assert.match(html(),/9,150,000/);assert.equal(saved.ledger.length,2);
 click('','Today');assert.match(html(),/VaultPilot/);assert.match(html(),/gym.php/);
 click('close');const launcher=nodes['#launch'];
 const pointer={isPrimary:true,button:0,target:{closest:()=>null},pointerId:4,clientX:10,clientY:20};
 launcher.pointerdown(pointer);launcher.pointermove({...pointer,clientX:3000,clientY:5000});launcher.pointerup(pointer);
 assert.deepEqual(storage.get('tc.position').launch,[1100,860]);
 click('launch');click('','Settings');click('resetPosition');click('close');assert.equal(launcher.style.left,'12px');click('launch');
 const token='0123456789abcdef';
 await submit('preferences',{token,auto:true,inventory:true,stats:true});
 await new Promise(setImmediate);
 assert.equal(saved.stats[date][0],29);assert.equal(saved.counts[2],5);
 assert.match(saved.syncLog[0].summary,/held/);
 saved.hold={};storage.set('compass.v1',saved);storage.set('tc.at',0);
 await timer[0]();assert.equal(saved.counts[2],23);assert.equal(saved.stats[date][0],42);
 const num=calls.length;await timer[0]();assert.equal(calls.length,num);
 assert(!JSON.stringify(saved).includes(token));assert(!html().includes(token));
 click('pull');await new Promise(setImmediate);assert.equal(calls.length,num+2);
 invalid=true;click('pull');await new Promise(setImmediate);assert.equal(storage.get('tc.token'),'');
 assert.equal(saved.stats[date][0],42);
 assert.equal(calls.length,num+3);
 // Tomorrow's checklist starts fresh, while previous checked reminders and
 // routine edits survive and the configured goal remains unchanged.
 click('','Today');
 events.change({target:{matches:x=>x==='[data-reminder]',dataset:{reminder:'race'},checked:true}});
 const yesterday=structuredClone(saved.days[date]);
 offset=86400000;
 const tomorrow=new Clock().toISOString().slice(0,10);
 click('','Today');
 assert.match(html(),/0 \/ 1 tasks/);
 assert.doesNotMatch(html(),/data-reminder="race" checked/);
 events.change({target:{matches:x=>x==='[data-reminder]',dataset:{reminder:'race'},checked:true}});
 assert.deepEqual(saved.days[date],yesterday);
 assert.deepEqual(saved.days[tomorrow].checkedReminders,['race']);
 assert.equal(saved.target,20000000);
 assert.equal(saved.counts[2],23);
 // Scheduled cash and museum sync imports both, and repeat pulls are idempotent.
 invalid=false;cashFixture=true;click('','Settings');
 await submit('preferences',{token,auto:true,training:true,cash:true});await new Promise(setImmediate);
 assert.equal(saved.ledger.filter(x=>x.logId==='cash-event').length,1);
 assert.equal(saved.museumLog.events.filter(x=>x.id==='museum-event').length,1);
 const exchangeTotal=Object.values(saved.weeks).reduce((a,b)=>a+b,0);
 assert.equal(exchangeTotal,7);
 click('','Cash');assert.match(html(),/800,000/);assert.match(html(),/Last cash sync/);
 await submit('pullCash');assert.equal(saved.ledger.filter(x=>x.logId==='cash-event').length,1);
 click('','Museum');await submit('pullTasks');assert.equal(Object.values(saved.weeks).reduce((a,b)=>a+b,0),exchangeTotal);
 assert.match(html(),/1 recognized flower exchange events/);
 const choose=value=>events.change({target:{id:'collection',value,matches:()=>false}});
 const previous=structuredClone(saved.weeks);
 await submit('refresh');assert.equal(saved.counts[2],23);assert.match(html(),/Flowers refreshed/);
 choose('plushies');assert.match(html(),/Lion Plushie/);assert.equal(Object.values(saved.trackers.plushies.weeks).at(-1),4);
 inventoryFixture={inventory:{items:[{id:281,amount:9},{id:281,amount:50,faction_owned:true}]}};
 await submit('refresh');assert.equal(saved.trackers.plushies.counts[0],9);assert.match(calls.at(-1),/cat=Plushie/);
 await submit('goal',{goal:6,total:3});
 assert.match(html(),/Fly to UAE/);
 assert.match(html(),/3 × Nessie Plushie<br>3 × Red Fox Plushie/);
 assert.doesNotMatch(html(),/× Kitten Plushie/);
 inventoryFixture={inventory:{items:[]},_metadata:{links:{next:'more'}}};
 await submit('refresh');assert.equal(saved.trackers.plushies.counts[0],9);assert.match(html(),/Saved counts unchanged/);
 choose('senet');await submit('stock',{f0:3,f1:9,f2:10});await submit('goal',{goal:2,total:0});
 assert.match(html(),/1 more White Senet Pawn/);
 assert.doesNotMatch(html(),/Shopping list/);
 await submit('log',{sets:1});assert.deepEqual(saved.trackers.senet.counts,[2,4,5]);
 choose('flowers');assert.deepEqual(saved.weeks,previous);assert.equal(saved.goal,21);assert.equal(saved.counts[2],23);
 choose('plushies');assert.equal(saved.trackers.plushies.goal,6);
 await submit('pullTasks');assert.equal(saved.trackers.plushies.museumLog.events.length,1);
 assert.equal(saved.museumLog.events.length,1);
 click('','Cash');
 const size=saved.ledger.length;
 for(const [amount,expected] of [['850K',850000],['1.25m',1250000],['2b',2e9],['1t',1e12]]){
  await submit('cash',{category:3,amount,date:tomorrow});assert.equal(saved.ledger.at(-1).amount,expected);
 }
 for(const amount of ['0','1.0001k','-1m','1e6','999999t'])await submit('cash',{category:3,amount,date:tomorrow});
 assert.equal(saved.ledger.length,size+4);
 click('','Progress');await submit('stats',{s0:'10m',s1:'20M',s2:'1.5b',s3:'0'});
 assert.deepEqual(saved.stats[tomorrow],[1e7,2e7,1.5e9,0]);
 await submit('stats',{s0:'10m',s1:'bad',s2:'0',s3:'0'});assert.equal(saved.stats[tomorrow][1],2e7);
 click('','Museum');choose('senet');
 await submit('goal',{goal:'2k',total:'0'});assert.equal(saved.trackers.senet.goal,2000);
 await submit('stock',{f0:'1k',f1:'5k',f2:'5K'});
 await submit('log',{sets:'1.1k'});assert.deepEqual(saved.trackers.senet.counts,[1000,5000,5000]);
 await submit('log',{sets:'1k'});assert.deepEqual(saved.trackers.senet.counts,[0,0,0]);
 click('','Today');
 await submit('halloween',{pool:1000,attack:25,success:100,chance:80,avg:150,held:10,spent:8,dark:1});
 assert.match(html(),/48.0 expected new treats/);assert.match(html(),/250E from Dark Power/);
 click('','Cash');
 const beforeBudget=saved.ledger.length;
 const budget={pay:'4m',extra:'10m',bills:'20m',reserve:'10m',price:'1.5m',energy:30,slots:8};
 await submit('budget',budget);
 assert.match(html(),/5 cans · 150E/);assert.match(html(),/Weekly net <b>\$10,500,000/);
 assert.equal(saved.ledger.length,beforeBudget);
 await submit('budget',{...budget,energy:0});assert.equal(saved.scenarios.budget.energy,30);
 click('','Museum');choose('flowers');await submit('goal',{goal:30,total:0});
 const stock=Object.fromEntries(Array.from({length:11},(_,i)=>['f'+i,i===2?0:30]));
 await submit('stock',stock);
 const travel={capacity:28,airstrip:1,donator:1,startE:0,delay:0,fare:0,can:'240k',yieldE:8};
 for(const key of [385,282,276,277,267,271,272,264,263,617,260])travel['margin'+key]=key===276?'50k':0;
 await submit('travel',travel);
 assert.match(html(),/2 trips · 640 min · 20E lost/);assert.match(html(),/\$900,000 adjusted/);
 await submit('travel',{...travel,donator:0,margin276:0});
 assert.match(html(),/10E lost/);assert.match(html(),/Check margins/);
 console.log('Panel, dragging, key removal, manual and scheduled sync passed');
})();


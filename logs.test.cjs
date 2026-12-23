const assert = require('node:assert/strict');
const test = require('node:test');
const source = ['logic','activity','exchange','logs'].map(n=>require('node:fs').readFileSync(__dirname+'/'+n+'.js','utf8')).join('\n');
const day = '2026-12-23';
const start = Date.parse(day + 'T00:00:00Z') / 1000;
class Clock extends Date {
  constructor() { super(Clock.now()); }
  static now() { return (start + 36000) * 1000; }
}
const key = 'abcdefgh12345678';
const tasks = ['Train stacked energy · 400E','Refill and train · 150E','Train later · 100E','Use natural nerve','Check education'];
const train = {title:'Gym train strength',id:5301};
const refill = {title:'Points energy refill',id:99};
const row = (t,e,details=train) => ({timestamp:start+t, id:String(t), details, data:{energy_used:e}});
function run(...pages) {
  const responses = [{logtypes:[train,refill,{title:'Points nerve refill',id:98}]},...pages];
  const gm = r => {
    assert.equal(r.headers.Authorization,'ApiKey '+key);
    assert(!r.url.includes(key));
    if (r.url.includes('user/log')) assert(r.url.includes('log=5301,99&'));
    r.onload({status:200,responseText:JSON.stringify(responses.shift())});
  };
  return Function('GM_xmlhttpRequest','Date',source+';return syncTasks')(gm,Clock)(key,day,tasks);
}
test('ordered training and refill evidence across pages', async () => {
  const result = await run({log:[row(7200,100),row(400,150)],_metadata:{links:{prev:'untrusted'},nanostamp:'123'}},
    {log:[row(300,0,refill),row(200,200),row(100,200)]});
  assert.deepEqual(result.done,tasks.slice(0,3));
  assert.match(result.note,/650E/);
});
test('ignores duplicates, non-gym spend, wrong day, and missing values',async () => {
  const result = await run({log:[row(-1,400),row(1,200),row(1,200),row(2,200,{title:'Attack'}),row(3,undefined),row(86400,400)]});
  assert.deepEqual(result.done,[]);
  assert.match(result.note,/Partial logs.*200E/);
});
test('one burst cannot complete all tasks, refill alone is insufficient', async () => {
  assert.deepEqual((await run({log:[row(1,650),row(2,0,refill)]})).done,[tasks[0]]);
  assert.deepEqual((await run({log:[row(1,200),row(1000,200)]})).done,[]);
});
test('rejection and malformed events leave manual tasks untouched', async () => {
  await assert.rejects(run({error:{code:16,error:key}}),e=>!e.message.includes(key)&&/permissions/.test(e.message));
  await assert.rejects(run({log:[null]}),/Incomplete/);
});

test('complete daily tasks and reminders, preserve overrides and reconcile weekly Museum totals',async()=>{
 const types=[train,{id:10,title:'Racing race finish'},{id:11,title:'Hunting success'},
   {id:12,title:'Item use candy'},{id:2210,title:'Item use drug Ecstasy'},
   {id:2290,title:'Item use drug Xanax'},{id:13,title:'Museum exchange'}];
 const names=['Morning candy jump','Prepare the overnight Xanax stack','Museum exchange','Check education'];
 const exchange=(t,n)=>({...row(t,0,types[6]),data:{set:'Flower Set',quantity:n}});
 const pages=[{logtypes:types},{log:[row(20,0,types[1]),row(25,0,types[2]),row(40,0,types[3]),
   row(50,0,types[4]),row(100,400),row(36000,0,types[5])]},
   {log:[exchange(-200,4),exchange(400,2),exchange(400,2)]}];
 const gm=o=>o.onload({status:200,responseText:JSON.stringify(pages.shift())});
 const {syncTasks,applyActivity}=Function('GM_xmlhttpRequest','Date',source+';return {syncTasks,applyActivity}')(gm,Clock);
 const result=await syncTasks(key,day,names);
 assert.deepEqual(result.done,names.slice(0,3));
 const s={weeks:{},days:{},templates:{Training:names},counts:[12,12]};
 applyActivity(s,day,result);applyActivity(s,day,result);
 assert.deepEqual(s.days[day].checkedReminders,['race','hunt']);
 assert.deepEqual(s.days[day].done,names.slice(0,3));
 assert.equal(s.weeks['2026-12-21'],6);assert.deepEqual(s.counts,[12,12]);
 s.days[day].unchecked=[names[0]];s.days[day].done=[];
 s.days[day].skippedReminders=['race'];s.days[day].checkedReminders=[];
 s.exchangeAnchor={week:'2026-12-21',after:start,total:7};
 applyActivity(s,day,result);applyActivity(s,day,result);
 assert.equal(s.weeks['2026-12-21'],9);
 assert.deepEqual(s.days[day].done,names.slice(1,3));
 assert.deepEqual(s.days[day].checkedReminders,['hunt']);
});

const assert = require('node:assert/strict');
const test = require('node:test');
const source = require('node:fs').readFileSync(__dirname + '/logs.js', 'utf8');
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

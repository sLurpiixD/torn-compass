const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync(require('node:path').join(__dirname,'stats.js'),'utf8');
let request, response;
const {fetchStats,statsView} = Function('GM_xmlhttpRequest','num','meter','esc',source+'\nreturn {fetchStats,statsView};')(
  options => {request=options; options.onload({status:200,responseText:JSON.stringify(response)});},
  (n,v)=>`<input name="${n}" value="${v}">`,(a,b)=>a+'/'+b,String);
const day='2027-01-02';
const state={target:600,stats:{'2026-12-31':[50,50,50,50],[day]:[100,100,100,100]}};
const html=statsView(state,day);
assert.match(html,/2027-01-04/);
assert.match(html,/25.0% \/ 37%/);
assert.match(html,/name="s3" value="100"/);
assert.match(statsView({},day),/10,000,000/);
assert.match(statsView(state,day,[200,200,200,200]),/Goal reached/);
assert.match(statsView(state,day,[50,50,50,50]),/0\/day/);
assert.equal(state.stats[day][0],100);
assert.doesNotMatch(statsView({stats:{'2026-11-01':[1,2,3,4],[day]:[2,3,4,5]}},day),/estimated goal date/);
(async()=>{
  const token='0123456789abcdef';
  await assert.rejects(fetchStats('bad'),/16-character/);
  response={battlestats:{speed:{value:3},dexterity:{value:4},strength:{value:1},defense:{value:2}}};
  assert.deepEqual(await fetchStats(token),[1,2,3,4]);
  assert.equal(request.headers.Authorization,'ApiKey '+token);
  assert(!request.url.includes(token));
  delete response.battlestats.speed;
  await assert.rejects(fetchStats(token),/Incomplete/);
  response={error:{code:5}};
  await assert.rejects(fetchStats(token),/rate limit/);
  console.log('Battle stats view, forecast and mocked API tests passed.');
})().catch(e=>{console.error(e); process.exitCode=1;});

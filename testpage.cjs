const fs=require('fs');
fs.writeFileSync('smoke.html',`<!doctype html><meta charset="utf-8"><body><output>pending</output><script>
let state;const store=new Map();
function GM_getValue(k,d){return structuredClone(store.get(k)??d)}
function GM_setValue(k,d){store.set(k,structuredClone(d));if(k==="compass.v1")state=structuredClone(d)}
function GM_xmlhttpRequest(o){o.onload({status:200,responseText:JSON.stringify({inventory:{items:[{id:276,amount:23}]}})})}
window.onerror=(m)=>document.querySelector('output').textContent=m;
${fs.readFileSync('Torn-Compass.user.js','utf8').replace("mode:'closed'","mode:'open'")}
</script><script>
(async()=>{
const root=document.querySelector('div').shadowRoot,$=x=>root.querySelector(x),click=x=>$(x).click(),assert=(v,m)=>{if(!v)throw Error(m)};
click('#launch');click('[data-i]');assert($('[data-i]').checked,'check');
click('#customize');$('textarea').value='Test <img> task';click('#edit button');assert(!$('.task img')&&$('.task span').textContent.includes('<img>'),'escaping');
click('[data-tab=Museum]');root.querySelectorAll('#stock input').forEach(x=>x.value=25);$('[name=f2]').value=10;click('#stock button');assert($('.call').textContent.includes('China'),'route');
$('[name=sets]').value=5;click('#log button');assert(state.counts[2]===5&&Object.values(state.weeks)[0]===5,'exchange');
$('#sync input').value='0123456789abcdef';click('#sync button');await new Promise(r=>setTimeout(r,0));assert($('[name=f2]').value==='23'&&state.counts[2]===5,'preview');
click('#cancel');assert($('[name=f2]').value==='5','cancel');click('[data-tab=Progress]');assert($('main').textContent.includes('5 sets'),'history');
document.querySelector('output').textContent='PASS';
})().catch(e=>document.querySelector('output').textContent=e.stack)
</script>`)



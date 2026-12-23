const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const events={},nodes={};
const root={querySelector:s=>nodes[s]??={},querySelectorAll:()=>[],addEventListener:(e,h)=>events[e]=h};
let saved;
vm.runInNewContext(fs.readFileSync('Torn-Compass.user.js','utf8'),{
 document:{createElement:()=>({attachShadow:()=>root}),body:{append(){}}},crypto,setInterval(){},
 GM_getValue:(k,d)=>structuredClone(saved||d),GM_setValue:(k,d)=>saved=structuredClone(d),
 GM_xmlhttpRequest:o=>o.onload({status:200,responseText:JSON.stringify({inventory:{items:[{id:276,amount:23}]}})})
});
const click=(id,tab)=>events.click({target:{closest:()=>({id,dataset:{tab}})}}),html=()=>nodes.main.innerHTML;
const submit=(id,values={})=>events.submit({preventDefault(){},target:{id,elements:{namedItem:k=>({value:values[k]})},querySelector:()=>({value:'0123456789abcdef'})}});
(async()=>{
 click('launch');assert.match(html(),/400E/);
 events.change({target:{matches:x=>x==='[data-i]',dataset:{i:0},checked:true}});assert.match(html(),/1 \/ 8 tasks/);
 click('customize');nodes.textarea={value:'A <img> task'};await submit('edit');assert.match(html(),/A &lt;img&gt; task/);
 click('', 'Museum');await submit('stock',Object.fromEntries(Array.from({length:11},(_,i)=>['f'+i,i===2?10:25])));
 assert.match(html(),/Fly to China/);await submit('log',{sets:5});assert.equal(saved.counts[2],5);
 await submit('sync');assert.match(html(),/value="23"/);assert.equal(saved.counts[2],5);click('cancel');
 click('','Progress');assert.match(html(),/5 sets/);assert(!JSON.stringify(saved).includes('0123456789abcdef'));
 const date=new Date().toISOString().slice(0,10);
 await submit('stats',{s0:29,s1:37,s2:27,s3:7,target:10000000});
 assert.deepEqual(saved.stats[date],[29,37,27,7]);
 click('','Cash');
 events.change({target:{matches:x=>x==='select',closest:()=>null,value:'3'}});
 await submit('cash',{category:1,amount:10000000,date});
 await submit('cash',{category:3,amount:850000,date});
 assert.match(html(),/9,150,000/);assert.equal(saved.ledger.length,2);
 click('','Today');assert.match(html(),/VaultPilot/);assert.match(html(),/gym.php/);
 console.log('Simulated panel flow passed');
})();

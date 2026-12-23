const incomeTypes=['Flower point sales','War pay','Other income'];
const costs=['Xanax','Candy','Ecstasy','Energy cans','Refills','Other training','Flower purchases','Other expenses'];
const categories=[...incomeTypes,...costs];
function totals(entries){
 const sum=types=>entries.reduce((n,x)=>n+(types.includes(x.type)?x.amount:0),0);
 const income=sum(incomeTypes), training=sum(costs.slice(0,6)), expenses=sum(costs);
 return {income,training,expenses,net:income-expenses};
}
function financeView(state,day,week){
 const entries=state.ledger||[];
 const list=entries.filter(x=>x.date>=week&&x.date<=day);
 const {income,training,expenses,net}=totals(list);
 const money=n=>(n<0?'−':'')+'$'+Math.abs(n).toLocaleString('en-US');
 return `<small>WEEK OF ${week} · TCT</small>
 <div class="call"><small>NET CASH FLOW</small><strong>${money(net)}</strong>
 <div class="line">Income <b>${money(income)}</b></div>
 <div class="line">Training costs <b>${money(training)}</b></div>
 <div class="line">Other costs <b>${money(expenses-training)}</b></div></div>
 <p>${!list.length?'Add transactions to see whether income covers training.':net>=0?'Recorded income covers all logged costs this week.':'Short by '+money(-net)+' across all recorded costs this week.'}</p>
 <form id="cash"><label class="line">Date <input type="date" required name="date" value="${day}" max="${day}" min="2004-01-01"></label>
 <label class="line">Category <select name="category">${categories.map((t,i)=>`<option value="${i}">${i<3?'+':'−'} ${t}</option>`).join('')}</select></label>
 <label class="line">Total in Torn dollars ${num('amount','',1,999999999999).replace('<input ','<input style="width:155px" ')}</label>
 <button class="primary">Record transaction</button></form>
 <p>Log actual cash paid or received. Free faction supplies cost nothing. Exchanging sets alone earns points, so record cash only after selling them.</p>
 <h3>Transactions</h3>
 ${entries.map((x,i)=>`<div class="line"><span><small>${esc(x.date)}</small><br>${esc(x.type)}</span><b>${money(incomeTypes.includes(x.type)?x.amount:-x.amount)}</b><button data-remove="${i}" aria-label="Remove transaction">×</button></div>`).reverse().join('')||'<p>No transactions yet.</p>'}`;
}
function syncView(stats){
 return `<details><summary>${stats?'Import battle stats':'Check activity logs'}</summary>
 <p>Optional. Requires ${stats?'user battlestats':'full access to user log and torn logtypes'}. Configure your saved key in Settings. ${stats?'Review before saving.':'Checks gym sessions, Racing, Hunting, candy jumps, drug use and flower exchanges. Review any checked boxes.'}</p>
 <form class="line" id="${stats?'pullStats':'pullTasks'}">${savedToken()?'<small>Using saved key</small>':'<input type="password" autocomplete="off" required placeholder="Torn API key" aria-label="Torn API key">'}<button ${busy?'disabled':''}>${busy?'Reading…':stats?'Preview':'Check logs'}</button></form></details>`;
}


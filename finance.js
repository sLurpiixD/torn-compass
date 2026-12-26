const manualIncome=['Flower point sales','War pay','Other income'];
const autoIncome=['Point sales','Faction payday','Item sales','Hunting income'];
const incomeTypes=[...manualIncome,...autoIncome];
const costs=['Xanax','Candy','Ecstasy','Energy cans','Refills','Other training','Flower purchases','Other expenses','Point purchases'];
const categories=[...manualIncome,...costs.slice(0,8),...autoIncome,'Point purchases','Faction credits'];
const positiveCash=t=>incomeTypes.includes(t)||t==='Faction credits';
function totals(entries){
 const sum=types=>entries.reduce((n,x)=>n+(types.includes(x.type)?x.amount:0),0);
 const income=sum(incomeTypes),training=sum(costs.slice(0,6)),expenses=sum(costs);
 return {income,training,expenses,net:income-expenses,credits:sum(['Faction credits'])};
}
function financeView(state,day,week){
 const entries=state.ledger||[],list=entries.filter(x=>x.date>=week&&x.date<=day);
 const {income,training,expenses,net,credits}=totals(list);
 const money=n=>(n<0?'-':'')+'$'+Math.abs(n).toLocaleString('en-US');
 const pending=state.cashReview||[],settings=prefs(),status=state.cashStatus;
 return `<small>WEEK OF ${week} &middot; TCT</small>
 <div class="call"><small>NET CASH FLOW</small><strong>${money(net)}</strong>
 <div class="line">Income <b>${money(income)}</b></div>
 <div class="line">Training costs <b>${money(training)}</b></div>
 <div class="line">Other costs <b>${money(expenses-training)}</b></div>
 <div class="line">Faction balance credits (separate) <b>${money(credits)}</b></div></div>
 ${budgetPlan()}
 <p>${settings.auto&&settings.cash&&savedToken()?'Auto-sync on (every 15 min while Torn is visible).':'Enable Cash logs and auto-sync in Settings.'}</p>
 ${status?`<p>Last cash sync: ${esc(new Date(status.at).toLocaleString())}<br>${esc(status.note)}</p>`:''}
 <form id="pullCash" class="line">${savedToken()?'<small>Using saved key</small>':'<input type="password" required autocomplete="off" placeholder="Torn API key" aria-label="Torn API key">'}<button ${busy?'disabled':''}>${busy?'Reading...':'Sync cash now'}</button></form>
 <p>Imports supported transactions from this TCT week, not a complete account balance. Point sales are cash, Museum exchanges are not. Free supplies and transfers are not counted.</p>
 ${pending.length?`<h3>Review possible duplicates (${pending.length})</h3><p>A manual record may overlap. Add the imported entry only if it is additional; otherwise Skip.</p>${pending.map((x,i)=>`<div class="line"><span><small>${esc(x.date)}</small><br>${esc(x.type)} ${money(positiveCash(x.type)?x.amount:-x.amount)}</span><button data-acceptcash="${i}">Add</button><button data-ignorecash="${i}">Skip</button></div>`).join('')}`:''}
 <details><summary>Record a manual transaction</summary>
 <form id="cash"><label class="line">Date <input type="date" required name="date" value="${day}" max="${day}" min="2004-01-01"></label>
 <label class="line">Category <select name="category">${categories.map((t,i)=>`<option value="${i}">${positiveCash(t)?'+':'-'} ${t}</option>`).join('')}</select></label>
 <label class="line">Total in Torn dollars ${num('amount','')}</label>
 <p>Use k, m, b or t. E.g. 850k, 10m, 1.5b.</p>
 <button class="primary">Record transaction</button></form>
 <p>Use manual entries only for transactions missing from the API.</p></details>
 <h3>Transaction history</h3>
 ${entries.map((x,i)=>({x,i})).sort((a,b)=>b.x.date.localeCompare(a.x.date)||b.i-a.i).map(({x,i})=>`<div class="line"><span><small>${esc(x.date)} &middot; ${x.logId?'API':'Manual'}</small><br>${esc(x.type)}</span><b>${money(positiveCash(x.type)?x.amount:-x.amount)}</b><button data-remove="${i}" aria-label="Remove transaction">x</button></div>`).join('')||'<p>No transactions yet.</p>'}`;
}
function syncView(stats){
 return `<details><summary>${stats?'Import battle stats':'Check activity logs'}</summary>
 <p>Optional. Requires ${stats?'user battlestats':'full access to user log and torn logtypes'}. Configure your saved key in Settings. ${stats?'Review before saving.':'Checks gym sessions, Racing, Hunting, candy jumps, drug use and flower exchanges. Review any checked boxes.'}</p>
 <form class="line" id="${stats?'pullStats':'pullTasks'}">${savedToken()?'<small>Using saved key</small>':'<input type="password" autocomplete="off" required placeholder="Torn API key" aria-label="Torn API key">'}<button ${busy?'disabled':''}>${busy?'Reading…':stats?'Preview':'Check logs'}</button></form></details>`;
}


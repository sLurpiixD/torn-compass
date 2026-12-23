function linksView() {
 const gym = document.querySelector?.('#statsContainer.torn-stats-container');
 const vault = document.querySelector?.('#smart-stocks-root');
 return `<div class="call" aria-label="Companion tools">
 <small>COMPANION TOOLS</small>
 <div class="line"><a href="https://www.torn.com/gym.php">Torn Gym</a><span>${gym?'Tracker loaded':'Plan training'}</span></div>
 <div class="line"><a href="https://www.torn.com/page.php?sid=stocks">VaultPilot</a><span>${vault?'Vault loaded':'Review stocks'}</span></div>
 </div>`;
}

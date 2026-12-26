const fs=require('node:fs'), read=name=>fs.readFileSync(name,'utf8');
// Optional refresh from torn-knowledge. Regular builds stay offline.
const travel = JSON.parse(read(process.argv[2] || 'travel.json'));
if (!Array.isArray(travel.destinations) || !/^\d{4}-\d{2}-\d{2}$/.test(travel.saved)) throw Error('Invalid travel snapshot');
const flights = Object.create(null);
for(const {name,standardMinutes,airstripMinutes} of travel.destinations){
 const key = name==='United Kingdom'?'UK':name==='United Arab Emirates'?'UAE':name;
 if(typeof key!=='string'||!key||flights[key]||![standardMinutes,airstripMinutes].every(n=>Number.isSafeInteger(n)&&n>0))
   throw Error('Missing or duplicate flight data');
 flights[key]=[standardMinutes,airstripMinutes];
}
if (Object.keys(flights).length!==11) throw Error('Check destination coverage');
if (process.argv[2]) fs.writeFileSync('travel.json',JSON.stringify(travel,null,2)+'\n');
const output=read('compass.js').replace('// LOGIC',()=>read('logic.js')).replace('// API',()=>['collections.js','api.js','finance.js','activity.js','exchange.js','logs.js','cashlog.js','stats.js','links.js','settings.js','planning.js'].map(read).join('\n')).replace('// FLIGHTS',()=>`// torn-knowledge/data/travel.json · https://wiki.torn.com/wiki/Travel · ${travel.saved}\nconst flights = ${JSON.stringify(flights)};`).replace('/* CSS */',()=>read('compass.css'));
fs.writeFileSync('Torn-Compass.user.js',output);



const fs=require('node:fs'), read=name=>fs.readFileSync(name,'utf8');
const output=read('compass.js').replace('// LOGIC',()=>read('logic.js')).replace('// API',()=>['collections.js','api.js','finance.js','activity.js','exchange.js','logs.js','cashlog.js','stats.js','links.js','settings.js'].map(read).join('\n')).replace('/* CSS */',()=>read('compass.css'));
fs.writeFileSync('Torn-Compass.user.js',output);



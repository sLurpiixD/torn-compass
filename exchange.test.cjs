const assert = require('node:assert/strict');
const test = require('node:test');
const src = require('node:fs').readFileSync(__dirname + '/exchange.js', 'utf8');
const parse = Function(src + '\nreturn flowerExchange;')();
const row = (data, title = 'Museum exchange') => ({details: {title}, data});
test('Museum flower set counts require explicit set and quantity', () => {
  assert.equal(parse(row({set:'Flower Set',quantity:21,points_received:210})),21);
  assert.equal(parse(row({set:'Exotic Flowers',quantity:'5',points:55})),5);
  assert.equal(parse(row({sets:1},'Museum exchange flower set')),1);
});
test('Ambiguous, invalid, conflicting or unsuccessful exchanges are ignored', () => {
  const data = {set:'Flower Set',quantity:3};
  for (const changes of [{set:'Plushie Set'},{set:undefined,points:30},{quantity:undefined},{quantity:-1},
    {quantity:1001},{quantity:0.5},{quantity:true},{points:11},{success:false},{sets:4},{set_name:'artifact'}]) {
    assert.equal(parse(row({...data,...changes})),0);
  }
  for (const title of ['Museum exchange failed','Museum visit','Flower market','Museum exchange plushie set']) {
    assert.equal(parse(row(data,title)),0);
  }
  assert.equal(parse(null),0);
});

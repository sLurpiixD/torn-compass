// https://wiki.torn.com/wiki/Museum and the linked item pages.
// [Torn item ID, name, purchase location when relevant, units per exchange].
// Preserve the original flower order for saved inventories.
const collections={
 flowers:{label:'Flowers',category:'Flower',points:10,items:[
  [385,'Tribulus Omanense','UAE',1],[282,'African Violet','South Africa',1],
  [276,'Peony','China',1],[277,'Cherry Blossom','Japan',1],[267,'Heather','UK',1],
  [271,'Ceibo Flower','Argentina',1],[272,'Edelweiss','Switzerland',1],
  [264,'Orchid','Hawaii',1],[263,'Crocus','Canada',1],
  [617,'Banana Orchid','Cayman Islands',1],[260,'Dahlia','Mexico',1]
 ]},
 plushies:{label:'Plushies',category:'Plushie',points:10,items:[
  [281,'Lion Plushie','South Africa',1],[384,'Camel Plushie','UAE',1],
  [274,'Panda Plushie','China',1],[273,'Chamois Plushie','Switzerland',1],
  [269,'Monkey Plushie','Argentina',1],[266,'Nessie Plushie','UK',1],
  [268,'Red Fox Plushie','UK',1],[261,'Wolverine Plushie','Canada',1],
  [618,'Stingray Plushie','Cayman Islands',1],[258,'Jaguar Plushie','Mexico',1],
  [215,'Kitten Plushie','Torn City',1],[187,'Teddy Bear Plushie','Torn City',1],
  [186,'Sheep Plushie','Torn City',1]
 ]},
 meteorite:{label:'Meteorite Fragment',category:'Artifact',points:15,items:[[1488,'Meteorite Fragment','Argentina',1]]},
 fossil:{label:'Patagonian Fossil',category:'Artifact',points:20,items:[[1487,'Patagonian Fossil','Argentina',1]]},
 arrowheads:{label:'Arrowheads',category:'Artifact',points:25,items:[
  [1500,'Quartzite Point','South Africa',1],[1503,'Chalcedony Point','Argentina',1],
  [1501,'Chert Point','UK',1],[1502,'Basalt Point','Hawaii',1],
  [1504,'Quartz Point','Canada',1],[1499,'Obsidian Point','Mexico',1]
 ]},
 coins:{label:'Medieval Coins',category:'Artifact',points:100,items:[
  [450,'Leopard Coin','',1],[451,'Florin Coin','',1],[452,'Gold Noble Coin','',1]
 ]},
 buddha:{label:'Vairocana Buddha',category:'Artifact',points:100,items:[[454,'Vairocana Buddha Sculpture','',1]]},
 ganesha:{label:'Ganesha Sculpture',category:'Artifact',points:250,items:[[453,'Ganesha Sculpture','',1]]},
 shabti:{label:'Shabti Sculpture',category:'Artifact',points:500,items:[[458,'Shabti Sculpture','',1]]},
 scripts:{label:'Companion Scripts',category:'Artifact',points:1000,items:[
  [455,'Companion Script : Abdullah','',1],[457,'Companion Script : Ali','',1],
  [456,'Companion Script : Ubay','',1]
 ]},
 senet:{label:'Senet Game',category:'Artifact',points:2000,items:[
  [462,'Senet Board','',1],[460,'White Senet Pawn','',5],[461,'Black Senet Pawn','',5]
 ]},
 amulet:{label:'Egyptian Amulet',category:'Artifact',points:10000,items:[[459,'Egyptian Amulet','',1]]}
};

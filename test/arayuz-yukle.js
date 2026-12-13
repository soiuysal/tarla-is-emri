// Arayuz parcalarini index.html sirasiyla yukler (tek global Arayuz nesnesi).
const PARCALAR = ['arayuz/bicim.js', 'arayuz/bilesenler.js', 'tarlalar/mahsul-lejant.js',
  'isler/sofor-liste.js', 'isler/sofor-kart.js', 'konum/konum-arayuz.js'];
let Arayuz;
for (const p of PARCALAR) Arayuz = require('../web/js/' + p);
module.exports = Arayuz;

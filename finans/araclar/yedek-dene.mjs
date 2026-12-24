// Gercek bir yedek dosyasinin geri yuklenebildigini bu bilgisayarda, gecici bir veritabaninda dener.
//   node finans/araclar/yedek-dene.mjs <indirilen dosya.json>
// Canliya baglanmaz, diske yazmaz; yalniz tablo adlari ve satir sayilari basilir.
import { readFileSync } from 'node:fs';
import { yeniVeritabani } from '../test/yardimci.mjs';
import { yedekYukle, kopukBaglar, eksikTablolar, YedekHatasi } from './yedek-yukle.mjs';

const dosya = process.argv[2];
if (!dosya) { console.error('Kullanim: node finans/araclar/yedek-dene.mjs <dosya.json>'); process.exit(2); }
let yedek;
try { yedek = JSON.parse(readFileSync(dosya, 'utf8')); } catch { console.error('Dosya okunamadi ya da JSON degil.'); process.exit(1); }

const db = await yeniVeritabani();
let sonuc, kopuk, eksik;
try {
  sonuc = await yedekYukle(db, yedek);
  kopuk = await kopukBaglar(db);
  eksik = await eksikTablolar(db, yedek);
} catch (e) {
  console.error('SONUC: yuklenemedi. ' + (e instanceof YedekHatasi ? e.message : 'Beklenmeyen hata (' + (e.code ?? e.name) + ').'));
  process.exit(1);
}
console.log('Yedek zamani: ' + yedek.zaman);
for (const s of sonuc) console.log(`${s.dosya === s.yuklenen ? 'tamam' : 'FARK '}  ${s.tablo}  dosya ${s.dosya}  yuklenen ${s.yuklenen}`);
for (const k of kopuk) console.log(`KOPUK  ${k.tablo} -> ${k.hedef}: ${k.satir} satir`);
for (const t of eksik) console.log(`EKSIK  ${t}: yedekte yok`);
const hata = kopuk.length > 0 || eksik.length > 0 || sonuc.some((s) => s.dosya !== s.yuklenen);
console.log(hata ? 'SONUC: fark ya da eksik var.' : `SONUC: tamam, ${sonuc.length} tablo geri yuklendi.`);
process.exit(hata ? 1 : 0);

// Mock ornek verisi (yalniz ?mock=1): ana sayfanin her durumunu gostermek icin harcama ve gelir ekler. Uydurma adlar ve tutarlar.
// Kapsam: 8+ ana kalem, kart ve kooperatif alimi, gecikmis borc, 30 gun icinde alacak, 10'dan cok yaklasan satir, destek geliri, yatirim.
import { MOCK_DEPO as S, KATEGORILER } from '../veri-mock.js';
import { Bicim } from '../ortak/bicim.js';
import { harcamaMock } from './veri-harcama-mock.js';

const gunEkle = (iso, n) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);
const kat = (ad) => KATEGORILER.find((k) => k.ad === ad).id;
let yuklendi = false;

export function ornekHarcamaYukle() {
  if (yuklendi) return;
  yuklendi = true;
  const bugun = Bicim.bugunIso();
  // Ayni ad ve turde kisi zaten varsa (Bayi A, veri-mock.js tohumu) onu kullanir; ikinci kopya olusturmaz.
  const kisi = (ad, tur) => {
    const var_ = S.muhataplar.find((x) => x.ad === ad && x.tur === tur);
    if (var_) return var_.id;
    const m = { id: ++S.sonId, ad, tur }; S.muhataplar.push(m); return m.id;
  };
  const bayi = kisi('Bayi A', 'tedarikci'), banka = kisi('Banka B', 'kurum'), koop = kisi('Kooperatif C', 'kurum');
  const harcama = (kategori, tutar, ekstra = {}, aciklama = kategori) => harcamaMock.harcamaKaydet({
    tarih: '2026-11-28', muhatap_id: bayi, odeme_sekli: 'nakit', kalemler: [{ kategori_id: kat(kategori), aciklama, tutar }], ...ekstra });
  // Pesin: ana kalem cesitliligi ve yatirim
  harcama('Mazot', 42000, { pesin: { yontem: 'nakit' } });
  harcama('İlaç', 18500, { pesin: { yontem: 'havale' } });
  harcama('Makine bakım-onarım ve yedek parça', 9800, { pesin: { yontem: 'nakit' } });
  harcama('Nakliye', 6400, { pesin: { yontem: 'nakit' } });
  harcama('TARSİM ve sigorta', 7300, { pesin: { yontem: 'havale' } });
  harcama('Makine ve ekipman yatırımı', 85000, { pesin: { yontem: 'havale' } }, 'Ekipman');
  // Kart ve kooperatif: borc bankaya ve kooperatife
  harcama('Gübre', 36000, { odeme_sekli: 'vadeli', vade_tarihi: '2027-07-15', odeme_kanali: 'kart', alacakli_id: banka }, 'Gübre (kart)');
  harcama('Tohum', 24000, { odeme_sekli: 'vadeli', vade_tarihi: '2027-07-15', odeme_kanali: 'kooperatif', alacakli_id: koop }, 'Tohum (kooperatif)');
  // Gecikmis borc ve yaklasan 10+ satir
  harcama('Mazot', 3200, { odeme_sekli: 'vadeli', vade_tarihi: gunEkle(bugun, -10) }, 'Gecikmiş mazot');
  for (let i = 1; i <= 10; i++) harcama('Yemek ve iaşe', 1000 + i * 150, { odeme_sekli: 'vadeli', vade_tarihi: gunEkle(bugun, i * 3) }, `Yemek ${i}`);
  // 30 gun icinde alacak
  S.satislar.push({ id: ++S.sonId, mahsul: 'Arpa', tarih: gunEkle(bugun, -20), alici_id: 6, miktar_ton: 8, birim_fiyat: 9500, stopaj_yuzde: 1, diger_kesinti: 0,
    beklenen_tahsilat: gunEkle(bugun, 12), tahsil_tarihi: null, notlar: 'Örnek satış', iptal: false });
  // Destek geliri
  harcamaMock.gelirKaydet({ tur: 'destek', alt_tur: 'Mazot-gübre desteği', sezon_id: 1, tarih: gunEkle(bugun, -5), tutar: 28000, muhatap_id: koop, aciklama: null, yontem: 'havale' });
}

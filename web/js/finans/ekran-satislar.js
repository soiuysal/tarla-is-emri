// Satislar: ne zaman, kime, kac ton, kaca satildi; stopaj ve kesintiler; net tutar ve tahsilat durumu.
import { el, bosalt, iletisim, alan, tablo, bildirim, hataKutusu } from './ortak/ui.js';
import { veri } from './veri.js';
import { veriOrtak } from './ortak/veri-ortak.js';
import { durum } from './ortak/durum.js';
import { Bicim } from './ortak/bicim.js';
import { muhatapSecici } from './muhatap.js';
import { satisHesapla, tahsilatTarihiHesapla, tahsilatDurumu, satisTaslagiDogrula, TAHSILAT_SECENEKLERI } from './satis-hesap.js';
import { satisTarihleriFormu } from './paranin-maliyeti.js';

const kart = (etiket, deger, tur = '') => el('div', { class: 'kart ' + tur }, el('div', { class: 'etiket' }, etiket), el('div', { class: 'deger' }, deger));
const DURUM_ROZET = { tahsil: ['Tahsil edildi', 'yesil'], bekliyor: ['Bekliyor', ''], gecikti: ['Gecikti', 'kirmizi'] };

export const ekran = {
  ad: 'Satışlar',
  async goster(kap) {
    const [satislar, ayar] = await Promise.all([veri.satislariListele(durum.sezonId), veri.finansmanAyariniAl(durum.sezonId)]);
    const bugun = Bicim.bugunIso();
    const ciz = (liste) => {
      const brut = liste.reduce((s, x) => s + x.brut_tutar, 0), net = liste.reduce((s, x) => s + x.net_tutar, 0);
      const bekleyen = liste.reduce((s, x) => s + x.kalan, 0); // kismi tahsilat dusulmus kalan (Durum/Cari ile ayni)
      bosalt(kap).append(
        el('div', { class: 'kart-satiri' }, kart('Brüt satış', Bicim.paraStr(brut)), kart('Net (kesintilerden sonra)', Bicim.paraStr(net)),
          kart('Tahsil edilmemiş', Bicim.paraStr(bekleyen), bekleyen > 0 ? 'sari' : '')),
        el('div', { class: 'baslik-satiri' }, el('h2', {}, 'Satışlar'), el('button', { type: 'button', class: 'dugme birincil', onclick: () => yeniSatisFormu(ayar, yenile) }, '+ Yeni satış')),
        liste.length
          ? tablo(['Tarih', 'Mahsul', 'Alıcı', 'Ton × fiyat', 'Brüt', 'Kesinti', 'Net', 'Tahsilat', ''], liste.map((x) => {
            const d = tahsilatDurumu(x, bugun), [ad, tur] = DURUM_ROZET[d];
            return [Bicim.tarihStr(x.tarih), x.mahsul, x.alici_ad, `${Bicim.sayiStr(x.miktar_ton, 3)} t × ${Bicim.paraStr(x.birim_fiyat)}`, Bicim.paraStr(x.brut_tutar),
              Bicim.paraStr(x.stopaj_tutari + x.diger_kesinti), Bicim.paraStr(x.net_tutar),
              el('span', {}, el('span', { class: 'rozet ' + tur }, ad), ' ', x.tahsil_tarihi ? Bicim.tarihStr(x.tahsil_tarihi) : Bicim.tarihStr(x.beklenen_tahsilat)),
              el('span', {},
                x.tahsil_tarihi
                  ? el('button', { type: 'button', class: 'dugme kucuk', onclick: async () => { await veri.satisTahsilEt(x.id, null); await yenile(); } }, 'Geri al')
                  : el('button', { type: 'button', class: 'dugme kucuk birincil', onclick: () => tahsilEt(x, yenile) }, 'Tahsil edildi'),
                ' ', el('button', { type: 'button', class: 'dugme kucuk tehlike', onclick: () => iptalSor(x, yenile) }, 'İptal'))];
          }), { sagaYasla: [3, 4, 5, 6] })
          : el('p', { class: 'bos' }, 'Henüz satış girilmedi.'),
        el('h2', {}, 'Tahmini satış tarihleri'),
        satisTarihleriFormu(ayar));
    };
    const yenile = async () => ciz(await veri.satislariListele(durum.sezonId));
    ciz(satislar);
  },
};

function tahsilEt(x, yenile) {
  const tarih = el('input', { type: 'date', value: Bicim.bugunIso() });
  iletisim('Tahsilat', el('div', {}, el('p', {}, `${x.alici_ad} — ${Bicim.paraStr(x.net_tutar)}`), alan('Paranın geldiği tarih', tarih)), [
    { ad: 'Vazgeç' },
    { ad: 'Kaydet', tur: 'birincil', tikla: async () => {
      if (!tarih.value) throw new Error('Tarih gerekli.');
      if (tarih.value < x.tarih) throw new Error('Tahsilat tarihi satış tarihinden önce olamaz.');
      await veri.satisTahsilEt(x.id, tarih.value); await yenile(); bildirim('Tahsilat kaydedildi.');
    } },
  ]);
}

function iptalSor(x, yenile) {
  iletisim('Satışı iptal et', el('p', {}, `${Bicim.tarihStr(x.tarih)} tarihli ${x.mahsul} satışı (${x.alici_ad}) listeden kaldırılsın mı? Kayıt silinmez, iptal edildi olarak saklanır.`), [
    { ad: 'Vazgeç' },
    { ad: 'İptal et', tur: 'tehlike', tikla: async () => { await veri.satisIptal(x.id); await yenile(); bildirim('Satış iptal edildi.'); } },
  ]);
}

async function yeniSatisFormu(ayar, yenile) {
  const muhataplar = await veriOrtak.muhatapListele();
  const mahsul = el('select', {}, [el('option', { value: '' }, '— seç —'), ...(ayar.mahsuller || []).map((m) => el('option', { value: m }, m))]);
  const tarih = el('input', { type: 'date', value: Bicim.bugunIso() });
  const alici = await muhatapSecici(muhataplar, 'alici', (m) => !['mal_sahibi', 'sofor', 'isci', 'hissedar'].includes(m.tur), 'Alıcı');
  const ton = el('input', { type: 'number', step: 'any', min: '0' });
  const fiyat = el('input', { type: 'number', step: '0.01', min: '0' });
  const stopaj = el('input', { type: 'number', step: '0.01', min: '0', max: '100', value: '0' });
  const diger = el('input', { type: 'number', step: '0.01', min: '0', value: '0' });
  const tahsilatSec = el('select', {}, Object.entries(TAHSILAT_SECENEKLERI).map(([k, v]) => el('option', { value: k }, v)));
  tahsilatSec.value = 'pesin';
  const tahsilat = el('input', { type: 'date' });
  const tahsilatTarihAlani = alan('Tahsilat tarihi', tahsilat);
  const tahsilatBilgi = el('small', {});
  const not = el('input', { type: 'text' });
  const ozet = el('div', { class: 'alim-ozeti' }), hataKap = el('div', {});
  const tahsilatTarihi = () => (tahsilatSec.value === 'tarih' ? tahsilat.value : tahsilatTarihiHesapla(tarih.value, tahsilatSec.value));
  const taslak = () => ({ mahsul: mahsul.value, tarih: tarih.value, alici_id: null, miktar_ton: Number(ton.value), birim_fiyat: fiyat.value === '' ? '' : Number(fiyat.value),
    stopaj_yuzde: Number(stopaj.value) || 0, diger_kesinti: Number(diger.value) || 0, beklenen_tahsilat: tahsilatTarihi(), notlar: not.value.trim() || null });
  const guncelle = () => {
    tahsilatTarihAlani.hidden = tahsilatSec.value !== 'tarih';
    tahsilatBilgi.textContent = tahsilatSec.value === 'tarih' ? '' : `Tahsilat tarihi: ${Bicim.tarihStr(tahsilatTarihi())}`;
    const h = satisHesapla(taslak());
    bosalt(ozet).append(el('div', {}, 'Brüt: ', el('strong', {}, Bicim.paraStr(h.brut))), el('div', {}, `Stopaj kesintisi: ${Bicim.paraStr(h.stopaj)}`),
      el('div', {}, 'Elinize geçecek net tutar: ', el('strong', {}, Bicim.paraStr(h.net))));
  };
  for (const e of [mahsul, tarih, ton, fiyat, stopaj, diger, tahsilatSec, tahsilat]) e.addEventListener('input', guncelle);
  tahsilatSec.addEventListener('change', () => { if (tahsilatSec.value === 'tarih' && !tahsilat.value) tahsilat.value = tarih.value; guncelle(); });
  guncelle();
  iletisim('Yeni satış', el('div', { class: 'alim-formu' },
    el('div', { class: 'iki-sutun' }, alan('Mahsul', mahsul), alan('Satış tarihi', tarih)), alici.alan,
    el('div', { class: 'iki-sutun' }, alan('Satılan miktar (ton)', ton), alan('Ton fiyatı (TL)', fiyat)),
    el('div', { class: 'iki-sutun' }, alan('Stopaj kesintisi %', stopaj, 'Brüt tutar üzerinden'), alan('Diğer kesintiler (TL)', diger, 'Komisyon, nakliye vb.')),
    el('div', { class: 'iki-sutun' }, alan('Ödeme ne zaman gelecek', tahsilatSec), alan('Not', not)), tahsilatBilgi, tahsilatTarihAlani, ozet, hataKap), [
    { ad: 'Vazgeç' },
    { ad: 'Kaydet', tur: 'birincil', tikla: async () => {
      bosalt(hataKap);
      const onTaslak = taslak(); onTaslak.alici_id = alici.secici.value ? 1 : null; // alici secildi mi? (yeni ekleme dogrulamadan sonra olusur)
      const s = satisTaslagiDogrula(onTaslak);
      if (!s.gecerli) { hataKap.append(hataKutusu(new Error(s.hatalar.join(' ')))); return false; }
      const t = taslak(); t.alici_id = await alici.degerAl();
      await veri.satisEkle(durum.sezonId, t);
      await yenile();
      bildirim('Satış kaydedildi.');
    } },
  ]);
}

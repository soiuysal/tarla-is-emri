// Ana sayfanin saf hesaplari (DOM yok): halka dilimleri, yuzdeler, SVG yollari ve ayiricilari, dokunma hedefi, haftalik gruplama, alt satir.
import { Bicim } from '../ortak/bicim.js';

const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const GUN_MS = 86400000;

/**
 * kalemler: [{ad, tutar}] ya da rapor_ana_sayfa'nin [{ana_kalem, tutar}] (ikisi de kabul).
 * En buyuk `enFazla` kalem + (varsa) "Diğer"; yuzdeler tam sayi, toplami 100 (en buyuk kalan yontemi).
 */
export function halkaDilimleri(kalemler, enFazla = 6) {
  const liste = (kalemler || [])
    .map((k) => ({ ad: k.ad ?? k.ana_kalem ?? 'Genel', tutar: Number(k.tutar) || 0 }))
    .filter((k) => k.tutar > 0)
    .sort((a, b) => b.tutar - a.tutar);
  if (!liste.length) return [];
  const dilimler = liste.slice(0, enFazla);
  const kalan = liste.slice(enFazla);
  if (kalan.length) dilimler.push({ ad: 'Diğer', tutar: kalan.reduce((t, k) => t + k.tutar, 0) });
  const toplam = dilimler.reduce((t, k) => t + k.tutar, 0);
  const tam = dilimler.map((k) => (k.tutar * 100) / toplam);
  const yuzde = tam.map(Math.floor);
  let eksik = 100 - yuzde.reduce((t, v) => t + v, 0);
  const sira = tam.map((v, i) => ({ i, art: v - Math.floor(v) })).sort((a, b) => b.art - a.art || a.i - b.i);
  for (let j = 0; eksik > 0; j++, eksik--) yuzde[sira[j % sira.length].i] += 1;
  // Koruma: tabanlar 100'u asarsa (kayan nokta), en kucuk kalanlardan geri al.
  for (let j = sira.length - 1; eksik < 0 && j >= 0; j--) if (yuzde[sira[j].i] > 0) { yuzde[sira[j].i] -= 1; eksik++; }
  return dilimler.map((k, i) => ({ ad: k.ad, tutar: Math.round(k.tutar * 100) / 100, yuzde: yuzde[i] }));
}

/**
 * Halka icin SVG yol verisi. Cizim "stroke" ile yapilir: yol halkanin orta yaricapi uzerinde bir yay,
 * kalinlik stroke-width ile verilir. viewBox "0 0 2r 2r", merkez (r, r), saat yonu, 12 yonunden baslar.
 * Acilar tam `tutar` paylarindan hesaplanir (tutar yoksa yuzde); yuvarlanmis yuzde yalnizca aciklama icindir.
 * Acisi 360 dereceye (neredeyse) esit dilim: iki yari yay ile kapali halka (tek yay hicbir sey cizmez).
 */
export function halkaYollari(dilimler, { r = 60, kalinlik = 18 } = {}) {
  if (!dilimler || !dilimler.length) return [];
  const rm = r - kalinlik / 2;
  const nokta = (a) => [r + rm * Math.sin(a), r - rm * Math.cos(a)].map((v) => Math.round(v * 1000) / 1000);
  const pay = (d) => Number(d.tutar) > 0 ? Number(d.tutar) : (Number(d.yuzde) || 0);
  const toplam = dilimler.reduce((t, d) => t + pay(d), 0) || 1;
  let baslangic = 0;
  return dilimler.map((dm) => {
    const aci = (2 * Math.PI * pay(dm)) / toplam;
    const [x0, y0] = nokta(baslangic);
    let d;
    if (aci >= 2 * Math.PI - 1e-6) {
      const [x1, y1] = nokta(baslangic + Math.PI);
      d = `M ${x0} ${y0} A ${rm} ${rm} 0 1 1 ${x1} ${y1} A ${rm} ${rm} 0 1 1 ${x0} ${y0}`;
    } else {
      const [x1, y1] = nokta(baslangic + aci);
      d = `M ${x0} ${y0} A ${rm} ${rm} 0 ${aci > Math.PI ? 1 : 0} 1 ${x1} ${y1}`;
    }
    baslangic += aci;
    return { ad: dm.ad, d };
  });
}

/**
 * Dilimler arasina 2 px'lik zemin rengi ayirici (dataviz: dolgular arasinda bosluk). Her dilim baslangicinda
 * halka kalinligi boyunca bir dogru; tek dilimde ayirici yok. Ayni viewBox ve aci kurali (halkaYollari).
 */
export function halkaAyiricilari(dilimler, { r = 60, kalinlik = 18 } = {}) {
  if (!dilimler || dilimler.length < 2) return [];
  const pay = (d) => Number(d.tutar) > 0 ? Number(d.tutar) : (Number(d.yuzde) || 0);
  const toplam = dilimler.reduce((t, d) => t + pay(d), 0) || 1;
  const yuvar = (v) => Math.round(v * 1000) / 1000;
  const nokta = (a, rr) => [yuvar(r + rr * Math.sin(a)), yuvar(r - rr * Math.cos(a))];
  let a = 0;
  return dilimler.map((d) => {
    const [x1, y1] = nokta(a, r - kalinlik), [x2, y2] = nokta(a, r);
    a += (2 * Math.PI * pay(d)) / toplam;
    return { x1, y1, x2, y2 };
  });
}

/**
 * Halka dilimi ya da aciklama satiri dokununca nereye gidilir: "Kira" -> Kira paneli, "Faiz ve banka" -> Krediler,
 * digerleri -> Harcama paneli o ana kalemle suzulu ("Diğer" -> suzgecsiz, hepsi).
 */
export function halkaHedefi(ad) {
  if (ad === 'Kira') return { ekran: 'kira', kalem: null };
  if (ad === 'Faiz ve banka') return { ekran: 'krediler', kalem: null };
  return { ekran: 'harcama', kalem: ad === 'Diğer' ? null : ad };
}

// 'YYYY-MM-DD' -> gun sayisi (UTC; saat dilimi kaymasi yok)
function gunNo(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / GUN_MS : null;
}
// Haftanin Pazartesisi (gun sayisi). 1970-01-01 Persembe: (g + 3) % 7 = Pazartesiden uzaklik.
const pazartesi = (g) => g - ((g + 3) % 7);

function haftaBasligi(g) {
  const t = new Date(g * GUN_MS);
  return `${t.getUTCDate()} ${AYLAR[t.getUTCMonth()]} haftası`;
}

/**
 * satirlar: rapor_ana_sayfa yaklasan satirlari (vade tarihine gore sirali gelir). <= 10 satir: tek grup.
 * Daha fazlasi: Gecikti, Bu hafta, Gelecek hafta, sonra "<gun Ay> haftası" (hafta Pazartesi baslar).
 * Tarihsiz satirlar (normalde gelmez) en sona "Tarihsiz" grubuna gider.
 */
export function yaklasanGrupla(satirlar, bugun) {
  const liste = satirlar || [];
  if (liste.length <= 10) return [{ baslik: null, satirlar: liste }];
  const bu = gunNo(bugun);
  const buHafta = bu === null ? null : pazartesi(bu);
  const gruplar = [];
  const ekle = (baslik, s) => {
    let g = gruplar.find((x) => x.baslik === baslik);
    if (!g) gruplar.push((g = { baslik, satirlar: [] }));
    g.satirlar.push(s);
  };
  const gecikmis = [], tarihsiz = [], gelecek = [];
  for (const s of liste) {
    const g = gunNo(s.vade_tarihi);
    if (s.gecikti || (g !== null && bu !== null && g < bu)) gecikmis.push(s);
    else if (g === null) tarihsiz.push(s);
    else gelecek.push({ s, g });
  }
  gecikmis.forEach((s) => ekle('Gecikti', s));
  gelecek.sort((a, b) => a.g - b.g); // kararli: ayni gun girisi sirasini korur
  for (const { s, g } of gelecek) {
    const fark = buHafta === null ? null : pazartesi(g) - buHafta;
    ekle(fark === 0 ? 'Bu hafta' : fark === 7 ? 'Gelecek hafta' : haftaBasligi(pazartesi(g)), s);
  }
  tarihsiz.forEach((s) => ekle('Tarihsiz', s));
  return gruplar;
}

/** h: rapor_ana_sayfa.harcama -> "ödendi 1.234,50 TL · ödenecek 100,00 TL" */
export function harcamaAltSatiri(h) {
  return `ödendi ${Bicim.paraStr(h.odenen)} · ödenecek ${Bicim.paraStr(h.odenecek)}`;
}

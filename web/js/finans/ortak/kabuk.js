// Finans kabugu: acilis, giris, yonetici denetimi, alt gezinti (Ana sayfa / Paneller) ve sezon secimi.
// Her ekran modulu `export const ekran = { ad, goster(kapsayici) }` verir.
import { el, bosalt, hataKutusu, yukleniyor, bildirim, acikKatmanlariKapat } from './ui.js';
import { girisBaglantisiGonder, oturumuAl, cikis, yoneticiMi, MOCK } from './oturum.js';
import { veriOrtak } from './veri-ortak.js';
import { durum } from './durum.js';
import { Bicim } from './bicim.js';

// modul: yol DOSYA GOVDESINDE literal olmali (test: ui-uyum "kabuk her ekran modulu icin literal yol").
export const EKRANLAR = [
  { kod: 'ana', ad: 'Ana sayfa', grup: 'ana', modul: '../rapor/ekran-ana.js' },
  { kod: 'harcama', ad: 'Harcama', grup: 'panel', panel: 'Harcama', modul: '../defter/ekran-harcama.js' },
  { kod: 'kalemler', ad: 'Kalemler', grup: 'panel', panel: 'Harcama', modul: '../defter/ekran-kalemler.js' },
  { kod: 'envanter', ad: 'Envanter', grup: 'panel', panel: 'Stok', modul: '../ekran-envanter.js' },
  { kod: 'kira', ad: 'Kira', grup: 'panel', panel: 'Kira', modul: '../ekran-kira.js' },
  { kod: 'satislar', ad: 'Satışlar', grup: 'panel', panel: 'Satış ve destek', modul: '../ekran-satislar.js' },
  { kod: 'gelirler', ad: 'Gelirler', grup: 'panel', panel: 'Satış ve destek', modul: '../defter/ekran-gelirler.js' },
  { kod: 'krediler', ad: 'Krediler', grup: 'panel', panel: 'Kredi', modul: '../ekran-krediler.js' },
  { kod: 'maliyet', ad: 'Maliyet', grup: 'panel', panel: 'Kâr-zarar', modul: '../ekran-maliyet.js' },
  { kod: 'nakit', ad: 'Nakit', grup: 'panel', panel: 'Nakit ve cari', modul: '../rapor/ekran-nakit.js' },
  { kod: 'cari', ad: 'Cari', grup: 'panel', panel: 'Nakit ve cari', modul: '../rapor/ekran-cari.js' },
];
// Eski adresler (yer imleri): yonlendirme, Geri dugmesi sekmeyip durmasin diye replaceState.
const YONLENDIR = { durum: 'ana', ozet: 'ana', odemeler: 'nakit', alimlar: 'harcama', girdiler: 'kalemler' };
const PANELLER = { kod: 'paneller', ad: 'Paneller' };
const ALT_BAR = ['ana', 'paneller'];
const ANA_EKRAN = 'ana';
const YOK_MESAJI = 'Bu ekran henüz hazır değil.';
const MODUL_YOK = /Failed to fetch|Importing a module script failed|error loading dynamically|404|Cannot find module/i;

const $ = (id) => document.getElementById(id);
const bolumGoster = (ad) => {
  for (const b of ['giris-bolumu', 'yetkisiz-bolumu', 'uygulama-bolumu', 'acilis-bolumu']) $(b).hidden = b !== ad;
};

let aktifKod = null;
let ekranSayaci = 0;

const ekranBul = (kod) => (kod === PANELLER.kod ? PANELLER : EKRANLAR.find((e) => e.kod === kod));

function panellerEkrani(kap) {
  const gruplar = new Map();
  for (const e of EKRANLAR.filter((x) => x.grup === 'panel')) {
    if (!gruplar.has(e.panel)) gruplar.set(e.panel, []);
    gruplar.get(e.panel).push(e);
  }
  for (const [ad, liste] of gruplar) {
    kap.append(el('section', { class: 'panel-grup' }, el('h2', {}, ad),
      liste.map((e) => el('a', { class: 'panel-satiri', href: '#' + e.kod }, e.ad))));
  }
}

function altBariIsaretle(kod) {
  const e = ekranBul(kod);
  const aktif = e && e.grup === 'panel' ? PANELLER.kod : kod;
  for (const d of document.querySelectorAll('#alt-bar button')) {
    if (d.dataset.kod === aktif) d.setAttribute('aria-current', 'page'); else d.removeAttribute('aria-current');
  }
}

async function ekranAc(kod) {
  if (YONLENDIR[kod]) kod = YONLENDIR[kod];
  if (!ekranBul(kod)) kod = ANA_EKRAN;
  const e = ekranBul(kod);
  // Ekran degisiyorsa eski ekranin acik alt sayfasi/iletisim kutusu kapanir (Geri tusu, adres, Paneller).
  if (kod !== aktifKod) acikKatmanlariKapat();
  // Harcama suzgeci yalniz ana sayfa halkasindan gelince korunur; Paneller/adres ile gelince "Hepsi".
  if (kod === 'harcama' && kod !== aktifKod && !durum.harcamaKalemiKoru) durum.harcamaKalemi = null;
  durum.harcamaKalemiKoru = false;
  aktifKod = kod;
  if (location.hash.slice(1) !== kod) history.replaceState(null, '', location.pathname + location.search + '#' + kod);
  $('ekran-adi').textContent = e.ad;
  altBariIsaretle(kod);
  const kap = bosalt($('ekran'));
  const bu = ++ekranSayaci;
  if (kod === PANELLER.kod) { panellerEkrani(kap); return; }
  kap.append(yukleniyor());
  try {
    let modul;
    try { modul = await import(e.modul); }
    catch (hata) {
      if (MODUL_YOK.test(hata.message)) {
        if (bu === ekranSayaci) bosalt(kap).append(el('p', { class: 'bos' }, YOK_MESAJI));
        return;
      }
      throw hata;
    }
    if (bu !== ekranSayaci) return;
    bosalt(kap);
    await modul.ekran.goster(kap);
  } catch (hata) {
    if (bu === ekranSayaci) bosalt(kap).append(hataKutusu(hata));
  }
}

/** Gecerli ekrani yeniden cizer (kayittan sonra). */
export function yenile() { return ekranAc(aktifKod); }
export const kabuk = { basla: () => basla(), yenile };

function altBariKur() {
  const kap = bosalt($('alt-bar'));
  for (const kod of ALT_BAR) {
    kap.append(el('button', { type: 'button', 'data-kod': kod, onclick: () => { location.hash = '#' + kod; } }, ekranBul(kod).ad));
  }
}

async function sezonSeciciKur() {
  durum.sezonId = await veriOrtak.sezonGaranti(Bicim.bugunIso());
  durum.sezonlar = await veriOrtak.sezonlariListele();
  const secici = $('sezon-secici');
  bosalt(secici);
  for (const s of durum.sezonlar) secici.append(el('option', { value: s.id, selected: s.id === durum.sezonId }, s.ad));
  secici.onchange = () => { durum.sezonId = Number(secici.value); yenile(); };
}

async function uygulamayiAc() {
  altBariKur();
  try { await sezonSeciciKur(); } catch (e) { bildirim(e.message, 'hata'); }
  bolumGoster('uygulama-bolumu');
  await ekranAc(location.hash.slice(1));
}

function girisFormunuKur() {
  $('giris-formu').onsubmit = async (olay) => {
    olay.preventDefault();
    const eposta = $('giris-eposta').value.trim();
    const dugme = $('giris-dugmesi'), mesaj = $('giris-mesaji');
    mesaj.textContent = ''; mesaj.className = '';
    if (!eposta) { mesaj.textContent = 'E-posta adresini yaz.'; mesaj.className = 'hata'; return; }
    dugme.disabled = true;
    try {
      await girisBaglantisiGonder(eposta);
      mesaj.textContent = 'Giriş bağlantısı e-postana gönderildi. Postadaki bağlantıya dokun.';
    } catch (e) { mesaj.textContent = e.message; mesaj.className = 'hata'; }
    dugme.disabled = false;
  };
  for (const d of document.querySelectorAll('.cikis-dugmesi')) d.onclick = cikis;
}

export async function basla() {
  if (MOCK) $('mock-seridi').hidden = false;
  girisFormunuKur();
  bolumGoster('acilis-bolumu');
  let oturum;
  try { oturum = await oturumuAl(); }
  catch (e) { bolumGoster('giris-bolumu'); $('giris-mesaji').textContent = e.message; $('giris-mesaji').className = 'hata'; return; }
  if (!oturum) { bolumGoster('giris-bolumu'); return; }
  if (!(await yoneticiMi())) { bolumGoster('yetkisiz-bolumu'); return; }
  window.addEventListener('hashchange', () => {
    const kod = location.hash.slice(1);
    if (!$('uygulama-bolumu').hidden && kod !== aktifKod) ekranAc(kod);
  });
  await uygulamayiAc();
}

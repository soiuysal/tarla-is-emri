// Finans kabugu: acilis, giris, yonetici denetimi, alt gezinti (Ozet / Paneller), panel kutulari, geri baglantisi ve sezon secimi.
// Her ekran modulu `export const ekran = { ad, goster(kapsayici) }` verir.
import { el, bosalt, hataKutusu, yukleniyor, bildirim, onayIste, acikKatmanlariKapat } from './ui.js';
import { girisBaglantisiGonder, oturumuAl, cikis, yoneticiMi, MOCK } from './oturum.js';
import { veriOrtak } from './veri-ortak.js';
import { durum } from './durum.js';
import { Bicim } from './bicim.js';
import { PANELLER, panelBul, ustEkranSec, geriHedefi } from './gezinti.js';

// modul: yol DOSYA GOVDESINDE literal olmali (test: ui-uyum "kabuk her ekran modulu icin literal yol").
export const EKRANLAR = [
  { kod: 'ana', ad: 'Özet', modul: '../rapor/ekran-ana.js' },
  { kod: 'harcama', ad: 'Harcama', modul: '../defter/ekran-harcama.js' },
  { kod: 'kalemler', ad: 'Kalemler', modul: '../defter/ekran-kalemler.js' },
  { kod: 'envanter', ad: 'Envanter', modul: '../ekran-envanter.js' },
  { kod: 'kira', ad: 'Kira', modul: '../ekran-kira.js' },
  { kod: 'satislar', ad: 'Satışlar', modul: '../ekran-satislar.js' },
  { kod: 'gelirler', ad: 'Gelirler', modul: '../defter/ekran-gelirler.js' },
  { kod: 'krediler', ad: 'Krediler', modul: '../ekran-krediler.js' },
  { kod: 'maliyet', ad: 'Maliyet', modul: '../ekran-maliyet.js' },
  { kod: 'nakit', ad: 'Nakit', modul: '../rapor/ekran-nakit.js' },
  { kod: 'cari', ad: 'Cari', modul: '../rapor/ekran-cari.js' },
];
// Eski adresler (yer imleri): yonlendirme, Geri dugmesi sekmeyip durmasin diye replaceState.
const YONLENDIR = { durum: 'ana', ozet: 'ana', odemeler: 'nakit', alimlar: 'harcama', girdiler: 'kalemler' };
const PANEL_LISTESI = { kod: 'paneller', ad: 'Paneller' };
const ALT_BAR = ['ana', 'paneller'];
const ANA_EKRAN = 'ana';
const YOK_MESAJI = 'Bu ekran henüz hazır değil.';
const MODUL_YOK = /Failed to fetch|Importing a module script failed|error loading dynamically|404|Cannot find module/i;

const $ = (id) => document.getElementById(id);
const bolumGoster = (ad) => {
  for (const b of ['giris-bolumu', 'yetkisiz-bolumu', 'uygulama-bolumu', 'acilis-bolumu']) $(b).hidden = b !== ad;
};

let aktifKod = null;
let ustKod = null; // panel ekraninin geri hedefi: 'ana' | 'paneller' (gezinti.js)
let ekranSayaci = 0;

const ekranBul = (kod) => (kod === PANEL_LISTESI.kod ? PANEL_LISTESI : EKRANLAR.find((e) => e.kod === kod));
const SVG_NS = 'http://www.w3.org/2000/svg';

function simge(id) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', '#' + id);
  svg.append(use);
  return svg;
}

function panellerEkrani(kap) {
  kap.append(el('nav', { class: 'panel-kutulari', 'aria-label': 'Paneller' }, PANELLER.map((p) =>
    el('a', { class: 'panel-kutusu', href: '#' + p.kod },
      el('span', { class: 'panel-ikon' }, simge(p.ikon)),
      el('strong', { class: 'panel-adi' }, p.ad),
      el('span', { class: 'panel-notu' }, p.not)))),
  el('button', { type: 'button', class: 'cihazdan-cikis', onclick: cihazdanCik }, 'Bu cihazdan çıkış yap'));
}

async function cihazdanCik() {
  if (!(await onayIste('Bu cihazda finanstan çıkılsın mı? Yeniden girmek için e-postana gelen bağlantı gerekir.', 'Çıkış yap'))) return;
  try { await cikis(); } catch (e) { bildirim(e.message, 'hata'); }
}

/** Iki ekranli panelde ustte "Harcamalar | Kalemler" secimi. */
function panelGecisi(p, kod) {
  return el('nav', { class: 'panel-gecis', 'aria-label': p.ad }, p.ekranlar.map((e) =>
    el('a', { href: '#' + e.kod, 'aria-current': e.kod === kod ? 'page' : null }, e.ad)));
}

function ustBariKur(kod) {
  const p = panelBul(kod);
  $('ekran-adi').textContent = p ? p.ad : ekranBul(kod).ad;
  const g = geriHedefi(kod, ustKod);
  const bag = $('geri-baglantisi');
  bag.href = g.href;
  bag.setAttribute('aria-label', g.ad);
  bag.title = g.ad;
}

function altBariIsaretle(kod) {
  const aktif = panelBul(kod) ? PANEL_LISTESI.kod : kod;
  for (const d of document.querySelectorAll('#alt-bar button')) {
    if (d.dataset.kod === aktif) d.setAttribute('aria-current', 'page'); else d.removeAttribute('aria-current');
  }
}

async function ekranAc(kod) {
  if (YONLENDIR[kod]) kod = YONLENDIR[kod];
  if (!ekranBul(kod)) kod = ANA_EKRAN;
  const e = ekranBul(kod);
  if (kod !== aktifKod) ustKod = ustEkranSec(kod, aktifKod, ustKod);
  // Ekran degisiyorsa eski ekranin acik alt sayfasi/iletisim kutusu kapanir (Geri tusu, adres, Paneller).
  if (kod !== aktifKod) acikKatmanlariKapat();
  // Harcama suzgeci yalniz ana sayfa halkasindan gelince korunur; Paneller/adres ile gelince "Hepsi".
  if (kod === 'harcama' && kod !== aktifKod && !durum.harcamaKalemiKoru) durum.harcamaKalemi = null;
  durum.harcamaKalemiKoru = false;
  aktifKod = kod;
  if (location.hash.slice(1) !== kod) history.replaceState(null, '', location.pathname + location.search + '#' + kod);
  ustBariKur(kod);
  altBariIsaretle(kod);
  const p = panelBul(kod);
  const kok = bosalt($('ekran'));
  const bu = ++ekranSayaci;
  if (kod === PANEL_LISTESI.kod) { panellerEkrani(kok); return; }
  let kap = kok;
  if (p && p.ekranlar.length > 1) { kap = el('div'); kok.append(panelGecisi(p, kod), kap); }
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
  await sezonlariYenile();
}

/** Sezon listesini yeniden okur ve ust cubuktaki secimi korur (formda onceki sezon olusunca). */
export async function sezonlariYenile() {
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

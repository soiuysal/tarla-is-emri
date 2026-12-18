// Finans sayfasi: acilis, giris, yonetici denetimi, sekmeler, sezon secimi.
// Her ekran modulu `export const ekran = { ad, goster(kapsayici) }` verir ve sekme acilinca yuklenir.
import { el, bosalt, hataKutusu, yukleniyor, bildirim } from './ortak/ui.js';
import { girisBaglantisiGonder, oturumuAl, cikis, yoneticiMi, MOCK } from './ortak/oturum.js';
import { veri } from './veri.js';
import { veriOrtak } from './ortak/veri-ortak.js';
import { durum } from './ortak/durum.js';
import { Bicim } from './ortak/bicim.js';

const SEKMELER = [
  { kod: 'ozet', ad: 'Özet', modul: './ekran-ozet.js' },
  { kod: 'alimlar', ad: 'Alımlar', modul: './ekran-alimlar.js' },
  { kod: 'odemeler', ad: 'Ödemeler', modul: './ekran-odemeler.js' },
  { kod: 'girdiler', ad: 'Girdiler', modul: './ekran-girdiler.js' },
  { kod: 'envanter', ad: 'Envanter', modul: './ekran-envanter.js' },
  { kod: 'kira', ad: 'Kira', modul: './ekran-kira.js' },
  { kod: 'krediler', ad: 'Krediler', modul: './ekran-krediler.js' },
  { kod: 'satislar', ad: 'Satışlar', modul: './ekran-satislar.js' },
  { kod: 'maliyet', ad: 'Maliyet', modul: './ekran-maliyet.js' },
];

const $ = (id) => document.getElementById(id);
const bolumGoster = (ad) => {
  for (const b of ['giris-bolumu', 'yetkisiz-bolumu', 'uygulama-bolumu', 'acilis-bolumu']) $(b).hidden = b !== ad;
};

let aktifSekme = null;
let ekranSayaci = 0;

async function sekmeAc(kod) {
  const sekme = SEKMELER.find((s) => s.kod === kod) || SEKMELER[0];
  aktifSekme = sekme.kod;
  history.replaceState(null, '', location.pathname + location.search + '#' + sekme.kod);
  for (const d of document.querySelectorAll('#sekmeler button')) d.setAttribute('aria-selected', String(d.dataset.kod === sekme.kod));
  const kap = bosalt($('ekran'));
  kap.append(yukleniyor());
  const bu = ++ekranSayaci;
  try {
    let modul;
    try { modul = await import(sekme.modul); }
    catch (e) {
      if (/Failed to fetch|Importing a module script failed|error loading dynamically|404/i.test(e.message)) {
        if (bu === ekranSayaci) bosalt(kap).append(el('p', { class: 'bos' }, 'Bu ekran henüz hazır değil.'));
        return;
      }
      throw e;
    }
    if (bu !== ekranSayaci) return;
    bosalt(kap);
    await modul.ekran.goster(kap);
  } catch (e) {
    if (bu === ekranSayaci) bosalt(kap).append(hataKutusu(e));
  }
}

function sekmeleriKur() {
  const kap = bosalt($('sekmeler'));
  for (const s of SEKMELER) kap.append(el('button', { type: 'button', 'data-kod': s.kod, role: 'tab', onclick: () => sekmeAc(s.kod) }, s.ad));
}

async function sezonSeciciKur() {
  durum.sezonId = await veriOrtak.sezonGaranti(Bicim.bugunIso());
  durum.sezonlar = await veriOrtak.sezonlariListele();
  const secici = $('sezon-secici');
  bosalt(secici);
  for (const s of durum.sezonlar) secici.append(el('option', { value: s.id, selected: s.id === durum.sezonId }, s.ad));
  secici.onchange = () => { durum.sezonId = Number(secici.value); sekmeAc(aktifSekme); };
}

async function uygulamayiAc(oturum) {
  $('kullanici-eposta').textContent = oturum.eposta;
  sekmeleriKur();
  try { await sezonSeciciKur(); } catch (e) { bildirim(e.message, 'hata'); }
  bolumGoster('uygulama-bolumu');
  await sekmeAc(location.hash.slice(1) || 'ozet');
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

async function basla() {
  if (MOCK) $('mock-seridi').hidden = false;
  girisFormunuKur();
  bolumGoster('acilis-bolumu');
  let oturum;
  try { oturum = await oturumuAl(); }
  catch (e) { bolumGoster('giris-bolumu'); $('giris-mesaji').textContent = e.message; $('giris-mesaji').className = 'hata'; return; }
  if (!oturum) { bolumGoster('giris-bolumu'); return; }
  if (!(await yoneticiMi())) { bolumGoster('yetkisiz-bolumu'); return; }
  await uygulamayiAc(oturum);
}

window.addEventListener('hashchange', () => {
  const kod = location.hash.slice(1);
  if (!$('uygulama-bolumu').hidden && kod && kod !== aktifSekme) sekmeAc(kod);
});

basla();

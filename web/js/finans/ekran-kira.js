// Kira: mal sahibi bazli ozet (kira_ozeti), satirdan sozlesme ve odemeler, "Odeme gir".
import { el, bosalt, iletisim, alan, tablo, bildirim } from './ortak/ui.js';
import { muhatapSecici } from './muhatap.js';
import { kisiSuzgeci } from './ortak/kisi-suzgec.js';
import { veri } from './veri.js';
import { veriOrtak } from './ortak/veri-ortak.js';
import { durum } from './ortak/durum.js';
import { Bicim } from './ortak/bicim.js';
import { kiraDurumu, kiraSozlesmesiDogrula, kiraOdemesiDogrula, dekarBasiKira, kiraListesiOzeti } from './kira-hesap.js';

const TUR_AD = { kira: 'Kira', muvafakatname: 'Muvafakatname' };
const YONTEMLER = { nakit: 'Nakit', havale: 'Havale/EFT', kart: 'Kart', cek: 'Çek', urunle: 'Ürünle (ürün karşılığı)' };
const para = (n) => (n == null ? 'Belirsiz' : Bicim.paraStr(n));
const tlDa = (n) => (n == null ? '-' : `${Bicim.sayiStr(n, 0)} TL`);

export const ekran = {
  ad: 'Kira',
  async goster(kap) {
    const ciz = (liste) => {
      const o = kiraListesiOzeti(liste);
      const kalin = (x) => el('strong', {}, x);
      bosalt(kap).append(
        el('div', { class: 'arac-cubugu' }, el('button', { type: 'button', class: 'dugme birincil', onclick: () => sozlesmeFormu(yenile) }, '+ Yeni sözleşme')),
        liste.length
          ? tablo(['Mal sahibi', 'Alan (da)', 'TL/da', 'Anlaşılan', 'Ödenen', 'Kalan', 'Durum', 'Bitiş', ''], [
            ...liste.map((k) => [
              el('a', { href: '#', onclick: (e) => { e.preventDefault(); ayrinti(k, yenile); } }, k.sahip), Bicim.sayiStr(k.kira_alani_da, 1), tlDa(dekarBasiKira(k)),
              para(k.anlasilan_tutar), Bicim.paraStr(k.odenen), para(k.kalan),
              durumRozeti(k),
              el('span', {}, k.en_yakin_bitis ? Bicim.tarihStr(k.en_yakin_bitis) + ' ' : '', k.bitis_uyarisi ? el('span', { class: 'rozet sari' }, 'Bitiyor') : null),
              el('button', { type: 'button', class: 'dugme kucuk', onclick: () => ayrinti(k, yenile) }, 'Düzenle')]),
            [kalin('Toplam'), kalin(Bicim.sayiStr(o.alan, 1)), '', kalin(Bicim.paraStr(o.anlasilan)),
              kalin(Bicim.paraStr(o.odenen)), kalin(para(o.kalan)), '', '', ''],
            [kalin('Ortalama'), kalin(Bicim.sayiStr(o.ortalamaAlan, 1)), kalin(tlDa(o.dekarBasi)), kalin(o.ortalamaKira == null ? '-' : Bicim.paraStr(o.ortalamaKira)),
              '', '', '', '', '']], { sagaYasla: [1, 2, 3, 4, 5] })
          : el('p', { class: 'bos' }, 'Bu sezonda kira kaydı yok.'),
        el('p', { class: 'ipucu' }, 'Alan, tarlanın işlenen alanıdır (ÇKS beyanı değil); hisseli yerlerde payı kadar. TL/da = anlaşılan kira ÷ alan. '
          + 'Ortalama satırı: mal sahibi başına alan, mal sahibi başına anlaşılan kira ve dekar başı ortalama kira; ortalamalar yalnız tutarı belli mal sahiplerinden'
          + (o.belirsizSayi ? ` (${o.belirsizSayi} mal sahibinin tutarı belirsiz, ortalamaya girmez).` : '.')),
        el('p', { class: 'ipucu' }, 'Anlaşılan tutarı belirsiz (muvafakatname) sözleşmeler "Belirsiz" görünür ve kalan hesabına girmez. "Düzenle" ile sözleşme ve ödemeleri görür, değiştirir ya da iptal edersin. Durum, ödemelerden kendiliğinden hesaplanır.'));
    };
    const yenile = async () => ciz(await veri.kiraOzeti(durum.sezonId));
    ciz(await veri.kiraOzeti(durum.sezonId));
  },
};

async function ayrinti(k, yenile) {
  const sozlesmeler = await veri.kiraSozlesmeleri(durum.sezonId, k.muhatap_id);
  if (!sozlesmeler.length) return;
  // Her degisiklikten sonra ozet ve bu pencere taze veriyle yeniden acilir.
  const tazele = async () => { await yenile(); kapat(); await ayrinti(k, yenile); };
  const govde = el('div', {}, sozlesmeler.map((s) => el('div', { class: 'kalem' },
    el('strong', {}, `${TUR_AD[s.tur] || s.tur} — ${Bicim.tarihStr(s.baslangic)} / ${Bicim.tarihStr(s.bitis)}`),
    el('div', {}, `Anlaşılan: ${para(s.anlasilan_tutar)}`),
    s.notlar ? el('div', { class: 'ipucu' }, s.notlar) : null,
    s.odemeler.length ? tablo(['Tarih', 'Tutar', 'Yöntem', ''], s.odemeler.map((o) => [Bicim.tarihStr(o.tarih), Bicim.paraStr(o.tutar), YONTEMLER[o.yontem] || o.yontem,
      el('span', {},
        el('button', { type: 'button', class: 'dugme kucuk', onclick: () => odemeDuzenleFormu(o, tazele) }, 'Düzenle'), ' ',
        el('button', { type: 'button', class: 'dugme kucuk tehlike', onclick: async () => {
          if (!confirm('Bu ödeme iptal edilsin mi?')) return;
          try { await veri.kiraOdemeIptal(o.id); await tazele(); bildirim('Ödeme iptal edildi.'); } catch (e) { bildirim(e.message, 'hata'); }
        } }, 'İptal'))]), { sagaYasla: [1] }) : el('p', { class: 'bos' }, 'Ödeme yok.'),
    el('div', { class: 'arac-cubugu' },
      el('button', { type: 'button', class: 'dugme kucuk birincil', onclick: () => odemeFormu(k, s, tazele) }, 'Ödeme gir'),
      el('button', { type: 'button', class: 'dugme kucuk', onclick: () => tutarFormu(s, tazele) }, 'Anlaşılan tutarı değiştir'),
      el('button', { type: 'button', class: 'dugme kucuk', onclick: () => sozlesmeDuzenleFormu(s, tazele) }, 'Sözleşmeyi düzenle'),
      el('button', { type: 'button', class: 'dugme kucuk tehlike', onclick: async () => {
        if (s.odemeler.length) { bildirim('Önce bu sözleşmenin ödemelerini iptal et.', 'hata'); return; }
        if (!confirm('Bu sözleşme iptal edilsin mi? Kayıt silinmez ama toplamlardan çıkar.')) return;
        try { await veri.kiraSozlesmesiIptal(s.id); await tazele(); bildirim('Sözleşme iptal edildi.'); } catch (e) { bildirim(e.message, 'hata'); }
      } }, 'Sözleşmeyi iptal et')))));
  const { kapat } = iletisim(`Kira — ${k.sahip}`, govde, [{ ad: 'Kapat', tur: 'birincil' }]);
}

function odemeDuzenleFormu(o, tazele) {
  const tarih = el('input', { type: 'date', value: o.tarih }), tutar = el('input', { type: 'number', step: '0.01', min: '0.01', value: o.tutar });
  const yontem = el('select', {}, Object.entries(YONTEMLER).map(([a, b]) => el('option', { value: a, selected: a === o.yontem }, b)));
  iletisim('Ödemeyi düzenle', el('div', {}, alan('Tarih', tarih), alan('Tutar (TL)', tutar), alan('Yöntem', yontem)), [
    { ad: 'Vazgeç' },
    { ad: 'Kaydet', tur: 'birincil', tikla: async () => {
      const yeni = { tarih: tarih.value, tutar: Number(tutar.value), yontem: yontem.value };
      const hata = kiraOdemesiDogrula(yeni);
      if (hata) throw new Error(hata);
      await veri.kiraOdemeGuncelle(o.id, yeni);
      await tazele(); bildirim('Ödeme güncellendi.');
    } },
  ]);
}

function sozlesmeDuzenleFormu(s, tazele) {
  const tur = el('select', {}, Object.entries(TUR_AD).map(([a, b]) => el('option', { value: a, selected: a === s.tur }, b)));
  const bas = el('input', { type: 'date', value: s.baslangic || '' }), bit = el('input', { type: 'date', value: s.bitis || '' });
  const not = el('textarea', { rows: '3' }, s.notlar || '');
  iletisim('Sözleşmeyi düzenle', el('div', {}, alan('Tür', tur), el('div', { class: 'iki-sutun' }, alan('Başlangıç', bas), alan('Bitiş', bit)), alan('Not', not)), [
    { ad: 'Vazgeç' },
    { ad: 'Kaydet', tur: 'birincil', tikla: async () => {
      const yeni = { tur: tur.value, baslangic: bas.value, bitis: bit.value, notlar: not.value.trim() };
      const hata = kiraSozlesmesiDogrula(yeni);
      if (hata) throw new Error(hata);
      await veri.kiraSozlesmesiGuncelle(s.id, yeni);
      await tazele(); bildirim('Sözleşme güncellendi.');
    } },
  ]);
}

function durumRozeti(k) {
  const d = kiraDurumu(k);
  return el('span', { class: 'rozet ' + d.renk }, d.ad);
}

function odemeFormu(k, s, yenile) {
  const tarih = el('input', { type: 'date', value: Bicim.bugunIso() }), tutar = el('input', { type: 'number', step: '0.01', min: '0.01' });
  const yontem = el('select', {}, Object.entries(YONTEMLER).map(([a, b]) => el('option', { value: a }, b)));
  iletisim(`Kira ödemesi — ${k.sahip}`, el('div', {}, alan('Tarih', tarih), alan('Tutar (TL)', tutar), alan('Yöntem', yontem)), [
    { ad: 'Vazgeç' },
    { ad: 'Kaydet', tur: 'birincil', tikla: async () => {
      const t = Number(tutar.value);
      if (!(t > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
      await veri.kiraOdemeEkle(s.id, tarih.value, t, yontem.value);
      await yenile(); bildirim('Ödeme kaydedildi.');
    } },
  ]);
}

function tutarFormu(s, yenile) {
  const tutar = el('input', { type: 'number', step: '0.01', min: '0', value: s.anlasilan_tutar ?? '' });
  iletisim('Anlaşılan tutar', el('div', {}, alan('Anlaşılan kira (TL)', tutar, 'Boş bırakırsan tutar belirsiz kalır (örn. muvafakatname).')), [
    { ad: 'Vazgeç' },
    { ad: 'Kaydet', tur: 'birincil', tikla: async () => {
      await veri.kiraTutariniGuncelle(s.id, tutar.value === '' ? null : Number(tutar.value));
      await yenile(); bildirim('Tutar güncellendi.');
    } },
  ]);
}

async function sozlesmeFormu(yenile) {
  const [muhataplar, tarlalar] = await Promise.all([veriOrtak.muhatapListele(), veri.tarlalariListele()]);
  const sahip = await muhatapSecici(muhataplar, kisiSuzgeci('mal_sahibi').varsayilanTur, kisiSuzgeci('mal_sahibi').suz, 'Muhatap', { hepsiniGoster: true });
  const tur = el('select', {}, Object.entries(TUR_AD).map(([k, v]) => el('option', { value: k }, v)));
  const tutar = el('input', { type: 'number', step: '0.01', min: '0' });
  const bas = el('input', { type: 'date', value: durum.sezonlar.find((x) => x.id === durum.sezonId)?.baslangic || '' });
  const bit = el('input', { type: 'date', value: durum.sezonlar.find((x) => x.id === durum.sezonId)?.bitis || '' });
  const satirlar = [];
  const kap = el('div', {});
  const satirEkle = () => {
    const sec = el('select', {}, [el('option', { value: '' }, '— tarla —'), ...tarlalar.map((t) => el('option', { value: t.id }, `${t.ad} (${Bicim.sayiStr(t.alan_da, 1)} da)`))]);
    const da = el('input', { type: 'number', step: '0.01', min: '0', placeholder: 'Kira alanı (da)' });
    sec.addEventListener('change', () => { const t = tarlalar.find((x) => x.id === Number(sec.value)); if (t && !da.value) da.value = t.alan_da; });
    const satir = { sec, da, kok: el('div', { class: 'iki-sutun' }, alan('Tarla', sec), alan('Kira alanı (da)', da)) };
    satirlar.push(satir); kap.append(satir.kok);
  };
  satirEkle();
  iletisim('Yeni kira sözleşmesi', el('div', {}, sahip.alan, alan('Tür', tur), alan('Anlaşılan tutar (TL, boş = belirsiz)', tutar),
    el('div', { class: 'iki-sutun' }, alan('Başlangıç', bas), alan('Bitiş', bit)), el('h3', { class: 'alt-baslik' }, 'Tarlalar'), kap,
    el('button', { type: 'button', class: 'dugme kucuk', onclick: satirEkle }, '+ Tarla ekle')), [
    { ad: 'Vazgeç' },
    { ad: 'Kaydet', tur: 'birincil', tikla: async () => {
      const muhatapId = await sahip.degerAl();
      if (!muhatapId) throw new Error('Mal sahibi seçilmeli.');
      const secili = satirlar.filter((r) => r.sec.value).map((r) => ({ tarla_id: Number(r.sec.value), kira_alani_da: Number(r.da.value) }));
      if (!secili.length || secili.some((t) => !(t.kira_alani_da > 0))) throw new Error('En az bir tarla ve kira alanı (da) girilmeli.');
      await veri.kiraSozlesmesiEkle(durum.sezonId, { muhatap_id: muhatapId, tur: tur.value, anlasilan_tutar: tutar.value === '' ? null : Number(tutar.value), baslangic: bas.value, bitis: bit.value }, secili);
      await yenile(); bildirim('Sözleşme kaydedildi.');
    } },
  ]);
}

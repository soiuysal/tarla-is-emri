// Harcama paneli: sezonun alimlari, ana kalem suzgeci (durum.harcamaKalemi), ayrinti (kalemler, odemeler, vade kiyasi),
// Duzenle (harcamaGirAc) ve Iptal et. Suzgec secimi ana sayfa halkasindan da gelir.
import { el, bosalt, iletisim, tablo, bildirim, hataKutusu, onayIste, vadeRozeti, ODEME_SEKLI_AD } from '../ortak/ui.js';
import { Bicim } from '../ortak/bicim.js';
import { durum } from '../ortak/durum.js';
import { veri } from '../veri.js';
import { defterVeri } from './veri-defter.js';
import { iptalOnayMetni } from '../rapor/durum-hesap.js';
import { harcamaGirAc } from './harcama-gir.js';
import { anaKalemSecenekleri, harcamaSuz, kanalRozeti, vadeMetni, kalemAdi } from './harcama-liste-hesap.js';

/** Acilis hatasi yakalanir (yakalanmamis reddetme olmasin). */
function harcamaAc(secenek, sonra) { return harcamaGirAc(secenek, sonra).catch((e) => bildirim(e.message || 'Harcama açılamadı.', 'hata')); }

export const ekran = {
  ad: 'Harcama',
  async goster(kap) {
    bosalt(kap).append(el('div', { class: 'yukleniyor' }, 'Yükleniyor…'));
    let alimlar, form;
    try { [alimlar, form] = await Promise.all([veri.alimlariListele(durum.sezonId), defterVeri.harcamaFormuVerisi()]); }
    catch (e) { bosalt(kap).append(hataKutusu(e)); return; }
    const adlar = new Map(form.muhataplar.map((m) => [m.id, m.ad]));
    const yenile = () => ekran.goster(kap);
    const ciz = () => {
      const secenekler = anaKalemSecenekleri(alimlar, form.kategoriler, durum.harcamaKalemi);
      const liste = harcamaSuz(alimlar, form.kategoriler, durum.harcamaKalemi);
      const cip = (kod, ad) => el('button', { type: 'button', class: 'hg-cip' + ((durum.harcamaKalemi ?? null) === kod ? ' secili' : ''),
        onclick: () => { durum.harcamaKalemi = kod; ciz(); } }, ad);
      bosalt(kap).append(
        el('div', { class: 'baslik-satiri' }, el('h2', {}, 'Harcama'),
          el('button', { type: 'button', class: 'dugme birincil', onclick: () => harcamaAc({}, yenile) }, '+ Harcama gir')),
        el('div', { class: 'hg-cipler' }, cip(null, 'Hepsi'), ...secenekler.map((s) => cip(s, s))),
        liste.length
          ? el('ul', { class: 'hl-liste' }, liste.map((a) => harcamaSatiri(a, adlar, () => ayrinti(a, adlar, yenile))))
          : el('p', { class: 'bos' }, durum.harcamaKalemi ? `Bu sezonda ${durum.harcamaKalemi} harcaması yok.` : 'Bu sezonda henüz harcama yok.'));
    };
    ciz();
  },
};

/** Telefonda tasmayan kart satiri: ust satir ne + tutar, alt satir tarih · kimden · kanal + borc durumu. Dokununca ayrinti. */
function harcamaSatiri(a, adlar, ac) {
  const borc = a.odeme_sekli === 'urunle' ? el('span', {}, `${Bicim.sayiStr(a.urun_borcu_kg || 0, 0)} kg ürün`)
    : a.borc > 0 ? el('span', {}, `Borç ${Bicim.paraStr(a.borc)} `, vadeRozeti(a.vade_durumu), vadeMetni(a) ? el('small', {}, ` ${vadeMetni(a)}`) : null)
      : vadeRozeti('odendi');
  return el('li', {}, el('button', { type: 'button', class: 'hl-satir', onclick: ac },
    el('strong', { class: 'hl-ne' }, a.ozet || '(kalemsiz)'),
    el('span', { class: 'hl-tutar' }, Bicim.paraStr(a.odenecek_toplam)),
    el('span', { class: 'hl-alt' }, [Bicim.tarihStr(a.tarih), a.muhatap_ad, kanalRozeti(a, adlar)].filter(Boolean).join(' · ')),
    el('span', { class: 'hl-borc' }, borc)));
}

function kiyasKutusu(r) {
  const vadeli = r.vadeli_ek_maliyet ?? r.vadeli, pesin = r.pesin_ek_maliyet ?? r.pesin, fark = r.fark;
  return el('div', { class: 'uyari kiyas-kutusu' },
    el('div', {}, `Vadeli ek maliyet: ${Bicim.paraStr(vadeli)}`), el('div', {}, `Peşin ek maliyet: ${Bicim.paraStr(pesin)}`),
    el('strong', {}, fark >= 0 ? `Vade, peşinden ${Bicim.paraStr(fark)} pahalı.` : `Vade, peşinden ${Bicim.paraStr(-fark)} avantajlı.`));
}

async function ayrinti(a, adlar, yenile) {
  let kalemler, odemeler, kiyas = null;
  try { [kalemler, odemeler] = await Promise.all([veri.alimKalemleri(a.alim_id), veri.odemeleriListele(a.alim_id)]); }
  catch (e) { bildirim(e.message || 'Harcama açılamadı.', 'hata'); return; }
  if (a.odeme_sekli === 'vadeli') { try { kiyas = await veri.vadeKiyasi(a.alim_id); } catch { kiyas = null; } }
  const rozet = kanalRozeti(a, adlar);
  const govde = el('div', {},
    el('p', {}, `${Bicim.tarihStr(a.tarih)} · ${a.muhatap_ad} · ${ODEME_SEKLI_AD[a.odeme_sekli] || a.odeme_sekli}`, rozet ? [' · ', el('strong', {}, rozet)] : null, vadeMetni(a) ? ` · ${vadeMetni(a)}` : null),
    tablo(['Kalem', 'Ne için', 'Miktar', 'Tutar'], kalemler.map((k) => [
      kalemAdi(k) || '-', k.gider_kategorileri?.ad || '-', k.miktar != null ? `${Bicim.sayiStr(k.miktar, 2)} ${k.birim || ''}` : '', Bicim.paraStr(k.tutar)]), { sagaYasla: [2, 3] }),
    a.vade_faizi > 0 ? el('p', {}, `Vade farkı: ${Bicim.paraStr(a.vade_faizi)} — ödenecek toplam: ${Bicim.paraStr(a.odenecek_toplam)}`) : null,
    el('h2', {}, 'Ödemeler'),
    odemeler.length ? tablo(['Tarih', 'Tutar', 'Yöntem', ''], odemeler.map((o) => [Bicim.tarihStr(o.tarih), Bicim.paraStr(o.tutar), o.yontem,
      // Pesin kayitta odeme alimdan ayrilmaz ("Harcamayi iptal et" ikisini birlikte iptal eder); digerlerinde islem tek parca iptal edilir (Cari ile ayni).
      a.islem_no ? null : el('button', { type: 'button', class: 'dugme kucuk tehlike', onclick: async () => {
        if (!(await onayIste(iptalOnayMetni({ yon: 'cikis' }), 'İptal et'))) return;
        try { await (o.islem_no ? defterVeri.islemIptal(o.islem_no) : veri.odemeIptal(o.id)); pencere.kapat(); bildirim('Ödeme iptal edildi.'); await yenile(); } catch (e) { bildirim(e.message, 'hata'); }
      } }, 'İptal')]), { sagaYasla: [1] }) : el('p', { class: 'bos' }, 'Ödeme yok.'),
    kiyas ? kiyasKutusu(kiyas) : null);
  const pencere = iletisim('Harcama ayrıntısı', govde, [
    { ad: 'Harcamayı iptal et', tur: 'tehlike', tikla: async () => {
      if (!(await onayIste(odemeler.length ? 'Bu harcamanın ödemeleri var; iptal edilirse ödemeler de toplamlardan çıkar. İptal edilsin mi?' : 'Bu harcama iptal edilsin mi?', 'İptal et'))) return false;
      await (a.islem_no ? defterVeri.islemIptal(a.islem_no) : veri.alimIptal(a.alim_id)); bildirim('Harcama iptal edildi.'); await yenile();
    } },
    { ad: 'Düzenle', tikla: async () => { harcamaAc({ alimId: a.alim_id }, yenile); } },
    { ad: 'Kapat', tur: 'birincil' },
  ]);
}

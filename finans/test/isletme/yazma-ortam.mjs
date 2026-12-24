// Ayni adimi iki yerde calistirir: Apps Script'in gercek kodu (sahte Sheet, doPost) ve veritabani (api.yaz).
// Her adimdan sonra yanit, herkesin durum'u ve islem kayitlari ayni olmali; zamanlar 5 saniye payla.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { randomUUID } from 'node:crypto';
import { sor } from '../yardimci.mjs';
import { vtOrtam, servis, AUTH, KIMLIK, d } from './isletme-ortam.mjs';

export const ISLEM = () => randomUUID();
const ZAMAN = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/;
/** Anahtar ve degerler ayni; iki taraf da zamansa 5 saniye fark kabul. */
export function yakinEsit(a, b, yol) {
  if (typeof a === 'string' && typeof b === 'string' && ZAMAN.test(a) && ZAMAN.test(b)) {
    return assert.ok(Math.abs(Date.parse(a + 'Z') - Date.parse(b + 'Z')) <= 5000, `${yol}: ${a} / ${b}`);
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), yol);
    for (const k of Object.keys(b)) yakinEsit(a[k], b[k], yol + '.' + k);
    return undefined;
  }
  return assert.deepEqual(a, b, yol);
}

export async function yazmaOrtami(secenek) {
  const ort = await vtOrtam(secenek);
  const { o, db, oku } = ort, g = o.g;
  g.PropertiesService.getScriptProperties().setProperty('YONETICI_TOKEN', 'gizli-token-Yonetici');
  g.ContentService = { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType: () => s }) };
  g.CacheService = { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) };
  g.Logger = { log(s) { ort.gunluk.push(s); } };
  g.Utilities.getUuid = randomUUID;
  g.Utilities.parseDate = (s) => new o.GDate(s.replace(' ', 'T') + ':00+03:00');
  g.aynaEylemSonrasi_ = () => {};       // Supabase kopyasina itme ve tamamlanma havasi bu testin konusu degil
  g.tamamlamaHavasiKaydet_ = () => {};
  ort.gunluk = [];
  const apps = (ad, eylem, p) => JSON.parse(g.doPost({ postData: { contents: JSON.stringify({ ...p, action: eylem, token: 'gizli-token-' + ad }) } }));
  const vt = (ad, eylem, p) => oku(ad, 'yaz($1, $2)', [eylem, JSON.stringify(p)]);

  const izle = async (ad) => {
    for (const kim of ['Yonetici', 'Hakkı', 'Ali']) {
      const a = d(g.eylemDurum_({ tumu: '1' }, KIMLIK(kim))), v = await oku(kim, 'durum(p_tumu => true)');
      for (const y of [a, v]) for (const k of ['sunucu_zamani', 'kopya_guncel', 'kayit_yeri', 'sheet_url']) delete y[k];
      for (const y of [a, v]) y.konumlar.sort((x, z) => (x.sofor < z.sofor ? -1 : 1)); // sira anlamsiz
      a.is_emirleri.forEach((i) => { if (i.ilerleme_yuzde !== '') i.ilerleme_yuzde = Number(i.ilerleme_yuzde); });
      yakinEsit(v, a, `${ad} > durum ${kim}`);
    }
    const [b, ...s] = o.sayfalar.Kayitlar.d;
    const kayit = (r) => Object.fromEntries(['is_id', 'sofor', 'eylem', 'onceki_durum', 'yeni_durum', 'deger', 'istemci_islem_id'].map((k) => [k, String(r(k) ?? '')]));
    const a = s.map((r) => kayit((k) => r[b.indexOf(k)])), v = (await servis(db, 'arsiv_oku', { p_ciftlik_kod: 'pilot', p_sekme: 'Kayitlar' })).satirlar.map((r) => kayit((k) => r[k]));
    assert.deepEqual(v.slice(-12), a.slice(-12), ad + ' > kayitlar');
    assert.equal(v.length, a.length, ad + ' > kayit sayisi');
  };
  // Makine sekmeleri satir satir (Sheet'te elle bos birakilan onay kutusu varsayilaniyla esit).
  const METIN = (k, h) => {
    let v = h instanceof o.GDate ? new Date(h.getTime() + 3 * 3600000).toISOString().slice(0, 19) : String(h ?? '').replace(/^'/, '');
    if (/^(tarih|sigorta_bitis|garanti_bitis|muayene_bitis)$/.test(k)) v = v.slice(0, 10);
    if (k === 'zaman') v = v.slice(0, 15);
    if (k === 'kisiler') v = v.replace(/\n\n/g, '\n');
    if (v === '') v = { aktif: 'Evet', sofor_gorebilir: 'Hayır' }[k] ?? '';
    return v;
  };
  const makineIzle = async (ad) => {
    for (const s of ['Makineler', 'Servisler', 'Saat_Okumalari', 'Bakim_Planlari', 'Bakim_Kayitlari', 'Makine_Belgeleri', 'Is_Makineleri']) {
      const [b, ...satirlar] = o.sayfalar[s].d;
      const v = (await servis(db, 'arsiv_oku', { p_ciftlik_kod: 'pilot', p_sekme: s })).satirlar;
      const cevir = (al) => Object.fromEntries(b.map((k) => [k, METIN(k, al(k))]));
      const ap = satirlar.map((r) => cevir((k) => r[b.indexOf(k)])), vp = v.map((r) => cevir((k) => r[k]));
      ap.forEach((r, i) => { if (r.zaman === '' && vp[i]) vp[i].zaman = ''; }); // Sheet'te bos zaman aktarmada aktarma ani olur
      assert.deepEqual(vp, ap, ad + ' > ' + s);
    }
    const a = d(g.eylemMakineListesi_()), v = await oku('Yonetici', 'makine_listesi()');
    delete v.kopya_guncel; delete v.kayit_yeri;
    a.makineler.forEach((m) => { delete m.foto; for (const k of ['ad', 'marka', 'model', 'ekipman_turu']) m[k] = METIN(k, m[k]); m.aktif = METIN('aktif', m.aktif); });
    a.servisler.forEach((x) => { for (const k of ['ad', 'not']) x[k] = METIN(k, x[k]); x.sofor_gorebilir = METIN('sofor_gorebilir', x.sofor_gorebilir); });
    a.yaklasanlar.forEach((x) => { x.ad = METIN('ad', x.ad); });
    assert.deepEqual(v, a, ad + ' > makine_listesi');
  };
  // Tarla ve sofor satirlari. ada/parsel ve giris bilgileri Sheet disinda baska yerde durur.
  const tarlaIzle = async (ad) => {
    for (const s of ['Tarlalar', 'Soforler']) {
      const [b, ...satirlar] = o.sayfalar[s].d, atla = ['ada', 'parsel', 'token', 'kod', 'link', 'kisi_id'];
      const cevir = (al) => Object.fromEntries(b.filter((k) => !atla.includes(k)).map((k) => {
        const h = al(k);
        return [k, k === 'geometri' ? (h ? (typeof h === 'string' ? JSON.parse(h) : h) : null) : METIN(k, h)];
      }));
      const v = (await servis(db, 'arsiv_oku', { p_ciftlik_kod: 'pilot', p_sekme: s })).satirlar;
      assert.deepEqual(v.map((r) => cevir((k) => r[k])), satirlar.map((r) => cevir((k) => r[b.indexOf(k)])), ad + ' > ' + s);
    }
  };
  /** Iki tarafta calistirir; beklenen verilirse yanitin bu alanlari da denetlenir. */
  const adim = async (ad, eylem, params = {}, beklenen = null) => {
    const p = { istemci_islem_id: ISLEM(), ...params };
    if (p.istemci_islem_id === null) delete p.istemci_islem_id;
    const isim = `${ad} ${eylem} ${JSON.stringify(params)}`;
    const a = apps(ad, eylem, p), v = await vt(ad, eylem, p);
    const vEs = { ...v };
    if (a.kod && v.kod) { assert.match(v.kod, /^\d{4}$/); vEs.kod = a.kod; } // rastgele kod
    yakinEsit(vEs, a, isim);
    if (beklenen) for (const [k, x] of Object.entries(beklenen)) assert.deepEqual(a[k], x, isim + ' ' + k + ' ' + JSON.stringify(a));
    await izle(isim);
    if (ort.makineler) await makineIzle(isim);
    if (ort.tarlalar) await tarlaIzle(isim);
    return v;
  };
  /** Son kayitlari iki tarafta da n dakika geriye alir (geri alma suresi icin). */
  const eskit = async (isId, dk) => {
    const b = o.sayfalar.Kayitlar.d[0];
    o.sayfalar.Kayitlar.d.slice(1).filter((r) => r[b.indexOf('is_id')] === isId).forEach((r) => {
      const t = r[b.indexOf('zaman')];
      r[b.indexOf('zaman')] = new o.GDate((typeof t === 'string' ? Date.parse(t + '+03:00') : t.getTime()) - dk * 60000);
    });
    await sor(db, "update isletme.kayitlar set zaman = zaman - make_interval(mins => $2) where konu_id = $1", [isId, dk]);
  };
  return Object.assign(ort, { apps, vt, adim, izle, eskit, AUTH });
}

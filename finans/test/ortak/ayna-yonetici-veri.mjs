// Yonetici esitlik testinin sahte Sheet'i (../ayna-yonetici-esitlik.test.mjs) ve iki esitlik testinin ortak tarih yardimcilari.
// Her satir bir yaniti degistirebilmeli: esikler, gecersiz kayitlar ve tekrarlar varsayilandan farkli sonuc verecek secildi.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import vm from 'node:vm';

const { ortamKur } = createRequire(import.meta.url)('../../../apps-script/test/sahte-sheet.js');

const IST = 'Europe/Istanbul';
export const gunKaydir = (gun, n) => new Date(Date.parse(gun + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

// Sahte Utilities.formatDate saat dilimini yok sayar (UTC). Burada gercek dilimle bicimlenir; boylece
// Apps Script "bugun"u ve zaman metinleri SQL'in Istanbul gunuyle her saatte ayni olur. Uretim koduna dokunulmaz.
export function bicimle(tarih, tz, bicim) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .formatToParts(tarih).map((x) => [x.type, x.value]));
  const gun = p.year + '-' + p.month + '-' + p.day;
  if (bicim === 'yyyy-MM-dd') return gun;
  if (bicim === "yyyy-MM-dd'T'HH:mm:ss") return gun + 'T' + p.hour + ':' + p.minute + ':' + p.second;
  throw new Error('test: bilinmeyen bicim ' + bicim);
}

/** Betik ortami + dolu sekmeler. Donus: ortamKur() ciktisi, gun(n) = Istanbul bugunu + n ('yyyy-MM-dd') ve ag cagrilari. */
export function yoneticiSheetKur() {
  const o = ortamKur();
  const g = o.g;
  g.Utilities.formatDate = bicimle;
  g.Utilities.DigestAlgorithm = { MD5: 'MD5' };
  g.Utilities.computeDigest = (alg, s) => [...createHash('md5').update(s).digest()];
  // Itmenin son adimina kadar gercek yol: yalniz ag cagrisi kaydedilir.
  const ozellik = { SUPABASE_URL: 'https://x.test', SUPABASE_SERVICE_KEY: 'sahte' };
  g.PropertiesService = { getScriptProperties: () => ({
    getProperty: (k) => ozellik[k] ?? null,
    getProperties: () => ({ ...ozellik }),
    setProperty: (k, v) => { ozellik[k] = String(v); },
    deleteProperty: (k) => { delete ozellik[k]; },
  }) };
  const cagrilar = [];
  g.UrlFetchApp = { fetch(url, s) {
    cagrilar.push({ ad: url.split('/rpc/')[1], govde: JSON.parse(s.payload) });
    return { getResponseCode: () => 200, getContentText: () => '{"ok":true}' };
  } };

  const GDate = vm.runInContext('Date', g); // hucre tarihleri betik baglaminin Date'i olmali
  const bugun = bicimle(new Date(), IST, 'yyyy-MM-dd');
  const gun = (n) => gunKaydir(bugun, n);
  const gunH = (n) => new GDate(gun(n) + 'T00:00:00+03:00'); // tarih hucresi: Istanbul gece yarisi
  const anH = (n, saat) => new GDate(gun(n) + 'T' + saat + ':00+03:00');

  o.sekme('Ayarlar', [
    { anahtar: 'yonetici_eposta', deger: 'x@y.z' }, { anahtar: 'yenileme_saniye', deger: '30' },
    { anahtar: 'okuma_kaynagi', deger: 'supabase' }, { anahtar: 'yonetici_okuma_kaynagi', deger: 'golge' },
    { anahtar: 'yakin_esik_saat', deger: 40 }, { anahtar: 'yakin_esik_gun', deger: 20 },
    { anahtar: 'belge_hatirlatma_gun', deger: 15 }, { anahtar: 'yakin_esik_dekar', deger: 60 },
  ]);

  // ---- makine parkuru: Sheet sirasi kimlik sirasindan farkli ----
  const makine = (id, ad, tur, ek) => ({ makine_id: id, ad, tur, durum: 'Çalışıyor', aktif: 'Evet', sayac: 'saat',
    seri_no: 'GIZLI-SERI', plaka: 'GIZLI-PLAKA', ic_not: 'GIZLI', foto: 'data:image/jpeg;base64,' + id, ...ek });
  o.sekme('Makineler', [
    makine('M003', 'MF 5455', 'Traktör', { marka: 'MF', model: 5455, sigorta_bitis: gunH(-5), muayene_bitis: gunH(10), garanti_bitis: gunH(20) }),
    makine('M001', 'NH', 'Traktör', { marka: 'New Holland', model: 'T5', durum: 'Arızalı', sigorta_bitis: gunH(200), garanti_bitis: gunH(-30) }),
    makine('M004', 'Römork', 'Römork', { sayac: 'yok', muayene_bitis: gunH(-1) }),
    makine('', 'Kimliksiz', 'Römork', { ekipman_turu: 'Hayalet', muayene_bitis: gunH(1) }),
    makine('M002', 'Silaj makinesi', 'Ekipman', { sayac: 'dekar', ekipman_turu: 'Silaj' }),
    makine('M005', 'Pasif çapa', 'Ekipman', { sayac: 'dekar', ekipman_turu: 'Çapa', aktif: 'Hayır', muayene_bitis: gunH(2) }),
    makine('M006', 'Eski traktör', 'Traktör', { ekipman_turu: 'Pulluk', durum: 'Satıldı', muayene_bitis: gunH(3) }),
    makine('M007', 'İkinci silaj', 'Ekipman', { sayac: 'dekar', ekipman_turu: 'Silaj', aktif: '' }),
  ]);
  const okuma = (id, m, n, saat, ek) => ({ okuma_id: id, makine_id: m, zaman: anH(n, '08:00'), saat, giren: 'Y', kaynak: 'elle', ...ek });
  o.sekme('Saat_Okumalari', [
    okuma('O1', 'M003', -60, 100), okuma('O3', 'M003', -2, 900, { gecersiz: 'Evet' }), okuma('O2', 'M003', -10, 470),
    okuma('O4', 'M006', -400, 3210.5),
  ]);
  const plan = (id, m, ad, ek) => ({ plan_id: id, makine_id: m, bakim_adi: ad, onayli: 'Evet', aktif: 'Evet', ...ek });
  o.sekme('Bakim_Planlari', [
    plan('P0001', 'M003', 'Motor yağı', { aralik_saat: 250 }),      // kayit 225 -> 5 saat kaldi
    plan('P0002', 'M003', 'Filtre', { aralik_saat: 405 }),          // saatsiz kayit: o gunku okuma (100) -> 35 saat (esik 40)
    plan('P0003', 'M003', 'Hidrolik', { aralik_ay: 12 }),           // ~15 gun kaldi (esik 20)
    plan('P0004', 'M002', 'Bıçak', { aralik_dekar: 405 }),          // 350 da calisti -> 55 kaldi (esik 60)
    plan('P0005', 'M003', 'Önerilen', { aralik_saat: 10, onayli: 'Hayır' }),
    plan('P0006', 'M003', 'Kapatılan', { aralik_saat: 10, aktif: 'Hayır' }),
    plan('P0007', 'M003', 'Şanzıman', { aralik_saat: 300, ilk_saat: 350 }), // tek kaydi gecersiz -> 120 saat gecti
    plan('P0008', 'M001', 'İlk bakım', { aralik_saat: 250 }),       // hic okuma yok -> bilinmiyor
    plan('P0009', 'M005', 'Pasif makine', { aralik_ay: 1 }),
    plan('P0010', 'M003', 'Büyük bakım', { aralik_saat: 1000, aralik_ay: 24 }), // kaydi yok -> sonra
  ]);
  const kayit = (id, n, saat, planlar, ek) => ({ kayit_id: id, makine_id: 'M003', tarih: gunH(n), saat, plan_idler: planlar, not: 'GIZLI', ...ek });
  o.sekme('Bakim_Kayitlari', [
    kayit('K1', -40, 225, 'P0001'), kayit('K2', -30, '', 'P0002'), kayit('K3', -350, 90, 'P0003'),
    kayit('K4', -5, 460, 'P0001,P0007', { gecersiz: 'Evet' }),
  ]);
  o.sekme('Bakim_Anlatimlari', [{ plan_id: 'P0001', adimlar: 'Boşalt\nDoldur' }, { plan_id: 'P0004', adimlar: 'Bile' }]);
  o.sekme('Is_Hizlari', [{ is_turu: 'İlaçlama', alt_tur: '', dekar_saat: 35 }]);
  o.sekme('Makine_Belgeleri', []);
  // Telefon basindaki ' Sheet'in metin isaretidir; numaralar uydurma.
  o.sekme('Servisler', [
    { servis_id: 'S002', ad: 'Usta', tur: 'Usta', telefon: "'0500 000 00 00", sofor_gorebilir: 'Evet', not: 'Pazar kapalı',
      kisiler: 'Ayşe|0500 000 00 01|muhasebe\n\nMehmet||usta' },
    { servis_id: '', ad: 'Kimliksiz servis' },
    { servis_id: 'S001', ad: 'Bayi', tur: 'Bayi servisi', telefon: 5000000002, sofor_gorebilir: 'Hayır' },
  ]);

  // ---- secenekler: elle tekrarlanan adda son satir, aktif suzgeci ondan sonra ----
  o.sekme('Is_Turleri', [{ is_turu: 'İlaçlama', girdi_gerekir: 'Hayır', kisaltma: 'XX' }, { is_turu: 'Sürüm', girdi_gerekir: 'Hayır' },
    { is_turu: '', girdi_gerekir: 'Evet' }, { is_turu: 'Ekim', kisaltma: 'EK' }, { is_turu: 'İlaçlama', girdi_gerekir: 'Evet', kisaltma: 'İL' }]);
  o.sekme('Girdiler', [
    { girdi_adi: 'Üre', kategori: 'Gübre', birim: 'kg', doz_bugday: 20, aktif: 'Evet' },
    { girdi_adi: 'İlaç', kategori: 'Eski', birim: 'kg', doz_bugday: 1, aktif: 'Hayır' },
    { girdi_adi: 'DAP', kategori: 'Gübre', birim: 'kg', doz_bugday: 12.5, doz_aycicegi: '10-12', doz_kanola: 0, aktif: '' },
    { girdi_adi: 'İlaç', kategori: 'Herbisit', birim: 'lt', doz_aycicegi: 0.15, aktif: 'Evet' },
    { girdi_adi: 'Üre', kategori: 'Gübre', birim: 'kg', doz_bugday: 22, aktif: 'Hayır' },
  ]);
  const sofor = (no, ad, aktif) => ({ ad, telefon: '05000000000', token: 'gizli-token', aktif, kod: '1234', not: 'GIZLI',
    kisi_id: 'aaaaaaaa-0000-0000-0000-00000000000' + no });
  o.sekme('Soforler', [sofor('c', 'Veli', 'Evet'), sofor('a', 'Hakkı', 'Evet'), sofor('d', 'Eski', 'Hayır'), sofor('b', 'Ali', 'Evet')]);

  // ---- tarlalar ve isler ----
  o.sekme('Tarlalar', [
    // Adi degismis tarla: eski isler eski adi tasir, tarla_id ile baglidir.
    { tarla_id: 'T001', ad: 'Kuyu Başı', kaynak_ad: 'Kuyu', mahsul: 'Buğday', koy: 'Evreşe', ada: 101, parsel: '7', alan_da: 350, aktif: 'Evet', ic_not: 'GIZLI' },
    { tarla_id: 'T002', ad: 'Dere', mahsul: 'Arpa', alan_da: 8, aktif: 'Evet' },
    { tarla_id: 'T003', ad: 'Satılan', ada: '55', parsel: '3/A', alan_da: 3, aktif: 'Hayır' },
  ]);
  const is = (id, tarlaId, tarla, n, ek) => ({ is_id: id, tarla_id: tarlaId, tarla, planlanan_tarih: n === null ? '' : gunH(n),
    is_turu: 'Sürüm', alan_da: 8, durum: 'Yapılacak', ic_not: 'GIZLI', ...ek });
  o.sekme('Is_Emirleri', [
    is('IE-10', 'T001', 'Kuyu', 3, { girdi_1: 'Üre', doz_1: 20, girdi_2: 'İlaç', doz_2: 0.15, plan_notu: 'dikkat', planli_makineler: 'M003, M002' }),
    is('IE-9', 'T001', 'Kuyu', 3, { durum: 'İptal' }),  // ayni gun: is_id metin sirasi
    is('IE-11', '', 'Kuyu Başı', 400),                   // tarla_id yok, ad ile baglanir
    is('IE-12', 'T001', 'Kuyu', -1200, { durum: 'Tamamlandı', tamamlanma_zamani: anH(-1200, '10:00'), tamamlayan: 'Ali', is_turu: 'Silinmiş tür' }),
    is('IE-13', 'T001', 'Kuyu', null),                   // tarihsiz: aralik sorgusunda yok
    // Iki sofor ayni iste: 350 da ikiye bolunur, M003'e 175 da / 35 = 5 saat; M002 ikisinde de var (350 da).
    is('IE-14', 'T001', 'Kuyu Başı', -1, { is_turu: 'İlaçlama', alan_da: 350, durum: 'Tamamlandı', baslayanlar: 'Hakkı, Ali',
      baslama_zamani: anH(-1, '07:30'), tamamlayan: 'Hakkı', tamamlanma_zamani: anH(-1, '16:00'), sofor_notu: 'bitti', su_lt_da: '20,5',
      hava_durumu: 'Açık', hava_sicaklik_c: 12.3, hava_nem_yuzde: 60 }),
    is('IE-15', 'T002', 'Dere', -2, { bitis_tarihi: gunH(2), durum: 'Yarım kaldı', ilerleme_yuzde: 40, baslayanlar: 'Ali', baslama_zamani: anH(-2, '09:00') }),
    is('IE-16', 'T003', 'Satılan', -300, { durum: 'Tamamlandı', tamamlanma_zamani: anH(-300, '10:00') }),
  ]);
  o.sekme('Is_Makineleri', [
    { is_id: 'IE-14', sofor: 'Hakkı', traktor_id: 'M003', ekipman_id: 'M002' },
    { is_id: 'IE-14', sofor: 'Ali', traktor_id: 'M001', ekipman_id: 'M002' },
  ]);
  o.sekme('Kayitlar', [
    { is_id: 'IE-10', eylem: 'is_olustur', istemci_islem_id: 'G1' }, { is_id: 'IE-9', eylem: 'is_olustur', istemci_islem_id: 'G1' },
    { is_id: 'IE-14', eylem: 'basla' }, { is_id: 'IE-14', eylem: 'yonetici_tamamla' },
  ]);
  o.sekme('Konumlar', [{ sofor: 'Hakkı', enlem: 40.4, boylam: 26.6, dogruluk_m: 9, zaman: anH(0, '00:01') }]);
  return Object.assign(o, { gun, cagrilar });
}

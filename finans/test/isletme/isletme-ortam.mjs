// Tek gecis testlerinin ortak kurulumu: sahte Sheet (gercek Apps Script kodu) + ondan aktarilmis veritabani.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { yeniVeritabani, kullaniciOlarak, sor } from '../yardimci.mjs';
import { yoneticiSheetKur } from '../ortak/ayna-yonetici-veri.mjs';

export const KISI = { Veli: 'aaaaaaaa-0000-0000-0000-00000000000c', Hakkı: 'aaaaaaaa-0000-0000-0000-00000000000a',
  Ali: 'aaaaaaaa-0000-0000-0000-00000000000b', Eski: 'aaaaaaaa-0000-0000-0000-00000000000d', Yonetici: 'aaaaaaaa-0000-0000-0000-0000000000a1' };
export const AUTH = Object.fromEntries(Object.entries(KISI).map(([ad, id]) => [ad, id.replace('aaaaaaaa', 'eeeeeeee')]));
export const KIMLIK = (ad) => (ad === 'Yonetici' ? { rol: 'yonetici', ad: 'Yonetici' } : { rol: 'sofor', ad });
export const sha = (s) => createHash('sha256').update(s).digest('hex');
export const d = (x) => JSON.parse(JSON.stringify(x));
export const SEKMELER = ['Tarlalar', 'Is_Turleri', 'Is_Hizlari', 'Ayarlar', 'Soforler', 'Konumlar', 'Is_Emirleri', 'Servisler', 'Makineler',
  'Bakim_Planlari', 'Bakim_Kayitlari', 'Saat_Okumalari', 'Bakim_Anlatimlari', 'Makine_Belgeleri', 'Is_Makineleri', 'Kayitlar'];
export const URUNLER = [
  { ad: 'Üre', kategori: 'Gübre', birim: 'kg', dozlar: { Buğday: 22 }, aktif: true },
  { ad: 'DAP', kategori: 'Gübre', birim: 'kg', dozlar: { Buğday: 12.5, Ayçiçeği: 10 }, aktif: true },
  { ad: 'İlaç', kategori: 'Herbisit', birim: 'L', dozlar: { Ayçiçeği: 0.15 }, aktif: true },
  { ad: 'Eski ilaç', kategori: 'Herbisit', birim: 'L', dozlar: {}, aktif: false },
];

/** Sekmeyi gecisin gonderdigi bicimde verir: [{satir, veri}]; token ve kod yerine ozetleri. */
export function hamSatirlar(o, sekme) {
  const [baslik, ...satirlar] = o.sayfalar[sekme].d;
  return d(satirlar.map((r, i) => {
    const veri = Object.fromEntries(baslik.map((k, j) => [k, r[j] === undefined ? '' : r[j]]));
    if (sekme === 'Soforler') {
      if (veri.token) veri.token_ozet = sha(String(veri.token));
      if (veri.kod) { veri.kod_tuz = 'tuz' + i; veri.kod_ozet = sha(veri.kod_tuz + ('0000' + veri.kod).slice(-4)); }
      delete veri.token; delete veri.kod;
    }
    return { satir: i + 2, veri };
  }));
}

/** Yonetici esitlik testinin Sheet'i; aktarmanin kabul etmedigi bilerek bozuk satirlar temizlenmis. */
export function temizSheet() {
  const o = yoneticiSheetKur();
  const at = (sekme, kosul) => { const [b, ...s] = o.sayfalar[sekme].d; o.sayfalar[sekme].d.splice(0, Infinity, b, ...s.filter((r) => kosul((k) => r[b.indexOf(k)]))); };
  at('Makineler', (h) => h('makine_id')); at('Servisler', (h) => h('servis_id')); at('Is_Turleri', (h) => h('is_turu'));
  const GDate = vm.runInContext('Date', o.g);
  const once = (dk) => new GDate(Date.now() - dk * 60000);
  o.g.Utilities.base64EncodeWebSafe = () => 'surum-test-disi-xxxxxxxx';
  const B = o.B;
  o.sayfalar.Kayitlar.d.slice(1).forEach((r) => { if (!r[0]) r[0] = once(3000); });
  o.sayfalar.Soforler.d.slice(1).forEach((r) => { r[B.Soforler.indexOf('token')] = 'gizli-token-' + r[0]; });
  o.sayfalar.Konumlar.d[1][B.Konumlar.indexOf('zaman')] = once(30);
  o.once = once;
  o.GDate = GDate;
  return o;
}

export async function servis(db, ad, govde) {
  const adlar = Object.keys(govde);
  await db.exec('set role service_role');
  try {
    return (await sor(db, `select api.${ad}(${adlar.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`,
      adlar.map((k) => (govde[k] !== null && typeof govde[k] === 'object' && !Array.isArray(govde[k]) || /satirlar|params|hava/.test(k) ? JSON.stringify(govde[k]) : govde[k]))))[0].r;
  } finally { await db.exec('reset role'); }
}

export async function aktar(db, o, kod = 'pilot') {
  for (const s of SEKMELER) {
    const r = await servis(db, 'tasima_yaz', { p_ciftlik_kod: kod, p_sekme: s, p_satirlar: hamSatirlar(o, s) });
    assert.equal(r.ok, true, s + ' ' + JSON.stringify(r));
  }
  return servis(db, 'tasima_uygula', { p_ciftlik_kod: kod });
}

/** Finans tarafinda ayni tarlalar ve urunler; Girdiler sekmesi canlidaki gibi veritabanindan dolar. */
export async function finansKur(db, o) {
  const [b, ...s] = o.sayfalar.Tarlalar.d;
  for (const r of s) {
    const h = (k) => r[b.indexOf(k)];
    await sor(db, 'insert into tarlalar (tarla_id, ad, koy, mahsul, alan_da, aktif) values ($1, $2, $3, $4, $5, $6)',
      [h('tarla_id'), h('ad'), h('koy') || null, h('mahsul') || null, h('alan_da') || 0, h('aktif') === 'Evet']);
  }
  for (const u of URUNLER) {
    const [{ id }] = await sor(db, 'insert into girdiler (ad, kategori, birim, stoklu, aktif) values ($1, $2, $3, true, $4) returning id', [u.ad, u.kategori, u.birim, u.aktif]);
    for (const [m, doz] of Object.entries(u.dozlar)) await sor(db, 'insert into girdi_dozlari (girdi_id, mahsul, doz_da) values ($1, $2, $3)', [id, m, doz]);
  }
  const liste = (await servis(db, 'girdi_listesi', { p_ciftlik_kod: 'pilot' })).satirlar;
  o.sekme('Girdiler', liste.map((g) => Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v === null ? '' : v]))));
}

export async function kisileriBagla(db) {
  await servis(db, 'kisi_auth', { p_ciftlik_kod: 'pilot', p_kisi_id: KISI.Yonetici, p_auth_id: null, p_ad: 'Iso', p_rol: 'yonetici' });
  for (const ad of Object.keys(KISI)) await sor(db, 'update isletme.kisiler set auth_kullanici_id = $1 where kisi_id = $2', [AUTH[ad], KISI[ad]]);
}

/** Sahte Sheet + aktarilmis ve `vt` konumuna alinmis pilot ciftlik. */
export async function vtOrtam({ sheetHazirla, vt = true } = {}) {
  const o = temizSheet();
  if (sheetHazirla) sheetHazirla(o);
  const db = await yeniVeritabani();
  await finansKur(db, o);
  const r = await aktar(db, o);
  assert.equal(r.ok, true, JSON.stringify(r));
  await kisileriBagla(db);
  if (vt) assert.equal((await servis(db, 'kayit_yeri_degistir', { p_ciftlik_kod: 'pilot', p_yer: 'vt' })).ok, true);
  const oku = (ad, ifade, p = []) => kullaniciOlarak(db, AUTH[ad], async (x) => (await sor(x, `select api.${ifade} as r`, p))[0].r);
  return { o, db, oku, sayilar: r.sayilar };
}

// Veri katmani: Supabase'e ince sarmalayici. Tum fonksiyonlar Promise doner, hata firlatirsa mesaj Turkcedir
// (Postgres'in Turkce raise exception iletileri oldugu gibi gecer). Mock modu (yalniz localhost ve ?mock=1)
// ayni arayuzu sahte veriyle saglar.
import { MOCK, istemci } from './ortak/oturum.js';
import { kalemAdi, fiyatGecmisiSatirlari, KALEM_VAR_MESAJI } from './defter/harcama-liste-hesap.js';

function al({ data, error }) {
  if (error) throw new Error(error.message || 'Beklenmeyen bir hata oluştu.');
  return data;
}
const db = () => istemci();

function adHaritasi(satirlar) {
  return Object.fromEntries((satirlar || []).map((s) => [s.id, s.ad]));
}

async function zenginlestir(alimlar) {
  if (!alimlar.length) return [];
  const ids = alimlar.map((a) => a.alim_id);
  const muhatap = adHaritasi(al(await db().from('muhataplar').select('id, ad')));
  const kalemler = al(await db().from('alim_kalemleri').select('alim_id, aciklama, kategori_id, girdiler(ad), gider_kategorileri(ad)').in('alim_id', ids));
  const kanal = Object.fromEntries(al(await db().from('alimlar').select('id, odeme_kanali, alacakli_id, islem_no').in('id', ids)).map((a) => [a.id, a]));
  const ozet = {}, kategoriler = {};
  for (const k of kalemler) { (ozet[k.alim_id] ||= []).push(kalemAdi(k)); if (k.kategori_id != null) (kategoriler[k.alim_id] ||= []).push(k.kategori_id); }
  return alimlar.map((a) => ({ ...a, muhatap_ad: muhatap[a.muhatap_id] || '-', ozet: (ozet[a.alim_id] || []).filter(Boolean).join(', '),
    kategori_idleri: kategoriler[a.alim_id] || [], odeme_kanali: kanal[a.alim_id]?.odeme_kanali ?? null, alacakli_id: kanal[a.alim_id]?.alacakli_id ?? null, islem_no: kanal[a.alim_id]?.islem_no ?? null }));
}

const gercek = {
  async alimlariListele(sezonId) {
    return zenginlestir(al(await db().from('alim_ozeti').select('*').eq('sezon_id', sezonId).order('tarih', { ascending: false })));
  },
  async alimKalemleri(alimId) {
    return al(await db().from('alim_kalemleri')
      .select('id, aciklama, miktar, birim, birim_fiyat, tutar, mahsul, gider_kategorileri(ad), girdiler(ad)').eq('alim_id', alimId).order('id'));
  },
  async alimIptal(alimId) {
    al(await db().from('alimlar').update({ iptal: true }).eq('id', alimId));
  },
  async odemeleriListele(alimId) {
    return al(await db().from('odemeler').select('id, tarih, tutar, yontem, notlar, islem_no').eq('alim_id', alimId).eq('iptal', false).order('tarih'));
  },
  async odemeIptal(odemeId) {
    al(await db().from('odemeler').update({ iptal: true }).eq('id', odemeId));
  },
  async odemeEkle(alimId, tarih, tutar, yontem, not) {
    al(await db().from('odemeler').insert({ alim_id: alimId, tarih, tutar, yontem, notlar: not || null }));
  },

  async girdiEkle({ ad, kategori, birim, stoklu }) {
    const r = await db().from('girdiler').insert({ ad, kategori: kategori || null, birim, stoklu: !!stoklu }).select('id, ad, kategori, birim, stoklu').single();
    if (r.error?.code === '23505') throw new Error(KALEM_VAR_MESAJI); // girdiler.ad unique (001)
    return al(r);
  },
  /** g: {ad, kategori, birim, stoklu, ambalaj_miktari, aktif?}. aktif verilmezse degismez. Alimi olan girdinin birimini veritabani kilitler (028). */
  async girdiGuncelle(girdiId, g) {
    al(await db().from('girdiler').update({ ad: g.ad, kategori: g.kategori || null, birim: g.birim, stoklu: !!g.stoklu, ambalaj_miktari: g.ambalaj_miktari ?? null, ...(g.aktif === undefined ? {} : { aktif: !!g.aktif }) }).eq('id', girdiId));
  },
  async girdiKullan(girdiId) {
    al(await db().from('girdiler').update({ aktif: true }).eq('id', girdiId));
  },
  async pasifGirdiler() {
    return al(await db().from('girdiler').select('id, ad, kategori').eq('aktif', false).order('ad'));
  },
  /** {mahsul: dekara doz}; satiri olmayan mahsul yoktur. */
  async girdiDozlari(girdiId) {
    return Object.fromEntries(al(await db().from('girdi_dozlari').select('mahsul, doz_da').eq('girdi_id', girdiId)).map((d) => [d.mahsul, Number(d.doz_da)]));
  },
  /** Verilen mahsullerin dozunu yazar, digerlerine dokunmaz. 0 = doz yok. */
  async girdiDozKaydet(girdiId, dozlar) {
    const satirlar = Object.entries(dozlar).map(([mahsul, doz_da]) => ({ girdi_id: girdiId, mahsul, doz_da }));
    if (satirlar.length) al(await db().from('girdi_dozlari').upsert(satirlar, { onConflict: 'girdi_id,mahsul' }));
  },
  async fiyatGecmisi(girdiId) {
    // Kaynak harcama_formu_verisi.son_fiyatlar ile ayni (030): coalesce(birim_fiyat, tutar/miktar) alim birimi basina; stoklu olmayan kalem de gorunur.
    const satirlar = al(await db().from('alim_kalemleri').select('id, alim_id, miktar, birim, birim_fiyat, tutar, alimlar!inner(tarih, muhatap_id, iptal)')
      .eq('girdi_id', girdiId).eq('alimlar.iptal', false));
    const muhatap = adHaritasi(al(await db().from('muhataplar').select('id, ad')));
    return fiyatGecmisiSatirlari(satirlar.map((k) => ({ ...k, tarih: k.alimlar.tarih, muhatap_id: k.alimlar.muhatap_id })), muhatap);
  },

  async stokOzeti() {
    return al(await db().from('stok_ozeti').select('girdi_id, ad, birim, miktar, ortalama_maliyet, deger').order('ad'));
  },
  /** {tur: 'kullanim'|'duzeltme'|'yok'|'acilis', miktar, tutar, dagilim: [{mahsul, miktar, tutar}]} */
  async sayimKaydet(girdiId, tarih, sayilan, acilis, birimMaliyet) {
    const sayimId = al(await db().rpc('sayim_kaydet', {
      p_girdi_id: girdiId, p_tarih: tarih, p_sayilan: sayilan, p_acilis: !!acilis, p_birim_maliyet: birimMaliyet ?? null,
    }));
    const hareketler = al(await db().from('stok_hareketleri').select('id, tur, miktar, birim_maliyet').eq('kaynak_sayim_id', sayimId));
    if (!hareketler.length) return { tur: 'yok', miktar: 0, tutar: 0, dagilim: [] };
    const h = hareketler[0];
    const dagilim = h.tur === 'kullanim'
      ? al(await db().from('kullanim_dagitimlari').select('mahsul, miktar, tutar').eq('hareket_id', h.id).order('mahsul')) : [];
    return { tur: h.tur, miktar: Math.abs(Number(h.miktar)), tutar: dagilim.reduce((s, d) => s + Number(d.tutar), 0), dagilim };
  },

  async kiraOzeti(sezonId) {
    const satirlar = al(await db().from('kira_ozeti').select('*').eq('sezon_id', sezonId));
    const muhatap = adHaritasi(al(await db().from('muhataplar').select('id, ad')));
    return satirlar.map((k) => ({ ...k, sahip: muhatap[k.muhatap_id] || '-' })).sort((a, b) => a.sahip.localeCompare(b.sahip, 'tr'));
  },
  async kiraSozlesmeleri(sezonId, muhatapId) {
    const soz = al(await db().from('kira_sozlesmeleri').select('id, tur, anlasilan_tutar, baslangic, bitis, notlar, kira_tarlalari(tarla_id, kira_alani_da, hisse_orani, ozel_alan, tarlalar(ad))').eq('sezon_id', sezonId).eq('muhatap_id', muhatapId).eq('iptal', false).order('id'));
    const out = [];
    for (const { kira_tarlalari: kt, ...s } of soz) {
      const tarlalar = kt.map(({ tarlalar: t, ...x }) => ({ ...x, ad: t?.ad || '-' }));
      const odemeler = al(await db().from('kira_odemeleri').select('id, tarih, tutar, yontem').eq('kira_id', s.id).eq('iptal', false).order('tarih'));
      out.push({ ...s, tarlalar, odemeler });
    }
    return out;
  },
  async kiraOdemeIptal(odemeId) {
    al(await db().from('kira_odemeleri').update({ iptal: true }).eq('id', odemeId));
  },
  async tarlalariListele() {
    return al(await db().from('tarlalar').select('id, ad, mahsul, alan_da, yonetim_turu').eq('aktif', true).order('ad'));
  },
  /** s: {muhatap_id, tur, anlasilan_tutar, baslangic, bitis}; tarlalar: [{tarla_id, hisse_orani}]. Ya hep ya hic. */
  async kiraSozlesmesiEkle(sezonId, s, tarlalar) {
    return al(await db().rpc('kira_sozlesmesi_ac', { p_sezon_id: sezonId, p_muhatap_id: s.muhatap_id, p_tur: s.tur, p_tutar: s.anlasilan_tutar ?? null,
      p_baslangic: s.baslangic || null, p_bitis: s.bitis || null, p_notlar: s.notlar || null, p_tarlalar: tarlalar }));
  },
  async kiraTarlaEkle(kiraId, tarlaId, oran) {
    al(await db().rpc('kira_tarla_ekle', { p_kira_id: kiraId, p_tarla_id: tarlaId, p_hisse: oran }));
  },
  /** 'cikti' ya da 'iptal' (son tarlaydi, odemesiz sozlesme iptal edildi). */
  async kiraTarlaCikar(kiraId, tarlaId) {
    return al(await db().rpc('kira_tarla_cikar', { p_kira_id: kiraId, p_tarla_id: tarlaId }));
  },
  async kiraTutariniGuncelle(kiraId, tutar) {
    al(await db().from('kira_sozlesmeleri').update({ anlasilan_tutar: tutar }).eq('id', kiraId));
  },
  async kiraOdemeEkle(kiraId, tarih, tutar, yontem) {
    al(await db().from('kira_odemeleri').insert({ kira_id: kiraId, tarih, tutar, yontem }));
  },
  /** s: {tur, baslangic, bitis, notlar}. Tutar ayri (kiraTutariniGuncelle). */
  async kiraSozlesmesiGuncelle(kiraId, s) {
    al(await db().from('kira_sozlesmeleri').update({ tur: s.tur, baslangic: s.baslangic || null, bitis: s.bitis || null, notlar: s.notlar || null }).eq('id', kiraId));
  },
  /** Sozlesmeyi iptal eder (silmez); ozetten ve toplamlardan cikar. */
  async kiraSozlesmesiIptal(kiraId) {
    al(await db().from('kira_sozlesmeleri').update({ iptal: true }).eq('id', kiraId));
  },
  /** o: {tarih, tutar, yontem}. Asim kontrolunu veritabani tetikleyicisi yapar. */
  async kiraOdemeGuncelle(odemeId, o) {
    al(await db().from('kira_odemeleri').update({ tarih: o.tarih, tutar: o.tutar, yontem: o.yontem }).eq('id', odemeId));
  },

  async mahsulMaliyeti(sezonId, bugun) {
    return al(await db().rpc('mahsul_maliyet_raporu', { p_sezon_id: sezonId, p_bugun: bugun ?? null }));
  },
  async stoktaBekleyenPara(sezonId, bugun) {
    return al(await db().rpc('stokta_bekleyen_para', { p_sezon_id: sezonId, p_bugun: bugun ?? null }));
  },
  async kategoriOzeti(sezonId) {
    return al(await db().rpc('kategori_ozeti', { p_sezon_id: sezonId }));
  },
  async personelOzeti(sezonId) {
    return al(await db().rpc('personel_ozeti', { p_sezon_id: sezonId }));
  },
  async vadeKiyasi(alimId) {
    const r = al(await db().rpc('vade_kiyasi', { p_alim_id: alimId }));
    return Array.isArray(r) ? r[0] : r;
  },

  /** {oranlar: [{gecerliTarih, yillikYuzde}], satisTarihleri: [{mahsul, tarih}], mahsuller: [ad]} */
  async finansmanAyariniAl(sezonId) {
    const oranlar = al(await db().from('finansman_oranlari').select('gecerli_tarih, yillik_yuzde, kredi_yuzde, mevduat_yuzde, kredi_payi_yuzde').order('gecerli_tarih'));
    const satis = al(await db().from('mahsul_satis_tarihleri').select('mahsul, satis_tarihi').eq('sezon_id', sezonId));
    const tarlalar = al(await db().from('tarlalar').select('mahsul').eq('aktif', true).not('mahsul', 'is', null));
    return {
      oranlar: oranlar.map((o) => ({ gecerliTarih: o.gecerli_tarih, yillikYuzde: Number(o.yillik_yuzde),
        krediYuzde: o.kredi_yuzde == null ? null : Number(o.kredi_yuzde), mevduatYuzde: o.mevduat_yuzde == null ? null : Number(o.mevduat_yuzde),
        krediPayiYuzde: o.kredi_payi_yuzde == null ? null : Number(o.kredi_payi_yuzde) })),
      satisTarihleri: satis.map((s) => ({ mahsul: s.mahsul, tarih: s.satis_tarihi })),
      mahsuller: [...new Set(tarlalar.map((t) => t.mahsul))].sort((a, b) => a.localeCompare(b, 'tr')),
    };
  },
  /** Gecmis oran satiri degistirilemez; yalniz yeni gecerli_tarih eklenir. */
  async finansmanAyariniKaydet(sezonId, oranlar, satisTarihleri) {
    const mevcut = Object.fromEntries(al(await db().from('finansman_oranlari').select('gecerli_tarih, yillik_yuzde'))
      .map((o) => [o.gecerli_tarih, Number(o.yillik_yuzde)]));
    for (const o of oranlar) {
      if (mevcut[o.gecerliTarih] !== undefined) {
        if (mevcut[o.gecerliTarih] !== Number(o.yillikYuzde)) throw new Error('Geçmiş oran değiştirilemez; yeni bir tarihle satır ekle.');
        continue;
      }
      al(await db().from('finansman_oranlari').insert({ gecerli_tarih: o.gecerliTarih, yillik_yuzde: o.yillikYuzde,
        kredi_yuzde: o.krediYuzde ?? null, mevduat_yuzde: o.mevduatYuzde ?? null, kredi_payi_yuzde: o.krediPayiYuzde ?? null }));
    }
    for (const s of satisTarihleri) {
      if (!s.tarih) continue;
      al(await db().from('mahsul_satis_tarihleri').upsert({ sezon_id: sezonId, mahsul: s.mahsul, satis_tarihi: s.tarih }, { onConflict: 'sezon_id,mahsul' }));
    }
  },
  async kredileriListele() {
    const k = al(await db().from('krediler').select('id, banka, tutar, faiz_yillik_yuzde, kullanim_tarihi, vade_tarihi, masraf_tutari, kullanim_amaci, notlar, iptal')
      .eq('iptal', false).order('kullanim_tarihi', { ascending: false }));
    return k.map((x) => ({ ...x, tutar: Number(x.tutar), faiz_yillik_yuzde: Number(x.faiz_yillik_yuzde), masraf_tutari: Number(x.masraf_tutari) }));
  },
  async krediEkle(k) {
    return al(await db().from('krediler').insert({ banka: k.banka, tutar: k.tutar, faiz_yillik_yuzde: k.faiz_yillik_yuzde, kullanim_tarihi: k.kullanim_tarihi,
      vade_tarihi: k.vade_tarihi || null, masraf_tutari: k.masraf_tutari || 0, kullanim_amaci: k.kullanim_amaci || null, notlar: k.notlar || null }).select('id').single()).id;
  },
  /** Tutar odenenin altina indirilemez (krediler_odenen_koru, 029). */
  async krediGuncelle(krediId, k) {
    al(await db().from('krediler').update({ banka: k.banka, tutar: k.tutar, faiz_yillik_yuzde: k.faiz_yillik_yuzde, kullanim_tarihi: k.kullanim_tarihi,
      vade_tarihi: k.vade_tarihi || null, masraf_tutari: k.masraf_tutari || 0, kullanim_amaci: k.kullanim_amaci || null, notlar: k.notlar || null }).eq('id', krediId));
  },
  async krediIptal(krediId) {
    al(await db().from('krediler').update({ iptal: true }).eq('id', krediId));
  },

  async satislariListele(sezonId) {
    const satirlar = al(await db().from('satislar').select('id, mahsul, tarih, alici_id, miktar_ton, birim_fiyat, stopaj_yuzde, diger_kesinti, brut_tutar, stopaj_tutari, net_tutar, beklenen_tahsilat, tahsil_tarihi, notlar')
      .eq('sezon_id', sezonId).eq('iptal', false).order('tarih', { ascending: false }));
    const muhatap = adHaritasi(al(await db().from('muhataplar').select('id, ad')));
    const sayi = (v) => Number(v);
    // Kismi tahsilat ("Tahsil et") Nakit/Cari ile ayni kalani versin: iptal edilmemis tahsilatlarin toplami (022).
    const tahsilat = {};
    if (satirlar.length) {
      const t = al(await db().from('satis_tahsilatlari').select('satis_id, tutar').in('satis_id', satirlar.map((x) => x.id)).eq('iptal', false));
      for (const r of t) tahsilat[r.satis_id] = Math.round(((tahsilat[r.satis_id] || 0) + sayi(r.tutar)) * 100) / 100;
    }
    return satirlar.map((x) => {
      const net = sayi(x.net_tutar), tahsil_edilen = tahsilat[x.id] || 0;
      return { ...x, alici_ad: muhatap[x.alici_id] || '-', miktar_ton: sayi(x.miktar_ton), birim_fiyat: sayi(x.birim_fiyat), stopaj_yuzde: sayi(x.stopaj_yuzde),
        diger_kesinti: sayi(x.diger_kesinti), brut_tutar: sayi(x.brut_tutar), stopaj_tutari: sayi(x.stopaj_tutari), net_tutar: net,
        tahsil_edilen, kalan: Math.round((net - tahsil_edilen) * 100) / 100 };
    });
  },
  async satisEkle(sezonId, s) {
    return al(await db().from('satislar').insert({ sezon_id: sezonId, mahsul: s.mahsul, tarih: s.tarih, alici_id: s.alici_id, miktar_ton: s.miktar_ton, birim_fiyat: s.birim_fiyat,
      stopaj_yuzde: s.stopaj_yuzde || 0, diger_kesinti: s.diger_kesinti || 0, beklenen_tahsilat: s.beklenen_tahsilat, notlar: s.notlar || null }).select('id').single()).id;
  },
  /** Net tutar tahsil edilenin altina indirilemez (satislar_odenen_koru, 029). */
  async satisGuncelle(satisId, s) {
    al(await db().from('satislar').update({ mahsul: s.mahsul, tarih: s.tarih, alici_id: s.alici_id, miktar_ton: s.miktar_ton, birim_fiyat: s.birim_fiyat,
      stopaj_yuzde: s.stopaj_yuzde || 0, diger_kesinti: s.diger_kesinti || 0, beklenen_tahsilat: s.beklenen_tahsilat, notlar: s.notlar || null }).eq('id', satisId));
  },
  /** tarih verilirse tahsil edildi olarak isaretler; null verilirse geri alir. */
  async satisTahsilEt(satisId, tarih) {
    al(await db().rpc('satis_tahsil_et', { p_satis_id: satisId, p_tarih: tarih || null }));
  },
  async satisIptal(satisId) {
    al(await db().from('satislar').update({ iptal: true }).eq('id', satisId));
  },
};

export const veri = MOCK ? (await import('./veri-mock.js')).veri : gercek;

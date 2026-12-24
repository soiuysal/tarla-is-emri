// Gunluk yedek dosyasini (apps-script/finans/YedekFinans.gs) goclari uygulanmis bir veritabanina yukler.
// Listedeki tablolarin mevcut satirlari silinir. Hata olursa hicbir sey degismez (tek islem).
// Yedekte olmayanlar: tc_no, giris hesaplari (auth.users), Drive dosyalari.

/** Iletisi ekrana basilabilir hata: tablo, sutun ve hata kodu icerir, satir icerigi icermez. */
export class YedekHatasi extends Error {}

const kimlik = (ad) => ad.split('.').map((p) => '"' + p.replace(/"/g, '""') + '"').join('.');

/** db: PGlite (query). yedek: {surum, zaman, tablolar: {'sema.tablo': [satir]}}. Donus: [{tablo, dosya, yuklenen}]. */
export async function yedekYukle(db, yedek) {
  if (yedek?.surum !== 1) throw new YedekHatasi('Yedek surumu taninmiyor (surum ' + yedek?.surum + ').');
  const adlar = Object.keys(yedek.tablolar);
  const { rows } = await db.query(`
    select n.nspname || '.' || c.relname as tablo, a.attname as sutun, a.attgenerated <> '' as hesapli, a.attidentity <> '' as numara
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
     where n.nspname in ('public', 'isletme') and c.relkind in ('r', 'p') order by 1, a.attnum`);
  const sutunlar = Map.groupBy(rows, (r) => r.tablo);
  const yabanci = adlar.filter((t) => !sutunlar.has(t));
  if (yabanci.length) throw new YedekHatasi('Yedekte veritabaninda olmayan tablo var: ' + yabanci.join(', '));

  // Dosyadaki sutunlar yazilir: sonradan eklenen sutun varsayilanini alir, veritabaninda olmayan sutun sessizce kaybolmaz.
  const dosyaSutunlari = new Map(adlar.map((t) => [t, new Set(yedek.tablolar[t].flatMap((s) => Object.keys(s)))]));
  const kayip = adlar.flatMap((t) => [...dosyaSutunlari.get(t)].filter((k) => !sutunlar.get(t).some((s) => s.sutun === k)).map((k) => t + '.' + k));
  if (kayip.length) throw new YedekHatasi('Yedekte veritabaninda olmayan sutun var: ' + kayip.join(', '));

  const sonuc = [];
  let siradaki = null;
  await db.exec('begin');
  try {
    // Yukleme sirasinda tetikleyici ve yabanci anahtar denetimi calismaz; islem bitince kendiliginden geri gelir.
    await db.exec('set local session_replication_role = replica');
    for (const t of adlar) { siradaki = t; await db.exec(`delete from ${kimlik(t)}`); }
    for (const t of adlar) {
      siradaki = t;
      const satirlar = yedek.tablolar[t];
      const liste = sutunlar.get(t).filter((s) => !s.hesapli && dosyaSutunlari.get(t).has(s.sutun)).map((s) => kimlik(s.sutun)).join(', ');
      if (satirlar.length) await db.query(`insert into ${kimlik(t)} (${liste}) overriding system value
        select ${liste} from jsonb_populate_recordset(null::${kimlik(t)}, $1::jsonb)`, [JSON.stringify(satirlar)]);
      for (const s of sutunlar.get(t).filter((x) => x.numara)) {
        await db.query(`select setval(pg_get_serial_sequence($1, $2), greatest((select coalesce(max(${kimlik(s.sutun)}), 0) from ${kimlik(t)}), 1),
          exists (select 1 from ${kimlik(t)}))`, [kimlik(t), s.sutun]);
      }
      const { rows: [{ n }] } = await db.query(`select count(*)::int as n from ${kimlik(t)}`);
      sonuc.push({ tablo: t, dosya: satirlar.length, yuklenen: n });
    }
    await db.exec('commit');
  } catch (e) {
    await db.exec('rollback');
    // Veritabaninin hata nesnesi satirin kendisini tasir (kisi adi, telefon): disari verilmez.
    throw new YedekHatasi(`${siradaki} yuklenemedi (kod ${e.code ?? 'yok'}${e.constraint ? ', kural ' + e.constraint : ''}${e.column ? ', sutun ' + e.column : ''}).`);
  }
  return sonuc;
}

/** Yuklemeden sonra karsiligi olmayan yabanci anahtarlar: [{tablo, hedef, satir}]. Giris hesaplari (auth) disarida. */
export async function kopukBaglar(db) {
  const { rows } = await db.query(`
    select cn.nspname || '.' || c.relname as tablo, hn.nspname || '.' || h.relname as hedef,
           array(select a.attname::text from unnest(k.conkey) with ordinality x (n, i) join pg_attribute a on a.attrelid = c.oid and a.attnum = x.n order by x.i) as kol,
           array(select a.attname::text from unnest(k.confkey) with ordinality x (n, i) join pg_attribute a on a.attrelid = h.oid and a.attnum = x.n order by x.i) as hkol
      from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_namespace cn on cn.oid = c.relnamespace
      join pg_class h on h.oid = k.confrelid join pg_namespace hn on hn.oid = h.relnamespace
     where k.contype = 'f' and cn.nspname in ('public', 'isletme') and hn.nspname in ('public', 'isletme') order by 1, 2`);
  const kopuk = [];
  for (const f of rows) {
    const { rows: [{ n }] } = await db.query(`select count(*)::int as n from ${kimlik(f.tablo)} a
      where ${f.kol.map((k) => `a.${kimlik(k)} is not null`).join(' and ')}
        and not exists (select 1 from ${kimlik(f.hedef)} b where ${f.kol.map((k, i) => `b.${kimlik(f.hkol[i])} = a.${kimlik(k)}`).join(' and ')})`);
    if (n) kopuk.push({ tablo: f.tablo, hedef: f.hedef, satir: n });
  }
  return kopuk;
}

/** Veritabaninda olup yedekte olmayan asil tablolar. ayna_*, kopya durumu, acik oturumlar ve islem kimlikleri sayilmaz. */
export async function eksikTablolar(db, yedek) {
  const { rows } = await db.query(`
    select n.nspname || '.' || c.relname as tablo from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind in ('r', 'p') and (n.nspname = 'public' or (n.nspname = 'isletme'
       and c.relname !~ '^ayna_' and c.relname not in ('nabiz', 'degisiklikler', 'golge_farklari', 'cihaz_oturumlari', 'islemler', 'eylemler', 'tasima_ham'))) order by 1`);
  return rows.map((r) => r.tablo).filter((t) => !(t in yedek.tablolar));
}

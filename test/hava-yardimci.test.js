// HavaYardimci modulunun saf fonksiyonlari icin testler. Calistirma: node --test test/
const test = require('node:test');
const assert = require('node:assert');
const HavaYardimci = require('../web/js/hava/hava-yardimci.js');
const HavaIlaclama = require('../web/js/hava/hava-ilaclama.js');

test('openMeteoUrl: dogru host, koordinat ve parametreler', () => {
  const u = new URL(HavaYardimci.openMeteoUrl(40.4, 26.6));
  assert.strictEqual(u.hostname, 'api.open-meteo.com');
  assert.strictEqual(u.searchParams.get('latitude'), '40.4');
  assert.strictEqual(u.searchParams.get('longitude'), '26.6');
  assert.strictEqual(u.searchParams.get('timezone'), 'Europe/Istanbul');
  assert.strictEqual(u.searchParams.get('forecast_days'), '7');
  assert.strictEqual(u.searchParams.get('current_weather'), 'true');
  assert.strictEqual(u.searchParams.get('hourly'), 'temperature_2m,precipitation,windspeed_10m,winddirection_10m,windgusts_10m,weathercode,relative_humidity_2m');
  assert.strictEqual(u.searchParams.get('daily'), 'temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode');
});

test('windyGommeUrl: dogru host, koordinat ve bulut katmani', () => {
  const u = new URL(HavaYardimci.windyGommeUrl(40.4, 26.6));
  assert.strictEqual(u.hostname, 'embed.windy.com');
  assert.strictEqual(u.searchParams.get('lat'), '40.4');
  assert.strictEqual(u.searchParams.get('lon'), '26.6');
  assert.strictEqual(u.searchParams.get('overlay'), 'clouds');
});

test('ikon/metin: bilinen weathercode eslemesi', () => {
  assert.strictEqual(HavaYardimci.ikon(0), '☀️');
  assert.strictEqual(HavaYardimci.ikon(61), '🌧️');
  assert.strictEqual(HavaYardimci.metin(95), 'Gök gürültülü sağanak');
});

test('ikon/metin: bilinmeyen weathercode varsayilana duser', () => {
  assert.strictEqual(HavaYardimci.ikon(999), '☁️');
  assert.strictEqual(HavaYardimci.metin(999), 'Bilinmiyor');
});

test('yonHarfi: 8 yon dogru harfe donusur', () => {
  assert.strictEqual(HavaYardimci.yonHarfi(0), 'K');
  assert.strictEqual(HavaYardimci.yonHarfi(45), 'KD');
  assert.strictEqual(HavaYardimci.yonHarfi(180), 'G');
  assert.strictEqual(HavaYardimci.yonHarfi(315), 'KB');
  assert.strictEqual(HavaYardimci.yonHarfi(360), 'K');
});

test('yonHarfi: gecersiz deger bos dize doner, firlatmaz', () => {
  assert.strictEqual(HavaYardimci.yonHarfi(NaN), '');
  assert.strictEqual(HavaYardimci.yonHarfi(undefined), '');
});

test('guncelOzet: dogru yanitttan ozet cikarir', () => {
  const ozet = HavaYardimci.guncelOzet({ current_weather: { temperature: 14.4, windspeed: 12, winddirection: 90, weathercode: 1 } });
  assert.deepStrictEqual(ozet, { sicaklik: 14, ikon: '🌤️', metin: 'Az bulutlu', ruzgarHizi: 12, ruzgarYonu: 'D' });
});

test('guncelOzet: eksik/bozuk yanitta null doner, firlatmaz', () => {
  assert.strictEqual(HavaYardimci.guncelOzet({}), null);
  assert.strictEqual(HavaYardimci.guncelOzet(null), null);
  assert.strictEqual(HavaYardimci.guncelOzet({ current_weather: {} }), null);
});

test('gunlukListesi: daily dizilerini birlestirir', () => {
  const liste = HavaYardimci.gunlukListesi({ daily: {
    time: ['2026-12-09', '2026-12-10'],
    temperature_2m_max: [15, 16], temperature_2m_min: [5, 6],
    precipitation_sum: [0, 2.5], weathercode: [0, 61]
  }});
  assert.strictEqual(liste.length, 2);
  assert.deepStrictEqual(liste[1], { tarih: '2026-12-10', maksSicaklik: 16, minSicaklik: 6, yagisMm: 2.5, ikon: '🌧️', metin: 'Yağmurlu', kod: 61 });
});

test('gunlukListesi: daily eksikse bos dizi doner', () => {
  assert.deepStrictEqual(HavaYardimci.gunlukListesi({}), []);
});

test('ilkGelecekSaatIndeksi: ilk gelecek saati bulur', () => {
  const zaman = ['2026-12-09T10:00', '2026-12-09T11:00', '2026-12-09T12:00'];
  assert.strictEqual(HavaYardimci.ilkGelecekSaatIndeksi(zaman, '2026-12-09T11:00'), 1);
});

test('ilkGelecekSaatIndeksi: bos/eksik dizide 0 doner', () => {
  assert.strictEqual(HavaYardimci.ilkGelecekSaatIndeksi([], '2026-12-09T11:00'), 0);
  assert.strictEqual(HavaYardimci.ilkGelecekSaatIndeksi(undefined, '2026-12-09T11:00'), 0);
});

test('saatlikListesi: baslangictan istenen sayida saat doner', () => {
  const liste = HavaYardimci.saatlikListesi({ hourly: {
    time: ['2026-12-09T10:00', '2026-12-09T11:00', '2026-12-09T12:00'],
    temperature_2m: [10, 11, 12], windspeed_10m: [5, 6, 7], winddirection_10m: [0, 90, 180],
    windgusts_10m: [8, 9, 10], precipitation: [0, 0.2, 1]
  }}, 1, 2);
  assert.strictEqual(liste.length, 2);
  assert.deepStrictEqual(liste[0], { saat: '2026-12-09T11:00', sicaklik: 11, ruzgarHizi: 6, ruzgarHamlesi: 9, ruzgarYonu: 'D', ruzgarYonuDerece: 90, yagisMm: 0.2, nem: null });
});

test('saatlikListesi: dizi sonuna yakinken tanimsiz eleman uretmez', () => {
  const liste = HavaYardimci.saatlikListesi({ hourly: {
    time: ['2026-12-09T10:00', '2026-12-09T11:00'],
    temperature_2m: [10, 11], windspeed_10m: [5, 6], winddirection_10m: [0, 90], windgusts_10m: [8, 9], precipitation: [0, 0]
  }}, 1, 24);
  assert.strictEqual(liste.length, 1);
  assert.ok(liste.every((s) => s.sicaklik !== undefined));
});

test('saatlikListesi: hourly eksikse bos dizi doner', () => {
  assert.deepStrictEqual(HavaYardimci.saatlikListesi({}, 0, 24), []);
});

test('gunAdiKisa: tarihten dogru kisa gun adini verir', () => {
  assert.strictEqual(HavaYardimci.gunAdiKisa('2026-01-01'), 'Per');
  assert.strictEqual(HavaYardimci.gunAdiKisa('2026-01-07'), 'Çar');
});

test('gunAy: tarihten yilsiz gun+ay dizesi verir', () => {
  assert.strictEqual(HavaYardimci.gunAy('2026-12-10'), '10 Ara');
});

test('bugununTarihiIstanbul: Istanbul saatine gore YYYY-MM-DD doner', () => {
  assert.strictEqual(HavaYardimci.bugununTarihiIstanbul(new Date('2026-01-01T21:30:00Z')), '2026-01-02');
  assert.strictEqual(HavaYardimci.bugununTarihiIstanbul(new Date('2026-01-01T20:30:00Z')), '2026-01-01');
});

test('saatDakika: epoch ms degerini Istanbul saatinde HH:MM yapar', () => {
  assert.strictEqual(HavaYardimci.saatDakika(Date.parse('2026-01-01T08:46:00+03:00')), '08:46');
});

test('KONUM: tek veri noktasi Evrese koordinatlari (hava-widget.js ve hava.js bunu paylasir)', () => {
  assert.strictEqual(HavaYardimci.KONUM.enlem, 40.66528);
  assert.strictEqual(HavaYardimci.KONUM.boylam, 26.88028);
});

test('BAYATLIK_ESIGI_MS: 1 saat (rozet ve dashboard bunu paylasir)', () => {
  assert.strictEqual(HavaYardimci.BAYATLIK_ESIGI_MS, 60 * 60 * 1000);
});

test('sicaklikRengi: -5 mavi, 35 koyu kirmizi; uclarin disi ayni renkte kalir', () => {
  assert.strictEqual(HavaYardimci.sicaklikRengi(-5), 'rgba(33, 102, 209, 1)');
  assert.strictEqual(HavaYardimci.sicaklikRengi(-20), 'rgba(33, 102, 209, 1)');
  assert.strictEqual(HavaYardimci.sicaklikRengi(35), 'rgba(139, 0, 0, 1)');
  assert.strictEqual(HavaYardimci.sicaklikRengi(44), 'rgba(139, 0, 0, 1)');
});

test('sicaklikRengi: iki durak arasini oranli karistirir, saydamlik alir', () => {
  // 20 (240,190,40) ile 25 (244,114,48) arasinin tam ortasi
  assert.strictEqual(HavaYardimci.sicaklikRengi(22.5, 0.4), 'rgba(242, 152, 44, 0.4)');
});

test('sicaklikRengi: deger yoksa gri doner', () => {
  assert.strictEqual(HavaYardimci.sicaklikRengi(null), 'rgba(194, 194, 194, 1)');
});

test('mmStr: yagis miktarini virgulle ve en cok tek ondalikla yazar', () => {
  assert.strictEqual(HavaYardimci.mmStr(1.3), '1,3');
  assert.strictEqual(HavaYardimci.mmStr(19), '19');
  assert.strictEqual(HavaYardimci.mmStr(0.30000000000000004), '0,3');
});

function gunlukVeri(tarihler, yagislar) {
  const bos = tarihler.map(() => 0);
  return { daily: { time: tarihler, temperature_2m_max: bos, temperature_2m_min: bos, precipitation_sum: yagislar, weathercode: bos } };
}

test('yagisToplamMetni: secili gunun gunluk toplamini verir', () => {
  const veri = gunlukVeri(['2026-12-11', '2026-12-12'], [0.8, 19]);
  assert.strictEqual(HavaYardimci.yagisToplamMetni(veri, '2026-12-12'), 'Günün beklenen toplam yağışı: 19 mm');
});

test('yagisToplamMetni: yagis yoksa ya da gun veride yoksa bos doner', () => {
  const veri = gunlukVeri(['2026-12-11'], [0]);
  assert.strictEqual(HavaYardimci.yagisToplamMetni(veri, '2026-12-11'), '');
  assert.strictEqual(HavaYardimci.yagisToplamMetni(veri, '2026-12-20'), '');
  assert.strictEqual(HavaYardimci.yagisToplamMetni({}, '2026-12-11'), '');
});

// ---- Nem ve ilaclama uygunlugu ----

test('saatlikListesi: nemi tasir; eski onbellekte nem yoksa null olur', () => {
  const temel = {
    time: ['2026-12-17T00:00'], temperature_2m: [10], windspeed_10m: [5], windgusts_10m: [8],
    winddirection_10m: [90], precipitation: [0]
  };
  const yeni = HavaYardimci.saatlikListesi({ hourly: Object.assign({ relative_humidity_2m: [63] }, temel) }, 0, 1);
  assert.strictEqual(yeni[0].nem, 63);
  const eski = HavaYardimci.saatlikListesi({ hourly: temel }, 0, 1);
  assert.strictEqual(eski[0].nem, null);
});

test('gunlukNemOrtalamasi: secili gunun 24 saatinin ortalamasi, yuvarlanmis', () => {
  const zaman = [];
  const nem = [];
  for (let s = 0; s < 24; s++) { zaman.push('2026-12-17T' + String(s).padStart(2, '0') + ':00'); nem.push(s < 12 ? 60 : 71); }
  zaman.push('2026-12-18T00:00'); nem.push(10);
  const veri = { hourly: { time: zaman, relative_humidity_2m: nem } };
  assert.strictEqual(HavaYardimci.gunlukNemOrtalamasi(veri, '2026-12-17'), 66); // (12*60+12*71)/24 = 65,5
});

test('gunlukNemOrtalamasi: nem verisi ya da gun yoksa null', () => {
  assert.strictEqual(HavaYardimci.gunlukNemOrtalamasi({}, '2026-12-17'), null);
  assert.strictEqual(HavaYardimci.gunlukNemOrtalamasi({ hourly: { time: ['2026-12-17T00:00'] } }, '2026-12-17'), null);
  assert.strictEqual(HavaYardimci.gunlukNemOrtalamasi({ hourly: { time: ['2026-12-17T00:00'], relative_humidity_2m: [50] } }, '2026-12-20'), null);
});

// Tek bir saatin degerlerini verip ilaclamaUygunlugu sonucunu alir.
function saatDegerle(ozellik, yontem, oncesi, sonrasi) {
  const iyi = { sicaklik: 18, ruzgarHizi: 7, ruzgarHamlesi: 10, nem: 70, yagisMm: 0 };
  const saat = Object.assign({}, iyi, ozellik);
  const liste = [];
  (oncesi || []).forEach((o, k) => liste.push(Object.assign({ saat: 'g' + k }, iyi, o)));
  const indeks = liste.length;
  liste.push(Object.assign({ saat: '2026-12-17T10:00' }, saat));
  (sonrasi || []).forEach((o, k) => liste.push(Object.assign({ saat: 'h' + k }, iyi, o)));
  return HavaIlaclama.uygunluk(liste, yontem)[indeks];
}

test('ilaclamaUygunlugu: hepsi sinir icindeyse uygun ve neden yok', () => {
  const s = saatDegerle({}, 'pulverizator');
  assert.strictEqual(s.durum, 'uygun');
  assert.deepStrictEqual(s.nedenler, []);
  assert.strictEqual(s.saat, '2026-12-17T10:00');
});

test('ilaclamaUygunlugu: ruzgar pulverizator sinirlari (3-12 uygun, 12-15 dikkat, 15 ustu degil)', () => {
  assert.strictEqual(saatDegerle({ ruzgarHizi: 12 }, 'pulverizator').durum, 'uygun');
  assert.strictEqual(saatDegerle({ ruzgarHizi: 13 }, 'pulverizator').durum, 'dikkat');
  assert.strictEqual(saatDegerle({ ruzgarHizi: 15 }, 'pulverizator').durum, 'dikkat');
  const degil = saatDegerle({ ruzgarHizi: 19 }, 'pulverizator');
  assert.strictEqual(degil.durum, 'uygun_degil');
  assert.deepStrictEqual(degil.nedenler, ['rüzgar 19 km/s çok güçlü']);
});

test('ilaclamaUygunlugu: drone ruzgarda daha siki (10 uygun, 11 dikkat)', () => {
  assert.strictEqual(saatDegerle({ ruzgarHizi: 10, ruzgarHamlesi: 12 }, 'drone').durum, 'uygun');
  assert.strictEqual(saatDegerle({ ruzgarHizi: 11, ruzgarHamlesi: 12 }, 'drone').durum, 'dikkat');
  assert.strictEqual(saatDegerle({ ruzgarHizi: 11, ruzgarHamlesi: 12 }, 'pulverizator').durum, 'uygun');
});

test('ilaclamaUygunlugu: durgun hava (3 km/s alti) dikkat, surukleme uyarisi verir', () => {
  const s = saatDegerle({ ruzgarHizi: 2, ruzgarHamlesi: 3 }, 'pulverizator');
  assert.strictEqual(s.durum, 'dikkat');
  assert.deepStrictEqual(s.nedenler, ['rüzgar 2 km/s: hava durgun, ilaç havada asılı kalıp sürüklenebilir']);
});

test('ilaclamaUygunlugu: durgun hava mesaji ondalikli yazar (2,6 "3" gibi gorunup sinirla celismesin)', () => {
  const s = saatDegerle({ ruzgarHizi: 2.6, ruzgarHamlesi: 4 }, 'pulverizator');
  assert.deepStrictEqual(s.nedenler, ['rüzgar 2,6 km/s: hava durgun, ilaç havada asılı kalıp sürüklenebilir']);
});

test('ilaclamaUygunlugu: ani ruzgar (pulverizator 18/25, drone 15/20)', () => {
  assert.strictEqual(saatDegerle({ ruzgarHamlesi: 18 }, 'pulverizator').durum, 'uygun');
  const d = saatDegerle({ ruzgarHamlesi: 22 }, 'pulverizator');
  assert.strictEqual(d.durum, 'dikkat');
  assert.deepStrictEqual(d.nedenler, ['ani rüzgar 22 km/s']);
  assert.strictEqual(saatDegerle({ ruzgarHamlesi: 26 }, 'pulverizator').durum, 'uygun_degil');
  assert.strictEqual(saatDegerle({ ruzgarHamlesi: 16 }, 'drone').durum, 'dikkat');
  assert.strictEqual(saatDegerle({ ruzgarHamlesi: 21 }, 'drone').durum, 'uygun_degil');
});

test('ilaclamaUygunlugu: sicaklik sinirlari (pulverizator 10-25 / 5-28, drone alt sinir 8)', () => {
  assert.strictEqual(saatDegerle({ sicaklik: 10 }, 'pulverizator').durum, 'uygun');
  assert.strictEqual(saatDegerle({ sicaklik: 25 }, 'pulverizator').durum, 'uygun');
  const soguk = saatDegerle({ sicaklik: 7 }, 'pulverizator');
  assert.strictEqual(soguk.durum, 'dikkat');
  assert.deepStrictEqual(soguk.nedenler, ['sıcaklık 7° biraz düşük']);
  assert.strictEqual(saatDegerle({ sicaklik: 5 }, 'pulverizator').durum, 'dikkat');
  assert.strictEqual(saatDegerle({ sicaklik: 4 }, 'pulverizator').durum, 'uygun_degil');
  assert.strictEqual(saatDegerle({ sicaklik: 28 }, 'pulverizator').durum, 'dikkat');
  const sicak = saatDegerle({ sicaklik: 30 }, 'pulverizator');
  assert.strictEqual(sicak.durum, 'uygun_degil');
  assert.deepStrictEqual(sicak.nedenler, ['sıcaklık 30° çok yüksek']);
  assert.strictEqual(saatDegerle({ sicaklik: 7 }, 'drone').durum, 'uygun_degil');
  assert.strictEqual(saatDegerle({ sicaklik: 8 }, 'drone').durum, 'dikkat');
});

test('ilaclamaUygunlugu: nem sinirlari (pulverizator 50/40, drone 55/45)', () => {
  assert.strictEqual(saatDegerle({ nem: 50 }, 'pulverizator').durum, 'uygun');
  const az = saatDegerle({ nem: 45 }, 'pulverizator');
  assert.strictEqual(az.durum, 'dikkat');
  assert.deepStrictEqual(az.nedenler, ['nem %45 biraz düşük']);
  assert.strictEqual(saatDegerle({ nem: 40 }, 'pulverizator').durum, 'dikkat');
  const cokAz = saatDegerle({ nem: 39 }, 'pulverizator');
  assert.strictEqual(cokAz.durum, 'uygun_degil');
  assert.deepStrictEqual(cokAz.nedenler, ['nem %39 çok düşük']);
  assert.strictEqual(saatDegerle({ nem: 52 }, 'drone').durum, 'dikkat');
  assert.strictEqual(saatDegerle({ nem: 44 }, 'drone').durum, 'uygun_degil');
});

test('ilaclamaUygunlugu: yagmur - bu saat ve sonraki 3 saatte uygun degil, 4-5 saat sonra dikkat', () => {
  const yok = { yagisMm: 0 };
  const var1 = { yagisMm: 0.3 };
  const simdi = saatDegerle({ yagisMm: 0.3 }, 'pulverizator');
  assert.strictEqual(simdi.durum, 'uygun_degil');
  assert.deepStrictEqual(simdi.nedenler, ['şu saatte yağış var']);
  const uc = saatDegerle({}, 'pulverizator', [], [yok, yok, var1]);
  assert.strictEqual(uc.durum, 'uygun_degil');
  assert.deepStrictEqual(uc.nedenler, ['3 saat sonra yağmur bekleniyor']);
  const dort = saatDegerle({}, 'pulverizator', [], [yok, yok, yok, var1]);
  assert.strictEqual(dort.durum, 'dikkat');
  assert.deepStrictEqual(dort.nedenler, ['4 saat sonra yağmur bekleniyor']);
  const bes = saatDegerle({}, 'drone', [], [yok, yok, yok, yok, var1]);
  assert.strictEqual(bes.durum, 'dikkat');
  assert.deepStrictEqual(bes.nedenler, ['5 saat sonra yağmur bekleniyor']);
  const alti = saatDegerle({}, 'drone', [], [yok, yok, yok, yok, yok, var1]);
  assert.strictEqual(alti.durum, 'uygun');
});

test('ilaclamaUygunlugu: cok hafif yagis (0,2 mm altinda) yagmur sayilmaz; gecmis saatlere bakilmaz', () => {
  assert.strictEqual(saatDegerle({ yagisMm: 0.1 }, 'pulverizator').durum, 'uygun');
  assert.strictEqual(saatDegerle({}, 'pulverizator', [{ yagisMm: 5 }], []).durum, 'uygun');
});

test('ilaclamaUygunlugu: en kotu olcut karar verir, nedenler ciddiyet sirasinda', () => {
  const s = saatDegerle({ ruzgarHizi: 13, nem: 30, sicaklik: 7 }, 'pulverizator');
  assert.strictEqual(s.durum, 'uygun_degil');
  assert.deepStrictEqual(s.nedenler, ['nem %30 çok düşük', 'rüzgar 13 km/s biraz güçlü', 'sıcaklık 7° biraz düşük']);
});

test('ilaclamaUygunlugu: eksik olcut atlanir; sicaklik ve ruzgar ikisi de yoksa bilinmiyor', () => {
  assert.strictEqual(saatDegerle({ nem: null }, 'pulverizator').durum, 'uygun');
  assert.strictEqual(saatDegerle({ sicaklik: null, ruzgarHizi: null }, 'drone').durum, 'bilinmiyor');
});

test('ilaclamaUygunlugu: bilinmeyen yontem hata verir', () => {
  assert.throws(() => HavaIlaclama.uygunluk([], 'traktor'));
});

function sonucDizisi(saatDurumlari) {
  return saatDurumlari.map(([saat, durum]) => ({ saat: saat, durum: durum, nedenler: [] }));
}

test('enUygunAralik: en uzun uygun ardisik saat dizisi; bitis son saatin sonudur', () => {
  const r = sonucDizisi([
    ['2026-12-17T07:00', 'uygun'],
    ['2026-12-17T08:00', 'uygun'],
    ['2026-12-17T09:00', 'dikkat'],
    ['2026-12-17T10:00', 'uygun'],
    ['2026-12-17T11:00', 'uygun'],
    ['2026-12-17T12:00', 'uygun']
  ]);
  assert.deepStrictEqual(HavaIlaclama.enUygunAralik(r), { bas: '10:00', bit: '13:00' });
});

test('enUygunAralik: gece saatleri (05:00-21:00 disi) ve gecmis saatler sayilmaz', () => {
  const r = sonucDizisi([
    ['2026-12-17T02:00', 'uygun'], ['2026-12-17T03:00', 'uygun'], ['2026-12-17T04:00', 'uygun'],
    ['2026-12-17T08:00', 'uygun'], ['2026-12-17T20:00', 'uygun'], ['2026-12-17T21:00', 'uygun']
  ]);
  assert.deepStrictEqual(HavaIlaclama.enUygunAralik(r), { bas: '08:00', bit: '09:00' });
  assert.deepStrictEqual(HavaIlaclama.enUygunAralik(r, '2026-12-17T09:00'), { bas: '20:00', bit: '21:00' });
  assert.strictEqual(HavaIlaclama.enUygunAralik(r, '2026-12-17T21:00'), null);
});

test('enUygunAralik: araya giren bosluk diziyi boler (ardisik olmayan saatler birlesmez)', () => {
  const r = sonucDizisi([['2026-12-17T08:00', 'uygun'], ['2026-12-17T10:00', 'uygun']]);
  assert.deepStrictEqual(HavaIlaclama.enUygunAralik(r), { bas: '08:00', bit: '09:00' });
});

test('enUygunMetni: aralik varsa yazar, yoksa uygun saat olmadigini soyler', () => {
  assert.strictEqual(HavaIlaclama.enUygunMetni({ bas: '08:00', bit: '12:00' }), 'En uygun: 08:00–12:00');
  assert.strictEqual(HavaIlaclama.enUygunMetni(null), 'Bu gün uygun saat yok');
});

test('suankiSaatIstanbul: Istanbul tarihi ve saati, dakikasiz', () => {
  assert.strictEqual(HavaYardimci.suankiSaatIstanbul(new Date('2026-12-17T07:46:00Z')), '2026-12-17T10:00');
  assert.strictEqual(HavaYardimci.suankiSaatIstanbul(new Date('2026-12-17T21:30:00Z')), '2026-12-18T00:00');
});

test('nedenMetni: durum etiketi ve nedenleri tek cumlede birlestirir', () => {
  assert.strictEqual(HavaIlaclama.nedenMetni({ saat: '2026-12-17T14:00', durum: 'uygun_degil', nedenler: ['rüzgar 19 km/s çok güçlü', 'nem %35 çok düşük'] }),
    '14:00 · Uygun değil: rüzgar 19 km/s çok güçlü; nem %35 çok düşük');
  assert.strictEqual(HavaIlaclama.nedenMetni({ saat: '2026-12-17T09:00', durum: 'uygun', nedenler: [] }), '09:00 · Uygun');
  assert.strictEqual(HavaIlaclama.nedenMetni({ saat: '2026-12-17T09:00', durum: 'bilinmiyor', nedenler: [] }), '09:00 · Veri yok');
});

// ---- Rüzgar oku, ilaçlama özeti, tarımsal özet ----

test('ruzgarOkAcisi: ok ruzgarin gittigi yonu gosterir (veri "nereden" eser), gecersizse null', () => {
  assert.strictEqual(HavaYardimci.ruzgarOkAcisi(0), 180);   // kuzeyden eser -> guneye gider
  assert.strictEqual(HavaYardimci.ruzgarOkAcisi(270), 90);  // bati -> doguya
  assert.strictEqual(HavaYardimci.ruzgarOkAcisi(350), 170);
  assert.strictEqual(HavaYardimci.ruzgarOkAcisi(360), 180);
  assert.strictEqual(HavaYardimci.ruzgarOkAcisi(null), null);
  assert.strictEqual(HavaYardimci.ruzgarOkAcisi(undefined), null);
});

test('ilaclamaOzeti: iki yontemin en uygun araligini tek satirda verir', () => {
  assert.strictEqual(HavaIlaclama.ozet({ bas: '08:00', bit: '12:00' }, null),
    'Pülverizatör 08:00–12:00 · Drone uygun saat yok');
  assert.strictEqual(HavaIlaclama.ozet(null, null), 'Pülverizatör ve drone için uygun saat yok');
  assert.strictEqual(HavaIlaclama.ozet({ bas: '09:00', bit: '11:00' }, { bas: '09:00', bit: '10:00' }),
    'Pülverizatör 09:00–11:00 · Drone 09:00–10:00');
});

// 7 gunluk sahte veri: gun basina [min, max, yagis, kod, enYuksekHamle]
function yediGun(gunler) {
  const tarihler = gunler.map((_, i) => '2026-12-' + String(17 + i).padStart(2, '0'));
  const zaman = [];
  const hamle = [];
  tarihler.forEach((t, i) => { zaman.push(t + 'T00:00', t + 'T12:00'); hamle.push(5, gunler[i][4]); });
  return {
    daily: {
      time: tarihler,
      temperature_2m_min: gunler.map((g) => g[0]), temperature_2m_max: gunler.map((g) => g[1]),
      precipitation_sum: gunler.map((g) => g[2]), weathercode: gunler.map((g) => g[3])
    },
    hourly: { time: zaman, windgusts_10m: hamle }
  };
}
const SAKIN = [8, 16, 0, 3, 20];

test('tarimOzeti: sakin haftada bos liste doner', () => {
  assert.deepStrictEqual(HavaYardimci.tarimOzeti(yediGun([SAKIN, SAKIN, SAKIN]), '2026-12-17'), []);
  assert.deepStrictEqual(HavaYardimci.tarimOzeti({}, '2026-12-17'), []);
});

test('tarimOzeti: don riski (en dusuk 0 ve alti); bugun ve yarin adla, digerleri gun kisaltmasiyla', () => {
  // 17 Per (bugun), 18 Cum (yarin), 19 Cmt
  const o = HavaYardimci.tarimOzeti(yediGun([[-2.4, 8, 0, 3, 20], SAKIN, [-0.4, 9, 0, 3, 20]]), '2026-12-17');
  assert.strictEqual(o.length, 1);
  assert.strictEqual(o[0].tur, 'don');
  assert.strictEqual(o[0].metin, 'Don riski: Bugün -2°, Cmt 0°');
});

test('tarimOzeti: 0-2 derece arasi zemin donu ihtimali olarak ayri yazilir', () => {
  const o = HavaYardimci.tarimOzeti(yediGun([SAKIN, [1.2, 9, 0, 3, 20]]), '2026-12-17');
  assert.deepStrictEqual(o.map((x) => x.tur), ['zemin-donu']);
  assert.strictEqual(o[0].metin, 'Zemin donu ihtimali: Yarın 1°');
});

test('tarimOzeti: yagis - 10 mm yogun, 20 mm ve ustu asiri', () => {
  const o = HavaYardimci.tarimOzeti(yediGun([[8, 16, 9.9, 61, 20], [8, 16, 10, 63, 20], [8, 16, 23.4, 65, 20]]), '2026-12-17');
  assert.deepStrictEqual(o.map((x) => x.tur), ['asiri-yagis', 'yogun-yagis']);
  assert.strictEqual(o[0].metin, 'Aşırı yağış: Cmt 23 mm');
  assert.strictEqual(o[1].metin, 'Yoğun yağış: Yarın 10 mm');
});

test('tarimOzeti: sicaklik - 30 yuksek, 35 ve ustu asiri', () => {
  const o = HavaYardimci.tarimOzeti(yediGun([[18, 29.9, 0, 0, 20], [18, 30, 0, 0, 20], [20, 36.4, 0, 0, 20]]), '2026-12-17');
  assert.deepStrictEqual(o.map((x) => x.tur), ['asiri-sicak', 'yuksek-sicak']);
  assert.strictEqual(o[0].metin, 'Aşırı sıcak: Cmt 36°');
  assert.strictEqual(o[1].metin, 'Yüksek sıcaklık: Yarın 30°');
});

test('tarimOzeti: kuvvetli ruzgar gunun en yuksek ani ruzgarindan (50 km/s ve ustu)', () => {
  const o = HavaYardimci.tarimOzeti(yediGun([[8, 16, 0, 3, 49], [8, 16, 0, 3, 62.4]]), '2026-12-17');
  assert.deepStrictEqual(o.map((x) => x.tur), ['kuvvetli-ruzgar']);
  assert.strictEqual(o[0].metin, 'Kuvvetli rüzgar: Yarın ani 62 km/s');
});

test('tarimOzeti: dolu (96/99), saganak (95), kar; gun tek bir hava olayi kurali ile yazilir', () => {
  const o = HavaYardimci.tarimOzeti(yediGun([[8, 16, 0, 96, 20], [8, 16, 0, 95, 20], [-3, 2, 0, 73, 20]]), '2026-12-17');
  assert.deepStrictEqual(o.map((x) => x.tur), ['don', 'dolu', 'saganak', 'kar']);
  assert.strictEqual(o[1].metin, 'Dolu ihtimali: Bugün');
  assert.strictEqual(o[2].metin, 'Gök gürültülü sağanak: Yarın');
  assert.strictEqual(o[3].metin, 'Kar yağışı: Cmt');
});

test('tarimOzeti: her madde bir ikon tasir', () => {
  const o = HavaYardimci.tarimOzeti(yediGun([[-2, 8, 0, 3, 20]]), '2026-12-17');
  assert.ok(o[0].ikon.length > 0);
});

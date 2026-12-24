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
  assert.strictEqual(u.searchParams.get('hourly'), 'temperature_2m,precipitation,windspeed_10m,winddirection_10m,windgusts_10m,weathercode,relative_humidity_2m,dew_point_2m,temperature_80m,precipitation_probability');
  assert.strictEqual(u.searchParams.get('daily'), 'temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode,sunrise,sunset');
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
  assert.deepStrictEqual(liste[1], { tarih: '2026-12-10', maksSicaklik: 16, minSicaklik: 6, yagisMm: 2.5, ikon: '🌧️', metin: 'Hafif yağmur', kod: 61 });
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
  assert.deepStrictEqual(liste[0], { saat: '2026-12-09T11:00', sicaklik: 11, ruzgarHizi: 6, ruzgarHamlesi: 9, ruzgarYonu: 'D', ruzgarYonuDerece: 90, yagisMm: 0.2, nem: null, donNoktasi: null, sicaklik80: null, yagisOlasiligi: null, havaKodu: null, ikon: null, gunDogumu: null, gunBatimi: null });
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

// Tek bir saatin degerlerini verip HavaIlaclama.uygunluk sonucunu alir. Taban saat: 10:00, gun 07:30-16:50
// (gunduz, cig penceresi disinda), ruzgar 7, sicaklik 18, nem 70 (Delta T ~3,6), yagis yok.
function saatDegerle(ozellik, yontem, oncesi, sonrasi) {
  const iyi = { sicaklik: 18, ruzgarHizi: 7, ruzgarHamlesi: 10, nem: 70, yagisMm: 0, donNoktasi: 12,
    gunDogumu: '2026-12-17T07:30', gunBatimi: '2026-12-17T16:50' };
  const saat = Object.assign({}, iyi, ozellik);
  const liste = [];
  (oncesi || []).forEach((o, k) => liste.push(Object.assign({ saat: 'g' + k }, iyi, o)));
  const indeks = liste.length;
  liste.push(Object.assign({ saat: ozellik && ozellik.saat ? ozellik.saat : '2026-12-17T10:00' }, saat));
  (sonrasi || []).forEach((o, k) => liste.push(Object.assign({ saat: 'h' + k }, iyi, o)));
  return HavaIlaclama.uygunluk(liste, yontem)[indeks];
}

test('uygunluk: hepsi sinir icindeyse uygun ve neden yok', () => {
  const s = saatDegerle({}, 'pulverizator');
  assert.strictEqual(s.durum, 'uygun');
  assert.deepStrictEqual(s.nedenler, []);
  assert.strictEqual(s.saat, '2026-12-17T10:00');
  assert.strictEqual(saatDegerle({}, 'drone').durum, 'uygun');
});

test('uygunluk: ruzgar pulverizator (3-15 uygun, 15-20 ve 3 alti dikkat, 20 ustu degil)', () => {
  assert.strictEqual(saatDegerle({ ruzgarHizi: 15 }, 'pulverizator').durum, 'uygun');
  assert.strictEqual(saatDegerle({ ruzgarHizi: 3 }, 'pulverizator').durum, 'uygun');
  assert.strictEqual(saatDegerle({ ruzgarHizi: 16, ruzgarHamlesi: 17 }, 'pulverizator').durum, 'dikkat');
  assert.strictEqual(saatDegerle({ ruzgarHizi: 20, ruzgarHamlesi: 17 }, 'pulverizator').durum, 'dikkat');
  const degil = saatDegerle({ ruzgarHizi: 21, ruzgarHamlesi: 17 }, 'pulverizator');
  assert.strictEqual(degil.durum, 'uygun_degil');
  assert.deepStrictEqual(degil.nedenler, ['rüzgar 21 km/s çok güçlü']);
  assert.strictEqual(saatDegerle({ ruzgarHizi: 2.9, ruzgarHamlesi: 5 }, 'pulverizator').durum, 'dikkat');
});

test('uygunluk: ruzgar drone (2-10 uygun, 10-18 ve 2 alti dikkat, 18 ustu degil)', () => {
  assert.strictEqual(saatDegerle({ ruzgarHizi: 2 }, 'drone').durum, 'uygun');
  assert.strictEqual(saatDegerle({ ruzgarHizi: 10, ruzgarHamlesi: 12 }, 'drone').durum, 'uygun');
  assert.strictEqual(saatDegerle({ ruzgarHizi: 11, ruzgarHamlesi: 12 }, 'drone').durum, 'dikkat');
  assert.strictEqual(saatDegerle({ ruzgarHizi: 18, ruzgarHamlesi: 18 }, 'drone').durum, 'dikkat');
  assert.strictEqual(saatDegerle({ ruzgarHizi: 12, ruzgarHamlesi: 18 }, 'drone').durum, 'dikkat'); // 10 ustu dikkat, hamle 18 uygun
  const degil = saatDegerle({ ruzgarHizi: 19, ruzgarHamlesi: 18 }, 'drone');
  assert.strictEqual(degil.durum, 'uygun_degil');
  assert.deepStrictEqual(degil.nedenler, ['rüzgar 19 km/s çok güçlü']);
  assert.strictEqual(saatDegerle({ ruzgarHizi: 1.9, ruzgarHamlesi: 3 }, 'drone').durum, 'dikkat');
});

test('uygunluk: zayif/durgun hava dikkat; mesaj ondalikli yazar (2,6 "3" gibi gorunup sinirla celismesin)', () => {
  const s = saatDegerle({ ruzgarHizi: 0, ruzgarHamlesi: 2 }, 'pulverizator');
  assert.strictEqual(s.durum, 'dikkat');
  assert.ok(s.nedenler.includes('rüzgar 0 km/s çok zayıf: ilaç havada asılı kalıp sürüklenebilir'));
  const k = saatDegerle({ ruzgarHizi: 1.6, ruzgarHamlesi: 3 }, 'drone');
  assert.ok(k.nedenler.includes('rüzgar 1,6 km/s çok zayıf: ilaç havada asılı kalıp sürüklenebilir'));
});

test('uygunluk: ani ruzgar (pulverizator 18/25, drone 18/22)', () => {
  assert.strictEqual(saatDegerle({ ruzgarHamlesi: 18 }, 'pulverizator').durum, 'uygun');
  const d = saatDegerle({ ruzgarHamlesi: 22 }, 'pulverizator');
  assert.strictEqual(d.durum, 'dikkat');
  assert.deepStrictEqual(d.nedenler, ['ani rüzgar 22 km/s']);
  assert.strictEqual(saatDegerle({ ruzgarHamlesi: 26 }, 'pulverizator').durum, 'uygun_degil');
  assert.strictEqual(saatDegerle({ ruzgarHamlesi: 18 }, 'drone').durum, 'uygun');
  assert.strictEqual(saatDegerle({ ruzgarHamlesi: 20 }, 'drone').durum, 'dikkat');
  assert.strictEqual(saatDegerle({ ruzgarHamlesi: 23 }, 'drone').durum, 'uygun_degil');
});

test('uygunluk: sicaklik pulverizator (10-28 uygun, 5-10 ve 28-30 dikkat, 5 alti ve 30 ustu degil)', () => {
  assert.strictEqual(saatDegerle({ sicaklik: 10, donNoktasi: 4 }, 'pulverizator').durum, 'uygun');
  assert.strictEqual(saatDegerle({ sicaklik: 28, donNoktasi: 18 }, 'pulverizator').durum, 'uygun');
  const sicak = saatDegerle({ sicaklik: 29, donNoktasi: 19 }, 'pulverizator');
  assert.strictEqual(sicak.durum, 'dikkat');
  assert.ok(sicak.nedenler.includes('sıcaklık 29° biraz yüksek'));
  assert.strictEqual(saatDegerle({ sicaklik: 30, donNoktasi: 20 }, 'pulverizator').durum, 'dikkat');
  const cokSicak = saatDegerle({ sicaklik: 31, donNoktasi: 21 }, 'pulverizator');
  assert.strictEqual(cokSicak.durum, 'uygun_degil');
  assert.ok(cokSicak.nedenler.includes('sıcaklık 31° çok yüksek'));
  const soguk = saatDegerle({ sicaklik: 7, donNoktasi: 1 }, 'pulverizator');
  assert.strictEqual(soguk.durum, 'dikkat');
  assert.ok(soguk.nedenler.includes('sıcaklık 7° biraz düşük'));
  assert.strictEqual(saatDegerle({ sicaklik: 5, donNoktasi: -1 }, 'pulverizator').durum, 'dikkat');
  assert.strictEqual(saatDegerle({ sicaklik: 4, donNoktasi: -2 }, 'pulverizator').durum, 'uygun_degil');
});

test('uygunluk: sicaklik drone (15-25 ideal, 10-15 ve 25-29 dikkat, 10 alti ve 29 ustu degil)', () => {
  assert.strictEqual(saatDegerle({ sicaklik: 15, donNoktasi: 9 }, 'drone').durum, 'uygun');
  assert.strictEqual(saatDegerle({ sicaklik: 25, donNoktasi: 15 }, 'drone').durum, 'uygun');
  assert.strictEqual(saatDegerle({ sicaklik: 14, donNoktasi: 8 }, 'drone').durum, 'dikkat');
  assert.strictEqual(saatDegerle({ sicaklik: 10, donNoktasi: 4 }, 'drone').durum, 'dikkat');
  assert.strictEqual(saatDegerle({ sicaklik: 9, donNoktasi: 3 }, 'drone').durum, 'uygun_degil');
  assert.strictEqual(saatDegerle({ sicaklik: 29, donNoktasi: 19 }, 'drone').durum, 'dikkat');
  assert.strictEqual(saatDegerle({ sicaklik: 30, donNoktasi: 20 }, 'drone').durum, 'uygun_degil');
});

test('uygunluk: nem (pulverizator 50 uygun / 40 alti degil, drone 55 uygun / 30 alti degil)', () => {
  assert.strictEqual(saatDegerle({ nem: 50, donNoktasi: 7 }, 'pulverizator').durum, 'uygun');
  const az = saatDegerle({ nem: 45, donNoktasi: 5 }, 'pulverizator');
  assert.strictEqual(az.durum, 'dikkat');
  assert.ok(az.nedenler.includes('nem %45 biraz düşük'));
  assert.strictEqual(saatDegerle({ nem: 40, donNoktasi: 4 }, 'pulverizator').durum, 'dikkat');
  const cokAz = saatDegerle({ nem: 39, donNoktasi: 3 }, 'pulverizator');
  assert.strictEqual(cokAz.durum, 'uygun_degil');
  assert.ok(cokAz.nedenler.includes('nem %39 çok düşük: damlalar havada buharlaşır'));
  assert.strictEqual(saatDegerle({ nem: 55, donNoktasi: 8 }, 'drone').durum, 'uygun');
  assert.strictEqual(saatDegerle({ nem: 52, donNoktasi: 7 }, 'drone').durum, 'dikkat');
  assert.strictEqual(saatDegerle({ nem: 30, donNoktasi: -1 }, 'drone').durum, 'dikkat'); // 30 ve ustu: dikkat
  assert.strictEqual(saatDegerle({ nem: 29, donNoktasi: -2 }, 'drone').durum, 'uygun_degil');
});

test('uygunluk: cok nemli hava (ilac kurumaz, yagis/cig olabilir): pulverizator 80 ustu dikkat, ikisinde de 85 ustu uygun degil', () => {
  assert.strictEqual(saatDegerle({ nem: 80, donNoktasi: 14 }, 'pulverizator').durum, 'uygun'); // Delta T ~2,3 ve nem 80: sinirda uygun
  const p = saatDegerle({ nem: 84, donNoktasi: 15 }, 'pulverizator');
  assert.strictEqual(p.durum, 'dikkat');
  assert.ok(p.nedenler.includes('nem %84 yüksek: ilaç geç kurur'));
  const degil = saatDegerle({ nem: 86, donNoktasi: 15 }, 'pulverizator');
  assert.strictEqual(degil.durum, 'uygun_degil');
  assert.ok(degil.nedenler.includes('nem %86 çok yüksek: ilaç kurumaz, yağış olabilir'));
  assert.strictEqual(saatDegerle({ nem: 85, donNoktasi: 15 }, 'drone').durum, 'dikkat'); // 85 uygun, ama Delta T <2
  assert.strictEqual(saatDegerle({ nem: 86, donNoktasi: 15 }, 'drone').durum, 'uygun_degil');
});

test('islakTermometre / deltaT: Stull formulu, bilinen degerlere yakin', () => {
  const yakin = (x, a, b) => assert.ok(x >= a && x <= b, x + ' ' + a + '-' + b);
  yakin(HavaIlaclama.deltaT(20, 50), 6.0, 6.6);
  yakin(HavaIlaclama.deltaT(10, 90), 0.9, 1.3);
  yakin(HavaIlaclama.deltaT(30, 30), 11.3, 12.0);
  assert.strictEqual(HavaIlaclama.deltaT(null, 50), null);
  assert.strictEqual(HavaIlaclama.deltaT(20, null), null);
});

test('uygunluk: Delta T (ideal 2-8; 2 alti dikkat; drone 10, pulverizator 12 ustunde uygun degil)', () => {
  // T=28, nem 30 -> Delta T ~11: drone icin uygun degil (>10). Nem 30 drone'da yalniz dikkat.
  const kuru = { sicaklik: 28, nem: 30, donNoktasi: 8 };
  const d = saatDegerle(kuru, 'drone');
  assert.strictEqual(d.durum, 'uygun_degil');
  assert.ok(d.nedenler.some((n) => n.startsWith('hava çok kuru')));
  // pulverizator ayni havada nem yuzunden uygun degil ama Delta T de dikkat olarak yazilir
  assert.ok(saatDegerle(kuru, 'pulverizator').nedenler.some((n) => n.startsWith('hava çok kuru')));
  // T=18, nem 84 -> Delta T ~1,9: drone'da (nem 85'e kadar uygun) yalniz Delta T dikkat
  const nemli = saatDegerle({ nem: 84, donNoktasi: 15 }, 'drone');
  assert.strictEqual(nemli.durum, 'dikkat');
  assert.deepStrictEqual(nemli.nedenler, ['hava çok doygun: damlalar havada kalır']);
  // taban (T18, nem70): Delta T ~3,6 -> uygun, neden yok
  assert.deepStrictEqual(saatDegerle({}, 'drone').nedenler, []);
});

test('uygunluk: gece ve gun dogumundan sonraki ilk saat dikkat (sicaklik terslenmesi)', () => {
  const gece = saatDegerle({ saat: '2026-12-17T05:00' }, 'pulverizator');
  assert.strictEqual(gece.durum, 'dikkat');
  assert.ok(gece.nedenler.includes('gün doğmadan önce: ilaç havada asılı kalıp sürüklenebilir'));
  const ilkSaat = saatDegerle({ saat: '2026-12-17T07:00' }, 'drone'); // gun dogumu 07:30 -> hala gece
  assert.strictEqual(ilkSaat.durum, 'dikkat');
  const sonrasi = saatDegerle({ saat: '2026-12-17T08:00' }, 'drone'); // 07:30'dan 30 dk sonra: ilk saat icinde
  assert.strictEqual(sonrasi.durum, 'dikkat');
  assert.ok(sonrasi.nedenler.includes('gün doğumundan sonraki ilk saat: çiğ var, ilaç havada asılı kalabilir'));
  assert.strictEqual(saatDegerle({ saat: '2026-12-17T09:00' }, 'drone').durum, 'uygun'); // 07:30 + 60 dk = 08:30 gecti
  const aksam = saatDegerle({ saat: '2026-12-17T17:00' }, 'pulverizator'); // gun batimi 16:50
  assert.strictEqual(aksam.durum, 'dikkat');
  assert.ok(aksam.nedenler.includes('gün battıktan sonra: ilaç havada asılı kalıp sürüklenebilir'));
  assert.strictEqual(saatDegerle({ saat: '2026-12-17T16:00' }, 'pulverizator').durum, 'uygun');
});

test('uygunluk: cig - gun dogumundan 2 saat sonrasina kadar sicaklik-cig noktasi farki 2 ve alti uygun degil, 4 ve alti dikkat', () => {
  // 09:00: gece kurali bitmis (08:30), cig penceresi suruyor (09:30'a kadar)
  const islak = saatDegerle({ saat: '2026-12-17T09:00', sicaklik: 12, nem: 92, donNoktasi: 11 }, 'pulverizator');
  assert.strictEqual(islak.durum, 'uygun_degil');
  assert.ok(islak.nedenler.includes('çiğ düşmüş olabilir: yaprak ıslak'));
  const nemli = saatDegerle({ saat: '2026-12-17T09:00', sicaklik: 15, nem: 78, donNoktasi: 11.5 }, 'drone');
  assert.strictEqual(nemli.durum, 'dikkat');
  assert.ok(nemli.nedenler.includes('çiğ ihtimali: yaprak nemli olabilir'));
  // ayni hava ogleden once pencere disinda: cig kurali isletilmez
  const gunduz = saatDegerle({ saat: '2026-12-17T11:00', sicaklik: 12, nem: 92, donNoktasi: 11 }, 'pulverizator');
  assert.ok(!gunduz.nedenler.some((n) => n.startsWith('çiğ')));
});

test('uygunluk: cig noktasi yoksa sicaklik ve nemden tahmin edilir; gun dogumu verisi yoksa gece kurali atlanir', () => {
  const tahmin = saatDegerle({ saat: '2026-12-17T09:00', sicaklik: 12, nem: 95, donNoktasi: null }, 'pulverizator');
  assert.ok(tahmin.nedenler.includes('çiğ düşmüş olabilir: yaprak ıslak')); // (100-95)/5 = 1 derece fark
  const veriYok = saatDegerle({ saat: '2026-12-17T05:00', gunDogumu: null, gunBatimi: null }, 'pulverizator');
  assert.ok(!veriYok.nedenler.some((n) => n.includes('asılı kal')));
});

test('uygunluk: yagmur - bu saat ve sonraki 3 saatte uygun degil, 4-5 saat sonra dikkat', () => {
  const yok = { yagisMm: 0 };
  const var1 = { yagisMm: 0.3 };
  const simdi = saatDegerle({ yagisMm: 0.3 }, 'pulverizator');
  assert.strictEqual(simdi.durum, 'uygun_degil');
  assert.deepStrictEqual(simdi.nedenler, ['şu saatte yağış var']);
  const uc = saatDegerle({}, 'pulverizator', [], [yok, yok, var1]);
  assert.strictEqual(uc.durum, 'uygun_degil');
  assert.deepStrictEqual(uc.nedenler, ['3 saat sonra yağmur: ilaç yıkanabilir']);
  const dort = saatDegerle({}, 'pulverizator', [], [yok, yok, yok, var1]);
  assert.strictEqual(dort.durum, 'dikkat');
  assert.deepStrictEqual(dort.nedenler, ['4 saat sonra yağmur: ilaç yıkanabilir']);
  const bes = saatDegerle({}, 'drone', [], [yok, yok, yok, yok, var1]);
  assert.strictEqual(bes.durum, 'dikkat');
  assert.deepStrictEqual(bes.nedenler, ['5 saat sonra yağmur: ilaç yıkanabilir']);
  const alti = saatDegerle({}, 'drone', [], [yok, yok, yok, yok, yok, var1]);
  assert.strictEqual(alti.durum, 'uygun');
});

test('uygunluk: cok hafif yagis (0,2 mm alti) yagmur sayilmaz; gecmis saatlere bakilmaz', () => {
  assert.strictEqual(saatDegerle({ yagisMm: 0.1 }, 'pulverizator').durum, 'uygun');
  assert.strictEqual(saatDegerle({}, 'pulverizator', [{ yagisMm: 5 }], []).durum, 'uygun');
});

test('uygunluk: en kotu olcut karar verir, nedenler ciddiyet sirasinda', () => {
  const s = saatDegerle({ ruzgarHizi: 16, nem: 30, sicaklik: 7, donNoktasi: -3 }, 'pulverizator');
  assert.strictEqual(s.durum, 'uygun_degil');
  assert.deepStrictEqual(s.nedenler.slice(0, 3), ['nem %30 çok düşük: damlalar havada buharlaşır', 'rüzgar 16 km/s biraz güçlü', 'sıcaklık 7° biraz düşük']);
});

test('uygunluk: eksik olcut atlanir; sicaklik ve ruzgar ikisi de yoksa bilinmiyor', () => {
  assert.strictEqual(saatDegerle({ nem: null, donNoktasi: null }, 'pulverizator').durum, 'uygun');
  assert.strictEqual(saatDegerle({ sicaklik: null, ruzgarHizi: null }, 'drone').durum, 'bilinmiyor');
});

test('uygunluk: bilinmeyen yontem hata verir', () => {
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

test('nedenMetni: en fazla iki neden yazar (en ciddi olanlar)', () => {
  assert.strictEqual(HavaIlaclama.nedenMetni({ saat: '2026-12-17T09:00', durum: 'uygun_degil', nedenler: ['a', 'b', 'c', 'd'] }), '09:00 · Uygun değil: a; b');
});

test('uygunluk: aciklamalarda teknik soz yok (Delta T, inversiyon, terslenme)', () => {
  const tumu = [];
  [{ saat: '2026-12-17T05:00', sicaklik: 3, nem: 95, donNoktasi: 2, ruzgarHizi: 1 }, { saat: '2026-12-17T10:00', sicaklik: 30, nem: 28, donNoktasi: 5, ruzgarHizi: 30, ruzgarHamlesi: 40, yagisMm: 1 }]
    .forEach((o) => ['pulverizator', 'drone'].forEach((y) => tumu.push(...saatDegerle(o, y).nedenler)));
  assert.ok(tumu.length > 5);
  assert.ok(!tumu.some((n) => /delta|inversiyon|terslen/i.test(n)), tumu.join(' | '));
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

test('saatlikListesi: cig noktasi ve o gunun gun dogumu/batimi saate eklenir; yoksa null', () => {
  const veri = { hourly: {
    time: ['2026-12-17T07:00', '2026-12-18T07:00'], temperature_2m: [5, 6], windspeed_10m: [3, 3], windgusts_10m: [5, 5],
    winddirection_10m: [0, 0], precipitation: [0, 0], dew_point_2m: [4, 5]
  }, daily: { time: ['2026-12-17', '2026-12-18'], sunrise: ['2026-12-17T07:31', '2026-12-18T07:32'], sunset: ['2026-12-17T16:52', '2026-12-18T16:52'] } };
  const l = HavaYardimci.saatlikListesi(veri, 0, 2);
  assert.strictEqual(l[0].donNoktasi, 4);
  assert.strictEqual(l[0].gunDogumu, '2026-12-17T07:31');
  assert.strictEqual(l[1].gunBatimi, '2026-12-18T16:52');
  const eski = HavaYardimci.saatlikListesi({ hourly: { time: ['2026-12-17T07:00'], temperature_2m: [5], windspeed_10m: [3], windgusts_10m: [5], winddirection_10m: [0], precipitation: [0] } }, 0, 1);
  assert.strictEqual(eski[0].donNoktasi, null);
  assert.strictEqual(eski[0].gunDogumu, null);
});

test('tarimOzeti: maddelerde emoji/ikon yok (yalniz tur ve metin)', () => {
  const o = HavaYardimci.tarimOzeti(yediGun([[-2, 8, 0, 3, 20]]), '2026-12-17');
  assert.deepStrictEqual(Object.keys(o[0]).sort(), ['metin', 'tur']);
});

test('haftaOzeti: sicaklik, yagis ve ruzgar satirlari gun adlariyla', () => {
  const o = HavaYardimci.haftaOzeti(yediGun([[-2.4, 8, 0, 3, 20], [3, 12, 4.2, 61, 35.4], [5, 17, 0, 3, 20]]), '2026-12-17');
  assert.deepStrictEqual(o, [
    'Sıcaklık: en düşük -2° (Bugün), en yüksek 17° (Cmt).',
    'Yağış: toplam 4,2 mm; yağışlı günler: Yarın 4 mm.',
    'Rüzgar: en kuvvetli ani rüzgar 35 km/s (Yarın).'
  ]);
});

test('haftaOzeti: 1 mm altinda yagis belirgin sayilmaz', () => {
  const o = HavaYardimci.haftaOzeti(yediGun([[8, 16, 0.4, 61, 20], [8, 16, 0.3, 3, 20]]), '2026-12-17');
  assert.strictEqual(o[1], 'Yağış: belirgin yağış beklenmiyor.');
});

test('haftaOzeti: veri yoksa bos liste', () => {
  assert.deepStrictEqual(HavaYardimci.haftaOzeti({}, '2026-12-17'), []);
});

test('uygunGunMetni: gunleri adlariyla yazar, yoksa yok der', () => {
  assert.strictEqual(HavaYardimci.uygunGunMetni(['2026-12-17', '2026-12-19', '2026-12-21'], '2026-12-17'),
    'Bu hafta teknik olarak uygun günler: Bugün, Cmt, Pzt.');
  assert.strictEqual(HavaYardimci.uygunGunMetni([], '2026-12-17'), 'Bu hafta teknik olarak uygun gün görünmüyor.');
});

test('haftaOzeti: ilaclama satiri icermez (o bilgi ilaclama panelinde)', () => {
  const o = HavaYardimci.haftaOzeti(yediGun([[8, 16, 0, 3, 20]]), '2026-12-17');
  assert.ok(!o.some((x) => x.includes('İlaçlama')));
});

test('uygunGunler: en az bir uygun gunduz saati olan gunler (gecmis saatler sayilmaz)', () => {
  const r = sonucDizisi([
    ['2026-12-17T08:00', 'uygun'], ['2026-12-17T09:00', 'dikkat'],
    ['2026-12-18T10:00', 'dikkat'], ['2026-12-18T11:00', 'uygun_degil'],
    ['2026-12-19T03:00', 'uygun'], // gece: sayilmaz
    ['2026-12-20T12:00', 'uygun']
  ]);
  assert.deepStrictEqual(HavaIlaclama.uygunGunler(r), ['2026-12-17', '2026-12-20']);
  assert.deepStrictEqual(HavaIlaclama.uygunGunler(r, '2026-12-17T10:00'), ['2026-12-20']);
});

test('SINIRLAR: pulverizator Delta T ust siniri 10 (PulveCast ve Avustralya Meteoroloji Burosu ile ayni)', () => {
  assert.strictEqual(HavaIlaclama.SINIRLAR.pulverizator.deltaT.degilEnCok, 10);
  assert.strictEqual(HavaIlaclama.SINIRLAR.drone.deltaT.degilEnCok, 10);
});

test('saatlikListesi: 80 m sicakligi ve yagis olasiligini tasir; eski onbellekte yoksa null', () => {
  const temel = { time: ['2026-12-17T00:00'], temperature_2m: [10], windspeed_10m: [5], windgusts_10m: [8], winddirection_10m: [90], precipitation: [0] };
  const yeni = HavaYardimci.saatlikListesi({ hourly: Object.assign({ temperature_80m: [12], precipitation_probability: [60] }, temel) }, 0, 1);
  assert.strictEqual(yeni[0].sicaklik80, 12);
  assert.strictEqual(yeni[0].yagisOlasiligi, 60);
  const eski = HavaYardimci.saatlikListesi({ hourly: temel }, 0, 1);
  assert.strictEqual(eski[0].sicaklik80, null);
  assert.strictEqual(eski[0].yagisOlasiligi, null);
});

test('uygunluk: gercek terselme - 80 m hava 2 m havadan sicaksa (1 derece ve ustu degil, 0-1 arasi dikkat)', () => {
  // taban saat 10:00: gunduz, gece kurali yok; yalniz olculen terselme sonucu belirler
  const normal = saatDegerle({ sicaklik: 18, sicaklik80: 17.3 }, 'pulverizator');
  assert.strictEqual(normal.durum, 'uygun');
  const hafif = saatDegerle({ sicaklik: 18, sicaklik80: 18.6 }, 'drone');
  assert.strictEqual(hafif.durum, 'dikkat');
  assert.deepStrictEqual(hafif.nedenler, ['üst hava alttan sıcak: ilaç havada asılı kalıp uzağa taşınabilir']);
  const guclu = saatDegerle({ sicaklik: 18, sicaklik80: 19 }, 'pulverizator');
  assert.strictEqual(guclu.durum, 'uygun_degil');
  assert.deepStrictEqual(guclu.nedenler, ['üst hava alttan sıcak: ilaç havada asılı kalıp uzağa taşınır']);
  // 80 m verisi yoksa kural atlanir
  assert.strictEqual(saatDegerle({ sicaklik: 18, sicaklik80: null }, 'drone').durum, 'uygun');
});

test('uygunluk: terselme kurali metinlerde teknik soz kullanmaz', () => {
  const s = saatDegerle({ sicaklik: 18, sicaklik80: 20 }, 'drone');
  assert.ok(!/delta|inversiyon|terslen|terselme/i.test(s.nedenler.join(' ')));
});

test('uygunluk: yagis olasiligi - sonraki 3 saatte %50 ve ustu dikkat; mm kurali varsa o kazanir', () => {
  const yok = { yagisOlasiligi: 10 };
  const yuksek = { yagisOlasiligi: 50 };
  const simdi = saatDegerle({ yagisOlasiligi: 60 }, 'pulverizator');
  assert.strictEqual(simdi.durum, 'dikkat');
  assert.deepStrictEqual(simdi.nedenler, ['şu saatte yağış ihtimali %60']);
  const iki = saatDegerle({}, 'drone', [], [yok, yuksek]);
  assert.strictEqual(iki.durum, 'dikkat');
  assert.deepStrictEqual(iki.nedenler, ['2 saat sonra yağış ihtimali %50: ilaç yıkanabilir']);
  assert.strictEqual(saatDegerle({}, 'drone', [], [yok, yok, yok, yuksek]).durum, 'uygun'); // 4. saat bakilmaz
  assert.strictEqual(saatDegerle({ yagisOlasiligi: 49 }, 'drone').durum, 'uygun');
  // olasilik verisi yoksa (eski onbellek) kural atlanir
  assert.strictEqual(saatDegerle({ yagisOlasiligi: null }, 'drone').durum, 'uygun');
  // olculen yagis (mm) olasiliktan agir: uygun degil kalir
  const ikisi = saatDegerle({ yagisMm: 0.5, yagisOlasiligi: 80 }, 'pulverizator');
  assert.strictEqual(ikisi.durum, 'uygun_degil');
  assert.deepStrictEqual(ikisi.nedenler, ['şu saatte yağış var']);
});

test('uygunluk: terselme ve cok zayif ruzgar tek cumlede birlesir (ayni tehlike, iki neden gibi gorunmesin)', () => {
  const guclu = saatDegerle({ sicaklik: 18, sicaklik80: 19.5, ruzgarHizi: 2.2, ruzgarHamlesi: 3 }, 'pulverizator');
  assert.strictEqual(guclu.durum, 'uygun_degil');
  assert.deepStrictEqual(guclu.nedenler, ['üst hava alttan sıcak ve rüzgar 2,2 km/s çok zayıf: ilaç havada asılı kalıp uzağa taşınır']);
  const hafif = saatDegerle({ sicaklik: 18, sicaklik80: 18.5, ruzgarHizi: 1, ruzgarHamlesi: 2 }, 'drone');
  assert.strictEqual(hafif.durum, 'dikkat');
  assert.deepStrictEqual(hafif.nedenler, ['üst hava alttan sıcak ve rüzgar 1 km/s çok zayıf: ilaç havada asılı kalıp uzağa taşınabilir']);
});

test('uygunluk: terselme ve zayif ruzgar birlikte degilse ayri yazilir; birlesik cumle diger nedenleri silmez', () => {
  const yalnizTerselme = saatDegerle({ sicaklik: 18, sicaklik80: 19.5 }, 'pulverizator');
  assert.deepStrictEqual(yalnizTerselme.nedenler, ['üst hava alttan sıcak: ilaç havada asılı kalıp uzağa taşınır']);
  const yalnizRuzgar = saatDegerle({ ruzgarHizi: 1, ruzgarHamlesi: 2 }, 'drone');
  assert.deepStrictEqual(yalnizRuzgar.nedenler, ['rüzgar 1 km/s çok zayıf: ilaç havada asılı kalıp sürüklenebilir']);
  const digeriyle = saatDegerle({ sicaklik: 18, sicaklik80: 19.5, ruzgarHizi: 1, ruzgarHamlesi: 2, nem: 86, donNoktasi: 15 }, 'pulverizator');
  assert.strictEqual(digeriyle.nedenler.filter((n) => n.includes('asılı kalıp')).length, 1); // tek birlesik cumle, tekrar yok
  assert.ok(digeriyle.nedenler.includes('üst hava alttan sıcak ve rüzgar 1 km/s çok zayıf: ilaç havada asılı kalıp uzağa taşınır'));
  assert.ok(digeriyle.nedenler.some((n) => n.startsWith('nem %86')));
});

test('saatIkonu: gunduz kodun simgesi, gece acik/az bulutlu icin ay, parcali icin bulut', () => {
  const gd = '2026-12-18T08:32', gb = '2026-12-18T17:48';
  assert.strictEqual(HavaYardimci.saatIkonu(0, '2026-12-18T12:00', gd, gb), '☀️');
  assert.strictEqual(HavaYardimci.saatIkonu(3, '2026-12-18T16:00', gd, gb), '☁️');
  assert.strictEqual(HavaYardimci.saatIkonu(0, '2026-12-18T22:00', gd, gb), '🌙');
  assert.strictEqual(HavaYardimci.saatIkonu(1, '2026-12-18T06:00', gd, gb), '🌙');
  assert.strictEqual(HavaYardimci.saatIkonu(2, '2026-12-18T22:00', gd, gb), '☁️');
  assert.strictEqual(HavaYardimci.saatIkonu(63, '2026-12-18T22:00', gd, gb), '🌧️');
});

test('saatIkonu: gun dogumu/batimi yoksa gunduz sayilir; kod yoksa null', () => {
  assert.strictEqual(HavaYardimci.saatIkonu(0, '2026-12-18T23:00', null, null), '☀️');
  assert.strictEqual(HavaYardimci.saatIkonu(null, '2026-12-18T12:00', null, null), null);
  assert.strictEqual(HavaYardimci.saatIkonu(undefined, '2026-12-18T12:00', null, null), null);
});

test('saatlikListesi: hava kodunu ve saate uygun simgeyi tasir; eski onbellekte kod yoksa null', () => {
  const temel = { time: ['2026-12-18T12:00', '2026-12-18T22:00'], temperature_2m: [9, 5], windspeed_10m: [3, 2],
    winddirection_10m: [90, 90], windgusts_10m: [5, 4], precipitation: [0, 0] };
  const yeni = HavaYardimci.saatlikListesi({ hourly: Object.assign({ weathercode: [1, 0] }, temel),
    daily: { time: ['2026-12-18'], sunrise: ['2026-12-18T08:32'], sunset: ['2026-12-18T17:48'] } }, 0, 2);
  assert.deepStrictEqual(yeni.map(s => [s.havaKodu, s.ikon]), [[1, '🌤️'], [0, '🌙']]);
  const eski = HavaYardimci.saatlikListesi({ hourly: temel }, 0, 1);
  assert.deepStrictEqual([eski[0].havaKodu, eski[0].ikon], [null, null]);
});

// --- Gunluk kart: yagis miktarina gore sinif, yagissiz gunde gunduz saatlerine gore gokyuzu ---
function gunVerisi(kod, mm, saatKodlari, tarih) {
  const t = tarih || '2026-12-18';
  const saatler = [];
  for (let i = 0; i < 24; i++) saatler.push(t + 'T' + String(i).padStart(2, '0') + ':00');
  const kodlar = saatler.map((_, i) => (i >= 9 && i <= 16 && saatKodlari) ? saatKodlari[(i - 9) % saatKodlari.length] : 0);
  const api = { daily: { time: [t], temperature_2m_max: [10], temperature_2m_min: [1],
    precipitation_sum: [mm], weathercode: [kod], sunrise: [t + 'T08:32'], sunset: [t + 'T17:48'] } };
  if (saatKodlari) api.hourly = { time: saatler, weathercode: kodlar };
  return HavaYardimci.gunlukListesi(api)[0];
}

test('gunlukListesi: yagis sinifi miktara gore - cisenti, hafif, yagmurlu, kuvvetli', () => {
  assert.deepStrictEqual([gunVerisi(61, 0.4).metin, gunVerisi(61, 0.4).ikon], ['Çisenti', '🌦️']);
  assert.strictEqual(gunVerisi(61, 1).metin, 'Hafif yağmur');
  assert.strictEqual(gunVerisi(63, 4.9).metin, 'Hafif yağmur');
  assert.strictEqual(gunVerisi(63, 5).metin, 'Yağmurlu');
  assert.strictEqual(gunVerisi(65, 14.9).metin, 'Yağmurlu');
  assert.strictEqual(gunVerisi(65, 15).metin, 'Kuvvetli yağmur');
});

test('gunlukListesi: 0,2 mm altinda yagmur kodu yagmur sayilmaz; gokyuzu gunduz saatlerinden gelir', () => {
  // salidaki gibi: gunluk kod yagmurlu ama yagis 0 mm -> gunduz hep kapali
  assert.strictEqual(gunVerisi(61, 0, [3]).metin, 'Kapalı');
  assert.strictEqual(gunVerisi(61, 0.1, [3]).metin, 'Kapalı');
  // bugunku gibi: gunluk kod kapali ama gunduz cogunlukla acik
  assert.strictEqual(gunVerisi(3, 0, [0, 0, 1, 0, 0, 1, 3, 3]).metin, 'Az bulutlu');
  assert.strictEqual(gunVerisi(3, 0, [0, 0, 0, 0]).metin, 'Açık');
  assert.strictEqual(gunVerisi(3, 0, [2, 2, 2]).metin, 'Parçalı bulutlu');
});

test('gunlukListesi: kar, dolu ve saganak resmi kodda kalir; gunduz cogunlukla sisliyse sisli', () => {
  assert.strictEqual(gunVerisi(73, 0, [0]).metin, 'Kar');
  assert.strictEqual(gunVerisi(96, 0, [0]).metin, 'Gök gürültülü sağanak');
  assert.strictEqual(gunVerisi(45, 0, [45, 45, 45, 1]).metin, 'Sisli');
  assert.strictEqual(gunVerisi(45, 0, [0, 1, 0, 45]).metin, 'Açık');
});

test('gunlukListesi: saatlik veri yoksa eski davranis; yagmur kodu ve 0 mm ise kapali', () => {
  assert.strictEqual(gunVerisi(2, 0).metin, 'Parçalı bulutlu');
  assert.strictEqual(gunVerisi(61, 0).metin, 'Kapalı');
  assert.strictEqual(gunVerisi(61, null).metin, 'Yağmurlu');
});

test('gunlukListesi: kod alani resmi gunluk kod olarak kalir (dolu/kar kurallari icin)', () => {
  assert.strictEqual(gunVerisi(61, 0, [3]).kod, 61);
});

test('saatlikListesi: yagmur kodu ama yagis 0 mm ise saat kapali gosterilir; gercek yagista kalir', () => {
  const api = { hourly: { time: ['2026-12-29T00:00', '2026-12-29T01:00'], temperature_2m: [5, 5], windspeed_10m: [2, 2],
    winddirection_10m: [90, 90], windgusts_10m: [4, 4], precipitation: [0, 0.6], weathercode: [61, 61] } };
  const l = HavaYardimci.saatlikListesi(api, 0, 2);
  assert.deepStrictEqual(l.map(s => [s.havaKodu, s.ikon]), [[3, '☁️'], [61, '🌧️']]);
});

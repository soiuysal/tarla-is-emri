// HavaYardimci modulunun saf fonksiyonlari icin testler. Calistirma: node --test test/
const test = require('node:test');
const assert = require('node:assert');
const HavaYardimci = require('../web/js/hava/hava-yardimci.js');

test('openMeteoUrl: dogru host, koordinat ve parametreler', () => {
  const u = new URL(HavaYardimci.openMeteoUrl(40.4, 26.6));
  assert.strictEqual(u.hostname, 'api.open-meteo.com');
  assert.strictEqual(u.searchParams.get('latitude'), '40.4');
  assert.strictEqual(u.searchParams.get('longitude'), '26.6');
  assert.strictEqual(u.searchParams.get('timezone'), 'Europe/Istanbul');
  assert.strictEqual(u.searchParams.get('forecast_days'), '7');
  assert.strictEqual(u.searchParams.get('current_weather'), 'true');
  assert.strictEqual(u.searchParams.get('hourly'), 'temperature_2m,precipitation,windspeed_10m,winddirection_10m,windgusts_10m,weathercode');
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
  assert.deepStrictEqual(liste[1], { tarih: '2026-12-10', maksSicaklik: 16, minSicaklik: 6, yagisMm: 2.5, ikon: '🌧️' });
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
  assert.deepStrictEqual(liste[0], { saat: '2026-12-09T11:00', sicaklik: 11, ruzgarHizi: 6, ruzgarHamlesi: 9, ruzgarYonu: 'D', yagisMm: 0.2 });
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

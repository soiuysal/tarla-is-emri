// Makineler listesi kopyadan gelince fotograflar ikinci cagriyla (makine_fotolari) dolar.
const test = require('node:test');
const assert = require('node:assert');
const { kur, hepsi, bekle, dosyaSec, fotosuz, LISTE, DETAY } = require('./makine-ortam');

const FOTO = 'data:image/jpeg;base64,AAAA';
const YENI_FOTO = 'data:image/jpeg;base64,320x240'; // dosyaSec'in urettigi
const IKI = Object.assign({}, LISTE, { makineler: [
  LISTE.makineler[0],
  Object.assign({}, LISTE.makineler[0], { makine_id: 'M002', ad: 'Pulluk', tur: 'Ekipman', sayac: 'dekar' })
] });
const KOPYA = fotosuz(IKI);
const BAKIM = [{ makine_id: 'M001', tur: 'bakim', plan_id: 'P0001', ad: 'Motor yağı', durum: 'geldi', kalan_saat: -12, kalan_gun: null, aralik_saat: 250, bitis: '' }];

const sayi = (t) => t.okunan.filter((e) => e === 'makine_fotolari').length;
// Ekrandaki avatarlar: fotograf adresi ya da bas harf.
const avatarlar = (t) => hepsi(t.ekran).filter((o) => o.className === 'makine-avatar').map((o) => (o.etiket === 'img' ? o.src : o.textContent));
const fotolar = (f) => () => ({ ok: true, fotolar: f });
// Yaniti elle verilen cagri: her istek icin bir coz islevi.
function bekleyen() {
  const coz = [];
  return { coz, isle: () => new Promise((r) => coz.push(r)) };
}

test('foto anahtari olmayan yanit: tek makine_fotolari cagrisi, avatarlar yerinde dolar', async () => {
  const b = bekleyen();
  const t = kur({ liste: KOPYA, get: { makine_fotolari: b.isle } });
  await t.ac();
  assert.deepStrictEqual(avatarlar(t), ['M', 'P']); // bu arada bas harf
  const satir = t.dugme('Mavi');
  b.coz[0]({ ok: true, fotolar: { M001: FOTO } });
  await bekle();
  assert.deepStrictEqual(avatarlar(t), [FOTO, 'P']);
  assert.strictEqual(t.dugme('Mavi'), satir); // liste bastan cizilmez
  assert.strictEqual(satir.children[0].etiket, 'img');
  assert.strictEqual(sayi(t), 1);
});

test('Apps Script yaniti (foto anahtari var, hepsi bos) ve bos liste cagri yapmaz', async () => {
  const t = kur({ liste: IKI });
  await t.ac();
  assert.strictEqual(sayi(t), 0);
  const bos = kur({ liste: { ok: true, makineler: [], servisler: [], ekipman_turleri: [] } });
  await bos.ac();
  assert.strictEqual(sayi(bos), 0);
});

test('cagri basarisizsa ya da eylem henuz yoksa bas harf kalir, mesaj cikmaz', async () => {
  const yanitlar = [() => Promise.reject(new Error('ag')), () => ({ ok: false, hata: 'bilinmeyen_eylem' }), () => null, () => ({ ok: true })];
  for (const yanit of yanitlar) {
    const t = kur({ liste: KOPYA, get: { makine_fotolari: yanit } });
    await t.ac();
    const once = t.metinler();
    await bekle();
    assert.deepStrictEqual(avatarlar(t), ['M', 'P']);
    assert.deepStrictEqual(t.metinler(), once);
    assert.deepStrictEqual(t.uyarilar, []);
    assert.ok(!t.dugme('Tekrar dene'));
  }
});

test('ekrandan ciktiktan sonra gelen yanit hicbir yere cizilmez', async () => {
  const b = bekleyen();
  const t = kur({ liste: KOPYA, get: { makine_fotolari: b.isle } });
  await t.ac();
  const satir = t.dugme('Mavi');
  await t.tikla('Mavi');
  const once = t.metinler();
  b.coz[0]({ ok: true, fotolar: { M001: FOTO, M002: FOTO } });
  await bekle();
  assert.ok(!hepsi(t.ekran).some((o) => o.etiket === 'img'));
  assert.strictEqual(satir.children[0].etiket, 'span'); // birakilan listeye de dokunulmaz
  assert.deepStrictEqual(t.metinler(), once);
});

test('sekme degisince fotograflar kalir, yeni cagri yapilmaz; Bakim sekmesi de dolar', async () => {
  const b = bekleyen();
  const t = kur({ liste: Object.assign({}, KOPYA, { yaklasanlar: BAKIM }), get: { makine_fotolari: b.isle } });
  await t.ac(); // acil is var: Bakim sekmesi
  assert.deepStrictEqual(avatarlar(t), ['M']);
  await t.tikla('Makineler'); // yanit gelmeden sekme degisti
  b.coz[0]({ ok: true, fotolar: { M001: FOTO } });
  await bekle();
  assert.deepStrictEqual(avatarlar(t), [FOTO, 'P']);
  await t.tikla('Bakım (1)');
  assert.deepStrictEqual(avatarlar(t), [FOTO]);
  assert.strictEqual(sayi(t), 1);
});

test('tekrar acilista fotograflar hemen gorunur; onbellek + taze yanit icin tek cagri', async () => {
  let liste = KOPYA;
  const b = bekleyen();
  const t = kur({ get: { makine_listesi: () => liste, makine_fotolari: b.isle } });
  await t.ac();
  b.coz[0]({ ok: true, fotolar: { M001: FOTO } });
  await bekle();
  await t.tikla('Mavi');
  liste = Object.assign({}, KOPYA, { ekipman_turleri: ['Pulluk', 'Mibzer'] }); // taze yanit farkli: yeniden cizilir
  t.dugme('← Geri').click();
  assert.deepStrictEqual(avatarlar(t), [FOTO, 'P']); // onbellekten cizim
  await bekle();
  assert.deepStrictEqual(avatarlar(t), [FOTO, 'P']); // taze cizim
  assert.strictEqual(sayi(t), 2); // acilis basina bir
});

test('Apps Script yanitindan sonra kopya yaniti gelince fotograf bas harfe donmez', async () => {
  let liste = Object.assign({}, IKI, { makineler: [Object.assign({}, IKI.makineler[0], { foto: FOTO }), IKI.makineler[1]] });
  const t = kur({ get: { makine_listesi: () => liste, makine_fotolari: () => new Promise(() => {}) } });
  await t.ac();
  assert.strictEqual(sayi(t), 0);
  await t.tikla('Mavi');
  liste = KOPYA;
  await t.tikla('← Geri');
  assert.deepStrictEqual(avatarlar(t), [FOTO, 'P']);
  assert.strictEqual(sayi(t), 1);
});

test('kartta degisen ya da kaldirilan fotograf listede hemen dogru; cagri basarisiz olsa da', async () => {
  let calisir = true;
  const detay = Object.assign({}, DETAY, { makine: Object.assign({}, DETAY.makine, { foto: FOTO }) });
  const t = kur({ detay, liste: KOPYA, get: { makine_fotolari: () => (calisir ? { ok: true, fotolar: { M001: FOTO } } : Promise.reject(new Error('ag'))) } });
  await t.ac();
  await bekle();
  calisir = false;
  await t.tikla('Mavi');
  await dosyaSec(t, 'image/*', { type: 'image/png', size: 9e6 });
  await t.tikla('← Geri');
  assert.deepStrictEqual(avatarlar(t), [YENI_FOTO, 'P']);
  await t.tikla('Mavi');
  await t.tikla('Fotoğrafı kaldır');
  t.onaylar[0].evet();
  await bekle();
  await t.tikla('← Geri');
  assert.deepStrictEqual(avatarlar(t), ['M', 'P']);
});

test('foto yazimindan once istenmis fotograf yaniti yeni fotografi ezmez', async () => {
  const b = bekleyen();
  let yazimBitir;
  const t = kur({ liste: KOPYA, get: { makine_fotolari: b.isle }, post: () => new Promise((r) => { yazimBitir = r; }) });
  await t.ac();
  await t.tikla('Mavi');
  await dosyaSec(t, 'image/*', { type: 'image/png', size: 9e6 });
  await t.tikla('← Geri'); // yazim surerken listeye donuldu, ikinci cagri gitti
  yazimBitir({ ok: true });
  await bekle();
  b.coz[1]({ ok: true, fotolar: { M001: FOTO } }); // sunucu yazimdan once okumus
  b.coz[0]({ ok: true, fotolar: { M001: FOTO } }); // ilk acilistan kalma
  await bekle();
  assert.deepStrictEqual(avatarlar(t), [YENI_FOTO, 'P']);
  await t.tikla('Servisler');
  await t.tikla('Makineler');
  assert.deepStrictEqual(avatarlar(t), [YENI_FOTO, 'P']);
});

test('foto yazimindan once istenmis liste yaniti onbellege girmez', async () => {
  const b = bekleyen();
  let yazimBitir;
  let ilk = true;
  const eski = Object.assign({}, IKI, { makineler: [Object.assign({}, IKI.makineler[0], { foto: FOTO }), IKI.makineler[1]] });
  const t = kur({ get: { makine_listesi: () => { if (ilk) { ilk = false; return eski; } return b.isle(); } }, post: () => new Promise((r) => { yazimBitir = r; }) });
  await t.ac();
  await t.tikla('Mavi');
  await dosyaSec(t, 'image/*', { type: 'image/png', size: 9e6 });
  await t.tikla('← Geri');
  yazimBitir({ ok: true });
  await bekle();
  b.coz[0](Object.assign({}, eski, { ekipman_turleri: [] })); // yazimdan once okunmus Apps Script yaniti
  await bekle();
  assert.deepStrictEqual(avatarlar(t), [YENI_FOTO, 'P']);
  await t.tikla('Mavi');
  await t.tikla('← Geri');
  assert.ok(!avatarlar(t).includes(FOTO));
});

test('onceki acilistan kalan fotograf yaniti, arada yazilan fotografi ezmez', async () => {
  const b = bekleyen();
  const t = kur({ liste: KOPYA, get: { makine_fotolari: b.isle } });
  await t.ac();
  await t.tikla('Mavi');
  await dosyaSec(t, 'image/*', { type: 'image/png', size: 9e6 }); // yazim bitti
  await t.tikla('← Geri');
  b.coz[0]({ ok: true, fotolar: { M001: FOTO } });
  await bekle();
  await t.tikla('Servisler');
  await t.tikla('Makineler');
  assert.deepStrictEqual(avatarlar(t), [YENI_FOTO, 'P']);
});

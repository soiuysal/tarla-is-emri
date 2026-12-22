// En kucuk .xlsx yazici (docs/features/14-cks.md): sikistirmasiz ZIP, satir ici metin,
// kalin baslik icin tek stil. Kutuphane yok; Excel, Numbers ve Google E-Tablolar acar.
var CksXlsx = (function () {
  var TABLO = null;

  function crc32(b) {
    if (!TABLO) {
      TABLO = [];
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        TABLO[n] = c >>> 0;
      }
    }
    var x = 0xFFFFFFFF;
    for (var i = 0; i < b.length; i++) x = TABLO[(x ^ b[i]) & 0xFF] ^ (x >>> 8);
    return (x ^ 0xFFFFFFFF) >>> 0;
  }

  function utf8(s) {
    var ikili = unescape(encodeURIComponent(s));
    var b = new Uint8Array(ikili.length);
    for (var i = 0; i < ikili.length; i++) b[i] = ikili.charCodeAt(i);
    return b;
  }

  function xml(s) {
    return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Excel sayfa adi: / \ ? * [ ] : olmaz, en cok 31 karakter, bos olmaz.
  function sayfaAdi(s) {
    var ad = String(s == null ? '' : s).replace(/[\/\\?*\[\]:]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 31).trim();
    return ad || 'Sayfa';
  }

  function sutun(i) {
    var s = '';
    for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s;
    return s;
  }

  function sayfaXml(sayfa) {
    var kalin = {};
    (sayfa.kalin || []).forEach(function (r) { kalin[r] = true; });
    var cols = sayfa.genislikler ? '<cols>' + sayfa.genislikler.map(function (g, i) {
      return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + g + '" customWidth="1"/>';
    }).join('') + '</cols>' : '';
    var satirlar = sayfa.satirlar.map(function (satir, r) {
      var stil = kalin[r] ? ' s="1"' : '';
      return '<row r="' + (r + 1) + '">' + satir.map(function (v, c) {
        if (v === null || v === undefined || v === '') return '';
        var ref = sutun(c) + (r + 1);
        if (typeof v === 'number' && isFinite(v)) return '<c r="' + ref + '"' + stil + '><v>' + v + '</v></c>';
        return '<c r="' + ref + '"' + stil + ' t="inlineStr"><is><t xml:space="preserve">' + xml(v) + '</t></is></c>';
      }).join('') + '</row>';
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + cols +
      '<sheetData>' + satirlar + '</sheetData></worksheet>';
  }

  var ANA = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  var ILISKI = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  var PAKET = 'http://schemas.openxmlformats.org/package/2006/relationships';
  var TUR = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  var STIL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="' + ANA + '">' +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>';

  function dosyalar(sayfalar) {
    var adlar = {};
    var tekil = sayfalar.map(function (s) {
      var ad = sayfaAdi(s.ad), n = 2;
      while (adlar[ad.toLowerCase()]) ad = sayfaAdi(sayfaAdi(s.ad).slice(0, 27) + ' (' + (n++) + ')');
      adlar[ad.toLowerCase()] = true;
      return ad;
    });
    var bas = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    var liste = [
      ['[Content_Types].xml', bas + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="' + TUR + 'sheet.main+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="' + TUR + 'styles+xml"/>' +
        sayfalar.map(function (s, i) {
          return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + TUR + 'worksheet+xml"/>';
        }).join('') + '</Types>'],
      ['_rels/.rels', bas + '<Relationships xmlns="' + PAKET + '"><Relationship Id="rId1" Type="' + ILISKI +
        '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', bas + '<workbook xmlns="' + ANA + '" xmlns:r="' + ILISKI + '"><sheets>' +
        tekil.map(function (ad, i) { return '<sheet name="' + xml(ad) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') +
        '</sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', bas + '<Relationships xmlns="' + PAKET + '">' +
        sayfalar.map(function (s, i) {
          return '<Relationship Id="rId' + (i + 1) + '" Type="' + ILISKI + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>';
        }).join('') +
        '<Relationship Id="rId' + (sayfalar.length + 1) + '" Type="' + ILISKI + '/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', STIL]
    ];
    sayfalar.forEach(function (s, i) { liste.push(['xl/worksheets/sheet' + (i + 1) + '.xml', sayfaXml(s)]); });
    return liste;
  }

  // ZIP (yontem 0: saklama). Tarih 1980-01-01.
  function zip(liste) {
    var parcalar = [], merkez = [], konum = 0;
    function yaz16(d, o, v) { d[o] = v & 0xFF; d[o + 1] = (v >>> 8) & 0xFF; }
    function yaz32(d, o, v) { yaz16(d, o, v & 0xFFFF); yaz16(d, o + 2, (v >>> 16) & 0xFFFF); }
    liste.forEach(function (f) {
      var ad = utf8(f[0]), veri = utf8(f[1]), crc = crc32(veri);
      var yerel = new Uint8Array(30 + ad.length);
      yaz32(yerel, 0, 0x04034b50); yaz16(yerel, 4, 20); yaz16(yerel, 6, 0x0800); yaz16(yerel, 8, 0);
      yaz16(yerel, 10, 0); yaz16(yerel, 12, 0x21); yaz32(yerel, 14, crc);
      yaz32(yerel, 18, veri.length); yaz32(yerel, 22, veri.length); yaz16(yerel, 26, ad.length); yaz16(yerel, 28, 0);
      yerel.set(ad, 30);
      var m = new Uint8Array(46 + ad.length);
      yaz32(m, 0, 0x02014b50); yaz16(m, 4, 20); yaz16(m, 6, 20); yaz16(m, 8, 0x0800); yaz16(m, 10, 0);
      yaz16(m, 12, 0); yaz16(m, 14, 0x21); yaz32(m, 16, crc); yaz32(m, 20, veri.length); yaz32(m, 24, veri.length);
      yaz16(m, 28, ad.length); yaz16(m, 30, 0); yaz16(m, 32, 0); yaz16(m, 34, 0); yaz16(m, 36, 0); yaz32(m, 38, 0);
      yaz32(m, 42, konum); m.set(ad, 46);
      parcalar.push(yerel, veri);
      merkez.push(m);
      konum += yerel.length + veri.length;
    });
    var merkezBoy = merkez.reduce(function (t, m) { return t + m.length; }, 0);
    var son = new Uint8Array(22);
    yaz32(son, 0, 0x06054b50); yaz16(son, 8, liste.length); yaz16(son, 10, liste.length);
    yaz32(son, 12, merkezBoy); yaz32(son, 16, konum);
    var hepsi = parcalar.concat(merkez, [son]);
    var sonuc = new Uint8Array(konum + merkezBoy + 22), o = 0;
    hepsi.forEach(function (p) { sonuc.set(p, o); o += p.length; });
    return sonuc;
  }

  // sayfalar: [{ ad, satirlar: [[metin|sayi|null]], kalin?: [satir no], genislikler?: [sayi] }]
  function olustur(sayfalar) { return zip(dosyalar(sayfalar)); }

  return { olustur: olustur, sayfaAdi: sayfaAdi, _crc32: crc32 };
})();

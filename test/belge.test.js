// Atölye Çıkış Raporu — Word (DOCX) üretimi testleri (belge.js): içerik, sağdan sola, antet görseli, Word şablonu.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const JSZip = require('jszip');
const d = require('docx');
const M = require('../www/model.js');
const B = require('../belge.js');

// 2×3 piksellik PNG (antet yerine)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAAFElEQVR4nGP8z8DAwMDAxMDAwMAAAA0GAQIStxqRAAAAAElFTkSuQmCC', 'base64');
function rapor() {
  const r = M.yeniRapor({}, { no: '2026-001', tarih: '2026-11-29' });
  r.ucak = 'Deneme Hava Aracı';
  r.moduller.degisen.satir = [{ ad: 'Pervane', pn: 'PRP-1045', sn: '', adet: '2', not: 'Yeni' }];
  r.moduller.seri.satir = [{ ad: '', no: 'SHN1045' }];
  r.moduller.karar.isaretli = true;
  return r;
}
async function xml(buf, f) { const z = await JSZip.loadAsync(buf); const x = z.file(f || 'word/document.xml'); return x ? x.async('string') : null; }

test('DOCX: başlık, tablo ve işaretli karar belgede', async () => {
  const buf = await B.docxUret(M.belgeModeli(rapor(), { duzen: { surum: 3, belgeGoster: true } }, 'tr'), {});
  const x = await xml(buf);
  ['Atölye Çıkış Denetim Raporu', 'Deneme Hava Aracı', 'Değiştirilen Parçalar', 'SHN1045', 'Pervane', 'Şirkete gönderilmesine karar verildi', '☑'].forEach((s) => assert.ok(x.includes(s), s));
  assert.ok(!x.includes('<w:bidi/>') && !x.includes('<w:bidiVisual/>'), 'Türkçe belge soldan sağa');
  assert.ok(x.includes('<w:tblHeader/>'), 'tablo başlığı sayfa geçişinde yinelenir');
});

test('DOCX: Arapça sağdan sola; işaretsiz karar boş kutu', async () => {
  const r = rapor(); r.moduller.karar.isaretli = false;
  const x = await xml(await B.docxUret(M.belgeModeli(r, {}, 'ar'), {}));
  assert.ok(x.includes('<w:bidi/>') && x.includes('<w:bidiVisual/>') && x.includes('<w:rtl/>'));
  assert.ok(x.includes(M.BASLIK.karar.ar) && x.includes('☐') && !x.includes('☑'));
});

test('DOCX: tam sayfa antet üstbilgide, metnin arkasında; kenar boşlukları yerleşimden', async () => {
  const Y = M.yerlesim({ mod: 'tam', img: 'x', ust: 50, alt: 30, yan: 20 });
  const buf = await B.docxUret(M.belgeModeli(rapor(), {}, 'tr'), { yerlesim: Y, img: PNG, imgMime: 'image/png' });
  const z = await JSZip.loadAsync(buf);
  const h = Object.keys(z.files).find((n) => /^word\/header\d*\.xml$/.test(n));
  const hx = await z.file(h).async('string');
  assert.ok(hx.includes('behindDoc="1"') && hx.includes('<wp:anchor'), 'antet metnin arkasında sabit');
  assert.ok(Object.keys(z.files).some((n) => /^word\/media\/.+\.png$/.test(n)));
  const x = await z.file('word/document.xml').async('string');
  const mar = /<w:pgMar[^>]*>/.exec(x)[0];
  assert.ok(mar.includes('w:top="' + Math.round(50 * 56.6929) + '"') && mar.includes('w:bottom="' + Math.round(30 * 56.6929) + '"') && mar.includes('w:left="' + Math.round(20 * 56.6929) + '"'), mar);
});

test('DOCX: Word şablonu antet — üstbilgi ve kenar boşlukları şablondan kalır, içerik gövdeye yazılır', async () => {
  const sablon = await d.Packer.toBuffer(new d.Document({ sections: [{
    properties: { page: { margin: { top: 2600, bottom: 1800, left: 1200, right: 1200 } } },
    headers: { default: new d.Header({ children: [new d.Paragraph({ children: [new d.TextRun('SABLON ANTET')] })] }) },
    children: [new d.Paragraph({ children: [new d.TextRun('silinecek gövde metni')] })]
  }] }));
  const buf = await B.docxUret(M.belgeModeli(rapor(), {}, 'tr'), { sablon });
  const z = await JSZip.loadAsync(buf);
  const x = await z.file('word/document.xml').async('string');
  assert.ok(x.includes('Deneme Hava Aracı') && x.includes('SHN1045') && !x.includes('PRP-1045'), 'pasif P/N sütunu Word çıktısında da yok');
  assert.ok(x.includes('silinecek gövde metni') && x.indexOf('silinecek gövde metni') < x.indexOf('Deneme Hava Aracı'), 'şablonun gövdesi raporun başında kalır (yalnız 1. sayfa)');
  assert.ok(/<w:pgMar[^>]*w:top="2600"/.test(x) && /<w:headerReference/.test(x), 'şablonun bölüm ayarı korunur');
  const h = Object.keys(z.files).find((n) => /^word\/header\d*\.xml$/.test(n));
  assert.ok((await z.file(h).async('string')).includes('SABLON ANTET'));
  assert.strictEqual((x.match(/<w:sectPr/g) || []).length, 1, 'tek bölüm ayarı');
});

test('sütun genişlikleri toplamı kullanılabilir genişliğe eşit', () => {
  const kol = [{ k: 'sira', tur: 'sira' }, { k: 'ad', tur: 'metin' }, { k: 'pn', tur: 'kod' }, { k: 'sn', tur: 'kod' }, { k: 'adet', tur: 'sayi' }, { k: 'not', tur: 'metin' }];
  const w = B.genislikler(kol, 9864);
  assert.strictEqual(w.reduce((a, b) => a + b, 0), 9864);
  assert.ok(w[1] > w[0] && w[1] > w[4]);
  assert.strictEqual(B.genislikler([{ k: 'sira' }, { k: 'ad' }], 5000).reduce((a, b) => a + b, 0), 5000);
  const yalnizKod = B.genislikler([{ k: 'sira', tur: 'sira' }, { k: 'no', tur: 'kod' }], 9000);
  assert.ok(yalnizKod[1] > 8000, 'yalnız seri numarası sütunu genişliği doldurur');
});

test('DOCX: ilk sayfaya özel antet — ilk sayfa farklı üstbilgi, sonraki sayfalarda daha yukarıdan başlar', async () => {
  const Y = M.yerlesim({ mod: 'tam', img: 'x', ust: 80, alt: 20, yan: 18, ilk: true, ilkBas: 40, ilkSon: 74 });
  const buf = await B.docxUret(M.belgeModeli(rapor(), {}, 'tr'), { yerlesim: Y, img: PNG, imgDiger: PNG });
  const z = await JSZip.loadAsync(buf);
  const x = await z.file('word/document.xml').async('string');
  assert.ok(x.includes('<w:titlePg/>'), 'ilk sayfa farklı');
  assert.ok(/<w:headerReference w:type="first"/.test(x) && /<w:headerReference w:type="default"/.test(x));
  assert.ok(new RegExp('<w:pgMar[^>]*w:top="' + Math.round(44 * 56.6929) + '"').test(x), 'üst boşluk sonraki sayfalara göre');
  assert.ok(x.includes('w:line="' + Math.round(36 * 56.6929) + '" w:lineRule="exact"'), 'ilk sayfada içerik bölümün altından başlar');
  assert.strictEqual(Object.keys(z.files).filter((n) => /^word\/header\d*\.xml$/.test(n)).length, 2);
});

test('DOCX: şablondaki tarih ve "raporu hazırlayan" alanları doldurulur ya da satırı kaldırılır; tabloda yinelenmez', async () => {
  const sdt = (tag, alias, ic, tarih) => '<w:sdt><w:sdtPr><w:alias w:val="' + alias + '"/><w:tag w:val="' + tag + '"/><w:showingPlcHdr/>' + (tarih ? '<w:date><w:dateFormat w:val="dd/MM/yyyy"/></w:date>' : '<w:text/>') +
    '</w:sdtPr><w:sdtContent><w:r><w:rPr><w:rStyle w:val="PlaceholderText"/><w:color w:val="808080"/></w:rPr><w:t>' + ic + '</w:t></w:r></w:sdtContent></w:sdt>';
  const govde = '<w:p><w:r><w:t>BESMELE</w:t></w:r></w:p><w:p><w:r><w:t>التاريخ: </w:t></w:r>' + sdt('ReportDate', 'التاريخ', '../../....', true) + '</w:p>' +
    '<w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:t>معدّ التقرير: </w:t></w:r>' + sdt('ReportAuthor', 'معد التقرير', 'اكتب اسم معد التقرير') + '</w:p><w:p><w:r><w:t>التقرير</w:t></w:r></w:p><w:p/><w:p><w:pPr><w:bidi/></w:pPr></w:p>';
  const g1 = B.sablonGovdesi(govde, { tarih: '30/11/2026', sorumlu: null });
  assert.ok(g1.xml.includes('30/11/2026') && !g1.xml.includes('../../....') && !g1.xml.includes('showingPlcHdr') && !g1.xml.includes('PlaceholderText'), 'tarih dolduruldu, yer tutucu biçimi kalktı');
  assert.ok(!g1.xml.includes('معدّ التقرير') && !g1.xml.includes('اكتب اسم'), 'kapalı alanın satırı kaldırıldı');
  assert.ok(g1.xml.includes('BESMELE') && g1.xml.includes('التقرير'));
  assert.ok(/التقرير<\/w:t><\/w:r><\/w:p>$/.test(g1.xml), 'sondaki boş paragraflar atıldı');
  assert.deepStrictEqual(g1.dolan, { tarih: true });
  const g2 = B.sablonGovdesi(govde, { tarih: '30/11/2026', sorumlu: 'ابو مصعب التركي' });
  assert.ok(g2.xml.includes('معدّ التقرير: ') && g2.xml.includes('ابو مصعب التركي'));
  assert.deepStrictEqual(g2.dolan, { tarih: true, sorumlu: true });
});

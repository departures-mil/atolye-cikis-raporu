// Atölye Çıkış Raporu — ana süreç: belge üretimi (PDF, DOCX), yazdırma ve antet dosyaları.
//   PDF  : arayüzün ürettiği A4 HTML gizli bir pencerede açılır ve printToPDF ile basılır (önizleme de aynı PDF'tir).
//   DOCX : www/model.js'in belge modeli `docx` kitaplığıyla Word belgesine çevrilir. Antet bir Word şablonuysa içerik o şablonun
//          gövdesine yazılır (üstbilgi/altbilgi ve kenar boşlukları şablondan aynen kalır).
//   Antet: %APPDATA%\AtolyeCikisRaporu\antetler\<id>.png (+ <id>-alt.png, + <id>.docx). Silinen antet _silinen klasörüne taşınır.
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile } = require('child_process');

let docxLib = null, JSZip = null;
function D() { return docxLib || (docxLib = require('docx')); }
function Z() { return JSZip || (JSZip = require('jszip')); }

const MM = (mm) => Math.round(mm * 56.6929);            // mm → twip
const EMU = (mm) => Math.round(mm * 36000);             // mm → EMU
const PX = (mm) => mm * 96 / 25.4;                      // mm → px (96 dpi)
const AR = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
const FONT = { ascii: 'Calibri', hAnsi: 'Calibri', cs: 'Arial', eastAsia: 'Calibri' };
const KENAR = { style: 'single', size: 5, color: '555555' };
const idOk = (id) => /^[a-z0-9]{6,40}$/i.test(String(id || ''));

function dataUrlBuf(u) { const m = /^data:([^;,]+);base64,(.*)$/s.exec(String(u || '')); return m ? { mime: m[1], buf: Buffer.from(m[2], 'base64') } : null; }
function bufDataUrl(buf, mime) { return 'data:' + mime + ';base64,' + buf.toString('base64'); }
function pngBoyut(buf) { return buf && buf.length > 24 && buf.readUInt32BE(12) === 0x49484452 ? { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) } : null; }
function resimTur(mime) { return /jpe?g/.test(mime) ? 'jpg' : /gif/.test(mime) ? 'gif' : /bmp/.test(mime) ? 'bmp' : 'png'; }

/* ------------------------------------------------ DOCX ------------------------------------------------ */
function run(text, o) {
  const d = D(); o = o || {};
  return new d.TextRun(Object.assign({ text: String(text == null ? '' : text), font: FONT, size: o.size || 21, rightToLeft: AR.test(String(text)) }, o.bold ? { bold: true } : {}, o.italics ? { italics: true } : {}, o.color ? { color: o.color } : {}));
}
function para(text, o) {
  const d = D(); o = o || {};
  const lines = String(text == null ? '' : text).split(/\r?\n/), kids = [];
  lines.forEach((ln, i) => { if (i) kids.push(new d.TextRun({ break: 1 })); kids.push(run(ln, o)); });
  return new d.Paragraph(Object.assign({ children: o.children || kids, bidirectional: !!o.rtl, alignment: o.align || (o.rtl ? d.AlignmentType.START : d.AlignmentType.LEFT),
    spacing: { before: o.before || 0, after: o.after == null ? 0 : o.after, line: 276 }, keepNext: !!o.keepNext, keepLines: !!o.keepLines }));
}
function hucre(text, o) {
  const d = D(); o = o || {};
  return new d.TableCell({
    children: [para(text, { rtl: o.rtl && !o.kod, bold: o.bold, italics: o.italics, size: o.size, align: o.center ? d.AlignmentType.CENTER : o.kod && o.rtl ? d.AlignmentType.RIGHT : undefined })],
    width: { size: o.w, type: d.WidthType.DXA }, columnSpan: o.span, verticalAlign: d.VerticalAlign.TOP,
    shading: o.fill ? { type: d.ShadingType.CLEAR, color: 'auto', fill: o.fill } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    borders: { top: KENAR, bottom: KENAR, left: KENAR, right: KENAR }
  });
}
function tablo(rows, widths, rtl) {
  const d = D();
  return new d.Table({ rows, columnWidths: widths, width: { size: widths.reduce((a, b) => a + b, 0), type: d.WidthType.DXA }, layout: d.TableLayoutType.FIXED, visuallyRightToLeft: !!rtl,
    alignment: d.AlignmentType.CENTER });
}
/* sütun genişlikleri (twip): sıra ve sayı dar, kod sütunları orta (yalnız kod varsa esner), metin sütunları geri kalanı paylaşır */
function genislikler(kolon, toplam) {
  const tur = (c) => c.tur || ({ sira: 'sira', adet: 'sayi', pn: 'kod', sn: 'kod', no: 'kod' }[c.k]) || 'metin';
  const kodN = kolon.filter((c) => tur(c) === 'kod').length, metinN = kolon.filter((c) => tur(c) === 'metin').length;
  const pay = kolon.map((c) => { const t = tur(c); return t === 'sira' ? 7 : t === 'sayi' ? 10 : t === 'kod' ? (metinN ? 20 : 0) : c.k === 'not' && kodN ? 24 : 0; });
  const sabit = pay.reduce((a, b) => a + b, 0), esnek = pay.filter((p) => !p).length;
  const w = pay.map((p) => Math.floor(toplam * (p || (100 - sabit) / Math.max(1, esnek)) / 100));
  w[w.length - 1] += toplam - w.reduce((a, b) => a + b, 0);
  return w;
}
function govde(model, genislik) {
  const d = D(), rtl = !!model.rtl, out = [];
  if (model.kurum) out.push(para(model.kurum, { rtl, align: d.AlignmentType.CENTER, size: 20, color: '333333', after: 40 }));
  if (model.baslik) out.push(para(model.baslik, { rtl, align: d.AlignmentType.CENTER, bold: true, size: 30, after: 200 }));
  const wk = Math.floor(genislik * 0.32), wv = genislik - wk;
  if (model.ust.length) out.push(tablo(model.ust.map((u) => new d.TableRow({ cantSplit: true, children: [hucre(u[0], { w: wk, rtl, bold: true, fill: 'EEF1F5' }), hucre(u[1], { w: wv, rtl })] })), [wk, wv], rtl));
  model.bolum.forEach((b, bi) => {
    const ardKarar = b.tur === 'karar' && bi > 0 && model.bolum[bi - 1].tur === 'karar';   // art arda işaret kutuları tek "Karar" başlığı altında
    if (ardKarar) out.push(para('', { rtl, size: 8 }));
    else out.push(para(b.baslik, { rtl, bold: true, size: 23, before: 260, after: 90, keepNext: true }));
    if (b.tur === 'karar') {
      const kut = new d.TextRun({ text: b.isaretli ? '☑' : '☐', font: { ascii: 'Segoe UI Symbol', hAnsi: 'Segoe UI Symbol', cs: 'Segoe UI Symbol', eastAsia: 'Segoe UI Symbol' }, size: 30 });
      const p = para('', { rtl, keepLines: true, children: [kut, run('  ', { size: 23 }), run(b.metin, { bold: true, size: 23 })] });
      const k = Object.assign({}, KENAR, { size: 10, color: b.isaretli ? 'A40000' : '111111' });
      out.push(new d.Table({ rows: [new d.TableRow({ cantSplit: true, children: [new d.TableCell({ children: [p], width: { size: genislik, type: d.WidthType.DXA },
        shading: b.isaretli ? { type: d.ShadingType.CLEAR, color: 'auto', fill: 'FDECEC' } : undefined, margins: { top: 130, bottom: 130, left: 160, right: 160 }, borders: { top: k, bottom: k, left: k, right: k } })] })],
        columnWidths: [genislik], width: { size: genislik, type: d.WidthType.DXA }, layout: d.TableLayoutType.FIXED, visuallyRightToLeft: rtl, alignment: d.AlignmentType.CENTER }));
      return;
    }
    if (b.tur === 'metin') { out.push(tablo([new d.TableRow({ children: [hucre(b.metin, { w: genislik, rtl })] })], [genislik], rtl)); return; }
    const w = genislikler(b.kolon, genislik);
    const rows = [new d.TableRow({ tableHeader: true, cantSplit: true, children: b.kolon.map((c, i) => hucre(c.ad, { w: w[i], rtl, bold: true, size: 19, fill: 'E3E7EE', center: c.dar })) })];
    if (!b.satir.length) rows.push(new d.TableRow({ children: [hucre(b.bos, { w: genislik, rtl, italics: true, span: b.kolon.length })] }));
    b.satir.forEach((q) => rows.push(new d.TableRow({ cantSplit: true, children: q.map((v, i) => hucre(v, { w: w[i], rtl, center: b.kolon[i].dar, kod: b.kolon[i].kod })) })));
    out.push(tablo(rows, w, rtl));
  });
  out.push(para('', { rtl, size: 4 }));
  return out;
}
/* sayfaya sabitlenmiş (metnin arkasında) görsel: antet */
function sabitResim(buf, mime, mm) {
  const d = D();
  return new d.Paragraph({ children: [new d.ImageRun({ type: resimTur(mime), data: buf, transformation: { width: PX(mm.w), height: PX(mm.h) },
    floating: { horizontalPosition: { relative: d.HorizontalPositionRelativeFrom.PAGE, offset: EMU(mm.x) }, verticalPosition: { relative: d.VerticalPositionRelativeFrom.PAGE, offset: EMU(mm.y) },
      behindDocument: true, allowOverlap: true, wrap: { type: d.TextWrappingType.NONE } } })] });
}
/* opt: { yerlesim:{mod, ust, alt, yan, ustY, altY}, img:Buffer|null, imgMime, altImg:Buffer|null, altMime, sablon:Buffer|null } */
async function docxUret(model, opt) {
  const d = D(); opt = opt || {};
  const Y = opt.yerlesim || { mod: 'yok', ust: 20, alt: 18, yan: 18 };
  if (opt.sablon) { try { return await sablonaYaz(model, opt.sablon); } catch (e) { /* şablon bozuksa görselli üretime düş */ } }
  const genislik = MM(210 - 2 * Y.yan);
  /* ilk sayfaya özel antet bölümü: Word'ün "ilk sayfa farklı" üstbilgisi — ilk sayfada tam antet, sonrakilerde o bölüm silinmiş antet */
  const ilk = !!(Y.ilk && opt.imgDiger && opt.img);
  const ust2 = ilk ? (Y.ust2 || Y.ust) : Y.ust;
  function antetC(img) {
    const c = [];
    if (Y.mod === 'tam' && img) c.push(sabitResim(img, 'image/png', { x: 0, y: 0, w: 210, h: 297 }));
    if (Y.mod === 'ust' && img) c.push(sabitResim(img, 'image/png', kutuyaSigdir(img, 210, Y.ustY, 0)));
    if (Y.mod === 'ust' && opt.altImg) c.push(sabitResim(opt.altImg, opt.altMime, kutuyaSigdir(opt.altImg, 210, Y.altY, 297 - Y.altY)));
    if (!c.length) c.push(new d.Paragraph({ children: [] }));
    return c;
  }
  const bos = () => new d.Footer({ children: [new d.Paragraph({ children: [] })] });
  const ara = ilk && Y.ust - ust2 > 0.5 ? [new d.Paragraph({ children: [], spacing: { before: 0, after: 0, line: MM(Y.ust - ust2), lineRule: 'exact' } })] : [];
  const doc = new d.Document({
    creator: 'Atölye Çıkış Raporu', title: model.belgeAdi || model.baslik || 'Rapor',
    styles: { default: { document: { run: { font: FONT, size: 21 } } } },
    sections: [{
      properties: { titlePage: ilk, page: { size: { width: 11906, height: 16838 }, margin: { top: MM(ust2), bottom: MM(Y.alt), left: MM(Y.yan), right: MM(Y.yan), header: 0, footer: 0 } } },
      headers: ilk ? { first: new d.Header({ children: antetC(opt.img) }), default: new d.Header({ children: antetC(opt.imgDiger) }) } : { default: new d.Header({ children: antetC(opt.img) }) },
      footers: ilk ? { first: bos(), default: bos() } : { default: bos() },
      children: ara.concat(govde(model, genislik))
    }]
  });
  return d.Packer.toBuffer(doc);
}
/* bant görselini (object-fit: contain gibi) kutuya ortalayarak sığdırır → {x, y, w, h} mm */
function kutuyaSigdir(buf, kutuW, kutuH, y0) {
  const b = pngBoyut(buf); if (!b) return { x: 0, y: y0, w: kutuW, h: kutuH };
  const k = Math.min(kutuW / b.w, kutuH / b.h), w = b.w * k, h = b.h * k;
  return { x: (kutuW - w) / 2, y: y0 + (kutuH - h) / 2, w, h };
}
/* Word şablonu antet: rapor şablonun İÇİNE yazılır.
   - Üstbilgi / altbilgi (kurum başlığı, logo, sayfa numarası alanları) ve sayfa ayarı şablondan aynen kalır → her sayfada.
   - Şablonun gövdesi (besmele, tarih, "raporu hazırlayan", "التقرير" gibi satırlar) raporun başına konur → Word'ün doğası gereği yalnız 1. sayfada.
   - Gövdedeki içerik denetimleri (content control) rapordan doldurulur: tarih (etiket ReportDate ya da adı tarih / date / التاريخ) ve
     raporu hazırlayan (ReportAuthor ya da adı hazırlayan / author / معد). Rapor düzeninde o alan kapalıysa denetimin bulunduğu satır kaldırılır.
     Doldurulan alan, raporun bilgi tablosunda ikinci kez yazılmaz.
   - Gövdenin sonundaki boş paragraflar atılır. */
function xmlEsc(x) { return String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function sdtTur(sdt) {
  const pr = (/<w:sdtPr>([\s\S]*?)<\/w:sdtPr>/.exec(sdt) || [])[1] || '';
  const ad = ((/<w:tag w:val="([^"]*)"/.exec(pr) || [])[1] || '') + ' ' + ((/<w:alias w:val="([^"]*)"/.exec(pr) || [])[1] || '');
  if (/<w:date[\s>/]/.test(pr) || /reportdate|\bdate\b|tarih|تاريخ/i.test(ad)) return 'tarih';
  if (/reportauthor|author|prepared|hazırlayan|hazirlayan|معد|معدّ/i.test(ad)) return 'sorumlu';
  return null;
}
function sdtDoldur(sdt, deger) {
  const ilkRun = /<w:r[ >][\s\S]*?<\/w:r>/.exec((/<w:sdtContent>([\s\S]*?)<\/w:sdtContent>/.exec(sdt) || [])[1] || '');
  let rpr = ilkRun ? ((/<w:rPr>[\s\S]*?<\/w:rPr>/.exec(ilkRun[0]) || [])[0] || '') : '';
  rpr = rpr.replace(/<w:rStyle w:val="[^"]*"\/>/g, '').replace(/<w:color [^>]*\/>/g, '');   // yer tutucu biçimi (gri) kalkar
  const run = '<w:r>' + rpr + '<w:t xml:space="preserve">' + xmlEsc(deger) + '</w:t></w:r>';
  return sdt.replace(/<w:showingPlcHdr\/>/g, '').replace(/<w:sdtContent>[\s\S]*?<\/w:sdtContent>/, '<w:sdtContent>' + run + '</w:sdtContent>');
}
function sablonGovdesi(eski, alan) {
  const dolan = {};
  // içerik denetimlerini doldur ya da kaldır (paragraf düzeyinde)
  eski = eski.replace(/<w:p[ >](?:(?!<w:p[ >])[\s\S])*?<\/w:p>/g, (p) => {
    if (!/<w:sdt>/.test(p)) return p;
    let kaldir = false;
    p = p.replace(/<w:sdt>[\s\S]*?<\/w:sdt>/g, (sdt) => {
      const tur = sdtTur(sdt);
      if (!tur) return sdt;
      if (alan && alan[tur]) { dolan[tur] = true; return sdtDoldur(sdt, alan[tur]); }
      kaldir = true; return sdt;
    });
    if (kaldir) { const ppr = (/<w:pPr>[\s\S]*?<\/w:pPr>/.exec(p) || [''])[0]; return '<w:p>' + ppr + '</w:p>'; }
    return p;
  });
  // sondaki boş paragraflar
  let degisti = true;
  while (degisti) {
    degisti = false;
    const m = /<w:p(?: [^>]*)?>(?:(?!<w:p[ >])[\s\S])*?<\/w:p>\s*$|<w:p(?: [^>]*)?\/>\s*$/.exec(eski);
    if (m && !/<w:t[ >]|<w:drawing|<w:pict|<w:sdt>/.test(m[0])) { eski = eski.slice(0, m.index); degisti = true; }
  }
  return { xml: eski, dolan };
}
async function sablonaYaz(model, sablonBuf) {
  const d = D(), zip = await Z().loadAsync(sablonBuf);
  const f = zip.file('word/document.xml'); if (!f) throw new Error('SABLON');
  let xml = await f.async('string');
  const mb = /<w:body>([\s\S]*)<\/w:body>/.exec(xml); if (!mb) throw new Error('SABLON');
  const ic = mb[1], si = ic.lastIndexOf('<w:sectPr');
  const sect = si >= 0 ? ic.slice(si) : '';
  const g = sablonGovdesi(si >= 0 ? ic.slice(0, si) : ic, model.alan);
  /* şablonda doldurulan alanlar bilgi tablosunda yinelenmez */
  const m2 = Object.assign({}, model, { ust: model.ust.filter((u) => !(u[2] && g.dolan[u[2]])) });
  /* kullanılabilir genişlik: şablonun sayfa ve kenar boşluklarından */
  const pgW = +((/<w:pgSz[^>]*w:w="(\d+)"/.exec(sect) || [])[1] || 11906);
  const ml = +((/<w:pgMar[^>]*w:left="(\d+)"/.exec(sect) || [])[1] || 1021), mr = +((/<w:pgMar[^>]*w:right="(\d+)"/.exec(sect) || [])[1] || 1021);
  const genislik = Math.max(4000, pgW - ml - mr);
  const tmp = new d.Document({ styles: { default: { document: { run: { font: FONT, size: 21 } } } }, sections: [{ children: govde(m2, genislik) }] });
  const z2 = await Z().loadAsync(await d.Packer.toBuffer(tmp));
  const x2 = await z2.file('word/document.xml').async('string');
  const b2 = /<w:body>([\s\S]*)<\/w:body>/.exec(x2)[1], s2 = b2.lastIndexOf('<w:sectPr');
  const yeni = s2 >= 0 ? b2.slice(0, s2) : b2;
  xml = xml.replace(mb[0], () => '<w:body>' + g.xml + yeni + sect + '</w:body>');
  zip.file('word/document.xml', xml);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

/* ------------------------------------------------ antet: Word dosyası ------------------------------------------------ */
/* Word anteti görsele çevirmek için: bilgisayarda LibreOffice ya da Microsoft Word varsa belge PDF'e çevrilir (tam doğruluk).
   İkisi de yoksa üstbilgi/altbilgideki görseller çıkarılır. Dönen: { pdf:Buffer|null, ust:{buf,mime}|null, alt:{buf,mime}|null } */
function calistir(cmd, args, ms) {
  return new Promise((res) => { try { execFile(cmd, args, { timeout: ms || 90000, windowsHide: true }, (err) => res(!err)); } catch (e) { res(false); } });
}
function sofficeBul() {
  const aday = process.platform === 'win32'
    ? [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs')].filter(Boolean).map((p) => path.join(p, 'LibreOffice', 'program', 'soffice.exe'))
    : ['/usr/bin/soffice', '/usr/bin/libreoffice', '/Applications/LibreOffice.app/Contents/MacOS/soffice'];
  return aday.find((p) => { try { return fs.existsSync(p); } catch (e) { return false; } }) || null;
}
async function docxPdf(buf) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'acr-antet-'));
  const src = path.join(dir, 'antet.docx'), out = path.join(dir, 'antet.pdf');
  try {
    fs.writeFileSync(src, buf);
    const so = sofficeBul();
    if (so) await calistir(so, ['--headless', '--norestore', '-env:UserInstallation=file:///' + path.join(dir, 'lo').replace(/\\/g, '/').replace(/^\//, ''), '--convert-to', 'pdf', '--outdir', dir, src], 120000);
    if (!fs.existsSync(out) && process.platform === 'win32') {
      const q = (p) => "'" + p.replace(/'/g, "''") + "'";
      const ps = "$ErrorActionPreference='Stop'; $w = New-Object -ComObject Word.Application; $w.Visible = $false; try { $d = $w.Documents.Open(" + q(src) + ", $false, $true); $d.SaveAs([ref]" + q(out) + ", [ref]17); $d.Close($false) } finally { $w.Quit() }";
      await calistir('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], 120000);
    }
    return fs.existsSync(out) ? fs.readFileSync(out) : null;
  } catch (e) { return null; } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { } }
}
async function docxGorseller(buf) {
  const zip = await Z().loadAsync(buf), out = { ust: null, alt: null };
  const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp' };
  for (const tur of ['header', 'footer']) {
    let en = null;
    for (const name of Object.keys(zip.files).filter((n) => new RegExp('^word/_rels/' + tur + '\\d*\\.xml\\.rels$').test(n))) {
      const rels = await zip.file(name).async('string');
      for (const m of rels.matchAll(/Target="([^"]+\.(png|jpe?g|gif|bmp))"/gi)) {
        const f = zip.file(path.posix.normalize('word/' + m[1].replace(/^\//, '').replace(/^word\//, '')));
        if (!f) continue;
        const b = await f.async('nodebuffer');
        if (!en || b.length > en.buf.length) en = { buf: b, mime: MIME[m[2].toLowerCase()] };
      }
    }
    out[tur === 'header' ? 'ust' : 'alt'] = en;
  }
  return out;
}

/* ------------------------------------------------ kurulum (IPC) ------------------------------------------------ */
function install(o) {
  const { app, ipcMain, dialog, shell, BrowserWindow } = o;
  const getWin = o.getWin || (() => null);
  const DIR = () => path.join(app.getPath('userData'), 'antetler');
  const dosya = (id, ek) => path.join(DIR(), id + ek);

  ipcMain.handle('antet:sec', async () => {
    const r = await dialog.showOpenDialog(getWin(), { properties: ['openFile'], filters: [
      { name: 'Antet', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'svg', 'pdf', 'docx', 'dotx'] }, { name: '*', extensions: ['*'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    const p = r.filePaths[0], st = fs.statSync(p);
    if (st.size > 60 * 1024 * 1024) return { ad: path.basename(p), buyuk: true };
    return { ad: path.basename(p), uzanti: path.extname(p).slice(1).toLowerCase(), veri: new Uint8Array(fs.readFileSync(p)) };
  });
  ipcMain.handle('antet:docx', async (e, veri) => {
    const buf = Buffer.from(veri);
    const pdf = await docxPdf(buf);
    let g = { ust: null, alt: null };
    if (!pdf) { try { g = await docxGorseller(buf); } catch (err) { /* görsel yok */ } }
    return { pdf: pdf ? new Uint8Array(pdf) : null, ust: g.ust ? bufDataUrl(g.ust.buf, g.ust.mime) : null, alt: g.alt ? bufDataUrl(g.alt.buf, g.alt.mime) : null };
  });
  ipcMain.handle('antet:kaydet', (e, a) => {
    if (!a || !idOk(a.id)) return false;
    fs.mkdirSync(DIR(), { recursive: true });
    const yaz = (ek, veri) => { const tmp = dosya(a.id, ek) + '.tmp'; fs.writeFileSync(tmp, veri); fs.renameSync(tmp, dosya(a.id, ek)); };
    const i = dataUrlBuf(a.img), al = dataUrlBuf(a.altImg);
    if (i) yaz('.png', i.buf);
    if (al) yaz('-alt.png', al.buf); else if (a.altImg === null) { try { fs.unlinkSync(dosya(a.id, '-alt.png')); } catch (err) { } }
    if (a.docx) yaz('.docx', Buffer.from(a.docx));
    return true;
  });
  function oku(id) {
    if (!idOk(id)) return null;
    const r = { img: null, altImg: null, docx: null };
    try { r.img = fs.readFileSync(dosya(id, '.png')); } catch (e) { }
    try { r.altImg = fs.readFileSync(dosya(id, '-alt.png')); } catch (e) { }
    try { r.docx = fs.readFileSync(dosya(id, '.docx')); } catch (e) { }
    return r;
  }
  ipcMain.handle('antet:oku', (e, id) => {
    const r = oku(id); if (!r) return null;
    return { img: r.img ? bufDataUrl(r.img, 'image/png') : null, altImg: r.altImg ? bufDataUrl(r.altImg, 'image/png') : null, docx: !!r.docx };
  });
  ipcMain.handle('antet:sil', (e, id) => {
    if (!idOk(id)) return false;
    const cop = path.join(DIR(), '_silinen'); fs.mkdirSync(cop, { recursive: true });
    ['.png', '-alt.png', '.docx'].forEach((ek) => { try { fs.renameSync(dosya(id, ek), path.join(cop, id + ek)); } catch (err) { } });
    return true;
  });

  /* HTML → gizli pencere; fn(pencere) sonucu döner */
  let sayac = 0;
  async function htmlPencere(html, fn) {
    const tmpDir = path.join(app.getPath('userData'), 'gecici'); fs.mkdirSync(tmpDir, { recursive: true });
    const f = path.join(tmpDir, 'belge-' + process.pid + '-' + (++sayac) + '.html');
    fs.writeFileSync(f, String(html), 'utf8');
    const w = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { javascript: true, sandbox: true, contextIsolation: true, offscreen: false } });
    try {
      await w.loadFile(f);
      await w.webContents.executeJavaScript('Promise.all([document.fonts.ready, Promise.all(Array.from(document.images).map(function (i) { return i.complete ? 1 : new Promise(function (r) { i.onload = i.onerror = r; }); }))]).then(function () { return true; })');
      return await fn(w);
    } finally { try { w.destroy(); } catch (e) { } try { fs.unlinkSync(f); } catch (e) { } }
  }
  ipcMain.handle('belge:pdf', async (e, html) => {
    const buf = await htmlPencere(html, (w) => w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } }));
    return new Uint8Array(buf);
  });
  ipcMain.handle('belge:yazdir', async (e, html) => htmlPencere(html, (w) => new Promise((res) => {
    w.webContents.print({ silent: false, printBackground: true, margins: { marginType: 'none' }, pageSize: 'A4' }, (ok, neden) => res({ ok: !!ok, neden: neden || '' }));
  })));
  ipcMain.handle('belge:docx', async (e, o) => {
    o = o || {};
    const a = o.antetId ? oku(o.antetId) : null, g = o.gorsel || {};
    const ilkSayfa = dataUrlBuf(g.img), diger = dataUrlBuf(g.imgDiger);
    const buf = await docxUret(o.model, { yerlesim: o.yerlesim, img: ilkSayfa ? ilkSayfa.buf : a && a.img, imgMime: 'image/png', imgDiger: diger ? diger.buf : null,
      altImg: a && a.altImg, altMime: 'image/png', sablon: a && o.sablon ? a.docx : null });
    return new Uint8Array(buf);
  });
  /* Word belgesini PDF'e çevir (LibreOffice ya da Microsoft Word). Çevirici yoksa null — arayüz kendi PDF yoluna döner. */
  ipcMain.handle('belge:docxPdf', async (e, veri) => { const pdf = await docxPdf(Buffer.from(veri)); return pdf ? new Uint8Array(pdf) : null; });
  ipcMain.handle('belge:kaydet', async (e, o) => {
    o = o || {};
    const ad = String(o.ad || 'rapor').replace(/[\\/:*?"<>|]+/g, '-');
    const r = await dialog.showSaveDialog(getWin(), { defaultPath: path.join(app.getPath('documents'), ad), filters: o.filters || [{ name: '*', extensions: ['*'] }] });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, Buffer.from(o.veri));
    return r.filePath;
  });
  ipcMain.handle('belge:ac', (e, p) => { if (typeof p === 'string' && fs.existsSync(p)) return shell.openPath(p); return 'YOK'; });
}

module.exports = { install, docxUret, sablonaYaz, sablonGovdesi, docxGorseller, docxPdf, genislikler, kutuyaSigdir };

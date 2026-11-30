/* Atölye Çıkış Raporu — antetler: ekleme (görsel, PDF, Word), yerleşim ölçümü, varsayılan seçimi.
   Her antet bu bilgisayarda bir PNG olarak saklanır (ana süreç: antetler/<id>.png, varsa <id>-alt.png ve Word şablonu <id>.docx);
   üst veri AC.ayar().antetler = [{id, ad, mod:'tam'|'ust', ust, alt, yan, ustY, altY, docx, tur, updatedAt}], varsayılan AC.ayar().antetVars.
   Yerleşim ölçümü: tam sayfa görselde en uzun boş satır bloğu bulunur → üst/alt boşluk; içerik antetin üstüne binmez.
   PDF sayfaları ve önizleme pdf.js ile çizilir (www/lib). */
(function () {
  'use strict';
  var K = window.AC, M = K.M, ui = FC.ui, el = ui.el, esc = ui.esc, icon = ui.icon, t = K.t;
  var host = K.host && K.host.antet ? K.host.antet : null;
  var GENISLIK = 2480;            // A4 @ 300 dpi
  var onbellek = {};              // id → {img, altImg, docx}
  var cards = [];

  function liste() { return (K.ayar().antetler || []).slice(); }
  function getir(id) { return liste().filter(function (a) { return a.id === id; })[0] || null; }
  function varsayilan() { return getir(K.ayar().antetVars) || null; }
  function yaz(list, vars) { var p = { antetler: list }; if (vars !== undefined) p.antetVars = vars; K.ayarYaz(p); draw(); }
  /* rapor için kullanılacak antet üst verisi: '' → varsayılan, 'yok' → antetsiz */
  function rapor(secim) { if (secim === 'yok') return null; return (secim && getir(secim)) || varsayilan(); }
  async function dosyalar(id) {
    if (onbellek[id]) return onbellek[id];
    var d = host ? await host.oku(id) : null;
    return (onbellek[id] = d || { img: null, altImg: null, docx: false });
  }
  /* belgeHtml için: üst veri + görseller */
  async function belgeIcin(a) {
    if (!a) return { mod: 'yok' };
    var d = await dosyalar(a.id);
    if (a.ilk === undefined && d.img && !a.ilkDenendi) a = await eskiAntetIlk(a, d);
    var o = { mod: a.mod, img: d.img, altImg: d.altImg, ust: a.ust, alt: a.alt, yan: a.yan, ustY: a.ustY, altY: a.altY, ilk: a.ilk, ilkBas: a.ilkBas, ilkSon: a.ilkSon };
    return Object.assign(o, await turev(a, o));
  }
  /* v1.0.1'den önce eklenen antetlerde ilk sayfaya özel bölüm aranmamıştı: bir kez aranır, bulunursa açılır ve kaydedilir */
  async function eskiAntetIlk(a, d) {
    var y = Object.assign({}, a, { ilkDenendi: true });
    try {
      var cv = tuvale(await gorselYukle(d.img), GENISLIK);
      var t = taslak(cv);
      if (t.ilk && t.mod === a.mod) { y.ilk = true; y.ilkBas = t.ilkBas; y.ilkSon = t.ilkSon; if (a.mod === 'tam' && (a.ust || 0) < t.ilkSon + 4) y.ust = Math.ceil(t.ilkSon + 4); }
    } catch (e) { }
    K.ayarYaz({ antetler: liste().map(function (x) { return x.id === a.id ? y : x; }) });
    return y;
  }
  /* ilk sayfaya özel bölüm: imgIlk = o bölümün kesiti (yalnız 1. sayfada), imgDiger = o bölümü silinmiş antet (bütün sayfalarda).
     Silinen şerit, antetin boş içerik alanından (filigran / desen varsa onunla) doldurulur; yoksa beyaz. */
  var turevler = {};
  async function turev(a, o) {
    var Y = M.yerlesim(o);
    if (!Y.ilk || !o.img) return {};
    var k = [a.id, a.updatedAt, a.mod, Y.ilk.bas, Y.ilk.son, Y.ust, Y.ustY].join('|');
    if (turevler[k]) return turevler[k];
    var img = await gorselYukle(o.img), W = img.naturalWidth, H = img.naturalHeight;
    var boy = Y.mod === 'tam' ? 297 : (Y.ustY || 210 * H / W), k2 = H / boy;
    var y0 = Math.max(0, Math.round(Y.ilk.bas * k2)), y1 = Math.min(H, Math.round(Y.ilk.son * k2)), h = Math.max(1, y1 - y0);
    var c1 = document.createElement('canvas'); c1.width = W; c1.height = H;
    var x1 = c1.getContext('2d'); x1.drawImage(img, 0, 0);
    var kaynak = Math.round((Y.ust + 2) * k2);   // içerik alanının başı (ilk sayfada boş olan yer)
    if (Y.mod === 'tam' && kaynak + h <= H) x1.drawImage(img, 0, kaynak, W, h, 0, y0, W, h);
    else { x1.fillStyle = '#fff'; x1.fillRect(0, y0, W, h); }
    var c2 = document.createElement('canvas'); c2.width = W; c2.height = h;
    c2.getContext('2d').drawImage(img, 0, y0, W, h, 0, 0, W, h);
    return (turevler[k] = { imgDiger: c1.toDataURL('image/png'), imgIlk: c2.toDataURL('image/png') });
  }

  /* ---------------- pdf.js ---------------- */
  var pdfjsP = null;
  function pdfjs() {
    if (!pdfjsP) pdfjsP = import('./lib/pdf.min.mjs').then(function (m) { m.GlobalWorkerOptions.workerSrc = new URL('lib/pdf.worker.min.mjs', document.baseURI).href; return m; });
    return pdfjsP;
  }
  /* PDF baytları → [canvas] (istenen genişlikte); yalnizIlk: yalnız 1. sayfa */
  async function pdfSayfalari(bytes, genislik, yalnizIlk) {
    var lib = await pdfjs();
    var doc = await lib.getDocument({ data: bytes.slice ? bytes.slice() : bytes, isEvalSupported: false }).promise;
    var out = [], n = yalnizIlk ? 1 : doc.numPages;
    for (var i = 1; i <= n; i++) {
      var p = await doc.getPage(i), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: genislik / v0.width });
      var cv = document.createElement('canvas'); cv.width = Math.round(v.width); cv.height = Math.round(v.height);
      var ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      await p.render({ canvasContext: ctx, viewport: v }).promise;
      out.push(cv);
    }
    try { doc.destroy(); } catch (e) { }
    return out;
  }

  /* ---------------- görsel işleme ---------------- */
  function gorselYukle(src) {
    return new Promise(function (ok, red) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { red(new Error('GORSEL')); }; i.src = src; });
  }
  function tuvale(img, genislik) {
    var w = img.naturalWidth || img.width || genislik, h = img.naturalHeight || img.height || Math.round(genislik * 1.414);
    var k = Math.min(1, genislik / w); if (w < 900) k = Math.min(3, 900 / w);   // çok küçük logo bulanıklaşmasın diye sınırlı büyütme
    var cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
    var ctx = cv.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, cv.width, cv.height);
    return cv;
  }
  var MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', bmp: 'image/bmp', gif: 'image/gif', svg: 'image/svg+xml' };
  async function baytGorsel(veri, uzanti) {
    var url = URL.createObjectURL(new Blob([veri], { type: MIME[uzanti] || 'application/octet-stream' }));
    try { return tuvale(await gorselYukle(url), GENISLIK); } finally { URL.revokeObjectURL(url); }
  }
  /* Tuval ölçümü (1 piksel ≈ 1 mm ızgarada): mürekkepli satırlar/sütunlar.
     Açık renkli filigran sayılmasın diye yalnız koyu (parlaklık < 200) ve opak pikseller mürekkep kabul edilir. */
  function olc(cv) {
    var W = 210, H = Math.max(1, Math.round(210 * cv.height / cv.width));
    var k = document.createElement('canvas'); k.width = W; k.height = H;
    var ctx = k.getContext('2d', { willReadFrequently: true }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.drawImage(cv, 0, 0, W, H);
    var d = ctx.getImageData(0, 0, W, H).data, satir = new Array(H).fill(0);
    for (var y = 0; y < H; y++) { for (var x = 0; x < W; x++) { var i = (y * W + x) * 4; if (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] < 200) satir[y]++; } }
    return { W: W, H: H, satir: satir, veri: d };
  }
  /* Tam sayfa antet: en uzun boş satır bloğu → {ust, alt, yan} (mm). Bulunamazsa güvenli varsayılan. */
  function tamSayfaBosluk(cv) {
    var o = olc(cv), es = Math.max(1, Math.round(o.W * 0.006)), enB = 0, enS = -1, b = -1;
    for (var y = 0; y <= o.H; y++) {
      var bos = y < o.H && o.satir[y] <= es;
      if (bos && b < 0) b = y;
      if (!bos && b >= 0) { if (y - b > enS) { enS = y - b; enB = b; } b = -1; }
    }
    if (enS < 80) return { ust: 45, alt: 28, yan: 18 };
    var k = 297 / o.H, ust = enB * k, alt = (o.H - (enB + enS)) * k;
    var bosBas = Math.round(enB * k);
    /* yan süsleme: boş bloğun içinde sol/sağ kenardaki mürekkep */
    var sol = 0, sag = 0;
    for (var x = 0; x < 45; x++) {
      var ls = 0, rs = 0;
      for (var yy = enB; yy < enB + enS; yy++) {
        var il = (yy * o.W + x) * 4, ir = (yy * o.W + (o.W - 1 - x)) * 4;
        if (0.299 * o.veri[il] + 0.587 * o.veri[il + 1] + 0.114 * o.veri[il + 2] < 200) ls++;
        if (0.299 * o.veri[ir] + 0.587 * o.veri[ir + 1] + 0.114 * o.veri[ir + 2] < 200) rs++;
      }
      if (ls > enS * 0.02) sol = x + 1; if (rs > enS * 0.02) sag = x + 1;
    }
    return { ust: Math.round(Math.max(12, ust + 5)), alt: Math.round(Math.max(12, alt + 5)), yan: Math.round(Math.max(18, Math.max(sol, sag) + 6)), _bosBas: bosBas };
  }
  /* İlk sayfaya özel bölümü bul: üstteki yatay ayırıcı çizginin altından içerik alanının başına kadar yazı varsa (besmele, tarih,
     "raporu hazırlayan" satırları gibi) → {bas, son} mm. Çizgi: satırın %55'inden fazlası koyu. Bulunamazsa null. */
  /* ince ölçüm (4 piksel / mm): koyu ya da belirgin renkli (kırmızı başlık gibi) pikseller mürekkep sayılır, açık filigran sayılmaz */
  function olcInce(cv) {
    var W = 840, H = Math.max(1, Math.round(W * cv.height / cv.width));
    var k = document.createElement('canvas'); k.width = W; k.height = H;
    var ctx = k.getContext('2d', { willReadFrequently: true }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.drawImage(cv, 0, 0, W, H);
    var d = ctx.getImageData(0, 0, W, H).data, satir = new Array(H).fill(0);
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var i = (y * W + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
      if (0.299 * r + 0.587 * g + 0.114 * b < 200 || Math.max(r, g, b) - Math.min(r, g, b) > 70) satir[y]++;
    }
    return { W: W, H: H, satir: satir };
  }
  function ilkSayfaBul(cv, sinir) {
    var o = olcInce(cv), mmPx = o.H / (210 * cv.height / cv.width), es = Math.max(1, Math.round(o.W * 0.003));
    var lim = Math.min(o.H, Math.round(sinir * mmPx)), cizgi = -1, y;
    for (y = 0; y < lim; y++) {   // ince (en çok 2,5 mm) ve geniş yatay çizgi; kalın koyu blok (logo, bant) çizgi sayılmaz
      if (o.satir[y] <= o.W * 0.55) continue;
      var e = y; while (e + 1 < lim && o.satir[e + 1] > o.W * 0.55) e++;
      if ((e - y + 1) / mmPx <= 2.5) { cizgi = e; break; }
      y = e;
    }
    if (cizgi < 0 || cizgi > lim * 0.75) return null;
    var ilkYazi = -1, son = -1;
    for (y = cizgi + 1; y < lim; y++) if (o.satir[y] > es) { if (ilkYazi < 0) ilkYazi = y; son = y; }
    if (ilkYazi < 0 || son - ilkYazi < 3) return null;
    var bas = (cizgi + 1) / mmPx + Math.min(1.5, (ilkYazi - cizgi - 1) / mmPx / 2);
    return { bas: Math.round(bas * 10) / 10, son: Math.round(Math.min(sinir, (son + 1) / mmPx + 2.5) * 10) / 10 };
  }
  /* görsel → antet taslağı {mod, img, ust, alt, yan, ustY, ilk, ilkBas, ilkSon} */
  function taslak(cv) {
    var oran = cv.height / cv.width, img = cv.toDataURL('image/png'), a;
    if (oran > 1.2) { a = Object.assign({ mod: 'tam', img: img }, tamSayfaBosluk(cv)); }
    else a = { mod: 'ust', img: img, ustY: Math.round(Math.min(120, 210 * oran) * 10) / 10, yan: 18 };
    var ilk = ilkSayfaBul(cv, a.mod === 'tam' ? (a._bosBas || a.ust - 5) + 3 : a.ustY);
    if (ilk) { a.ilk = true; a.ilkBas = ilk.bas; a.ilkSon = ilk.son; if (a.mod === 'tam' && a.ust < ilk.son + 4) a.ust = Math.ceil(ilk.son + 4); }
    delete a._bosBas;
    return a;
  }

  /* ---------------- ekleme ---------------- */
  async function ekle() {
    if (!host) { ui.toast(t('ac.o.yalnizMasaustu'), 'info'); return null; }
    var f = await host.sec(); if (!f) return null;
    if (f.buyuk) { ui.toast(t('ac.a.buyuk'), 'error'); return null; }
    var bilgi = ui.toast(t('ac.a.isleniyor'), 'info', 120000);
    try {
      var a = await isle(f.veri, f.uzanti, f.ad);
      if (bilgi.parentNode) bilgi.parentNode.removeChild(bilgi);
      ui.toast(t('ac.a.eklendi'));
      if (a.gorselYok) ui.toast(t('ac.a.docxGorselYok'), 'info', 12000);
      duzenle(a.id);
      return a;
    } catch (e) {
      if (bilgi.parentNode) bilgi.parentNode.removeChild(bilgi);
      ui.toast(t('ac.a.okunamadi'), 'error', 7000);
      return null;
    }
  }
  /* veri: Uint8Array. Döner: kaydedilen antet üst verisi */
  async function isle(veri, uzanti, dosyaAdi) {
    uzanti = String(uzanti || '').toLowerCase();
    var id = 'a' + M.uid(), a = { id: id, ad: String(dosyaAdi || 'Antet').replace(/\.[^.]+$/, '').slice(0, 60), tur: uzanti, yan: 18, updatedAt: K.now() }, kayit = { id: id };
    if (uzanti === 'pdf') {
      Object.assign(a, taslak((await pdfSayfalari(veri, GENISLIK, true))[0]));
    } else if (uzanti === 'docx' || uzanti === 'dotx') {
      var d = await host.docx(veri);
      a.docx = true; kayit.docx = veri;
      if (d.pdf) Object.assign(a, taslak((await pdfSayfalari(d.pdf, GENISLIK, true))[0]));
      else if (d.ust || d.alt) {
        if (d.ust) Object.assign(a, taslak(tuvale(await gorselYukle(d.ust), GENISLIK)));
        if (a.mod !== 'tam') {
          a.mod = 'ust';
          if (d.alt) { var cv = tuvale(await gorselYukle(d.alt), GENISLIK); a.altImg = cv.toDataURL('image/png'); a.altY = Math.round(Math.min(100, 210 * cv.height / cv.width) * 10) / 10; }
        }
      } else { a.mod = 'yok'; a.gorselYok = true; }
    } else if (MIME[uzanti]) {
      Object.assign(a, taslak(await baytGorsel(veri, uzanti)));
    } else throw new Error('BICIM');
    kayit.img = a.img || null; kayit.altImg = a.altImg || null;
    await host.kaydet(kayit);
    onbellek[id] = { img: a.img || null, altImg: a.altImg || null, docx: !!a.docx };
    var gorselYok = a.gorselYok; delete a.img; delete a.altImg; delete a.gorselYok;
    var list = liste(); list.push(a);
    yaz(list, list.length === 1 || !varsayilan() ? id : undefined);
    return Object.assign({ gorselYok: gorselYok }, a);
  }
  function sil(id) {
    var a = getir(id); if (!a) return;
    K.sor(t('ac.a.silSor', { a: a.ad }), function () {
      if (host) host.sil(id);
      delete onbellek[id];
      var list = liste().filter(function (x) { return x.id !== id; });
      yaz(list, K.ayar().antetVars === id ? (list[0] ? list[0].id : null) : undefined);
    }, true);
  }

  /* ---------------- düzenleme penceresi ---------------- */
  /* küçük A4 önizleme: antet görseli + içerik alanı (mavi) */
  /* sonraki: true → 2. ve sonraki sayfalar (ilk sayfaya özel bölüm gizli, içerik daha yukarıdan başlar) */
  function kucukOnizleme(a, d, olcek, sonraki) {
    var Y = M.yerlesim(Object.assign({}, a, { img: d.img, altImg: d.altImg })), s = olcek || 1.6;
    var sayfa = el('div.ac-a4', { style: 'width:' + 210 * s + 'px;height:' + 297 * s + 'px' });
    if (Y.mod === 'tam' && d.img) sayfa.appendChild(el('img', { src: d.img, alt: '', style: 'position:absolute;inset:0;width:100%;height:100%' }));
    if (Y.mod === 'ust' && d.img) sayfa.appendChild(el('img', { src: d.img, alt: '', style: 'position:absolute;top:0;left:0;width:100%;height:' + Y.ustY * s + 'px;object-fit:contain' }));
    if (Y.mod === 'ust' && d.altImg) sayfa.appendChild(el('img', { src: d.altImg, alt: '', style: 'position:absolute;bottom:0;left:0;width:100%;height:' + Y.altY * s + 'px;object-fit:contain' }));
    if (Y.ilk) {
      var bant = 'top:' + Y.ilk.bas * s + 'px;height:' + (Y.ilk.son - Y.ilk.bas) * s + 'px';
      sayfa.appendChild(el(sonraki ? 'div.ac-a4-gizli' : 'div.ac-a4-ilk', { style: bant }));
    }
    var ust = sonraki ? Y.ust2 : Y.ust;
    sayfa.appendChild(el('div.ac-a4-ic', { style: 'top:' + ust * s + 'px;bottom:' + Y.alt * s + 'px;left:' + Y.yan * s + 'px;right:' + Y.yan * s + 'px' }, [el('span', { text: t('ac.a.icerik') })]));
    return sayfa;
  }
  async function duzenle(id) {
    var a0 = getir(id); if (!a0) return;
    var a = Object.assign({}, a0), d = await dosyalar(id);
    var sol = el('div.ac-a-sol'), form = el('div.ac-a-form');
    function sayi(k, etiket, min, max) {
      var i = el('input', { type: 'number', min: String(min), max: String(max), step: '1', value: a[k] == null ? '' : String(a[k]), dir: 'ltr' });
      i.addEventListener('input', function () { var v = parseFloat(i.value); if (isFinite(v)) { a[k] = Math.max(min, Math.min(max, v)); cizOn(); } });
      return K.alan(etiket, i);
    }
    function cizOn() {
      sol.innerHTML = '';
      var ilkVar = !!M.yerlesim(Object.assign({}, a, { img: d.img, altImg: d.altImg })).ilk;
      sol.appendChild(el('figure.ac-a-on', null, [kucukOnizleme(a, d, ilkVar ? 1.15 : 1.6), ilkVar ? el('figcaption', { text: t('ac.a.sayfa1') }) : null]));
      if (ilkVar) sol.appendChild(el('figure.ac-a-on', null, [kucukOnizleme(a, d, 1.15, true), el('figcaption', { text: t('ac.a.sayfa2') })]));
    }
    function cizForm() {
      form.innerHTML = '';
      var iAd = K.girdi(a.ad); iAd.addEventListener('input', function () { a.ad = iAd.value; });
      form.appendChild(K.alan(t('ac.a.ad'), iAd));
      if (d.img) form.appendChild(K.alan(t('ac.a.mod'), K.secim([['tam', t('ac.a.mod.tam')], ['ust', t('ac.a.mod.ust')]], a.mod === 'tam' ? 'tam' : 'ust', function (v) {
        a.mod = v;
        if (v === 'tam' && a.ust == null) { a.ust = 45; a.alt = 28; }
        if (v === 'ust' && a.ustY == null) a.ustY = 35;
        cizForm(); cizOn();
      })));
      var satir = [];
      if (a.mod === 'tam') { satir.push(sayi('ust', t('ac.a.ust'), 5, 150)); satir.push(sayi('alt', t('ac.a.alt'), 5, 120)); }
      if (a.mod === 'ust') { if (d.img) satir.push(sayi('ustY', t('ac.a.ustY'), 5, 120)); if (d.altImg) satir.push(sayi('altY', t('ac.a.altY'), 5, 100)); }
      satir.push(sayi('yan', t('ac.a.yan'), 8, 40));
      form.appendChild(el('div.ac-form', null, satir));
      form.appendChild(el('p.field-hint', { text: t('ac.a.ipucu') }));
      if (d.img) {
        var cIlk = el('input', { type: 'checkbox', id: 'acIlkSayfa' }); cIlk.checked = !!a.ilk;
        cIlk.addEventListener('change', function () {
          a.ilk = cIlk.checked;
          if (a.ilk && !(a.ilkSon > a.ilkBas)) { var u = a.mod === 'tam' ? (a.ust || 45) : (a.ustY || 35); a.ilkBas = Math.max(0, Math.round(u * 0.55)); a.ilkSon = Math.max(a.ilkBas + 5, u - 4); }
          cizForm(); cizOn();
        });
        form.appendChild(el('label.check.ac-a-ilk', null, [cIlk, el('span', { text: t('ac.a.ilk') })]));
        if (a.ilk) {
          form.appendChild(el('div.ac-form', null, [sayi('ilkBas', t('ac.a.ilkBas'), 0, 290), sayi('ilkSon', t('ac.a.ilkSon'), 1, 297)]));
          form.appendChild(el('p.field-hint', { text: t('ac.a.ilkM') }));
        }
      }
      if (a.docx) {
        form.appendChild(K.alan(t('ac.a.word'), K.secim([['sablon', t('ac.a.word.sablon')], ['gorsel', t('ac.a.word.gorsel')]], a.wordGorsel ? 'gorsel' : 'sablon', function (v) { a.wordGorsel = v === 'gorsel'; cizForm(); })));
        form.appendChild(el('div.notice.info', { text: a.wordGorsel ? t('ac.a.word.gorselM') : t('ac.a.docxNot') }));
      }
    }
    cizForm(); cizOn();
    ui.modal({ title: t('ac.a.duzenle') + ' — ' + a0.ad, icon: 'resim', cls: 'ac-a-modal', body: el('div.ac-a-duzen', null, [sol, form]),
      buttons: [{ label: t('ac.vazgec'), cls: 'ghost' }, { label: t('fc.save'), cls: 'primary', icon: 'check', onClick: function () {
        a.ad = M.kirp(a.ad) || a0.ad; a.updatedAt = K.now();
        yaz(liste().map(function (x) { return x.id === id ? a : x; }));
        ui.toast(t('ac.kaydedildi'));
      } }] });
  }

  /* ---------------- Ayarlar kartı ---------------- */
  function draw() { cards = cards.filter(function (c) { return c.isConnected; }); cards.forEach(function (c) { c._draw(); }); }
  function card() {
    var c = ui.card({ key: 'ac-antet', title: t('ac.a.title'), icon: 'resim', desc: t('ac.a.desc') }); c.classList.add('ac-genis');
    var body = el('div'); c.appendChild(body);
    c._draw = function () {
      body.innerHTML = '';
      var list = liste(), vars = K.ayar().antetVars;
      if (!list.length) body.appendChild(el('p.muted', { text: t('ac.a.bos') }));
      else {
        var grid = el('div.ac-antetler');
        list.forEach(function (a) {
          var kucuk = el('div.ac-antet-on');
          dosyalar(a.id).then(function (d) { kucuk.appendChild(kucukOnizleme(a, d, 0.62)); });
          grid.appendChild(el('div.ac-antet' + (a.id === vars ? '.vars' : ''), { 'data-antet': a.id }, [
            kucuk,
            el('div.ac-antet-bilgi', null, [
              el('b', { text: a.ad }),
              el('div.ac-rozet', null, [a.id === vars ? el('span.badge.ac-vars', { html: icon('check') + esc(t('ac.a.varsayilan')) }) : null, el('span.badge', { text: String(a.tur || '').toUpperCase() }), a.docx ? el('span.badge', { text: t('ac.a.sablon') }) : null, a.ilk ? el('span.badge', { text: t('ac.a.ilkRozet') }) : null]),
              el('div.ac-row', null, [
                a.id === vars ? null : el('button.btn.small', { type: 'button', 'data-fc-track': 'ac.a.vars', text: t('ac.a.varsayilanYap'), onclick: function () { yaz(liste(), a.id); } }),
                el('button.btn.small', { type: 'button', text: t('ac.a.duzenle'), onclick: function () { duzenle(a.id); } }),
                el('button.btn.small.ghost', { type: 'button', text: t('ac.a.sil'), onclick: function () { sil(a.id); } })
              ])
            ])
          ]));
        });
        body.appendChild(grid);
      }
      body.appendChild(el('div.ac-row', null, [el('button.btn.small.primary', { type: 'button', 'data-fc-track': 'ac.a.ekle', html: icon('arti') + esc(t('ac.a.ekle')), onclick: ekle })]));
      body.appendChild(el('p.field-hint', { text: t('ac.a.yerelNot') }));
    };
    c._draw(); cards.push(c);
    return c;
  }

  K.antet = { liste: liste, getir: getir, varsayilan: varsayilan, rapor: rapor, belgeIcin: belgeIcin, ilkSayfaBul: ilkSayfaBul, kucukOnizleme: kucukOnizleme, dosyalar: dosyalar, ekle: ekle, isle: isle, sil: sil, duzenle: duzenle, card: card,
    pdfSayfalari: pdfSayfalari, taslak: taslak, tamSayfaBosluk: tamSayfaBosluk };
})();

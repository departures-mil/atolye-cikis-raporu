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
    return { mod: a.mod, img: d.img, altImg: d.altImg, ust: a.ust, alt: a.alt, yan: a.yan, ustY: a.ustY, altY: a.altY };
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
    return { ust: Math.round(Math.max(12, ust + 5)), alt: Math.round(Math.max(12, alt + 5)), yan: Math.round(Math.max(18, Math.max(sol, sag) + 6)) };
  }
  /* görsel → antet taslağı {mod, img, ust, alt, yan, ustY} */
  function taslak(cv) {
    var oran = cv.height / cv.width, img = cv.toDataURL('image/png');
    if (oran > 1.2) return Object.assign({ mod: 'tam', img: img }, tamSayfaBosluk(cv));
    return { mod: 'ust', img: img, ustY: Math.round(Math.min(120, 210 * oran) * 10) / 10, yan: 18 };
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
  function kucukOnizleme(a, d, olcek) {
    var Y = M.yerlesim(Object.assign({}, a, { img: d.img, altImg: d.altImg })), s = olcek || 1.6;
    var sayfa = el('div.ac-a4', { style: 'width:' + 210 * s + 'px;height:' + 297 * s + 'px' });
    if (Y.mod === 'tam' && d.img) sayfa.appendChild(el('img', { src: d.img, alt: '', style: 'position:absolute;inset:0;width:100%;height:100%' }));
    if (Y.mod === 'ust' && d.img) sayfa.appendChild(el('img', { src: d.img, alt: '', style: 'position:absolute;top:0;left:0;width:100%;height:' + Y.ustY * s + 'px;object-fit:contain' }));
    if (Y.mod === 'ust' && d.altImg) sayfa.appendChild(el('img', { src: d.altImg, alt: '', style: 'position:absolute;bottom:0;left:0;width:100%;height:' + Y.altY * s + 'px;object-fit:contain' }));
    sayfa.appendChild(el('div.ac-a4-ic', { style: 'top:' + Y.ust * s + 'px;bottom:' + Y.alt * s + 'px;left:' + Y.yan * s + 'px;right:' + Y.yan * s + 'px' }, [el('span', { text: t('ac.a.icerik') })]));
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
    function cizOn() { sol.innerHTML = ''; sol.appendChild(kucukOnizleme(a, d)); }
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
      if (a.docx) form.appendChild(el('div.notice.info', { text: t('ac.a.docxNot') }));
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
              el('div.ac-rozet', null, [a.id === vars ? el('span.badge.ac-vars', { html: icon('check') + esc(t('ac.a.varsayilan')) }) : null, el('span.badge', { text: String(a.tur || '').toUpperCase() }), a.docx ? el('span.badge', { text: t('ac.a.sablon') }) : null]),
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

  K.antet = { liste: liste, getir: getir, varsayilan: varsayilan, rapor: rapor, belgeIcin: belgeIcin, dosyalar: dosyalar, ekle: ekle, isle: isle, sil: sil, duzenle: duzenle, card: card,
    pdfSayfalari: pdfSayfalari, taslak: taslak, tamSayfaBosluk: tamSayfaBosluk };
})();

/* Atölye Çıkış Raporu — veri modeli ve belge üretimi (arayüzden bağımsız; Node testleri de bunu kullanır).
   Rapor kaydı: { id, no, tarih, ucak, sorumlu, antet, moduller:{ <kimlik>: {acik, satir:[…] | metin | isaretli} }, createdAt, updatedAt }
   Modüller (başlıklar) kayıt başına açılıp kapatılır; adları Ayarlar'dan üç dilde değiştirilir (ayar.baslik), kullanıcı kendi
   parça listesi başlığını ekleyebilir (ayar.ozel). belgeModeli() dil bağımsız bir çıktı modeli üretir; belgeHtml() bunu A4 HTML'e
   çevirir (PDF ve önizleme), ana süreçteki docx üretici aynı modeli Word belgesine çevirir. */
(function (g) {
  'use strict';
  var DILLER = ['tr', 'en', 'ar'];

  /* değiştirilebilir başlıkların varsayılanları (resmî havacılık bakım dili) */
  var BASLIK = {
    belge: { tr: 'Atölye Çıkış Denetim Raporu', en: 'Workshop Release Inspection Report', ar: 'تقرير فحص الخروج من الورشة' },
    raporNo: { tr: 'Rapor No', en: 'Report No.', ar: 'رقم التقرير' },
    tarih: { tr: 'Tarih', en: 'Date', ar: 'التاريخ' },
    sorumlu: { tr: 'Denetleme Sorumlusu', en: 'Inspection Officer', ar: 'مسؤول التفتيش' },
    ucak: { tr: 'Uçak Adı', en: 'Aircraft Designation', ar: 'اسم الطائرة' },
    seri: { tr: 'Seri Numaraları', en: 'Serial Numbers', ar: 'الأرقام التسلسلية' },
    degisen: { tr: 'Değiştirilen Parçalar', en: 'Replaced Parts', ar: 'القطع المستبدلة' },
    kirik: { tr: 'Kırılan Parçalar', en: 'Broken Parts', ar: 'القطع المكسورة' },
    yanik: { tr: 'Yanan ve Kullanılamaz Parçalar', en: 'Burnt and Unserviceable Parts', ar: 'القطع المحترقة وغير الصالحة للاستخدام' },
    eksik: { tr: 'Eksik veya Kayıp Parçalar', en: 'Missing or Lost Parts', ar: 'القطع الناقصة أو المفقودة' },
    not: { tr: 'Denetleme Notu', en: 'Inspection Remarks', ar: 'ملاحظات التفتيش' },
    karar: { tr: 'Şirkete gönderilmesine karar verildi', en: 'It has been decided to return the item to the company', ar: 'تقرّر إرسال المنتج إلى الشركة' }
  };
  /* sabit belge metinleri (başlık değil) */
  var SABIT = {
    sira: { tr: 'Sıra', en: 'No.', ar: 'م' },
    tanim: { tr: 'Tanım', en: 'Description', ar: 'البيان' },
    seriNo: { tr: 'Seri Numarası (S/N)', en: 'Serial Number (S/N)', ar: 'الرقم التسلسلي (S/N)' },
    ad: { tr: 'Parça Adı', en: 'Part Name', ar: 'اسم القطعة' },
    pn: { tr: 'Parça Numarası (P/N)', en: 'Part Number (P/N)', ar: 'رقم القطعة (P/N)' },
    sn: { tr: 'Seri Numarası (S/N)', en: 'Serial Number (S/N)', ar: 'الرقم التسلسلي (S/N)' },
    adet: { tr: 'Adet', en: 'Qty', ar: 'الكمية' },
    aciklama: { tr: 'Açıklama', en: 'Remarks', ar: 'ملاحظات' },
    kayitYok: { tr: 'Kayıt yok', en: 'Nil', ar: 'لا يوجد' },
    kararBaslik: { tr: 'Karar', en: 'Decision', ar: 'القرار' }
  };
  /* yerleşik modüller, belge sırasıyla. tur: seri | parca | metin | karar */
  var MODUL = [
    { id: 'seri', tur: 'seri', varsayilan: true },
    { id: 'degisen', tur: 'parca', varsayilan: true },
    { id: 'kirik', tur: 'parca', varsayilan: true },
    { id: 'yanik', tur: 'parca', varsayilan: true },
    { id: 'eksik', tur: 'parca', varsayilan: true },
    { id: 'not', tur: 'metin', varsayilan: false },
    { id: 'karar', tur: 'karar', varsayilan: true }
  ];
  var ALAN = { seri: ['ad', 'no'], parca: ['ad', 'pn', 'sn', 'adet', 'not'] };

  function s(x) { return x == null ? '' : String(x); }
  function kirp(x) { return s(x).replace(/\s+/g, ' ').trim(); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  /* ayar.ozel = [{id, ad:{tr,en,ar}}] → kullanıcının eklediği parça listesi başlıkları; karar her zaman en sonda */
  function moduller(ayar) {
    var oz = (ayar && Array.isArray(ayar.ozel) ? ayar.ozel : []).filter(function (o) { return o && o.id && !o.deleted; })
      .map(function (o) { return { id: o.id, tur: 'parca', varsayilan: true, ozel: true, ad: o.ad || {} }; });
    var out = MODUL.filter(function (m) { return m.tur !== 'karar' && m.tur !== 'metin'; }).concat(oz).concat(MODUL.filter(function (m) { return m.tur === 'metin' || m.tur === 'karar'; }));
    var sira = ayar && Array.isArray(ayar.sira) ? ayar.sira : null;
    if (sira) {   // kullanıcı sırası: listede olmayanlar sona; karar yine en son
      out.sort(function (a, b) {
        if ((a.tur === 'karar') !== (b.tur === 'karar')) return a.tur === 'karar' ? 1 : -1;
        var ia = sira.indexOf(a.id), ib = sira.indexOf(b.id);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      });
    }
    return out;
  }
  /* başlık metni: kullanıcının yazdığı → o dil boşsa varsayılan → Türkçe */
  function baslik(ayar, id, dil) {
    var k = ayar && ayar.baslik && ayar.baslik[id], v = k && kirp(k[dil]);
    if (v) return v;
    if (BASLIK[id]) return BASLIK[id][dil] || BASLIK[id].tr;
    var oz = (ayar && Array.isArray(ayar.ozel) ? ayar.ozel : []).filter(function (o) { return o && o.id === id; })[0];
    if (oz && oz.ad) return kirp(oz.ad[dil]) || kirp(oz.ad.tr) || kirp(oz.ad.en) || kirp(oz.ad.ar) || id;
    return id;
  }
  function modulAcikMi(ayar, m) {
    var v = ayar && ayar.varsayilan && ayar.varsayilan[m.id];
    return typeof v === 'boolean' ? v : !!m.varsayilan;
  }
  function bosModul(m, acik) {
    if (m.tur === 'metin') return { acik: !!acik, metin: '' };
    if (m.tur === 'karar') return { acik: !!acik, isaretli: false };
    return { acik: !!acik, satir: [] };
  }
  function bugun() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function yeniRapor(ayar, o) {
    o = o || {};
    var r = { id: o.id || uid(), no: s(o.no), tarih: o.tarih || bugun(), ucak: '', sorumlu: s(ayar && ayar.sorumlu), antet: '', moduller: {}, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    moduller(ayar).forEach(function (m) { r.moduller[m.id] = bosModul(m, modulAcikMi(ayar, m)); });
    return r;
  }
  /* dışarıdan gelen (dosya, eşitleme) kaydı düzelt; alan dışı değerler atılır */
  function duzelt(r) {
    if (!r || typeof r !== 'object' || r.id == null) return null;
    if (r.deleted) return r;
    var o = { id: s(r.id), no: s(r.no), tarih: /^\d{4}-\d{2}-\d{2}$/.test(s(r.tarih)) ? r.tarih : bugun(), ucak: s(r.ucak), sorumlu: s(r.sorumlu), antet: s(r.antet), moduller: {},
      createdAt: s(r.createdAt) || s(r.updatedAt), updatedAt: s(r.updatedAt) || new Date().toISOString() };
    if (r.archived) { o.archived = true; o.archivedAt = r.archivedAt; }
    var M = r.moduller && typeof r.moduller === 'object' ? r.moduller : {};
    Object.keys(M).forEach(function (id) {
      var x = M[id]; if (!x || typeof x !== 'object') return;
      if (Array.isArray(x.satir)) o.moduller[id] = { acik: !!x.acik, satir: x.satir.filter(function (q) { return q && typeof q === 'object'; }).map(function (q) { var y = {}; Object.keys(q).forEach(function (k) { y[k] = s(q[k]); }); return y; }) };
      else if ('isaretli' in x) o.moduller[id] = { acik: !!x.acik, isaretli: !!x.isaretli };
      else o.moduller[id] = { acik: !!x.acik, metin: s(x.metin) };
    });
    return o;
  }
  function satirDolu(q, alanlar) { return alanlar.some(function (a) { return kirp(q[a]); }); }
  function tarihYaz(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(iso)); return m ? m[3] + '.' + m[2] + '.' + m[1] : s(iso); }

  /* sıradaki rapor numarası: <yıl>-<3 hane>; aynı yılın en büyük numarası + 1 */
  function siradakiNo(kayitlar, yil) {
    yil = yil || new Date().getFullYear();
    var en = 0, re = new RegExp('^' + yil + '-(\\d+)$');
    (kayitlar || []).forEach(function (r) { var m = re.exec(s(r && r.no)); if (m) en = Math.max(en, +m[1]); });
    return yil + '-' + ('00' + (en + 1)).slice(-3);
  }

  /* ---- belge modeli: PDF, DOCX ve önizleme aynı modelden üretilir ----
     cev(metin) → rapor diline çevrilmiş metin (yoksa aynısı). Kapalı modüller ve boş sütunlar belgeye girmez. */
  function belgeModeli(r, ayar, dil, cev) {
    dil = DILLER.indexOf(dil) >= 0 ? dil : 'tr';
    cev = cev || function (x) { return x; };
    var T = function (k) { return SABIT[k][dil]; }, B = function (id) { return baslik(ayar, id, dil); };
    var model = { dil: dil, rtl: dil === 'ar', baslik: B('belge'), kurum: kirp(ayar && ayar.kurum && ayar.kurum[dil]), ust: [], bolum: [] };
    if (kirp(r.no)) model.ust.push([B('raporNo'), kirp(r.no)]);
    model.ust.push([B('tarih'), tarihYaz(r.tarih)]);
    model.ust.push([B('ucak'), cev(kirp(r.ucak)) || '—']);
    if (kirp(r.sorumlu)) model.ust.push([B('sorumlu'), kirp(r.sorumlu)]);
    moduller(ayar).forEach(function (m) {
      var x = r.moduller && r.moduller[m.id];
      if (!x || !x.acik) return;
      if (m.tur === 'karar') { model.bolum.push({ tur: 'karar', id: m.id, baslik: T('kararBaslik'), metin: B('karar'), isaretli: !!x.isaretli }); return; }
      if (m.tur === 'metin') { model.bolum.push({ tur: 'metin', id: m.id, baslik: B(m.id), metin: cev(s(x.metin).trim()) || '—' }); return; }
      var alan = ALAN[m.tur], satir = (x.satir || []).filter(function (q) { return satirDolu(q, alan); });
      var kol = m.tur === 'seri' ? [['ad', T('tanim')], ['no', T('seriNo')]] : [['ad', T('ad')], ['pn', T('pn')], ['sn', T('sn')], ['adet', T('adet')], ['not', T('aciklama')]];
      /* hiç doldurulmamış sütun (ör. seri numarası girilmemişse) belgede yer kaplamaz; ilk sütun hep kalır */
      kol = kol.filter(function (c, i) { return i === 0 || satir.some(function (q) { return kirp(q[c[0]]); }); });
      var metinAlan = { ad: 1, not: 1 };
      model.bolum.push({
        tur: 'tablo', id: m.id, baslik: B(m.id), bos: T('kayitYok'),
        kolon: [{ k: 'sira', ad: T('sira'), dar: true }].concat(kol.map(function (c) { return { k: c[0], ad: c[1], dar: c[0] === 'adet', kod: c[0] === 'pn' || c[0] === 'sn' || c[0] === 'no' }; })),
        satir: satir.map(function (q, i) { return [String(i + 1)].concat(kol.map(function (c) { var v = kirp(q[c[0]]); return metinAlan[c[0]] ? cev(v) : v; })); })
      });
    });
    return model;
  }
  /* bir rapordaki çevrilebilir serbest metinler (parça adları, açıklamalar, not, uçak adı) — yinelenenler bir kez */
  function cevrilecekler(r, ayar) {
    var out = [], gor = {};
    function ekle(v) { v = kirp(v); if (v && !gor[v] && /\p{L}{2,}/u.test(v)) { gor[v] = 1; out.push(v); } }
    ekle(r.ucak);
    moduller(ayar).forEach(function (m) {
      var x = r.moduller && r.moduller[m.id]; if (!x || !x.acik) return;
      if (m.tur === 'metin') { var t = s(x.metin).trim(); if (t && !gor[t]) { gor[t] = 1; out.push(t); } }
      else if (x.satir) x.satir.forEach(function (q) { ekle(q.ad); ekle(q.not); });
    });
    return out;
  }

  /* ---- antet yerleşimi ----
     antet: { mod:'tam'|'ust'|'yok', img, altImg, ust, alt, yan (mm kenar boşlukları), ustY, altY (mm; bant yükseklikleri) }
     'tam'  → görsel tüm A4 sayfayı kaplar (arka plan); içerik ust/alt boşlukları arasına yazılır
     'ust'  → görsel sayfanın üstünde bant (varsa altImg sayfanın altında bant); içerik bantların arasına yazılır */
  var A4 = { w: 210, h: 297 };
  function yerlesim(antet) {
    var a = antet || { mod: 'yok' }, yan = sayi(a.yan, 18, 8, 40);
    if (a.mod === 'tam' && a.img) return { mod: 'tam', ust: sayi(a.ust, 45, 5, 150), alt: sayi(a.alt, 28, 5, 120), yan: yan };
    if (a.mod === 'ust' && (a.img || a.altImg)) {
      var uy = a.img ? sayi(a.ustY, 35, 5, 120) : 0, ay = a.altImg ? sayi(a.altY, 20, 5, 100) : 0;
      return { mod: 'ust', ustY: uy, altY: ay, ust: uy ? uy + sayi(a.ustBosluk, 8, 0, 40) : 18, alt: ay ? ay + sayi(a.altBosluk, 6, 0, 40) : 18, yan: yan };
    }
    return { mod: 'yok', ust: 20, alt: 18, yan: yan };
  }
  function sayi(v, vars, min, max) { v = parseFloat(v); if (!isFinite(v)) v = vars; return Math.max(min, Math.min(max, Math.round(v * 10) / 10)); }
  function esc(x) { return s(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* A4 HTML. Sayfa boşlukları tablo başlığı/altlığı ile verilir: tarayıcı bunları her yazdırılan sayfada yineler, böylece içerik
     hiçbir sayfada antetin üstüne binmez. Antet görseli position:fixed olduğundan her sayfada yinelenir.
     opt: { antet, fontBase (yazı tipi klasörü URL'si; yoksa sistem yazı tipi) } */
  function belgeHtml(model, opt) {
    opt = opt || {};
    var a = opt.antet || {}, Y = yerlesim(a), rtl = model.rtl, fb = opt.fontBase;
    var font = '';
    if (fb) {
      [400, 600, 700].forEach(function (w) {
        font += '@font-face{font-family:"ACInter";font-weight:' + w + ';src:url("' + fb + 'inter-latin-' + w + '-normal.woff2") format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}' +
          '@font-face{font-family:"ACInter";font-weight:' + w + ';src:url("' + fb + 'inter-latin-ext-' + w + '-normal.woff2") format("woff2");unicode-range:U+0100-02AF,U+1E00-1EFF,U+20A0-20CF,U+2C60-2C7F,U+A720-A7FF}' +
          '@font-face{font-family:"ACArap";font-weight:' + w + ';src:url("' + fb + 'noto-sans-arabic-arabic-' + w + '-normal.woff2") format("woff2")}';
      });
    }
    var css = font +
      '@page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0}' +
      'body{font-family:' + (rtl ? '"ACArap","ACInter"' : '"ACInter","ACArap"') + ',"Segoe UI",Tahoma,Arial,sans-serif;font-size:10.5pt;line-height:1.45;color:#111;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      '.ant{position:fixed;left:0;right:0;z-index:0;pointer-events:none}.ant img{display:block;width:210mm;margin:0 auto}' +
      '.ant.tam{top:0;height:297mm}.ant.tam img{height:297mm}.ant.u{top:0}.ant.u img{height:' + (Y.ustY || 0) + 'mm;object-fit:contain}.ant.a{bottom:0}.ant.a img{height:' + (Y.altY || 0) + 'mm;object-fit:contain}' +
      'table.syf{width:210mm;border-collapse:collapse;position:relative;z-index:1}table.syf>thead>tr>td,table.syf>tfoot>tr>td,table.syf>tbody>tr>td{padding:0;border:0}' +
      '.bu{height:' + Y.ust + 'mm}.ba{height:' + Y.alt + 'mm}.ic{padding:0 ' + Y.yan + 'mm}' +
      'h1{margin:0 0 2mm;font-size:15pt;font-weight:700;text-align:center;letter-spacing:.2pt}.kurum{margin:0 0 1mm;text-align:center;font-size:10pt;color:#333}' +
      'table.ust{width:100%;border-collapse:collapse;margin:4mm 0 2mm}table.ust td{border:.6pt solid #555;padding:1.6mm 2.4mm;vertical-align:top}table.ust td.k{width:32%;font-weight:600;background:#eef1f5}' +
      '.bol{margin-top:5mm}h2{margin:0 0 1.6mm;font-size:11.5pt;font-weight:700;break-after:avoid;page-break-after:avoid}' +
      'table.t{width:100%;border-collapse:collapse}table.t th,table.t td{border:.6pt solid #555;padding:1.4mm 2mm;vertical-align:top;text-align:start;overflow-wrap:anywhere}' +
      'table.t thead{display:table-header-group}table.t th{background:#e3e7ee;font-weight:600;font-size:9.5pt}table.t tr{break-inside:avoid;page-break-inside:avoid}' +
      'table.t .dar{width:1%;white-space:nowrap;text-align:center}table.t .kod{direction:ltr;unicode-bidi:isolate;font-variant-numeric:tabular-nums}' + (rtl ? 'table.t td.kod{text-align:right}' : '') +
      '.bos{color:#444;font-style:italic}.mt{white-space:pre-wrap;border:.6pt solid #555;padding:2mm 2.4mm;min-height:10mm}' +
      '.kar{display:flex;align-items:center;gap:3mm;border:1pt solid #111;padding:3mm 3.4mm;font-weight:600;font-size:11.5pt;break-inside:avoid;page-break-inside:avoid}.kar.var{background:#fdecec;border-color:#a40000}' +
      '.kut{flex:0 0 auto;width:5.4mm;height:5.4mm;border:1.1pt solid #111;display:inline-flex;align-items:center;justify-content:center;font-size:12pt;line-height:1;font-family:"Segoe UI Symbol","DejaVu Sans",sans-serif;background:#fff}';
    var h = '<!DOCTYPE html><html lang="' + model.dil + '" dir="' + (rtl ? 'rtl' : 'ltr') + '"><head><meta charset="utf-8"><title>' + esc(model.baslik) + '</title><style>' + css + '</style></head><body>';
    if (Y.mod === 'tam') h += '<div class="ant tam"><img src="' + esc(a.img) + '" alt=""></div>';
    if (Y.mod === 'ust' && a.img) h += '<div class="ant u"><img src="' + esc(a.img) + '" alt=""></div>';
    if (Y.mod === 'ust' && a.altImg) h += '<div class="ant a"><img src="' + esc(a.altImg) + '" alt=""></div>';
    h += '<table class="syf"><thead><tr><td><div class="bu"></div></td></tr></thead><tfoot><tr><td><div class="ba"></div></td></tr></tfoot><tbody><tr><td><div class="ic">';
    if (model.kurum) h += '<p class="kurum">' + esc(model.kurum) + '</p>';
    h += '<h1>' + esc(model.baslik) + '</h1>';
    h += '<table class="ust">' + model.ust.map(function (u) { return '<tr><td class="k">' + esc(u[0]) + '</td><td>' + esc(u[1]) + '</td></tr>'; }).join('') + '</table>';
    model.bolum.forEach(function (b) {
      if (b.tur === 'karar') {
        h += '<div class="bol"><h2>' + esc(b.baslik) + '</h2><div class="kar' + (b.isaretli ? ' var' : '') + '"><span class="kut">' + (b.isaretli ? '&#10004;' : '') + '</span><span>' + esc(b.metin) + '</span></div></div>';
        return;
      }
      if (b.tur === 'metin') { h += '<div class="bol"><h2>' + esc(b.baslik) + '</h2><div class="mt">' + esc(b.metin) + '</div></div>'; return; }
      h += '<div class="bol"><h2>' + esc(b.baslik) + '</h2><table class="t"><thead><tr>' +
        b.kolon.map(function (c) { return '<th class="' + (c.dar ? 'dar' : '') + '">' + esc(c.ad) + '</th>'; }).join('') + '</tr></thead><tbody>';
      if (!b.satir.length) h += '<tr><td class="bos" colspan="' + b.kolon.length + '">' + esc(b.bos) + '</td></tr>';
      b.satir.forEach(function (q) { h += '<tr>' + q.map(function (v, i) { var c = b.kolon[i]; return '<td class="' + (c.dar ? 'dar ' : '') + (c.kod ? 'kod' : '') + '">' + esc(v) + '</td>'; }).join('') + '</tr>'; });
      h += '</tbody></table></div>';
    });
    h += '</div></td></tr></tbody></table></body></html>';
    return h;
  }

  /* ---- yapıştırılan metinden parça satırları (çevrim dışı ayıklayıcı) ----
     Sekme / ; / | ile ayrılmış sütunlar: ad, P/N, S/N, adet, açıklama. Düz cümlede "P/N: …", "S/N: …", "x2", "2 adet" tanınır. */
  var ADET = /(?:^|[\s,;(])(?:x\s*(\d{1,4})|(\d{1,4})\s*(?:x|adet|ad\.|pcs?|ea|pieces?|عدد|قطعة|قطع))(?=$|[\s,;).])/i;
  function satirAyikla(metin) {
    var out = [];
    s(metin).split(/\r?\n/).forEach(function (ln) {
      ln = ln.replace(/^\s*(?:[-*•–]|\d{1,3}[.)])\s+/, '').trim();
      if (!ln) return;
      var q = { ad: '', pn: '', sn: '', adet: '', not: '' };
      var p = /\t|;|\|/.test(ln) ? ln.split(/\t|;|\|/).map(kirp) : null;
      if (p && p.length >= 2) {
        q.ad = p[0]; q.pn = p[1] || ''; q.sn = p[2] || ''; q.adet = p[3] || ''; q.not = p.slice(4).filter(Boolean).join(' ');
        if (p.length === 2 && /^\d{1,4}$/.test(p[1])) { q.adet = p[1]; q.pn = ''; }
      } else {
        var m;
        if ((m = /(?:P\/?N|part\s*(?:no|number)\.?|parça\s*(?:no|numarası)\.?|رقم القطعة)\s*[:#=]?\s*([A-Za-z0-9][A-Za-z0-9._\/-]*)/i.exec(ln))) { q.pn = m[1]; ln = ln.replace(m[0], ' '); }
        if ((m = /(?:S\/?N|serial\s*(?:no|number)\.?|seri\s*(?:no|numarası)\.?|الرقم التسلسلي)\s*[:#=]?\s*([A-Za-z0-9][A-Za-z0-9._\/-]*)/i.exec(ln))) { q.sn = m[1]; ln = ln.replace(m[0], ' '); }
        if ((m = ADET.exec(ln))) { q.adet = m[1] || m[2]; ln = ln.replace(m[0], ' '); }
        var i = ln.search(/\s[-–—:]\s/);
        if (i > 0) { q.not = kirp(ln.slice(i + 2).replace(/^[-–—:]\s*/, '')); ln = ln.slice(0, i); }
        q.ad = kirp(ln.replace(/[,;()]+\s*$/, '').replace(/\(\s*\)/g, ''));
      }
      if (q.ad || q.pn || q.sn) out.push(q);
    });
    return out;
  }

  var api = { DILLER: DILLER, BASLIK: BASLIK, SABIT: SABIT, MODUL: MODUL, ALAN: ALAN, A4: A4, uid: uid, kirp: kirp, moduller: moduller, baslik: baslik, modulAcikMi: modulAcikMi, bosModul: bosModul,
    yeniRapor: yeniRapor, duzelt: duzelt, satirDolu: satirDolu, tarihYaz: tarihYaz, bugun: bugun, siradakiNo: siradakiNo, belgeModeli: belgeModeli, cevrilecekler: cevrilecekler,
    yerlesim: yerlesim, belgeHtml: belgeHtml, satirAyikla: satirAyikla };
  g.AC_MODEL = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

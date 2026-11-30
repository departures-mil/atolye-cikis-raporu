/* Atölye Çıkış Raporu — veri modeli ve belge üretimi (arayüzden bağımsız; Node testleri de bunu kullanır).
   Rapor kaydı: { id, no, tarih, ucak, sorumlu, antet, bilgi:{<alan>: değer}, moduller:{ <kimlik>: {acik, satir:[…] | metin | isaretli} }, createdAt, updatedAt }
   Rapor düzeni (ayar.duzen: bilgi alanları, bölümler, sütunlar) Ayarlar'dan yönetilir: ekle/kaldır, sırala, aktif/pasif, üç dilde ad.
   Bölümler ayrıca kayıt başına açılıp kapatılır. belgeModeli() dil bağımsız bir çıktı modeli üretir; belgeHtml() bunu A4 HTML'e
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
  /* ---- rapor düzeni (Ayarlar → Rapor düzeni) ----
     ayar.duzen = { belge:{tr,en,ar}, bilgi:[madde], bolum:[madde] }  — sıra dizideki sıradır.
       bilgi madde : { id, tur:'metin'|'tarih'|'sayi', aktif, ad:{tr,en,ar} }               (raporun başındaki satırlar)
       bolum madde : { id, tur:'liste'|'metin'|'isaret', aktif, yeni (yeni raporda açık), ad:{tr,en,ar}, kolon:[sütun] }
       sütun       : { id, tur:'metin'|'sayi'|'kod', aktif, ad:{tr,en,ar} }
     ad boşsa (yerleşik maddede) varsayılan ad kullanılır. Yerleşik maddeler kaldırılmaz, pasif yapılır; eklenenler kaldırılabilir.
     Pasif madde ekranda ve belgede görünmez, rapordaki verisi silinmez. */
  var KOLON = {   // yerleşik sütunlar: varsayılan ad ve tür
    ad: { tur: 'metin', ad: SABIT.ad }, pn: { tur: 'kod', ad: SABIT.pn }, sn: { tur: 'kod', ad: SABIT.sn },
    adet: { tur: 'sayi', ad: SABIT.adet }, not: { tur: 'metin', ad: SABIT.aciklama }, no: { tur: 'kod', ad: SABIT.seriNo }
  };
  var TUR = { bilgi: ['metin', 'tarih', 'sayi'], bolum: ['liste', 'metin', 'isaret'], kolon: ['metin', 'sayi', 'kod'] };
  function parcaKolon() { return [{ id: 'ad', aktif: true }, { id: 'pn', aktif: false }, { id: 'sn', aktif: false }, { id: 'adet', aktif: true }, { id: 'not', aktif: true }]; }
  var VARS_BILGI = [{ id: 'raporNo', tur: 'metin', aktif: true }, { id: 'tarih', tur: 'tarih', aktif: true }, { id: 'ucak', tur: 'metin', aktif: true }, { id: 'sorumlu', tur: 'metin', aktif: false }];
  var VARS_BOLUM = [
    { id: 'seri', tur: 'liste', aktif: true, yeni: true, kolon: [{ id: 'ad', aktif: false }, { id: 'no', aktif: true }] },
    { id: 'degisen', tur: 'liste', aktif: true, yeni: true, kolon: parcaKolon() },
    { id: 'kirik', tur: 'liste', aktif: true, yeni: true, kolon: parcaKolon() },
    { id: 'yanik', tur: 'liste', aktif: true, yeni: true, kolon: parcaKolon() },
    { id: 'eksik', tur: 'liste', aktif: true, yeni: true, kolon: parcaKolon() },
    { id: 'not', tur: 'metin', aktif: true, yeni: false },
    { id: 'karar', tur: 'isaret', aktif: true, yeni: true }
  ];
  /* eski adlar (v1.0.0 testleri ve yedekleri için) */
  var MODUL = VARS_BOLUM.map(function (b) { return { id: b.id, tur: b.tur, varsayilan: b.yeni }; });
  var ALAN = { seri: ['ad', 'no'], parca: ['ad', 'pn', 'sn', 'adet', 'not'] };

  function s(x) { return x == null ? '' : String(x); }
  function kirp(x) { return s(x).replace(/\s+/g, ' ').trim(); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function kopya(o) { return JSON.parse(JSON.stringify(o)); }
  function adObj(o) { var r = {}; if (o && typeof o === 'object') DILLER.forEach(function (l) { var v = kirp(o[l]); if (v) r[l] = v; }); return r; }

  function kolonDuz(c, v) {
    var tur = KOLON[c.id] ? KOLON[c.id].tur : (TUR.kolon.indexOf(c.tur) >= 0 ? c.tur : 'metin');
    return { id: s(c.id), tur: tur, aktif: typeof c.aktif === 'boolean' ? c.aktif : (v ? v.aktif !== false : true), ad: adObj(c.ad) };
  }
  function bilgiDuz(x, v) {
    return { id: s(x.id), tur: v ? v.tur : (TUR.bilgi.indexOf(x.tur) >= 0 ? x.tur : 'metin'), aktif: typeof x.aktif === 'boolean' ? x.aktif : true, ad: adObj(x.ad), yerlesik: !!v };
  }
  function bolumDuz(x, v) {
    var tur = v ? v.tur : (TUR.bolum.indexOf(x.tur) >= 0 ? x.tur : 'liste');
    var o = { id: s(x.id), tur: tur, aktif: typeof x.aktif === 'boolean' ? x.aktif : true, yeni: typeof x.yeni === 'boolean' ? x.yeni : (v ? v.yeni : true), ad: adObj(x.ad), yerlesik: !!v };
    if (tur === 'liste') {
      o.kolon = birles(v ? v.kolon : [], x.kolon, kolonDuz);
      if (!o.kolon.length) o.kolon = birles([], [{ id: 'ad', aktif: true }, { id: 'adet', aktif: true }, { id: 'not', aktif: true }], kolonDuz);
    }
    return o;
  }
  /* kayıtlı sıra ve değerler + kayıtta olmayan yerleşikler (sonradan eklenen yerleşik madde sona) */
  function birles(vars, kayitli, duz) {
    var byId = {}, out = [], gor = {};
    (vars || []).forEach(function (v) { byId[v.id] = v; });
    (Array.isArray(kayitli) ? kayitli : []).forEach(function (x) { if (!x || !x.id || gor[x.id]) return; gor[x.id] = 1; out.push(duz(x, byId[x.id] || null)); });
    (vars || []).forEach(function (v) { if (!gor[v.id]) out.push(duz(kopya(v), v)); });
    return out;
  }
  /* ayar → tam düzen. v1.0.0 ayarları (baslik, ozel, varsayilan) ilk okumada düzene taşınır. */
  function duzen(ayar) {
    ayar = ayar || {};
    var d = ayar.duzen && typeof ayar.duzen === 'object' ? ayar.duzen : null, bilgi, bolum;
    if (d) {
      bilgi = birles(VARS_BILGI, d.bilgi, bilgiDuz);
      bolum = birles(VARS_BOLUM, d.bolum, bolumDuz);
    } else {
      var b = ayar.baslik || {}, v = ayar.varsayilan || {};
      bilgi = VARS_BILGI.map(function (x) { return bilgiDuz(Object.assign(kopya(x), { ad: b[x.id] }), x); });
      bolum = VARS_BOLUM.map(function (x) { return bolumDuz(Object.assign(kopya(x), { ad: b[x.id] }, typeof v[x.id] === 'boolean' ? { yeni: v[x.id] } : {}), x); });
      var oz = (Array.isArray(ayar.ozel) ? ayar.ozel : []).filter(function (o) { return o && o.id && !o.deleted; }).map(function (o) {
        return bolumDuz({ id: o.id, tur: 'liste', aktif: true, yeni: typeof v[o.id] === 'boolean' ? v[o.id] : true, ad: o.ad, kolon: parcaKolon() }, null);
      });
      var i = bolum.findIndex(function (x) { return x.id === 'not'; });
      bolum.splice(i < 0 ? bolum.length : i, 0, ...oz);
    }
    var belgeGoster = d && typeof d.belgeGoster === 'boolean' ? d.belgeGoster : false;
    /* v1.0.3 (kullanıcı isteği): belge başlığı ve "Denetleme Sorumlusu" satırı çıktılarda varsayılan olarak yok; eski kayıtlı düzenlere bir kez uygulanır */
    if (!d || !(d.surum >= 3)) bilgi.forEach(function (b) { if (b.id === 'sorumlu') b.aktif = false; });
    return { belge: adObj((d && d.belge) || (ayar.baslik && ayar.baslik.belge)), belgeGoster: belgeGoster, bilgi: bilgi, bolum: bolum };
  }
  /* kaydetmek için yalın biçim (yerlesik bayrağı ve boş adlar atılır) */
  function duzenYalin(D) {
    function y(x) { var o = { id: x.id, tur: x.tur, aktif: !!x.aktif }; if (Object.keys(x.ad || {}).length) o.ad = adObj(x.ad); if ('yeni' in x) o.yeni = !!x.yeni; if (x.kolon) o.kolon = x.kolon.map(y); return o; }
    return { surum: 3, belge: adObj(D.belge), belgeGoster: !!D.belgeGoster, bilgi: D.bilgi.map(y), bolum: D.bolum.map(y) };
  }
  function ilkAd(o) { o = o || {}; return kirp(o.tr) || kirp(o.en) || kirp(o.ar); }
  /* madde adı: kullanıcının yazdığı → varsayılan → başka dildeki ad */
  function varsAd(x, dil) { return BASLIK[x.id] ? BASLIK[x.id][dil] : ''; }
  function maddeAd(x, dil) { return kirp((x.ad || {})[dil]) || varsAd(x, dil) || ilkAd(x.ad) || x.id; }
  function varsKolonAd(b, c, dil) { return b.id === 'seri' && c.id === 'ad' ? SABIT.tanim[dil] : KOLON[c.id] ? KOLON[c.id].ad[dil] : ''; }
  function kolonAd(b, c, dil) { return kirp((c.ad || {})[dil]) || varsKolonAd(b, c, dil) || ilkAd(c.ad) || c.id; }
  function aktifKolon(b) { return (b.kolon || []).filter(function (c) { return c.aktif; }); }

  /* eski API: başlık metni (belge başlığı ve madde adları) */
  function baslik(ayar, id, dil) {
    var D = duzen(ayar);
    if (id === 'belge') return kirp(D.belge[dil]) || BASLIK.belge[dil] || BASLIK.belge.tr;
    var x = D.bilgi.concat(D.bolum).filter(function (m) { return m.id === id; })[0];
    if (x) return maddeAd(x, dil);
    return BASLIK[id] ? BASLIK[id][dil] || BASLIK[id].tr : id;
  }
  /* rapora girebilecek bölümler (aktif olanlar, düzen sırasıyla) */
  function moduller(ayar) { return duzen(ayar).bolum.filter(function (b) { return b.aktif; }); }
  function modulAcikMi(ayar, m) { return !!m.yeni; }
  function bosModul(m, acik) {
    if (m.tur === 'metin') return { acik: !!acik, metin: '' };
    if (m.tur === 'isaret' || m.tur === 'karar') return { acik: !!acik, isaretli: false };
    return { acik: !!acik, satir: [] };
  }
  function bugun() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function yeniRapor(ayar, o) {
    o = o || {};
    var r = { id: o.id || uid(), no: s(o.no), tarih: o.tarih || bugun(), ucak: '', sorumlu: s(ayar && ayar.sorumlu), antet: '', bilgi: {}, moduller: {}, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    moduller(ayar).forEach(function (m) { r.moduller[m.id] = bosModul(m, m.yeni); });
    return r;
  }
  /* raporun başındaki bir bilgi alanının değeri (yerleşikler rapor alanlarında, eklenenler r.bilgi'de) */
  var BILGI_ALAN = { ucak: 'ucak', raporNo: 'no', tarih: 'tarih', sorumlu: 'sorumlu' };
  function bilgiDeger(r, id) { return BILGI_ALAN[id] ? s(r[BILGI_ALAN[id]]) : s(r.bilgi && r.bilgi[id]); }
  /* dışarıdan gelen (dosya, eşitleme) kaydı düzelt; alan dışı değerler atılır */
  function duzelt(r) {
    if (!r || typeof r !== 'object' || r.id == null) return null;
    if (r.deleted) return r;
    var o = { id: s(r.id), no: s(r.no), tarih: /^\d{4}-\d{2}-\d{2}$/.test(s(r.tarih)) ? r.tarih : bugun(), ucak: s(r.ucak), sorumlu: s(r.sorumlu), antet: s(r.antet), bilgi: {}, moduller: {},
      createdAt: s(r.createdAt) || s(r.updatedAt), updatedAt: s(r.updatedAt) || new Date().toISOString() };
    if (r.archived) { o.archived = true; o.archivedAt = r.archivedAt; }
    if (r.ceviri && typeof r.ceviri === 'object') DILLER.forEach(function (l) {   // rapora ait çeviri belleği: kaynak metin → çeviri
      var c = r.ceviri[l]; if (!c || typeof c !== 'object') return;
      o.ceviri = o.ceviri || {}; o.ceviri[l] = {};
      Object.keys(c).forEach(function (k) { if (typeof c[k] === 'string' && c[k]) o.ceviri[l][k] = c[k]; });
    });
    if (r.bilgi && typeof r.bilgi === 'object') Object.keys(r.bilgi).forEach(function (k) { if (r.bilgi[k] != null && typeof r.bilgi[k] !== 'object') o.bilgi[k] = s(r.bilgi[k]); });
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
     cev(metin) → rapor diline çevrilmiş metin (yoksa aynısı). Pasif madde, rapordan kaldırılmış bölüm ve boş sütun belgeye girmez. */
  function belgeModeli(r, ayar, dil, cev) {
    dil = DILLER.indexOf(dil) >= 0 ? dil : 'tr';
    cev = cev || function (x) { return x; };
    var T = function (k) { return SABIT[k][dil]; }, D = duzen(ayar);
    var bAd = kirp(D.belge[dil]) || BASLIK.belge[dil];
    var model = { dil: dil, rtl: dil === 'ar', baslik: D.belgeGoster ? bAd : '', belgeAdi: bAd, kurum: kirp(ayar && ayar.kurum && ayar.kurum[dil]), ust: [], bolum: [], alan: { tarih: null, sorumlu: null } };
    D.bilgi.forEach(function (b) {
      if (!b.aktif) return;
      var v = kirp(bilgiDeger(r, b.id));
      if (b.tur === 'tarih') v = tarihYaz(v); else if (b.tur === 'metin' && b.id !== 'raporNo' && ADLAR.indexOf(b.id) < 0) v = cev(v);   // adlar (uçak, sorumlu) yazıldığı gibi kalır
      if (b.id === 'ucak') v = v || '—';
      if (b.id === 'tarih' && v) model.alan.tarih = v.replace(/\./g, '/');   // Word şablonundaki tarih alanı (gg/aa/yyyy)
      if (b.id === 'sorumlu' && v) model.alan.sorumlu = v;                  // Word şablonundaki "raporu hazırlayan" alanı
      if (v) model.ust.push([maddeAd(b, dil), v, b.id]);
    });
    D.bolum.forEach(function (m) {
      if (!m.aktif) return;
      var x = r.moduller && r.moduller[m.id];
      if (!x || !x.acik) return;
      if (m.tur === 'isaret') { model.bolum.push({ tur: 'karar', id: m.id, baslik: T('kararBaslik'), metin: maddeAd(m, dil), isaretli: !!x.isaretli }); return; }
      if (m.tur === 'metin') { model.bolum.push({ tur: 'metin', id: m.id, baslik: maddeAd(m, dil), metin: cev(s(x.metin).trim()) || '—' }); return; }
      var kol = aktifKolon(m); if (!kol.length) return;
      var alan = kol.map(function (c) { return c.id; });
      var satir = (x.satir || []).filter(function (q) { return satirDolu(q, alan); });
      /* hiç doldurulmamış sütun belgede yer kaplamaz; ilk sütun hep kalır */
      kol = kol.filter(function (c, i) { return i === 0 || satir.some(function (q) { return kirp(q[c.id]); }); });
      model.bolum.push({
        tur: 'tablo', id: m.id, baslik: maddeAd(m, dil), bos: T('kayitYok'),
        kolon: [{ k: 'sira', tur: 'sira', ad: T('sira'), dar: true }].concat(kol.map(function (c) { return { k: c.id, tur: c.tur, ad: kolonAd(m, c, dil), dar: c.tur === 'sayi', kod: c.tur === 'kod' }; })),
        satir: satir.map(function (q, i) { return [String(i + 1)].concat(kol.map(function (c) { var v = kirp(q[c.id]); return c.tur === 'metin' ? cev(v) : v; })); })
      });
    });
    return model;
  }
  /* özel adlar (uçak adı, denetleme sorumlusu): hiçbir dilde çevrilmez, kullanıcı nasıl yazdıysa öyle kalır (kullanıcı isteği) */
  var ADLAR = ['ucak', 'sorumlu'];
  function cevrilecekAdlar() { return []; }
  /* bir rapordaki çevrilebilir serbest metinler (metin sütunları, not bölümleri, uçak adı, metin bilgi alanları) — yinelenenler bir kez */
  function cevrilecekler(r, ayar) {
    var out = [], gor = {}, D = duzen(ayar);
    function ekle(v) { v = kirp(v); if (v && !gor[v] && /\p{L}{2,}/u.test(v)) { gor[v] = 1; out.push(v); } }
    D.bilgi.forEach(function (b) { if (b.aktif && b.tur === 'metin' && ADLAR.indexOf(b.id) < 0 && b.id !== 'raporNo') ekle(bilgiDeger(r, b.id)); });
    D.bolum.forEach(function (m) {
      var x = r.moduller && r.moduller[m.id]; if (!m.aktif || !x || !x.acik) return;
      if (m.tur === 'metin') { var t = s(x.metin).trim(); if (t && !gor[t]) { gor[t] = 1; out.push(t); } }
      else if (m.tur === 'liste' && x.satir) { var k = aktifKolon(m).filter(function (c) { return c.tur === 'metin'; }); x.satir.forEach(function (q) { k.forEach(function (c) { ekle(q[c.id]); }); }); }
    });
    return out;
  }

  /* ---- antet yerleşimi ----
     antet: { mod:'tam'|'ust'|'yok', img, altImg, ust, alt, yan (mm kenar boşlukları), ustY, altY (mm; bant yükseklikleri) }
     'tam'  → görsel tüm A4 sayfayı kaplar (arka plan); içerik ust/alt boşlukları arasına yazılır
     'ust'  → görsel sayfanın üstünde bant (varsa altImg sayfanın altında bant); içerik bantların arasına yazılır */
  var A4 = { w: 210, h: 297 };
  function yerlesim0(antet) {
    var a = antet || { mod: 'yok' }, yan = sayi(a.yan, 18, 8, 40);
    if (a.mod === 'tam' && a.img) return { mod: 'tam', ust: sayi(a.ust, 45, 5, 150), alt: sayi(a.alt, 28, 5, 120), yan: yan };
    if (a.mod === 'ust' && (a.img || a.altImg)) {
      var uy = a.img ? sayi(a.ustY, 35, 5, 120) : 0, ay = a.altImg ? sayi(a.altY, 20, 5, 100) : 0;
      return { mod: 'ust', ustY: uy, altY: ay, ust: uy ? uy + sayi(a.ustBosluk, 8, 0, 40) : 18, alt: ay ? ay + sayi(a.altBosluk, 6, 0, 40) : 18, yan: yan };
    }
    return { mod: 'yok', ust: 20, alt: 18, yan: yan };
  }
  /* yalnız ilk sayfada görünen antet bölümü (ör. besmele ve altındaki satırlar): Y.ilk = {bas, son} mm.
     Sonraki sayfalarda bu bölüm görünmez ve içerik daha yukarıdan (Y.ust2) başlar; ilk sayfada içerik Y.ust'ten başlar. */
  function yerlesim(antet) {
    var Y = yerlesim0(antet), a = antet || {};
    Y.ust2 = Y.ust;
    if (Y.mod !== 'yok' && a.ilk) {
      var b = sayi(a.ilkBas, 0, 0, 290), e = sayi(a.ilkSon, 0, 0, 297);
      if (e - b >= 2 && b < Y.ust) { Y.ilk = { bas: b, son: Math.min(e, Y.ust) }; Y.ust2 = Math.min(Y.ust, Math.round((b + 4) * 10) / 10); }
    }
    return Y;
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
      '.bu{height:' + Y.ust2 + 'mm}.ilk{position:relative}.ilk img{position:absolute;left:0;width:210mm;display:block}.ba{height:' + Y.alt + 'mm}.ic{padding:0 ' + Y.yan + 'mm}' +
      'h1{margin:0 0 2mm;font-size:15pt;font-weight:700;text-align:center;letter-spacing:.2pt}.kurum{margin:0 0 1mm;text-align:center;font-size:10pt;color:#333}' +
      'table.ust{width:100%;border-collapse:collapse;margin:4mm 0 2mm}table.ust td{border:.6pt solid #555;padding:1.6mm 2.4mm;vertical-align:top}table.ust td.k{width:32%;font-weight:600;background:#eef1f5}' +
      '.bol{margin-top:5mm}h2{margin:0 0 1.6mm;font-size:11.5pt;font-weight:700;break-after:avoid;page-break-after:avoid}' +
      'table.t{width:100%;border-collapse:collapse}table.t th,table.t td{border:.6pt solid #555;padding:1.4mm 2mm;vertical-align:top;text-align:start;overflow-wrap:anywhere}' +
      'table.t thead{display:table-header-group}table.t th{background:#e3e7ee;font-weight:600;font-size:9.5pt}table.t tr{break-inside:avoid;page-break-inside:avoid}' +
      'table.t .dar{width:1%;white-space:nowrap;text-align:center}table.t .kod{direction:ltr;unicode-bidi:isolate;font-variant-numeric:tabular-nums}' + (rtl ? 'table.t td.kod{text-align:right}' : '') +
      '.bol.ard{margin-top:2.4mm}.bos{color:#444;font-style:italic}.mt{white-space:pre-wrap;border:.6pt solid #555;padding:2mm 2.4mm;min-height:10mm}' +
      '.kar{display:flex;align-items:center;gap:3mm;border:1pt solid #111;padding:3mm 3.4mm;font-weight:600;font-size:11.5pt;break-inside:avoid;page-break-inside:avoid}.kar.var{background:#fdecec;border-color:#a40000}' +
      '.kut{flex:0 0 auto;width:5.4mm;height:5.4mm;border:1.1pt solid #111;display:inline-flex;align-items:center;justify-content:center;font-size:12pt;line-height:1;font-family:"Segoe UI Symbol","DejaVu Sans",sans-serif;background:#fff}';
    var h = '<!DOCTYPE html><html lang="' + model.dil + '" dir="' + (rtl ? 'rtl' : 'ltr') + '"><head><meta charset="utf-8"><title>' + esc(model.belgeAdi || model.baslik) + '</title><style>' + css + '</style></head><body>';
    var sabit = Y.ilk && a.imgDiger ? a.imgDiger : a.img;   // her sayfada yinelenen antet (ilk sayfaya özel bölüm silinmiş hali)
    if (Y.mod === 'tam') h += '<div class="ant tam"><img src="' + esc(sabit) + '" alt=""></div>';
    if (Y.mod === 'ust' && a.img) h += '<div class="ant u"><img src="' + esc(sabit) + '" alt=""></div>';
    if (Y.mod === 'ust' && a.altImg) h += '<div class="ant a"><img src="' + esc(a.altImg) + '" alt=""></div>';
    h += '<table class="syf"><thead><tr><td><div class="bu"></div></td></tr></thead><tfoot><tr><td><div class="ba"></div></td></tr></tfoot><tbody><tr><td><div class="ic">';
    if (Y.ilk && a.imgDiger && a.imgIlk) {   // ilk sayfaya özel bölüm: akış içinde, yalnız ilk sayfada; yerini koruyarak antetin üstüne oturur
      h += '<div class="ilk" style="height:' + (Y.ust - Y.ust2) + 'mm;margin:0 -' + Y.yan + 'mm"><img src="' + esc(a.imgIlk) + '" alt="" style="top:' + (Math.round((Y.ilk.bas - Y.ust2) * 10) / 10) + 'mm;height:' + (Y.ilk.son - Y.ilk.bas) + 'mm"></div>';
    }
    if (model.kurum) h += '<p class="kurum">' + esc(model.kurum) + '</p>';
    if (model.baslik) h += '<h1>' + esc(model.baslik) + '</h1>';
    if (model.ust.length) h += '<table class="ust">' + model.ust.map(function (u) { return '<tr><td class="k">' + esc(u[0]) + '</td><td>' + esc(u[1]) + '</td></tr>'; }).join('') + '</table>';
    model.bolum.forEach(function (b, bi) {
      if (b.tur === 'karar') {   // art arda gelen işaret kutuları tek "Karar" başlığı altında
        var ilk = !bi || model.bolum[bi - 1].tur !== 'karar';
        h += '<div class="bol' + (ilk ? '' : ' ard') + '">' + (ilk ? '<h2>' + esc(b.baslik) + '</h2>' : '') + '<div class="kar' + (b.isaretli ? ' var' : '') + '"><span class="kut">' + (b.isaretli ? '&#10004;' : '') + '</span><span>' + esc(b.metin) + '</span></div></div>';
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

  var api = { DILLER: DILLER, BASLIK: BASLIK, SABIT: SABIT, MODUL: MODUL, ALAN: ALAN, KOLON: KOLON, TUR: TUR, VARS_BILGI: VARS_BILGI, VARS_BOLUM: VARS_BOLUM, A4: A4, uid: uid, kirp: kirp,
    duzen: duzen, duzenYalin: duzenYalin, maddeAd: maddeAd, varsAd: varsAd, kolonAd: kolonAd, varsKolonAd: varsKolonAd, aktifKolon: aktifKolon, bilgiDeger: bilgiDeger,
    moduller: moduller, baslik: baslik, modulAcikMi: modulAcikMi, bosModul: bosModul,
    yeniRapor: yeniRapor, duzelt: duzelt, satirDolu: satirDolu, tarihYaz: tarihYaz, bugun: bugun, siradakiNo: siradakiNo, belgeModeli: belgeModeli, cevrilecekler: cevrilecekler, cevrilecekAdlar: cevrilecekAdlar, ADLAR: ADLAR,
    yerlesim: yerlesim, belgeHtml: belgeHtml, satirAyikla: satirAyikla };
  g.AC_MODEL = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

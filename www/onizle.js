/* Atölye Çıkış Raporu — önizleme ve çıktı (PDF, Word, yazdırma).
   Önizleme, kaydedilecek PDF'in kendisidir: belge modeli → A4 HTML → (ana süreç) PDF → pdf.js ile sayfa sayfa çizilir.
   Rapor dili ve antet önizlemede değiştirilebilir; "rapor diline çevir" serbest metinleri (parça adı, açıklama, not) çevirir. */
(function () {
  'use strict';
  var K = window.AC, M = K.M, ui = FC.ui, el = ui.el, esc = ui.esc, icon = ui.icon, t = K.t;
  var host = K.host && K.host.belge ? K.host.belge : null;

  function fontBase() { return new URL('cekirdek/fonts/', document.baseURI).href; }
  function dosyaAdi(r, uzanti) {
    var p = [M.kirp(r.no), M.kirp(r.ucak)].filter(Boolean).join(' ') || 'rapor';
    return p.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80) + '.' + uzanti;
  }
  /* rapor + seçenekler → {model, html, antet (üst veri), yerlesim} */
  async function hazirla(r, o) {
    o = o || {};
    var dil = o.dil || K.ayar().belgeDil || K.lang();
    var a = K.antet ? K.antet.rapor(o.antet != null ? o.antet : (r.antet || '')) : null;
    var ad = K.antet ? await K.antet.belgeIcin(a) : { mod: 'yok' };   // ilk sayfaya özel bölüm varsa imgIlk / imgDiger de gelir
    var cev = o.cevir && K.zeka ? K.zeka.cevirici(dil, r) : null;
    var model = M.belgeModeli(r, K.ayarB(), dil, cev);
    return { model: model, dil: dil, antet: a, antetVeri: ad, yerlesim: M.yerlesim(ad), html: M.belgeHtml(model, { antet: ad, fontBase: fontBase() }) };
  }
  /* Word anteti (şablon): rapor şablonun içine yazılır; PDF ve önizleme de bu Word belgesinden üretilir (LibreOffice ya da Microsoft Word ile),
     böylece şablonun gövdesi (besmele ve altı) yalnız 1. sayfada, üstbilgi ve sayfa numaraları her sayfada doğru çıkar.
     Bilgisayarda çevirici yoksa PDF, antetin görseliyle (ilk sayfaya özel bölüm ayarıyla) üretilir. */
  var ceviriciYok = false;
  function sablonMu(a) { return !!(a && a.docx && !a.wordGorsel); }
  async function pdf(r, o) {
    var h = await hazirla(r, o);
    if (sablonMu(h.antet) && !ceviriciYok && host.docxPdf) {
      var d = await docxH(h);
      var p = await host.docxPdf(d);
      if (p && p.length) return p;
      ceviriciYok = true;
    }
    return host.pdf(h.html);
  }
  function docxH(h) {
    var a = h.antet, ad = h.antetVeri || {}, sablon = sablonMu(a);
    return host.docx({ model: h.model, antetId: a ? a.id : null, yerlesim: h.yerlesim, sablon: sablon, gorsel: !sablon && h.yerlesim.ilk ? { img: ad.img, imgDiger: ad.imgDiger } : null });
  }
  async function docx(r, o) { return docxH(await hazirla(r, o)); }

  function ac(r) {
    if (!host) { ui.toast(t('ac.o.yalnizMasaustu'), 'info'); return null; }
    var o = { dil: K.ayar().belgeDil || K.lang(), antet: r.antet || '', cevir: K.ayar().otoCevir !== false };
    var sayfalar = el('div.ac-on-sayfalar'), durum = el('span.ac-status.muted'), sira = 0, sonPdf = null;
    var sDil = K.secim([['tr', 'Türkçe'], ['en', 'English'], ['ar', 'العربية']], o.dil, function (v) { o.dil = v; ciz(); });
    var A = K.antet, vars = A ? A.varsayilan() : null;
    var sAnt = K.secim([['', vars ? t('ac.e.antetVars', { a: vars.ad }) : t('ac.e.antetVarsYok')], ['yok', t('ac.e.antetYok')]].concat((A ? A.liste() : []).map(function (a) { return [a.id, a.ad]; })), o.antet, function (v) { o.antet = v; ciz(); });
    var cCev = el('input', { type: 'checkbox', id: 'acOnCevir' }); cCev.checked = o.cevir;
    cCev.addEventListener('change', function () { o.cevir = cCev.checked; ciz(); });
    var uyarildi = false;
    async function ciz() {
      var no = ++sira;
      durum.textContent = t('ac.o.hazirlaniyor'); sayfalar.classList.add('bekle');
      try {
        if (o.cevir && K.zeka && K.zeka.eksikVar(r, o.dil)) {   // bütün girdiler (parça adları, açıklamalar, notlar, adlar, eklenen başlıklar) rapor diline
          try {
            var s = await K.zeka.raporuCevir(r, o.dil, function (i, n) { if (no === sira) durum.textContent = t('ac.o.ceviriliyor', { i: i, n: n }); });
            if (s.n && no === sira) ui.toast(t('ac.o.cevrildi', { n: s.n, e: s.engine }));
          } catch (e) { if (!uyarildi) { uyarildi = true; ui.toast(t('ac.o.ceviriYok'), 'error', 9000); } }
          if (no !== sira) return;
        } else if (o.cevir && K.zeka) { try { await K.zeka.etiketleriCevir(o.dil); } catch (e) { } }
        var bytes = await pdf(r, o);
        if (no !== sira) return;
        sonPdf = bytes;
        var cv = await K.antet.pdfSayfalari(bytes, Math.round(900 * Math.min(2, window.devicePixelRatio || 1)), false);
        if (no !== sira) return;
        sayfalar.innerHTML = '';
        cv.forEach(function (c, i) { c.className = 'ac-on-sayfa'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', t('ac.o.title') + ' ' + (i + 1)); sayfalar.appendChild(c); });
        durum.textContent = t('ac.o.sayfa', { n: cv.length });
        m.el.setAttribute('data-sayfa', String(cv.length));
      } catch (e) {
        if (no !== sira) return;
        durum.textContent = t('ac.o.hata', { e: String(e && e.message || e).slice(0, 160) });
      }
      sayfalar.classList.remove('bekle');
    }
    async function kaydet(tur, btn) {
      btn.disabled = true;
      try {
        var veri = tur === 'pdf' ? (sonPdf || await pdf(r, o)) : await docx(r, o);
        var yol = await host.kaydet({ ad: dosyaAdi(r, tur), veri: veri, filters: tur === 'pdf' ? [{ name: 'PDF', extensions: ['pdf'] }] : [{ name: 'Word', extensions: ['docx'] }] });
        if (yol) {
          var b = ui.toast(t('ac.o.kaydedildi', { p: yol }), 'ok', 9000);
          b.appendChild(el('button.btn.small', { type: 'button', style: 'margin-inline-start:10px', text: t('ac.o.ac'), onclick: function () { host.ac(yol); } }));
          if (FC.agent && FC.agent.track) FC.agent.track('ac.cikti.' + tur);
        }
      } catch (e) { ui.toast(t('ac.o.hata', { e: String(e && e.message || e).slice(0, 160) }), 'error', 8000); }
      btn.disabled = false;
    }
    var bPdf = el('button.btn.primary', { type: 'button', 'data-fc-track': 'ac.o.pdf', html: icon('save') + esc(t('ac.o.pdf')) });
    var bDocx = el('button.btn', { type: 'button', 'data-fc-track': 'ac.o.docx', html: icon('dosya') + esc(t('ac.o.docx')) });
    var bYaz = el('button.btn', { type: 'button', 'data-fc-track': 'ac.o.yazdir', html: icon('printer') + esc(t('ac.o.yazdir')) });
    bPdf.addEventListener('click', function () { kaydet('pdf', bPdf); });
    bDocx.addEventListener('click', function () { kaydet('docx', bDocx); });
    bYaz.addEventListener('click', async function () { bYaz.disabled = true; try { var h = await hazirla(r, o); await host.yazdir(h.html); } catch (e) { ui.toast(t('ac.o.hata', { e: String(e && e.message || e).slice(0, 160) }), 'error'); } bYaz.disabled = false; });
    var arac = el('div.ac-on-arac', null, [
      el('label.field', null, [el('span.field-label', { text: t('ac.o.dil') }), sDil]),
      el('label.field', null, [el('span.field-label', { text: t('ac.e.antet') }), sAnt]),
      el('label.check', null, [cCev, el('span', { text: t('ac.o.cevir') })]),
      el('span.fc-spacer'), durum, bYaz, bDocx, bPdf
    ]);
    var m = ui.modal({ title: t('ac.o.title') + ' — ' + (M.kirp(r.ucak) || M.kirp(r.no) || t('ac.l.adsiz')), icon: 'goz', cls: 'ac-on-modal', body: el('div.ac-on', null, [arac, sayfalar]), buttons: [] });
    ciz();
    return m;
  }

  K.onizle = { ac: ac, hazirla: hazirla, pdf: pdf, docx: docx, dosyaAdi: dosyaAdi };
})();

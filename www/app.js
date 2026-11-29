/* Atölye Çıkış Raporu — arayüz: rapor listesi, rapor düzenleme (modüler başlıklar), ayarlar.
   Veri: S.kayit (raporlar), S.ortak (başlık adları, özel başlıklar, varsayılan modüller, kurum — eşitlenir, kimliği "_ayar"),
   S.ayar (yalnız bu bilgisayar: antetler, eşitleme anahtarı, varsayılan sorumlu). localStorage (fc.ac.durum) + diskte raporlar.json.
   Birleştirme her kaynakta aynıdır (GitHub, Wi-Fi, yedek): FC.lanMerge — hiçbir kayıt silinmez, üstüne yazılmaz; kaybeden hal
   "çakışma yedekleri"ne düşer. Diğer modüller (antet.js, zeka.js, onizle.js, esitle.js, wifi.js, kabuk.js) window.AC üzerinden bağlanır. */
(function () {
  'use strict';
  var M = window.AC_MODEL, ui = FC.ui, el = ui.el, esc = ui.esc, icon = ui.icon;
  function t(k, v) { return FC.t(k, v); }
  var host = window.electronAPI || null;
  var KEY = 'ac.durum', AYAR_ID = '_ayar';
  var S = { v: 1, kayit: [], ortak: { id: AYAR_ID }, cakisma: [], ayar: {} };
  var page = 'raporlar', acik = null, taslak = false, araMetin = '', suzgec = 'hepsi';
  var subs = [];
  var $ = function (id) { return document.getElementById(id); };

  Object.assign(ui.icons, {
    dosya: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8M16 17H8M10 9H8"/>',
    arti: '<path d="M12 5v14M5 12h14"/>',
    printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    dil: '<path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"/>',
    trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    goz: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    geri: '<path d="m12 19-7-7 7-7M19 12H5"/>',
    kopya: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    arsiv: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4"/>',
    yapistir: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 12h6M9 16h6"/>',
    baslik: '<path d="M4 6h16M4 12h10M4 18h13"/>',
    resim: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
    ucak: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.500 5.300c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
    yukari: '<path d="m18 15-6-6-6 6"/>', asagi: '<path d="m6 9 6 6 6-6"/>',
    uyari: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z"/><path d="M12 9v4M12 17h.01"/>'
  });

  /* ---------------- yardımcılar ---------------- */
  function lang() { return FC.i18n.lang(); }
  function now() { return new Date().toISOString(); }
  function tarih(iso) { try { return new Date(iso).toLocaleString(FC.i18n.locale ? FC.i18n.locale() : undefined, { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return String(iso || ''); } }
  function cihaz() { return (S.ayar.cihaz || (host && host.computer) || 'bilgisayar'); }
  /* model.js'e verilen ayar: eşitlenen ortak ayar + bu bilgisayardaki varsayılan sorumlu */
  function ayarB() { return Object.assign({}, S.ortak, { sorumlu: S.ayar.sorumlu || '' }); }
  function B(id, dil) { return M.baslik(S.ortak, id, dil || lang()); }
  function canli() { return S.kayit.filter(function (r) { return !r.deleted; }); }
  function bul(id) { for (var i = 0; i < S.kayit.length; i++) if (S.kayit[i].id === id && !S.kayit[i].deleted) return S.kayit[i]; return null; }
  function sor(metin, tamam, tehlikeli) {
    ui.modal({ title: t('ac.app'), icon: tehlikeli ? 'uyari' : 'dosya', body: el('p', { text: metin, style: 'margin:0' }),
      buttons: [{ label: t('ac.vazgec'), cls: 'ghost' }, { label: t('fc.ok'), cls: tehlikeli ? 'danger' : 'primary', onClick: function () { tamam(); } }] });
  }

  /* ---------------- saklama ---------------- */
  var saveT = null;
  function persist() {
    FC.storage.set(KEY, S);
    if (host && host.saveData) { clearTimeout(saveT); saveT = setTimeout(function () { try { host.saveData(JSON.stringify(S)); } catch (e) { } }, 250); }
  }
  function changed(kind) { persist(); subs.forEach(function (f) { try { f(kind); } catch (e) { } }); }
  function normalize(o) {
    o = o && typeof o === 'object' ? o : {};
    var ortak = o.ortak && typeof o.ortak === 'object' ? o.ortak : {};
    ortak.id = AYAR_ID;
    return {
      v: 1,
      kayit: Array.isArray(o.kayit) ? o.kayit.map(M.duzelt).filter(Boolean) : [],
      ortak: ortak,
      cakisma: Array.isArray(o.cakisma) ? o.cakisma.slice(-50) : [],
      ayar: o.ayar && typeof o.ayar === 'object' ? o.ayar : {}
    };
  }
  async function load() {
    var mem = FC.storage.get(KEY, null), disk = null;
    if (host && host.loadData) { try { var s = await host.loadData(); if (s) disk = JSON.parse(s); } catch (e) { disk = null; } }
    S = normalize(disk || mem);
    if (!disk && mem) persist();
  }
  /* açık raporu kaydet: taslak ilk değişiklikte listeye girer; her değişiklik yeni tarih alır */
  var kayitT = null, bekleyen = false;
  function dokun() {
    if (!acik) return;
    if (taslak) { S.kayit.push(acik); taslak = false; renderNav(); }
    delete acik.archived; delete acik.archivedAt;
    acik.updatedAt = now();
    bekleyen = true;
    clearTimeout(kayitT); kayitT = setTimeout(function () { bekleyen = false; changed('kayit'); }, 300);
  }
  function ortakYaz(patch) {
    Object.keys(patch).forEach(function (k) { if (patch[k] === null) delete S.ortak[k]; else S.ortak[k] = patch[k]; });
    S.ortak.id = AYAR_ID; S.ortak.updatedAt = now();
    changed('kayit');
  }
  function ayarYaz(patch) { Object.keys(patch).forEach(function (k) { if (patch[k] === null) delete S.ayar[k]; else S.ayar[k] = patch[k]; }); persist(); }

  /* eşitlenen liste: raporlar + ortak ayar kaydı (tek kayıt, kimliği "_ayar") */
  function liste() { return S.kayit.concat(S.ortak.updatedAt ? [S.ortak] : []); }
  /* uzak kayıtları yerele birleştir (GitHub, Wi-Fi, yedek). Döner {added, updated, conflicts} */
  function birlestir(uzak, kaynak) {
    var res = { added: 0, updated: 0, conflicts: 0 };
    if (!Array.isArray(uzak)) return res;
    uzak = uzak.map(function (r) { return r && r.id === AYAR_ID ? r : M.duzelt(r); }).filter(Boolean);
    if (!uzak.length) return res;
    var yerel = liste(), lm = {}; yerel.forEach(function (r) { lm[r.id] = r; });
    var r = FC.lanMerge.merge(yerel, uzak);
    r.records.forEach(function (x) { var cur = lm[x.id]; if (!cur) res.added++; else if (FC.lanMerge.canon(cur) !== FC.lanMerge.canon(x)) res.updated++; });
    r.conflicts.forEach(function (c) { S.cakisma.push({ id: c.id, zaman: now(), kaynak: kaynak, kayip: c.lost, kalan: c.keptFrom }); res.conflicts++; });
    var out = r.records.slice(), have = {}; out.forEach(function (x) { have[x.id] = 1; });
    yerel.concat(uzak).forEach(function (x) { if (x.deleted && !have[x.id]) { out.push(x); have[x.id] = 1; } });   // silme işaretleri saklanır
    var ortak = out.filter(function (x) { return x.id === AYAR_ID; })[0];
    if (ortak && !ortak.deleted) S.ortak = ortak;
    S.kayit = out.filter(function (x) { return x.id !== AYAR_ID; });
    S.cakisma = S.cakisma.slice(-50);
    if (res.added || res.updated || res.conflicts) {
      if (acik && !taslak) { var y = bul(acik.id); if (y && y !== acik) { acik = y; } }
      changed('birlesim'); render();
    }
    return res;
  }

  /* ---------------- kabuk ---------------- */
  var NAV = [['raporlar', 'dosya'], ['yeni', 'arti'], ['ayarlar', 'settings']];
  function renderNav() {
    var nav = $('nav'); if (!nav) return;
    nav.innerHTML = '';
    NAV.forEach(function (n) {
      var aktif = n[0] === page || (n[0] === 'raporlar' && page === 'duzenle' && !taslak) || (n[0] === 'yeni' && page === 'duzenle' && taslak);
      nav.appendChild(el('button.nav-item' + (aktif ? '.active' : ''), { type: 'button', 'data-page': n[0], 'data-fc-track': 'ac.nav.' + n[0], html: icon(n[1]) + '<span>' + esc(t('ac.nav.' + n[0])) + '</span>', onclick: function () { go(n[0]); } }));
    });
    var bn = $('brandName'), bt = $('brandTag');
    if (bn) bn.textContent = t('ac.app'); if (bt) bt.textContent = t('ac.tag');
    document.title = t('ac.app');
  }
  function go(p, o) {
    if (p === 'yeni') { yeni(); return; }
    if (p === 'duzenle' && o && o.id) { var r = bul(o.id); if (!r) return; acik = r; taslak = false; }
    if (p !== 'duzenle') { clearTimeout(kayitT); if (bekleyen) { bekleyen = false; changed('kayit'); } acik = null; taslak = false; }
    page = p; renderNav(); render();
  }
  function yeni() {
    acik = M.yeniRapor(ayarB(), { no: M.siradakiNo(canli()) }); taslak = true;
    page = 'duzenle'; renderNav(); render();
    var i = document.querySelector('#acUcak'); if (i) i.focus();
  }
  function render() {
    var c = $('content'); if (!c) return;
    var canliR = canli().filter(function (r) { return !r.archived; });
    var kararli = canliR.filter(function (r) { var k = r.moduller.karar; return k && k.acik && k.isaretli; }).length;
    var baslikM = page === 'duzenle' ? (acik && (M.kirp(acik.ucak) || M.kirp(acik.no)) || t('ac.nav.yeni')) : t('ac.nav.' + page);
    $('pageTitle').textContent = baslikM;
    $('pageSub').textContent = page === 'raporlar' ? t('ac.sub.raporlar', { n: canliR.length, k: kararli }) : page === 'duzenle' ? t('ac.sub.duzenle') : '';
    c.innerHTML = ''; c.className = 'content ac-p-' + page; c.scrollTop = 0;
    ({ raporlar: pRaporlar, duzenle: pDuzenle, ayarlar: pAyarlar })[page](c);
  }

  /* ---------------- rapor listesi ---------------- */
  function parcaSayisi(r, id) { var x = r.moduller[id]; return x && x.acik && x.satir ? x.satir.filter(function (q) { return M.satirDolu(q, M.ALAN.parca); }).length : 0; }
  function seriOzet(r) { var x = r.moduller.seri; if (!x || !x.acik) return ''; return x.satir.map(function (q) { return M.kirp(q.no); }).filter(Boolean).join(', '); }
  function aranan(r) {
    var p = [r.no, r.ucak, r.sorumlu, M.tarihYaz(r.tarih)];
    Object.keys(r.moduller).forEach(function (id) { var x = r.moduller[id]; if (x.satir) x.satir.forEach(function (q) { Object.keys(q).forEach(function (k) { p.push(q[k]); }); }); if (x.metin) p.push(x.metin); });
    return p.join(' ').toLocaleLowerCase(lang());
  }
  function arsivle(r, v) { if (v) { r.archived = true; r.archivedAt = now(); } else { delete r.archived; delete r.archivedAt; } r.updatedAt = now(); changed('kayit'); ui.toast(t(v ? 'ac.l.arsivlendi' : 'ac.l.geriAlindi')); render(); }
  function kaliciSil(r) {
    sor(t('ac.l.kaliciSor', { a: M.kirp(r.ucak) || M.kirp(r.no) || t('ac.l.adsiz') }), function () {
      var i = S.kayit.indexOf(r); if (i < 0) return;
      S.kayit[i] = { id: r.id, deleted: true, deletedAt: now(), updatedAt: now() };   // silme işareti kalır (eşitlemede yeniden doğmasın)
      changed('kayit'); ui.toast(t('ac.l.silindi')); render();
    }, true);
  }
  function cogalt(r) {
    var y = M.duzelt(JSON.parse(JSON.stringify(r)));
    y.id = M.uid(); y.no = M.siradakiNo(canli()); y.tarih = M.bugun(); y.createdAt = y.updatedAt = now(); delete y.archived; delete y.archivedAt;
    if (y.moduller.karar) y.moduller.karar.isaretli = false;
    S.kayit.push(y); changed('kayit'); ui.toast(t('ac.l.cogaltildi')); go('duzenle', { id: y.id });
  }
  function pRaporlar(c) {
    var ara = el('input.ac-ara', { type: 'search', placeholder: t('ac.l.ara'), value: araMetin, dir: 'auto' });
    var gov = el('div.ac-liste');
    var sekme = el('div.ac-sekme', { role: 'tablist' }, ['hepsi', 'karar', 'arsiv'].map(function (f) {
      return el('button' + (f === suzgec ? '.active' : ''), { type: 'button', role: 'tab', 'aria-selected': String(f === suzgec), 'data-fc-track': 'ac.l.f', text: t('ac.l.f.' + f), onclick: function () { suzgec = f; render(); } });
    }));
    function ciz() {
      gov.innerHTML = '';
      var q = araMetin.toLocaleLowerCase(lang());
      var rows = canli().filter(function (r) {
        if (suzgec === 'arsiv') { if (!r.archived) return false; } else if (r.archived) return false;
        if (suzgec === 'karar') { var k = r.moduller.karar; if (!(k && k.acik && k.isaretli)) return false; }
        return !q || aranan(r).indexOf(q) >= 0;
      }).sort(function (a, b) { return a.tarih === b.tarih ? (a.createdAt < b.createdAt ? 1 : -1) : (a.tarih < b.tarih ? 1 : -1); });
      if (!rows.length) {
        var hic = !canli().length;
        gov.appendChild(el('div.ac-bos', null, [el('div.ac-bos-ic', { html: icon('dosya') }), el('h3', { text: hic ? t('ac.l.bos') : t('ac.l.yok') }), hic ? el('p.muted', { text: t('ac.l.bosM') }) : null,
          hic ? el('button.btn.primary', { type: 'button', html: icon('arti') + esc(t('ac.l.yeni')), onclick: yeni }) : null]));
        return;
      }
      var tb = el('tbody');
      rows.forEach(function (r) {
        var k = r.moduller.karar, kararVar = k && k.acik && k.isaretli;
        var rozet = M.moduller(S.ortak).filter(function (m) { return m.tur === 'parca' && parcaSayisi(r, m.id); }).map(function (m) { return el('span.badge.ac-m-' + m.id, { text: B(m.id) + ': ' + parcaSayisi(r, m.id) }); });
        var ac = function () { go('duzenle', { id: r.id }); };
        tb.appendChild(el('tr' + (kararVar ? '.ac-karar' : ''), { tabindex: '0', 'data-id': r.id, onclick: ac, onkeydown: function (e) { if (e.key === 'Enter' && e.target === e.currentTarget) ac(); } }, [
          el('td.ac-no', { text: M.kirp(r.no) || '—' }),
          el('td', { text: M.tarihYaz(r.tarih) }),
          el('td', null, [el('b', { text: M.kirp(r.ucak) || t('ac.l.adsiz') }), kararVar ? el('span.badge.ac-kararR', { html: icon('uyari') + esc(t('ac.l.kararVar')) }) : null]),
          el('td.ac-kod', { text: seriOzet(r) || '—' }),
          el('td', null, [el('div.ac-rozet', null, rozet.length ? rozet : [el('span.muted', { text: '—' })])]),
          el('td.ac-islem', { onclick: function (e) { e.stopPropagation(); } }, r.archived ? [
            el('button.icon-btn', { type: 'button', title: t('ac.l.geriAl'), 'aria-label': t('ac.l.geriAl'), html: icon('upload'), onclick: function () { arsivle(r, false); } }),
            el('button.icon-btn', { type: 'button', title: t('ac.l.kaliciSil'), 'aria-label': t('ac.l.kaliciSil'), html: icon('trash'), onclick: function () { kaliciSil(r); } })
          ] : [
            el('button.icon-btn', { type: 'button', title: t('ac.e.onizle'), 'aria-label': t('ac.e.onizle'), 'data-fc-track': 'ac.l.onizle', html: icon('goz'), onclick: function () { if (AC.onizle) AC.onizle.ac(r); } }),
            el('button.icon-btn', { type: 'button', title: t('ac.l.cogalt'), 'aria-label': t('ac.l.cogalt'), html: icon('kopya'), onclick: function () { cogalt(r); } }),
            el('button.icon-btn', { type: 'button', title: t('ac.l.arsivle'), 'aria-label': t('ac.l.arsivle'), html: icon('arsiv'), onclick: function () { arsivle(r, true); } })
          ])
        ]));
      });
      gov.appendChild(el('div.card.ac-table-card', null, [el('table.ac-table', null, [
        el('thead', null, [el('tr', null, ['ac.l.no', 'ac.l.tarih', 'ac.l.ucak', 'ac.l.seri', 'ac.l.ozet', 'ac.l.islem'].map(function (k) { return el('th', { text: t(k) }); }))]), tb
      ])]));
    }
    ara.addEventListener('input', function () { araMetin = ara.value.trim(); ciz(); });
    c.appendChild(el('div.ac-toolbar', null, [el('div.ac-ara-wrap', { html: icon('search') }, [ara]), sekme,
      el('button.btn.primary', { type: 'button', 'data-fc-track': 'ac.l.yeni', html: icon('arti') + esc(t('ac.l.yeni')), onclick: yeni })]));
    c.appendChild(gov);
    ciz();
  }

  /* ---------------- rapor düzenleme ---------------- */
  function alan(etiket, input, cls) { return el('label.field' + (cls ? '.' + cls : ''), null, [el('span.field-label', { text: etiket }), input]); }
  function girdi(deger, ph, o) {
    o = o || {};
    var i = el('input', Object.assign({ type: o.type || 'text', value: deger == null ? '' : deger, placeholder: ph || '', autocomplete: 'off', dir: o.dir || 'auto' }, o.id ? { id: o.id } : {}, o.inputmode ? { inputmode: o.inputmode } : {}));
    if (o.aria) i.setAttribute('aria-label', o.aria);
    return i;
  }
  function antetSecenek() {
    var A = window.AC.antet, list = A ? A.liste() : [], vars = A ? A.varsayilan() : null;
    return [['', vars ? t('ac.e.antetVars', { a: vars.ad }) : t('ac.e.antetVarsYok')], ['yok', t('ac.e.antetYok')]].concat(list.map(function (a) { return [a.id, a.ad]; }));
  }
  function secim(secenekler, deger, onChange) {
    var s = el('select', null, secenekler.map(function (o) { var x = el('option', { value: o[0], text: o[1] }); if (o[0] === deger) x.selected = true; return x; }));
    s.addEventListener('change', function () { onChange(s.value); });
    return s;
  }
  function pDuzenle(c) {
    var r = acik; if (!r) { go('raporlar'); return; }
    var mods = M.moduller(S.ortak);
    /* eski raporda sonradan eklenmiş başlık yoksa kapalı olarak tamamla */
    mods.forEach(function (m) { if (!r.moduller[m.id]) r.moduller[m.id] = M.bosModul(m, false); });

    var bar = el('div.ac-bar', null, [
      el('button.btn.small.ghost', { type: 'button', html: icon('geri') + esc(t('ac.e.geri')), onclick: function () { go('raporlar'); } }),
      el('span.fc-spacer'),
      el('button.btn.primary', { type: 'button', 'data-fc-track': 'ac.e.onizle', html: icon('goz') + esc(t('ac.e.onizle')), onclick: function () { if (AC.onizle) AC.onizle.ac(r); } })
    ]);
    c.appendChild(bar);

    /* genel bilgiler */
    var iNo = girdi(r.no, '', { dir: 'ltr' }), iTarih = girdi(r.tarih, '', { type: 'date', dir: 'ltr' }), iUcak = girdi(r.ucak, '', { id: 'acUcak' }), iSor = girdi(r.sorumlu);
    iNo.addEventListener('input', function () { r.no = iNo.value; dokun(); });
    iTarih.addEventListener('change', function () { if (iTarih.value) { r.tarih = iTarih.value; dokun(); } });
    iUcak.addEventListener('input', function () { r.ucak = iUcak.value; dokun(); $('pageTitle').textContent = M.kirp(r.ucak) || M.kirp(r.no) || t('ac.nav.yeni'); });
    iSor.addEventListener('input', function () { r.sorumlu = iSor.value; dokun(); });
    var sAntet = secim(antetSecenek(), r.antet || '', function (v) { r.antet = v; dokun(); });
    var genel = el('section.card.ac-genel', null, [
      el('h3.card-title', { html: icon('ucak') + '<span>' + esc(t('ac.e.genel')) + '</span>' }),
      el('div.ac-form', null, [alan(B('ucak'), iUcak, 'genis'), alan(B('raporNo'), iNo), alan(B('tarih'), iTarih), alan(B('sorumlu'), iSor), alan(t('ac.e.antet'), sAntet)])
    ]);
    c.appendChild(genel);

    var govde = el('div.ac-moduller'); c.appendChild(govde);
    var eklenecek = el('section.card.ac-ekle'); c.appendChild(eklenecek);
    function cizModuller() {
      govde.innerHTML = '';
      mods.forEach(function (m) { var x = r.moduller[m.id]; if (x.acik) govde.appendChild(modulKart(r, m, x, function () { x.acik = false; dokun(); cizModuller(); })); });
      var kapali = mods.filter(function (m) { return !r.moduller[m.id].acik; });
      eklenecek.innerHTML = ''; eklenecek.hidden = !kapali.length;
      if (kapali.length) {
        eklenecek.appendChild(el('h3.card-title', { html: icon('arti') + '<span>' + esc(t('ac.e.ekleBaslik')) + '</span>' }));
        eklenecek.appendChild(el('p.card-desc', { text: t('ac.e.ekleBaslikM') }));
        eklenecek.appendChild(el('div.ac-cipler', null, kapali.map(function (m) {
          return el('button.ac-cip', { type: 'button', 'data-fc-track': 'ac.e.ekle', 'data-modul': m.id, html: icon('arti') + '<span>' + esc(m.tur === 'karar' ? t('ac.e.karar') : B(m.id)) + '</span>', onclick: function () { r.moduller[m.id].acik = true; dokun(); cizModuller(); } });
        })));
      }
    }
    cizModuller();
  }
  function modulKart(r, m, x, kaldir) {
    var ad = m.tur === 'karar' ? t('ac.e.karar') : B(m.id);
    var kart = el('section.card.ac-modul.ac-t-' + m.tur + '.ac-m-' + m.id, { 'data-modul': m.id }, [
      el('header.ac-modul-bas', null, [
        el('h3.card-title', { html: icon(m.tur === 'karar' ? 'uyari' : m.tur === 'metin' ? 'dosya' : 'baslik') + '<span>' + esc(ad) + '</span>' }),
        el('button.btn.small.ghost.ac-kaldir', { type: 'button', 'data-fc-track': 'ac.e.kaldir', title: t('ac.e.kaldir'), html: icon('x') + esc(t('ac.e.kaldir')), onclick: kaldir })
      ])
    ]);
    if (m.tur === 'karar') {
      var cb = el('input', { type: 'checkbox', id: 'acKarar' }); cb.checked = !!x.isaretli;
      var kutu = el('label.ac-kararK' + (x.isaretli ? '.var' : ''), null, [cb, el('span', { text: B('karar') })]);
      cb.addEventListener('change', function () { x.isaretli = cb.checked; kutu.classList.toggle('var', cb.checked); dokun(); });
      kart.appendChild(kutu); kart.appendChild(el('p.field-hint', { text: t('ac.e.kararM') }));
      return kart;
    }
    if (m.tur === 'metin') {
      var ta = el('textarea', { rows: '4', dir: 'auto' }); ta.value = x.metin || '';
      ta.addEventListener('input', function () { x.metin = ta.value; dokun(); });
      kart.appendChild(ta);
      return kart;
    }
    var alanlar = M.ALAN[m.tur];
    var KOL = m.tur === 'seri' ? [['ad', 'ac.e.tanim', 'auto'], ['no', 'ac.e.seriNo', 'ltr']] : [['ad', 'ac.e.ad', 'auto'], ['pn', 'ac.e.pn', 'ltr'], ['sn', 'ac.e.sn', 'ltr'], ['adet', 'ac.e.adet', 'ltr'], ['not', 'ac.e.not', 'auto']];
    var tb = el('tbody'), bos = el('p.ac-bosL.muted', { text: t('ac.e.bosListe') });
    var tablo = el('table.ac-satirlar.ac-s-' + m.tur, null, [el('thead', null, [el('tr', null, [el('th.ac-sira', { text: '#' })].concat(KOL.map(function (k) { return el('th.ac-k-' + k[0], { text: t(k[1]) }); })).concat([el('th.ac-sil')]))]), tb]);
    function ciz(odak) {
      tb.innerHTML = '';
      x.satir.forEach(function (q, i) {
        var tr = el('tr');
        tr.appendChild(el('td.ac-sira', { text: String(i + 1) }));
        KOL.forEach(function (k, ki) {
          var inp = girdi(q[k[0]], k[0] === 'ad' && m.tur === 'seri' ? t('ac.e.tanimPh') : '', { dir: k[2], aria: t(k[1]) + ' ' + (i + 1), inputmode: k[0] === 'adet' ? 'numeric' : null });
          inp.addEventListener('input', function () { q[k[0]] = inp.value; dokun(); });
          inp.addEventListener('keydown', function (e) {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            if (i === x.satir.length - 1) { satirEkle(); } else { var sonraki = tb.rows[i + 1]; if (sonraki) sonraki.cells[ki + 1].firstChild.focus(); }
          });
          tr.appendChild(el('td.ac-k-' + k[0], null, [inp]));
        });
        tr.appendChild(el('td.ac-sil', null, [el('button.icon-btn', { type: 'button', title: t('ac.e.satirSil'), 'aria-label': t('ac.e.satirSil') + ' ' + (i + 1), html: icon('trash'), onclick: function () { x.satir.splice(i, 1); dokun(); ciz(); } })]));
        tb.appendChild(tr);
      });
      tablo.hidden = !x.satir.length; bos.hidden = !!x.satir.length;
      if (odak != null && tb.rows[odak]) tb.rows[odak].cells[1].firstChild.focus();
    }
    function satirEkle() { var q = {}; alanlar.forEach(function (a) { q[a] = ''; }); x.satir.push(q); dokun(); ciz(x.satir.length - 1); }
    var dugmeler = [el('button.btn.small', { type: 'button', 'data-fc-track': 'ac.e.satirEkle', html: icon('arti') + esc(t('ac.e.satirEkle')), onclick: satirEkle })];
    if (m.tur === 'parca') dugmeler.push(el('button.btn.small.ghost', { type: 'button', 'data-fc-track': 'ac.e.metinden', html: icon('yapistir') + esc(t('ac.e.metinden')), onclick: function () { metindenDoldur(ad, function (rows) { rows.forEach(function (q) { x.satir.push(q); }); dokun(); ciz(); }); } }));
    kart.appendChild(el('div.ac-tablo-wrap', null, [tablo])); kart.appendChild(bos); kart.appendChild(el('div.ac-row', null, dugmeler));
    ciz();
    return kart;
  }
  /* yapıştırılan metinden satır: çevrim içi yapay zekâ → olmazsa yerleşik ayıklayıcı */
  function metindenDoldur(baslikAd, ekle) {
    var ta = el('textarea', { rows: '8', dir: 'auto', placeholder: t('ac.e.metindenPh') });
    var durum = el('span.ac-status.muted');
    var m = ui.modal({ title: t('ac.e.metinden') + ' — ' + baslikAd, icon: 'yapistir', body: el('div', null, [el('p.card-desc', { text: t('ac.e.metindenM'), style: 'margin-top:0' }), ta, durum]),
      buttons: [{ label: t('ac.vazgec'), cls: 'ghost' }, { label: t('ac.e.metindenEkle'), cls: 'primary', icon: 'check', onClick: function (close, btn) {
        var metin = ta.value.trim(); if (!metin) return false;
        btn.disabled = true; durum.textContent = '…';
        (AC.zeka ? AC.zeka.satirlar(metin) : Promise.resolve({ rows: M.satirAyikla(metin), engine: t('ac.e.yerlesik') })).then(function (s) {
          btn.disabled = false;
          if (!s.rows.length) { durum.textContent = t('ac.e.bulunamadi'); return; }
          ekle(s.rows); ui.toast(t('ac.e.eklendi', { n: s.rows.length, e: s.engine })); close();
        });
        return false;
      } }] });
    setTimeout(function () { ta.focus(); }, 50);
    return m;
  }

  /* ---------------- ayarlar ---------------- */
  /* Başlıklar: üç dilde ad, yeni raporda açık/kapalı, özel parça listesi başlığı */
  function baslikKart() {
    var c = ui.card({ key: 'ac-baslik', title: t('ac.b.title'), icon: 'baslik', desc: t('ac.b.desc') }); c.classList.add('ac-genis');
    var body = el('div'); c.appendChild(body);
    function yazAd(id, dil, v) {
      var b = Object.assign({}, S.ortak.baslik || {}), k = Object.assign({}, b[id] || {});
      v = M.kirp(v); if (v && v !== (M.BASLIK[id] ? M.BASLIK[id][dil] : '')) k[dil] = v; else delete k[dil];
      if (Object.keys(k).length) b[id] = k; else delete b[id];
      ortakYaz({ baslik: b });
    }
    function yazOzel(id, dil, v) {
      var oz = (S.ortak.ozel || []).map(function (o) { return o.id === id ? Object.assign({}, o, { ad: Object.assign({}, o.ad, (function () { var p = {}; p[dil] = M.kirp(v); return p; })()) }) : o; });
      ortakYaz({ ozel: oz });
    }
    function satir(id, o) {
      o = o || {};
      var tr = el('tr', { 'data-baslik': id });
      tr.appendChild(el('td.ac-b-ad', null, [el('b', { text: o.ozel ? M.baslik(S.ortak, id, lang()) : M.BASLIK[id][lang()] }), o.ozel ? el('button.icon-btn', { type: 'button', title: t('ac.b.sil'), 'aria-label': t('ac.b.sil'), html: icon('trash'), onclick: function () {
        sor(t('ac.b.silSor', { a: M.baslik(S.ortak, id, lang()) }), function () { ortakYaz({ ozel: (S.ortak.ozel || []).filter(function (x) { return x.id !== id; }) }); draw(); });
      } }) : null]));
      M.DILLER.forEach(function (dil) {
        var kayitli = o.ozel ? ((o.ozel.ad || {})[dil] || '') : ((S.ortak.baslik || {})[id] || {})[dil] || '';
        var inp = girdi(kayitli, o.ozel ? '' : M.BASLIK[id][dil], { dir: dil === 'ar' ? 'rtl' : 'ltr', aria: M.BASLIK[id] ? M.BASLIK[id][lang()] + ' — ' + dil : dil });
        inp.lang = dil;
        inp.addEventListener('change', function () { if (o.ozel) yazOzel(id, dil, inp.value); else yazAd(id, dil, inp.value); ui.toast(t('ac.kaydedildi')); });
        tr.appendChild(el('td', null, [inp]));
      });
      if (o.modul) {
        var cb = el('input', { type: 'checkbox', 'aria-label': t('ac.b.acik') }); cb.checked = M.modulAcikMi(S.ortak, o.modul);
        cb.addEventListener('change', function () { var v = Object.assign({}, S.ortak.varsayilan || {}); v[o.modul.id] = cb.checked; ortakYaz({ varsayilan: v }); });
        tr.appendChild(el('td.ac-b-acik', null, [cb]));
      } else tr.appendChild(el('td.ac-b-acik', null, o.hep ? [el('span.muted', { text: t('ac.b.hep') })] : []));
      return tr;
    }
    function grup(ad) { return el('tr.ac-b-grup', null, [el('th', { colspan: '5', text: ad })]); }
    function draw() {
      body.innerHTML = '';
      var tb = el('tbody'), mods = M.moduller(S.ortak);
      tb.appendChild(grup(t('ac.b.g.belge'))); tb.appendChild(satir('belge', { hep: true }));
      tb.appendChild(grup(t('ac.b.g.ust')));
      ['ucak', 'raporNo', 'tarih', 'sorumlu'].forEach(function (id) { tb.appendChild(satir(id, { hep: true })); });
      tb.appendChild(grup(t('ac.b.g.bolum')));
      mods.forEach(function (m) { if (m.tur === 'karar') return; tb.appendChild(satir(m.id, { modul: m, ozel: m.ozel ? (S.ortak.ozel || []).filter(function (x) { return x.id === m.id; })[0] : null })); });
      tb.appendChild(grup(t('ac.b.g.karar')));
      tb.appendChild(satir('karar', { modul: mods.filter(function (m) { return m.tur === 'karar'; })[0] }));
      body.appendChild(el('div.ac-tablo-wrap', null, [el('table.ac-basliklar', null, [
        el('thead', null, [el('tr', null, [el('th', { text: t('ac.b.alan') }), el('th', { text: 'Türkçe' }), el('th', { text: 'English' }), el('th', { text: 'العربية' }), el('th', { text: t('ac.b.acik') })])]), tb])]));
      body.appendChild(el('div.ac-row', null, [
        el('button.btn.small.primary', { type: 'button', 'data-fc-track': 'ac.b.ekle', html: icon('arti') + esc(t('ac.b.ekle')), onclick: function () {
          var oz = (S.ortak.ozel || []).slice(), y = { id: 'oz' + M.uid(), ad: {} };
          y.ad[lang()] = t('ac.b.yeniAd'); oz.push(y);
          ortakYaz({ ozel: oz }); draw();
          var inp = body.querySelector('tr[data-baslik="' + y.id + '"] input[lang="' + lang() + '"]'); if (inp) { inp.focus(); inp.select(); }
        } }),
        el('button.btn.small.ghost', { type: 'button', text: t('ac.b.sifirla'), onclick: function () { ortakYaz({ baslik: null }); ui.toast(t('ac.b.sifirlandi')); draw(); } })
      ]));
    }
    draw();
    return c;
  }
  function varsayilanKart() {
    var c = ui.card({ key: 'ac-vars', title: t('ac.r.title'), icon: 'dosya', desc: t('ac.r.desc') });
    var iSor = girdi(S.ayar.sorumlu || '');
    iSor.addEventListener('change', function () { ayarYaz({ sorumlu: iSor.value.trim() || null }); ui.toast(t('ac.kaydedildi')); });
    var iKur = girdi((S.ortak.kurum || {})[lang()] || '');
    iKur.addEventListener('change', function () { var k = Object.assign({}, S.ortak.kurum || {}); k[lang()] = iKur.value.trim(); ortakYaz({ kurum: k }); ui.toast(t('ac.kaydedildi')); });
    var sDil = secim([['', t('ac.r.arayuz')], ['tr', 'Türkçe'], ['en', 'English'], ['ar', 'العربية']], S.ayar.belgeDil || '', function (v) { ayarYaz({ belgeDil: v || null }); });
    c.appendChild(el('div.ac-form.tek', null, [alan(t('ac.r.sorumlu'), iSor), alan(t('ac.r.kurum'), iKur), alan(t('ac.r.belgeDil'), sDil)]));
    return c;
  }
  function veriKart() {
    var c = ui.card({ key: 'ac-veri', title: t('ac.v.title'), icon: 'save', desc: t('ac.v.desc') });
    var yedek = el('button.btn.small', { type: 'button', html: icon('save') + esc(t('ac.v.yedek')), onclick: function () {
      var veri = JSON.stringify({ uygulama: 'atolye-cikis-raporu', surum: 1, zaman: now(), kayit: liste() }, null, 1);
      var ad = 'atolye-cikis-raporu-yedek-' + now().slice(0, 10) + '.json';
      if (host && host.saveFile) host.saveFile({ name: ad, text: veri, filters: [{ name: 'JSON', extensions: ['json'] }] });
      else { var a = el('a', { href: URL.createObjectURL(new Blob([veri], { type: 'application/json' })), download: ad }); document.body.appendChild(a); a.click(); a.remove(); }
    } });
    var oku = function (txt) { try { var o = JSON.parse(txt), r = birlestir(o && o.kayit, t('ac.v.yedek')); ui.toast(t('ac.v.yuklendi', { a: r.added, u: r.updated })); render(); } catch (e) { ui.toast(t('ac.v.hata'), 'error'); } };
    var yukle = el('button.btn.small', { type: 'button', html: icon('upload') + esc(t('ac.v.yukle')), onclick: async function () {
      if (host && host.openFile) { var f = await host.openFile({ filters: [{ name: 'JSON', extensions: ['json'] }] }); if (f && f.text != null) oku(f.text); return; }
      var inp = el('input', { type: 'file', accept: '.json,application/json' });
      inp.addEventListener('change', function () { var f = inp.files && inp.files[0]; if (!f) return; f.text().then(oku, function () { ui.toast(t('ac.v.hata'), 'error'); }); });
      inp.click();
    } });
    c.appendChild(el('div.ac-row', null, [yedek, yukle]));
    if (S.cakisma.length) {
      c.appendChild(el('h4.ac-alt', { text: t('ac.sy.cakisma', { n: S.cakisma.length }) }));
      c.appendChild(el('p.card-desc', { text: t('ac.sy.cakismaM') }));
      c.appendChild(el('ul.fc-list', null, S.cakisma.slice().reverse().slice(0, 12).map(function (x) {
        var kp = x.kayip || {}, ayarMi = x.id === AYAR_ID;
        return el('li', null, [
          el('span', null, [el('b', { text: ayarMi ? t('ac.sy.ayarKaydi') : (M.kirp(kp.ucak) || M.kirp(kp.no) || t('ac.l.adsiz')) }), ayarMi ? '' : ' — ' + M.tarihYaz(kp.tarih), el('small.muted', { text: ' · ' + (x.kaynak || '') + ' · ' + tarih(x.zaman) })]),
          el('button.btn.small', { type: 'button', text: t('ac.sy.geri'), onclick: function () {
            if (ayarMi) { S.ortak = Object.assign({}, kp, { id: AYAR_ID, updatedAt: now() }); }
            else { var y = M.duzelt(kp); if (y) { y.updatedAt = now(); var i = -1; S.kayit.forEach(function (q, n) { if (q.id === y.id) i = n; }); if (i >= 0) S.kayit[i] = y; else S.kayit.push(y); } }
            S.cakisma = S.cakisma.filter(function (q) { return q !== x; }); changed('kayit');
            ui.toast(t('ac.sy.geriAlindi')); render();
          } })
        ]);
      })));
    }
    return c;
  }
  function pAyarlar(c) {
    var grid = el('div.settings-grid'); c.appendChild(grid);
    var cards = [baslikKart()];
    if (AC.antet) cards.push(AC.antet.card());
    cards.push(varsayilanKart());
    if (AC.esitle) cards.push(AC.esitle.card());
    if (AC.wifi) cards.push(AC.wifi.card());
    if (AC.zeka) cards.push(AC.zeka.card());
    try {
      if (window.FCYZ && FCYZ.available()) {   // çevrimdışı çeviri paketleri (TranslateGemma / NLLB) — ortak çekirdeğin kartı
        var yz = ui.card({ key: 'ac-yz', title: t('ac.yz.title'), icon: 'zap' });
        yz.appendChild(FCYZ.card({ lang: lang(), packs: ['llm', 'mt'] }));
        cards.push(yz);
      }
    } catch (e) { }
    cards.push(veriKart());
    if (AC.kabuk) AC.kabuk.buildSettings(grid, cards);
  }

  FC.i18n.onChange(function () { renderNav(); render(); });

  window.AC = {
    M: M, t: t, lang: lang, now: now, tarih: tarih, cihaz: cihaz, B: B, host: host, AYAR_ID: AYAR_ID,
    liste: liste, kayitlar: function () { return S.kayit; }, canli: canli, bul: bul, ortak: function () { return S.ortak; }, ayarB: ayarB,
    ayar: function () { return S.ayar; }, ayarYaz: ayarYaz, ortakYaz: ortakYaz, birlestir: birlestir, dokun: dokun, sor: sor,
    onChange: function (f) { subs.push(f); }, load: load, render: render, renderNav: renderNav, go: go, yeni: yeni,
    sayfa: function () { return page; }, acik: function () { return acik; }, girdi: girdi, alan: alan, secim: secim
  };
})();

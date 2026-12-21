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
    uyari: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z"/><path d="M12 9v4M12 17h.01"/>',
    shield: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'
  });

  /* ---------------- yardımcılar ---------------- */
  function lang() { return FC.i18n.lang(); }
  function now() { return new Date().toISOString(); }
  function tarih(iso) { try { return new Date(iso).toLocaleString(FC.i18n.locale ? FC.i18n.locale() : undefined, { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return String(iso || ''); } }
  function cihaz() { return (S.ayar.cihaz || (host && host.computer) || 'bilgisayar'); }
  /* model.js'e verilen ayar: eşitlenen ortak ayar + bu bilgisayardaki varsayılan sorumlu */
  function ayarB() { return Object.assign({}, S.ortak, { sorumlu: S.ayar.sorumlu || '' }); }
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
  /* açık olmayan bir raporda (ör. çeviri belleği) değişiklik: yeni tarihle kaydet. Henüz kaydedilmemiş taslak yalnız bellekte kalır. */
  function raporKaydet(r) {
    if (r === acik) { if (!taslak) dokun(); return; }
    r.updatedAt = now(); changed('kayit');
  }
  /* girdinin arayüz dilindeki hali: otomatik çeviri açıksa ve çevirisi varsa çeviri, yoksa kendisi */
  function goster(r, v) {
    if (!v || S.ayar.otoCevir === false || !AC.zeka) return v;
    return AC.zeka.cevirici(lang(), r)(v) || v;
  }
  /* çevrilmiş gösterilen girdi: asıl metin ipucunda; kullanıcı değiştirirse yazdığı metin yeni girdi olur */
  function cevriliIsaretle(inp, asil, gosterilen) {
    if (asil && gosterilen !== asil) { inp.classList.add('ac-cevrili'); inp.title = t('ac.c.asil', { m: asil }); }
  }
  /* açık raporun girdilerini arayüz diline arka planda çevir (otomatik çeviri açıksa); bitince ekran yenilenir */
  var cevIs = {}, cevDurum = null;
  function arkaCevir(r) {
    if (!AC.zeka || S.ayar.otoCevir === false || !r) return;
    var L = lang();
    if (!AC.zeka.eksikVar(r, L)) { AC.zeka.etiketleriCevir(L).then(function (n) { if (n && page === 'duzenle') render(); }, function () { }); return; }
    if (!AC.zeka.yapabilir()) { cevDurumYaz('yok'); return; }
    var k = r.id + ':' + L; if (cevIs[k]) return; cevIs[k] = 1;
    cevDurumYaz('calisiyor');
    AC.zeka.raporuCevir(r, L).then(function (s) {
      delete cevIs[k];
      if (page !== 'duzenle' || acik !== r || lang() !== L) return;
      var c = $('content'), odak = document.activeElement;
      if (s.n && !(c && c.contains(odak) && /^(INPUT|TEXTAREA|SELECT)$/.test(odak.tagName))) render(); else cevDurumYaz('bitti', s.engine);
    }, function () { delete cevIs[k]; cevDurumYaz('yok'); });
  }
  function cevDurumYaz(durum, motor) {
    var e = document.getElementById('acCevDurum'); if (!e) return;
    e.className = 'ac-cev-durum ' + durum; e.hidden = false;
    e.innerHTML = '';
    if (durum === 'calisiyor') e.appendChild(el('span', { html: '<span class="ac-spin kucuk"></span>' + esc(t('ac.c.calisiyor', { d: dilAd(lang()) })) }));
    else if (durum === 'bitti') e.appendChild(el('span', { text: t('ac.c.bitti', { d: dilAd(lang()) }) + (motor ? ' · ' + motor : '') }));
    else e.appendChild(el('span', null, [t('ac.c.yok') + ' ', el('a', { href: '#', text: t('ac.nav.ayarlar'), onclick: function (ev) { ev.preventDefault(); go('ayarlar'); } })]));
  }
  function dilAd(l) { return { tr: 'Türkçe', en: 'English', ar: 'العربية' }[l] || l; }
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
  function parcaSayisi(r, m) { var x = r.moduller[m.id], k = M.aktifKolon(m).map(function (c) { return c.id; }); return x && x.acik && x.satir && k.length ? x.satir.filter(function (q) { return M.satirDolu(q, k); }).length : 0; }
  function seriOzet(r) { var x = r.moduller.seri; if (!x || !x.acik) return ''; return x.satir.map(function (q) { return M.kirp(q.no); }).filter(Boolean).join(', '); }
  function aranan(r) {
    var p = [r.no, r.ucak, r.sorumlu, M.tarihYaz(r.tarih)];
    if (r.bilgi) Object.keys(r.bilgi).forEach(function (k) { p.push(r.bilgi[k]); });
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
  function raporlariKarsilastir() {
    var reports = canli().slice().sort(function (a, b) { return String(b.tarih).localeCompare(String(a.tarih)) || String(b.no).localeCompare(String(a.no)); });
    if (reports.length < 2) { ui.toast(t('ac.cmp.need')); return; }
    var options = reports.map(function (r) { return [r.id, [r.no, M.tarihYaz(r.tarih), r.ucak].filter(Boolean).join(' · ')]; });
    var out = el('div', { 'aria-live': 'polite' });
    var before = secim(options, reports[1].id, draw), after = secim(options, reports[0].id, draw);
    var body = el('div', null, [el('div.ac-toolbar', null, [alan(t('ac.cmp.before'), before), alan(t('ac.cmp.after'), after)]), out]);
    function rows(r, id) {
      var section = r.moduller[id];
      if (!section || !section.acik || !Array.isArray(section.satir)) return [];
      return section.satir.map(function (item) {
        return Object.keys(item).sort().map(function (key) { return [key, M.kirp(item[key])]; }).filter(function (entry) { return entry[1]; });
      }).filter(function (entry) { return entry.length; });
    }
    function unmatched(a, b) {
      var counts = new Map();
      b.forEach(function (row) { var key = JSON.stringify(row); counts.set(key, (counts.get(key) || 0) + 1); });
      return a.filter(function (row) {
        var key = JSON.stringify(row), count = counts.get(key) || 0;
        if (count) counts.set(key, count - 1);
        return count === 0;
      });
    }
    function draw() {
      var a = reports.find(function (r) { return r.id === before.value; });
      var b = reports.find(function (r) { return r.id === after.value; });
      out.replaceChildren();
      if (a === b) { out.textContent = t('ac.cmp.need'); return; }
      var modules = M.duzen(S.ortak).bolum;
      var ids = new Set(Object.keys(a.moduller).concat(Object.keys(b.moduller)));
      ids.forEach(function (id) {
        if (id === 'seri') return;
        var left = rows(a, id), right = rows(b, id), removed = unmatched(left, right), added = unmatched(right, left);
        if (!removed.length && !added.length) return;
        var module = modules.find(function (m) { return m.id === id; });
        function list(items) {
          return items.length ? el('ul', null, items.map(function (row) {
            return el('li', { dir: 'auto', text: row.map(function (entry) { return entry[1]; }).join(' · ') });
          })) : el('span.muted', { text: '—' });
        }
        out.appendChild(el('section.card', null, [el('h3', { text: module ? M.maddeAd(module, lang()) : id }),
          el('table.ac-table', null, [el('thead', null, [el('tr', null, [el('th', { text: t('ac.cmp.before') }), el('th', { text: t('ac.cmp.after') })])]),
            el('tbody', null, [el('tr', null, [el('td', null, [list(removed)]), el('td', null, [list(added)])])])])]));
      });
      if (!out.childElementCount) out.textContent = t('ac.cmp.same');
    }
    draw();
    ui.modal({ title: t('ac.cmp.title'), body: body, cls: 'wide' });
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
      var tb = el('tbody'), mods = M.moduller(S.ortak);
      rows.forEach(function (r) {
        var k = r.moduller.karar, kararVar = k && k.acik && k.isaretli;
        var rozet = mods.filter(function (m) { return m.tur === 'liste' && m.id !== 'seri' && parcaSayisi(r, m); }).map(function (m) { return el('span.badge.ac-m-' + m.id, { text: M.maddeAd(m, lang()) + ': ' + parcaSayisi(r, m) }); });
        var ac = function () { go('duzenle', { id: r.id }); };
        tb.appendChild(el('tr' + (kararVar ? '.ac-karar' : ''), { tabindex: '0', 'data-id': r.id, onclick: ac, onkeydown: function (e) { if (e.key === 'Enter' && e.target === e.currentTarget) ac(); } }, [
          el('td.ac-no', { text: M.kirp(r.no) || '—' }),
          el('td', { text: M.tarihYaz(r.tarih) }),
          el('td', null, [el('b', { text: M.kirp(r.ucak) || t('ac.l.adsiz') }), kararVar ? el('span.badge.ac-kararR', { html: icon('uyari') + esc(t('ac.l.kararVar')) }) : null]),
          el('td.ac-kod', { text: seriOzet(r) || '—' }),
          el('td', null, [el('div.ac-rozet', null, rozet.length ? rozet : [el('span.muted', { text: '—' })])]),
          el('td.ac-islem', { onclick: function (e) { e.stopPropagation(); } }, r.archived ? [
            el('button.icon-btn.ac-sil-btn', { type: 'button', title: t('ac.l.kaliciSil'), 'aria-label': t('ac.l.kaliciSil'), html: icon('trash'), onclick: function () { kaliciSil(r); } }),
            el('button.icon-btn', { type: 'button', title: t('ac.l.geriAl'), 'aria-label': t('ac.l.geriAl'), html: icon('upload'), onclick: function () { arsivle(r, false); } })
          ] : [
            el('button.icon-btn.ac-sil-btn', { type: 'button', title: t('ac.l.sil'), 'aria-label': t('ac.l.sil'), 'data-fc-track': 'ac.l.sil', html: icon('trash'), onclick: function () { kaliciSil(r); } }),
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
      el('button.btn', { type: 'button', text: t('ac.cmp.title'), disabled: canli().length < 2, onclick: raporlariKarsilastir }),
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
    var D = duzen(), mods = D.bolum.filter(function (b) { return b.aktif; });
    if (!r.bilgi) r.bilgi = {};
    /* eski raporda sonradan eklenmiş bölüm yoksa kapalı olarak tamamla */
    mods.forEach(function (m) { if (!r.moduller[m.id]) r.moduller[m.id] = M.bosModul(m, false); });

    var bar = el('div.ac-bar', null, [
      el('button.btn.small.ghost', { type: 'button', html: icon('geri') + esc(t('ac.e.geri')), onclick: function () { go('raporlar'); } }),
      el('span.ac-cev-durum', { id: 'acCevDurum', hidden: true, 'aria-live': 'polite' }),
      el('span.fc-spacer'),
      el('button.btn', { type: 'button', id: 'acParcaEkleri', text: t('ac.ek.baslik'), onclick: function () {
        var parcalar = new Set();
        mods.forEach(function (m) {
          var x = r.moduller[m.id];
          if (!x || !x.acik || !Array.isArray(x.satir)) return;
          x.satir.forEach(function (q) {
            var parca = [q.ad, q.pn, q.sn || q.no].map(M.kirp).filter(Boolean).join(' · ');
            if (parca) parcalar.add(parca);
          });
        });
        ACParcaEkleri.ac(r, Array.from(parcalar), function () {
          if (acik !== r) return false;
          if (taslak) { dokun(); persist(); }
          return true;
        });
      } }),
      el('button.btn.primary', { type: 'button', 'data-fc-track': 'ac.e.onizle', html: icon('goz') + esc(t('ac.e.onizle')), onclick: function () { if (AC.onizle) AC.onizle.ac(r); } })
    ]);
    c.appendChild(bar);

    /* raporun başındaki bilgi alanları (düzendeki sırayla, yalnız aktif olanlar) */
    var ALAN = { ucak: 'ucak', raporNo: 'no', tarih: 'tarih', sorumlu: 'sorumlu' };
    var alanlar = D.bilgi.filter(function (b) { return b.aktif; }).map(function (b) {
      var deger = M.bilgiDeger(r, b.id), gor = b.tur === 'metin' && b.id !== 'raporNo' && M.ADLAR.indexOf(b.id) < 0 ? goster(r, deger) : deger;   // adlar yazıldığı gibi
      var inp = girdi(gor, '', { type: b.tur === 'tarih' ? 'date' : 'text', dir: b.tur === 'metin' && b.id !== 'raporNo' ? 'auto' : 'ltr', id: b.id === 'ucak' ? 'acUcak' : null, inputmode: b.tur === 'sayi' ? 'decimal' : null });
      inp.setAttribute('data-bilgi', b.id); cevriliIsaretle(inp, deger, gor);
      inp.addEventListener(b.tur === 'tarih' ? 'change' : 'input', function () {
        if (b.id === 'tarih' && !inp.value) return;
        if (ALAN[b.id]) r[ALAN[b.id]] = inp.value; else r.bilgi[b.id] = inp.value;
        dokun();
        if (b.id === 'ucak' || b.id === 'raporNo') $('pageTitle').textContent = M.kirp(r.ucak) || M.kirp(r.no) || t('ac.nav.yeni');
      });
      return alan(M.maddeAd(b, lang()), inp, b.id === 'ucak' ? 'genis' : null);
    });
    var sAntet = secim(antetSecenek(), r.antet || '', function (v) { r.antet = v; dokun(); });
    alanlar.push(alan(t('ac.e.antet'), sAntet));
    c.appendChild(el('section.card.ac-genel', null, [el('h3.card-title', { html: icon('ucak') + '<span>' + esc(t('ac.e.genel')) + '</span>' }), el('div.ac-form', null, alanlar)]));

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
          return el('button.ac-cip', { type: 'button', 'data-fc-track': 'ac.e.ekle', 'data-modul': m.id, html: icon('arti') + '<span>' + esc(M.maddeAd(m, lang())) + '</span>', onclick: function () { r.moduller[m.id].acik = true; dokun(); cizModuller(); } });
        })));
      }
    }
    cizModuller();
    setTimeout(function () { if (acik === r) arkaCevir(r); }, 0);
  }
  function modulKart(r, m, x, kaldir) {
    var ad = m.tur === 'isaret' ? t('ac.e.karar') : M.maddeAd(m, lang());
    var kart = el('section.card.ac-modul.ac-t-' + m.tur + '.ac-m-' + m.id, { 'data-modul': m.id }, [
      el('header.ac-modul-bas', null, [
        el('h3.card-title', { html: icon(m.tur === 'isaret' ? 'uyari' : m.tur === 'metin' ? 'dosya' : 'baslik') + '<span>' + esc(ad) + '</span>' }),
        el('button.btn.small.ghost.ac-kaldir', { type: 'button', 'data-fc-track': 'ac.e.kaldir', title: t('ac.e.kaldir'), html: icon('x') + esc(t('ac.e.kaldir')), onclick: kaldir })
      ])
    ]);
    if (m.tur === 'isaret') {
      var cb = el('input', { type: 'checkbox', id: m.id === 'karar' ? 'acKarar' : 'acIsaret-' + m.id }); cb.checked = !!x.isaretli;
      var kutu = el('label.ac-kararK' + (x.isaretli ? '.var' : ''), null, [cb, el('span', { text: M.maddeAd(m, lang()) })]);
      cb.addEventListener('change', function () { x.isaretli = cb.checked; kutu.classList.toggle('var', cb.checked); dokun(); });
      kart.appendChild(kutu); if (m.id === 'karar') kart.appendChild(el('p.field-hint', { text: t('ac.e.kararM') }));
      return kart;
    }
    if (m.tur === 'metin') {
      var ta = el('textarea', { rows: '4', dir: 'auto' }), gt = goster(r, (x.metin || '').trim()); ta.value = gt && gt !== (x.metin || '').trim() ? gt : (x.metin || ''); cevriliIsaretle(ta, (x.metin || '').trim(), ta.value);
      ta.addEventListener('input', function () { x.metin = ta.value; dokun(); });
      kart.appendChild(ta);
      return kart;
    }
    if (!x.satir) x.satir = [];
    var KOL = M.aktifKolon(m), tumu = (m.kolon || []).map(function (k) { return k.id; });
    var tb = el('tbody'), bos = el('p.ac-bosL.muted', { text: t('ac.e.bosListe') });
    var tablo = el('table.ac-satirlar', null, [el('colgroup', null, [el('col', { style: 'width:30px' })].concat(KOL.map(function (k) { return el('col', { style: k.tur === 'sayi' ? 'width:84px' : '' }); })).concat([el('col', { style: 'width:40px' })])),
      el('thead', null, [el('tr', null, [el('th.ac-sira', { text: '#' })].concat(KOL.map(function (k) { return el('th.ac-kt-' + k.tur, { text: M.kolonAd(m, k, lang()) }); })).concat([el('th.ac-sil')]))]), tb]);
    function ciz(odak) {
      tb.innerHTML = '';
      x.satir.forEach(function (q, i) {
        var tr = el('tr');
        tr.appendChild(el('td.ac-sira', { text: String(i + 1) }));
        KOL.forEach(function (k, ki) {
          var gv = k.tur === 'metin' ? goster(r, q[k.id]) : q[k.id];
          var inp = girdi(gv, '', { dir: k.tur === 'metin' ? 'auto' : 'ltr', aria: M.kolonAd(m, k, lang()) + ' ' + (i + 1), inputmode: k.tur === 'sayi' ? 'decimal' : null });
          if (k.tur === 'metin') cevriliIsaretle(inp, q[k.id], gv);
          inp.addEventListener('input', function () { q[k.id] = inp.value; inp.classList.remove('ac-cevrili'); inp.removeAttribute('title'); dokun(); });
          inp.addEventListener('keydown', function (e) {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            if (i === x.satir.length - 1) { satirEkle(); } else { var sonraki = tb.rows[i + 1]; if (sonraki) sonraki.cells[ki + 1].firstChild.focus(); }
          });
          tr.appendChild(el('td.ac-kt-' + k.tur, null, [inp]));
        });
        tr.appendChild(el('td.ac-sil', null, [el('button.icon-btn', { type: 'button', title: t('ac.e.satirSil'), 'aria-label': t('ac.e.satirSil') + ' ' + (i + 1), html: icon('trash'), onclick: function () { x.satir.splice(i, 1); dokun(); ciz(); } })]));
        tb.appendChild(tr);
      });
      tablo.hidden = !x.satir.length; bos.hidden = !!x.satir.length;
      if (odak != null && tb.rows[odak] && tb.rows[odak].cells[1]) tb.rows[odak].cells[1].firstChild.focus();
    }
    function satirEkle() { var q = {}; tumu.forEach(function (a) { q[a] = ''; }); x.satir.push(q); dokun(); ciz(x.satir.length - 1); }
    var dugmeler = [el('button.btn.small', { type: 'button', 'data-fc-track': 'ac.e.satirEkle', html: icon('arti') + esc(t('ac.e.satirEkle')), onclick: satirEkle })];
    /* metinden doldur: ayıklayıcının bildiği sütunlardan (ad, P/N, S/N, adet, açıklama) en az biri aktifse; pasif sütuna veri yazılmaz */
    var bilinen = KOL.filter(function (k) { return M.ALAN.parca.indexOf(k.id) >= 0; }).map(function (k) { return k.id; });
    if (bilinen.indexOf('ad') >= 0) dugmeler.push(el('button.btn.small.ghost', { type: 'button', 'data-fc-track': 'ac.e.metinden', html: icon('yapistir') + esc(t('ac.e.metinden')), onclick: function () {
      metindenDoldur(ad, function (rows) { rows.forEach(function (q) { var y = {}; tumu.forEach(function (a) { y[a] = bilinen.indexOf(a) >= 0 ? (q[a] || '') : ''; }); x.satir.push(y); }); dokun(); ciz(); });
    } }));
    if (!KOL.length) kart.appendChild(el('p.ac-bosL.muted', { text: t('ac.d.sutunYok') }));
    else { kart.appendChild(el('div.ac-tablo-wrap', null, [tablo])); kart.appendChild(bos); kart.appendChild(el('div.ac-row', null, dugmeler)); ciz(); }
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
  /* Rapor düzeni: bilgi alanları, bölümler ve sütunlar — ekle / kaldır, sırala (oklar ya da sürükle-bırak), aktif / pasif, üç dilde ad.
     Her değişiklik ortak ayara (S.ortak.duzen) yazılır ve eşitlenir. Yerleşik madde kaldırılmaz, pasif yapılır. */
  function duzen() { return M.duzen(S.ortak); }
  function duzenYaz(D) { ortakYaz({ duzen: M.duzenYalin(D), baslik: null, ozel: null, varsayilan: null, sira: null }); }
  function duzenKart() {
    var c = ui.card({ key: 'ac-duzen', title: t('ac.d.title'), icon: 'baslik', desc: t('ac.d.desc') }); c.classList.add('ac-genis');
    var body = el('div.ac-duzen'); c.appendChild(body);
    var acikSutun = {};   // hangi listelerin sütunları açık (ekranda)
    var D;
    function kaydet(yeniden) { duzenYaz(D); if (yeniden !== false) draw(); }
    function adGirdi(x, varsAd, aria) {
      return M.DILLER.map(function (dil) {
        var inp = girdi((x.ad || {})[dil] || '', varsAd ? varsAd(dil) : '', { dir: dil === 'ar' ? 'rtl' : 'ltr', aria: aria + ' — ' + dil });
        inp.lang = dil;
        inp.addEventListener('change', function () { x.ad = Object.assign({}, x.ad); var v = M.kirp(inp.value); if (v) x.ad[dil] = v; else delete x.ad[dil]; kaydet(false); ui.toast(t('ac.kaydedildi')); });
        return el('td.ac-d-ad', null, [inp]);
      });
    }
    /* sıralanabilir satır: tutamak (sürükle), yukarı / aşağı */
    var surukle = null;
    function siraHucre(dizi, i, tr) {
      var tut = el('span.ac-d-tut', { title: t('ac.d.surukle'), 'aria-hidden': 'true', html: '<svg viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>' });
      tut.addEventListener('mousedown', function () { tr.draggable = true; });
      tr.addEventListener('dragstart', function (e) { surukle = { dizi: dizi, i: i }; tr.classList.add('surukleniyor'); try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); } catch (x) { } });
      tr.addEventListener('dragend', function () { tr.draggable = false; tr.classList.remove('surukleniyor'); surukle = null; });
      tr.addEventListener('dragover', function (e) { if (surukle && surukle.dizi === dizi) { e.preventDefault(); tr.classList.add('hedef'); } });
      tr.addEventListener('dragleave', function () { tr.classList.remove('hedef'); });
      tr.addEventListener('drop', function (e) { tr.classList.remove('hedef'); if (!surukle || surukle.dizi !== dizi) return; e.preventDefault(); tasi(dizi, surukle.i, i); });
      function ok(yon, ic, ad) { return el('button.icon-btn.ac-d-ok', { type: 'button', title: t(ad), 'aria-label': t(ad), disabled: (yon < 0 ? i === 0 : i === dizi.length - 1) ? true : null, html: icon(ic), onclick: function () { tasi(dizi, i, i + yon); } }); }
      return el('td.ac-d-sira', null, [tut, ok(-1, 'yukari', 'ac.e.yukari'), ok(1, 'asagi', 'ac.e.asagi')]);
    }
    function tasi(dizi, a, b) { if (b < 0 || b >= dizi.length || a === b) return; var x = dizi.splice(a, 1)[0]; dizi.splice(b, 0, x); kaydet(); }
    function aktifHucre(x, kontrol) {
      var cb = el('input', { type: 'checkbox', 'aria-label': t('ac.d.aktif') }); cb.checked = !!x.aktif;
      cb.addEventListener('change', function () { if (kontrol && !kontrol(cb.checked)) { cb.checked = !cb.checked; return; } x.aktif = cb.checked; kaydet(); });
      return el('td.ac-d-aktif', null, [el('label.ac-d-anahtar', null, [cb, el('span')])]);
    }
    function silHucre(dizi, i, x, ad) {
      if (x.yerlesik) return el('td.ac-d-sil', null, [el('span.ac-d-kilit', { title: t('ac.d.yerlesik'), html: icon('shield') })]);
      return el('td.ac-d-sil', null, [el('button.icon-btn', { type: 'button', title: t('ac.d.sil'), 'aria-label': t('ac.d.sil') + ' ' + ad, html: icon('trash'), onclick: function () {
        sor(t('ac.d.silSor', { a: ad }), function () { dizi.splice(i, 1); kaydet(); });
      } })]);
    }
    function turHucre(x, secenek, onek, degistir) {
      if (!degistir) return el('td.ac-d-tur', null, [el('span.badge', { text: t(onek + x.tur) })]);
      return el('td.ac-d-tur', null, [secim(secenek.map(function (v) { return [v, t(onek + v)]; }), x.tur, function (v) { x.tur = v; kaydet(); })]);
    }
    function bas(sutunlar) { return el('thead', null, [el('tr', null, sutunlar.map(function (s) { return el('th', { text: s }); }))]); }
    var BASLIKLAR = function (yeniVar) { return ['', t('ac.d.aktif'), 'Türkçe', 'English', 'العربية', t('ac.d.tur')].concat(yeniVar ? [t('ac.d.yeni')] : ['']).concat(['']); };

    function draw() {
      D = duzen();
      body.innerHTML = '';
      /* belge başlığı */
      body.appendChild(el('h4.ac-d-grup', { text: t('ac.d.belge') }));
      var cbB = el('input', { type: 'checkbox', id: 'acBelgeGoster', 'aria-label': t('ac.d.belgeGoster') }); cbB.checked = !!D.belgeGoster;
      cbB.addEventListener('change', function () { D.belgeGoster = cbB.checked; kaydet(false); ui.toast(t('ac.kaydedildi')); });
      body.appendChild(el('label.check.ac-d-belgeAc', null, [el('span.ac-d-anahtar', null, [cbB, el('span')]), el('span', { text: t('ac.d.belgeGoster') })]));
      body.appendChild(el('div.ac-d-belge', null, M.DILLER.map(function (dil) {
        var inp = girdi(D.belge[dil] || '', M.BASLIK.belge[dil], { dir: dil === 'ar' ? 'rtl' : 'ltr', aria: t('ac.d.belge') + ' — ' + dil });
        inp.addEventListener('change', function () { var v = M.kirp(inp.value); if (v) D.belge[dil] = v; else delete D.belge[dil]; kaydet(false); ui.toast(t('ac.kaydedildi')); });
        return inp;
      })));

      /* bilgi alanları */
      body.appendChild(el('h4.ac-d-grup', { text: t('ac.d.bilgi') }));
      var tb1 = el('tbody');
      D.bilgi.forEach(function (x, i) {
        var ad = M.maddeAd(x, lang());
        var tr = el('tr' + (x.aktif ? '' : '.pasif'), { 'data-madde': x.id });
        tr.appendChild(siraHucre(D.bilgi, i, tr)); tr.appendChild(aktifHucre(x));
        adGirdi(x, x.yerlesik ? function (dil) { return M.varsAd(x, dil); } : null, ad).forEach(function (td) { tr.appendChild(td); });
        tr.appendChild(turHucre(x, M.TUR.bilgi, 'ac.d.k.', !x.yerlesik)); tr.appendChild(el('td'));
        tr.appendChild(silHucre(D.bilgi, i, x, ad));
        tb1.appendChild(tr);
      });
      body.appendChild(el('div.ac-tablo-wrap', null, [el('table.ac-d-tablo', null, [bas(BASLIKLAR(false)), tb1])]));
      body.appendChild(el('div.ac-row', null, [el('button.btn.small', { type: 'button', 'data-fc-track': 'ac.d.bilgiEkle', html: icon('arti') + esc(t('ac.d.bilgiEkle')), onclick: function () {
        var y = { id: 'b' + M.uid(), tur: 'metin', aktif: true, ad: {} }; y.ad[lang()] = t('ac.d.yeniBilgi'); D.bilgi.push(y); kaydet(); odakla(y.id);
      } })]));

      /* bölümler */
      body.appendChild(el('h4.ac-d-grup', { text: t('ac.d.bolum') }));
      var tb2 = el('tbody');
      D.bolum.forEach(function (x, i) {
        var ad = M.maddeAd(x, lang());
        var tr = el('tr' + (x.aktif ? '' : '.pasif'), { 'data-madde': x.id });
        tr.appendChild(siraHucre(D.bolum, i, tr)); tr.appendChild(aktifHucre(x));
        adGirdi(x, x.yerlesik ? function (dil) { return M.varsAd(x, dil); } : null, ad).forEach(function (td) { tr.appendChild(td); });
        tr.appendChild(turHucre(x, M.TUR.bolum, 'ac.d.tur.', false));
        var cbY = el('input', { type: 'checkbox', 'aria-label': t('ac.d.yeni') }); cbY.checked = !!x.yeni;
        cbY.addEventListener('change', function () { x.yeni = cbY.checked; kaydet(false); });
        tr.appendChild(el('td.ac-d-yeni', null, [cbY]));
        tr.appendChild(silHucre(D.bolum, i, x, ad));
        tb2.appendChild(tr);
        if (x.tur === 'liste') {
          var acikMi = !!acikSutun[x.id];
          var akt = M.aktifKolon(x).map(function (k) { return M.kolonAd(x, k, lang()); }).join(' · ') || '—';
          tb2.appendChild(el('tr.ac-d-alt' + (x.aktif ? '' : '.pasif'), null, [el('td'), el('td', { colspan: '7' }, [
            el('button.btn.small.ghost.ac-d-ac', { type: 'button', 'aria-expanded': String(acikMi), 'data-sutun': x.id, html: icon(acikMi ? 'yukari' : 'asagi') + esc(t('ac.d.sutunlar', { n: x.kolon.length })), onclick: function () { acikSutun[x.id] = !acikMi; draw(); } }),
            el('span.muted.ac-d-ozet', { text: akt }),
            acikMi ? sutunTablo(x) : null
          ])]));
        }
      });
      body.appendChild(el('div.ac-tablo-wrap', null, [el('table.ac-d-tablo', null, [bas(BASLIKLAR(true)), tb2])]));
      body.appendChild(el('div.ac-row', null, [
        el('button.btn.small', { type: 'button', 'data-fc-track': 'ac.d.bolumEkle', html: icon('arti') + esc(t('ac.d.bolumEkle')), onclick: bolumEkle }),
        el('span.fc-spacer'),
        el('button.btn.small.ghost', { type: 'button', text: t('ac.d.sifirla'), onclick: function () { sor(t('ac.d.sifirlaSor'), function () { ortakYaz({ duzen: null, baslik: null, ozel: null, varsayilan: null, sira: null }); ui.toast(t('ac.d.sifirlandi')); draw(); }, true); } })
      ]));
    }
    function sutunTablo(b) {
      var tb = el('tbody');
      b.kolon.forEach(function (k, i) {
        var ad = M.kolonAd(b, k, lang());
        var tr = el('tr' + (k.aktif ? '' : '.pasif'), { 'data-sutun-id': k.id });
        tr.appendChild(siraHucre(b.kolon, i, tr));
        tr.appendChild(aktifHucre(k, function (v) { if (!v && M.aktifKolon(b).length <= 1) { ui.toast(t('ac.d.enAz'), 'error'); return false; } return true; }));
        var yerlesikK = !!M.KOLON[k.id];
        adGirdi(k, yerlesikK ? function (dil) { return M.varsKolonAd(b, k, dil); } : null, ad).forEach(function (td) { tr.appendChild(td); });
        tr.appendChild(turHucre(k, M.TUR.kolon, 'ac.d.k.', !yerlesikK));
        tr.appendChild(silHucre(b.kolon, i, { yerlesik: yerlesikK && b.yerlesik }, ad));
        tb.appendChild(tr);
      });
      return el('div.ac-d-sutunlar', null, [
        el('table.ac-d-tablo.ic', null, [bas(['', t('ac.d.aktif'), 'Türkçe', 'English', 'العربية', t('ac.d.tur'), '']), tb]),
        el('div.ac-row', null, [el('button.btn.small', { type: 'button', 'data-fc-track': 'ac.d.sutunEkle', html: icon('arti') + esc(t('ac.d.sutunEkle')), onclick: function () {
          var y = { id: 'k' + M.uid(), tur: 'metin', aktif: true, ad: {} }; y.ad[lang()] = t('ac.d.yeniSutun'); b.kolon.push(y); kaydet(); odakla(y.id, true);
        } })])
      ]);
    }
    function bolumEkle() {
      var tur = 'liste';
      var secenek = el('div.ac-d-turSec', null, M.TUR.bolum.map(function (v) {
        var r = el('input', { type: 'radio', name: 'acYeniTur', value: v }); if (v === tur) r.checked = true;
        r.addEventListener('change', function () { tur = v; });
        return el('label.ac-d-turK', null, [r, el('span', null, [el('b', { text: t('ac.d.tur.' + v) }), el('small.muted', { text: t('ac.d.turM.' + v) })])]);
      }));
      ui.modal({ title: t('ac.d.bolumEkle'), icon: 'arti', body: el('div', null, [el('p.card-desc', { text: t('ac.d.bolumTur'), style: 'margin-top:0' }), secenek]),
        buttons: [{ label: t('ac.vazgec'), cls: 'ghost' }, { label: t('ac.d.ekle'), cls: 'primary', icon: 'check', onClick: function () {
          var y = { id: 'oz' + M.uid(), tur: tur, aktif: true, yeni: true, ad: {} };
          y.ad[lang()] = t(tur === 'isaret' ? 'ac.d.yeniIsaret' : 'ac.d.yeniBolum');
          if (tur === 'liste') { y.kolon = [{ id: 'ad', tur: 'metin', aktif: true, ad: {} }, { id: 'adet', tur: 'sayi', aktif: true, ad: {} }, { id: 'not', tur: 'metin', aktif: true, ad: {} }]; acikSutun[y.id] = true; }
          var i = D.bolum.findIndex(function (b) { return b.tur === 'isaret'; });
          D.bolum.splice(i < 0 || tur === 'isaret' ? D.bolum.length : i, 0, y);   // yeni liste / metin kararların üstüne
          kaydet(); odakla(y.id);
        } }] });
    }
    function odakla(id, sutun) {
      var inp = body.querySelector((sutun ? 'tr[data-sutun-id="' : 'tr[data-madde="') + id + '"] input[lang="' + lang() + '"]');
      if (inp) { inp.focus(); inp.select(); inp.scrollIntoView({ block: 'center' }); }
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
    var cOto = el('input', { type: 'checkbox', id: 'acOtoCevir' }); cOto.checked = S.ayar.otoCevir !== false;
    cOto.addEventListener('change', function () { ayarYaz({ otoCevir: cOto.checked ? null : false }); ui.toast(t('ac.kaydedildi')); });
    c.appendChild(el('div.ac-form.tek', null, [alan(t('ac.r.sorumlu'), iSor), alan(t('ac.r.kurum'), iKur), alan(t('ac.r.belgeDil'), sDil),
      el('label.check', null, [cOto, el('span', { text: t('ac.r.otoCevir') })]), el('p.field-hint', { text: t('ac.r.otoCevirM') })]));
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
    var cards = [duzenKart()];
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
    M: M, t: t, lang: lang, now: now, tarih: tarih, cihaz: cihaz, host: host, AYAR_ID: AYAR_ID,
    liste: liste, kayitlar: function () { return S.kayit; }, canli: canli, bul: bul, ortak: function () { return S.ortak; }, ayarB: ayarB,
    ayar: function () { return S.ayar; }, ayarYaz: ayarYaz, ortakYaz: ortakYaz, raporKaydet: raporKaydet, goster: goster, birlestir: birlestir, dokun: dokun, sor: sor,
    onChange: function (f) { subs.push(f); }, load: load, render: render, renderNav: renderNav, go: go, yeni: yeni,
    sayfa: function () { return page; }, acik: function () { return acik; }, girdi: girdi, alan: alan, secim: secim, duzen: duzen
  };
})();

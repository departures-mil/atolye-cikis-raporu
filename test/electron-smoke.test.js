// Electron açılış testi: gerçek ana süreç + preload + arayüz. Pencere açılır, ortak çekirdek başlar, tam ekran, menü, üst çubuk ve
// rapor listesi çizilir; ikinci testte rapor yazılır, başlık kaldırılır / adı değiştirilir, antet eklenir, PDF ve Word üretilir,
// önizleme çizilir, eşitleme birleştirmesi denenir.
// Linux'ta ekran yoksa xvfb-run ile çalışır (CI: ubuntu-latest). Electron ikilisi yoksa (npm ci yapılmadıysa) atlanır.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..');

let electron = null;
try { electron = require('electron'); } catch (e) { }
const needX = process.platform === 'linux' && !process.env.DISPLAY;
const hasXvfb = !needX || spawnSync('sh', ['-c', 'command -v xvfb-run'], { encoding: 'utf8' }).status === 0;
const skip = !electron || typeof electron !== 'string' ? 'electron yok' : !hasXvfb ? 'xvfb-run yok' : false;

function calistir(env) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-smoke-'));
  const args = [ROOT, '--no-sandbox', '--disable-gpu', '--user-data-dir=' + userData];
  const cmd = needX ? 'xvfb-run' : electron;
  const full = needX ? ['-a', '-s', '-screen 0 1600x1000x24', electron].concat(args) : args;
  const r = spawnSync(cmd, full, { encoding: 'utf8', timeout: 200000, env: Object.assign({}, process.env, { AC_SMOKE: '1', ELECTRON_DISABLE_SECURITY_WARNINGS: '1' }, env || {}) });
  const line = String(r.stdout || '').split('\n').find((l) => l.startsWith('AC_SMOKE '));
  assert.ok(line, 'çıktı yok: ' + (r.stdout || '') + (r.stderr || '').slice(-2000));
  return JSON.parse(line.slice(9));
}

test('Electron: pencere yüklenir, çekirdek başlar, tam ekran, rapor listesi çizilir', { skip, timeout: 220000 }, () => {
  const o = calistir();
  console.log(o);
  assert.deepStrictEqual(o.errors, []);
  assert.strictEqual(o.fc, true, 'FC çekirdeği yüklü');
  assert.strictEqual(o.host, 'electron', 'fcHost tanındı');
  assert.strictEqual(o.api, true, 'electronAPI + lan');
  assert.strictEqual(o.belge, true, 'belge ve antet köprüsü');
  assert.strictEqual(o.yz, true, 'yerel zekâ köprüsü');
  assert.strictEqual(o.hazir, true);
  assert.strictEqual(o.version, require('../package.json').version);
  assert.strictEqual(o.appVersion, require('../package.json').version);
  assert.strictEqual(o.topbar, true);
  assert.strictEqual(o.winBtns, 4, 'Küçült · Orta · Tam ekran · Kapat');
  assert.strictEqual(o.nav, 3, 'menü öğeleri');
  assert.strictEqual(o.liste, true, 'rapor listesi');
  assert.strictEqual(o.scheme, 'falcon');
  assert.strictEqual(o.fullscreen, true, 'her açılışta tam ekran');
  assert.strictEqual(o.ok, true);
});

test('Electron: üç dil, modüler rapor, başlık adı, antet, PDF / Word, önizleme, birleştirme', { skip, timeout: 220000 }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ac-out-'));
  const jsFile = path.join(out, 'test.js');
  // 420×594 beyaz sayfa, üstte ve altta koyu bant: tam sayfa antet (PNG, tarayıcıda çizilir)
  fs.writeFileSync(jsFile, `(async () => {
    const o = {}; window.__acDosyalar = {};
    const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
    const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
    try {
      document.querySelectorAll('.modal-backdrop').forEach((m) => m.remove());
      for (const l of ['en', 'ar', 'tr']) {
        FC.i18n.set(l); await bekle(60);
        o[l] = { dir: document.documentElement.dir, baslik: document.getElementById('pageTitle').textContent };
        for (const p of ['ayarlar', 'raporlar']) { AC.go(p); await bekle(60); o[l][p] = document.getElementById('content').children.length; }
      }
      AC.yeni(); await bekle(60);
      o.kartlar = Array.from(document.querySelectorAll('.ac-modul')).map((k) => k.dataset.modul);
      const r = AC.acik();
      const ucak = document.getElementById('acUcak'); ucak.value = 'Deneme Hava Aracı'; ucak.dispatchEvent(new Event('input'));
      document.querySelector('.ac-m-degisen [data-fc-track="ac.e.satirEkle"]').click();
      const g = document.querySelectorAll('.ac-m-degisen tbody input'); g[0].value = 'Pervane'; g[0].dispatchEvent(new Event('input')); g[1].value = '2'; g[1].dispatchEvent(new Event('input'));
      o.sutunlar = Array.from(document.querySelectorAll('.ac-m-degisen thead th')).map((th) => th.textContent).filter(Boolean);
      o.seriSutun = Array.from(document.querySelectorAll('.ac-m-seri thead th')).map((th) => th.textContent).filter(Boolean);
      document.querySelector('.ac-m-eksik .ac-kaldir').click(); await bekle(40);            // "kayıp parça yok": başlık rapordan kaldırılır
      o.kaldirildi = !document.querySelector('.ac-m-eksik') && !!document.querySelector('.ac-cip[data-modul="eksik"]');
      document.getElementById('acKarar').click();
      o.kayit = { ucak: r.ucak, satir: r.moduller.degisen.satir.length, eksik: r.moduller.eksik.acik, karar: r.moduller.karar.isaretli, no: r.no };
      AC.ortakYaz({ baslik: { kirik: { tr: 'Hasarlı Parçalar' } } });                        // başlık adı ayarlardan değişir (v1.0.0 biçimi)
      // antet: üstte ve altta koyu bantlı tam sayfa görsel
      const cv = document.createElement('canvas'); cv.width = 420; cv.height = 594; const cx = cv.getContext('2d');
      cx.fillStyle = '#fff'; cx.fillRect(0, 0, 420, 594); cx.fillStyle = '#0e3c78'; cx.fillRect(0, 0, 420, 80); cx.fillRect(0, 554, 420, 40);
      const png = Uint8Array.from(atob(cv.toDataURL('image/png').split(',')[1]), (c) => c.charCodeAt(0));
      const a = await AC.antet.isle(png, 'png', 'deneme-antet.png');
      document.querySelectorAll('.modal-backdrop').forEach((m) => m.remove());
      o.antet = { mod: a.mod, ust: a.ust, alt: a.alt, vars: AC.antet.varsayilan().id === a.id };
      const h = await AC.onizle.hazirla(r, { dil: 'tr' });
      o.html = { antet: h.html.includes('class="ant tam"'), baslik: h.html.includes('Hasarlı Parçalar'), eksikYok: !h.html.includes(AC.M.BASLIK.eksik.tr), karar: h.html.includes('class="kar var"') };
      const pdf = await AC.onizle.pdf(r, { dil: 'ar' }); o.pdf = String.fromCharCode.apply(null, pdf.subarray(0, 5)) + ' ' + pdf.length;
      const docx = await AC.onizle.docx(r, { dil: 'ar' }); o.docx = String.fromCharCode.apply(null, docx.subarray(0, 2)) + ' ' + docx.length;
      window.__acDosyalar['rapor.pdf'] = b64(pdf); window.__acDosyalar['rapor.docx'] = b64(docx);
      // ilk sayfaya özel bölüm: üstte bant, ayırıcı çizgi, altında yazılar (besmele gibi), sonra boş içerik alanı
      const cv2 = document.createElement('canvas'); cv2.width = 840; cv2.height = 1188; const c2 = cv2.getContext('2d');
      c2.fillStyle = '#fff'; c2.fillRect(0, 0, 840, 1188); c2.fillStyle = '#222'; c2.fillRect(40, 40, 300, 60); c2.fillRect(500, 40, 300, 60);
      c2.fillStyle = '#999'; c2.fillRect(40, 160, 760, 4); c2.fillStyle = '#111'; c2.fillRect(320, 190, 200, 28); c2.fillStyle = '#d00'; c2.fillRect(380, 260, 80, 24);
      const png2 = Uint8Array.from(atob(cv2.toDataURL('image/png').split(',')[1]), (c) => c.charCodeAt(0));
      const a2 = await AC.antet.isle(png2, 'png', 'besmele-antet.png');
      document.querySelectorAll('.modal-backdrop').forEach((m) => m.remove());
      const h2 = await AC.onizle.hazirla(r, { dil: 'tr', antet: a2.id });
      o.ilk = { var: !!a2.ilk, bas: a2.ilkBas, son: a2.ilkSon, ust: a2.ust, html: h2.html.includes('class="ilk"') && h2.html.includes('class="ant tam"'), ust2: h2.yerlesim.ust2 };
      const m = AC.onizle.ac(r); for (let i = 0; i < 60 && !m.el.getAttribute('data-sayfa'); i++) await bekle(250);
      o.onizleme = { sayfa: m.el.getAttribute('data-sayfa'), tuval: document.querySelectorAll('.ac-on-sayfa').length, en: (document.querySelector('.ac-on-sayfa') || {}).width };
      m.close();
      AC.go('raporlar'); await bekle(80);
      o.liste = { satir: document.querySelectorAll('.ac-table tbody tr').length, karar: !!document.querySelector('.ac-table tr.ac-karar') };
      o.birlesim = AC.birlestir([{ id: 'uzak1', no: 'U-1', tarih: '2026-01-02', ucak: 'Uzak', moduller: {}, updatedAt: '2030-01-01T00:00:00.000Z' },
        { id: r.id, no: r.no, tarih: r.tarih, ucak: 'Eski ad', moduller: {}, updatedAt: '2000-01-01T00:00:00.000Z' }], 'test');
      o.sonra = { n: AC.canli().length, ucak: AC.bul(r.id).ucak };
      o.ayiklama = (await AC.zeka.satirlar('Batarya; LB-6S; B-5521; 1; şişmiş')).rows[0];
      // otomatik çeviri: sahte yapay zekâ (fetch yakalanır) — arayüz Arapça olunca girdiler Arapça görünür, önizleme rapor dilinde
      const sozluk = { 'OSD TELEF OLMUS': 'تلف OSD', 'Pervane': 'المروحة', 'Deneme Hava Aracı': 'طائرة تجريبية', 'Kırk Örnek': 'كرك أورنك' }, istekler = [];
      const asil = window.fetch;
      window.fetch = async (u, op) => {
        if (!/generativelanguage/.test(String(u))) return asil(u, op);
        const b = JSON.parse(op.body), sys = b.systemInstruction.parts[0].text, liste = JSON.parse(b.contents[0].parts[0].text);
        istekler.push(/transliterate/i.test(sys) ? 'ad' : 'metin');
        const cikti = liste.map((x) => sozluk[x] || ('ع:' + x));
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(cikti) }] } }] }), { status: 200 });
      };
      FC.storage.set('ai', { provider: 'gemini', key: 'deneme' });
      const rc = AC.bul(r.id); rc.sorumlu = 'Kırk Örnek'; rc.moduller.degisen.satir.push({ ad: 'OSD TELEF OLMUS', adet: '1', not: '' }); AC.raporKaydet(rc);
      FC.i18n.set('ar'); AC.go('duzenle', { id: rc.id });
      for (let i = 0; i < 40 && !document.querySelector('.ac-m-degisen input.ac-cevrili'); i++) await bekle(100);
      o.cevEkran = { ucak: document.getElementById('acUcak').value, satir: Array.from(document.querySelectorAll('.ac-m-degisen tbody tr')).map((tr) => tr.querySelector('input').value),
        sorumlu: document.querySelector('input[data-bilgi="sorumlu"]').value, istek: istekler.slice().sort().join(',') };
      const h3 = await AC.onizle.hazirla(rc, { dil: 'ar', cevir: true });
      o.cevBelge = ['طائرة تجريبية', 'تلف OSD', 'المروحة', 'كرك أورنك'].every((x) => h3.html.includes(x));
      const h4 = await AC.onizle.hazirla(rc, { dil: 'tr', cevir: true });
      o.cevTr = h4.html.includes('OSD TELEF OLMUS') && h4.html.includes('Deneme Hava Aracı');
      window.fetch = asil; FC.storage.remove('ai'); FC.i18n.set('tr'); AC.go('raporlar');
      // Ayarlar → Rapor düzeni: bölümü pasif yap, yer değiştir, yeni bölüm ve sütun ekle
      AC.ortakYaz({ baslik: null }); AC.go('ayarlar'); await bekle(80);
      const sw = document.querySelector('tr[data-madde="kirik"] .ac-d-aktif input'); sw.checked = false; sw.dispatchEvent(new Event('change')); await bekle(40);
      document.querySelector('tr[data-madde="eksik"] .ac-d-sira button[aria-label="' + FC.t('ac.e.yukari') + '"]').click(); await bekle(40);
      document.querySelector('[data-fc-track="ac.d.bilgiEkle"]').click(); await bekle(40);
      const yeniAlan = document.activeElement; yeniAlan.value = 'Kuyruk No'; yeniAlan.dispatchEvent(new Event('change')); await bekle(40);
      document.querySelector('[data-fc-track="ac.d.bolumEkle"]').click(); await bekle(60);
      document.querySelector('.ac-d-turK input[value="isaret"]').click(); document.querySelector('.modal-footer .btn.primary').click(); await bekle(60);
      document.querySelector('.ac-d-ac[data-sutun="degisen"]').click(); await bekle(40);
      document.querySelector('[data-fc-track="ac.d.sutunEkle"]').click(); await bekle(40);
      const D = AC.duzen();
      o.duzen = { kirik: D.bolum.find((b) => b.id === 'kirik').aktif, sira: D.bolum.map((b) => b.id).slice(0, 5).join(','), bilgi: D.bilgi.map((b) => AC.M.maddeAd(b, 'tr')).join(','),
        son: D.bolum.slice(-2).map((b) => b.tur).join(','), sutun: D.bolum.find((b) => b.id === 'degisen').kolon.length };
      AC.yeni(); await bekle(60);
      o.yeniKartlar = Array.from(document.querySelectorAll('.ac-modul')).map((k) => k.dataset.modul.replace(/^oz.*/, 'oz'));
      o.yeniAlan = !!Array.from(document.querySelectorAll('.ac-genel .field-label')).find((x) => x.textContent === 'Kuyruk No');
      o.eksikCeviri = AC.zeka.eksikler(['SOL KANAT KIRIK X1', 'PRP-1045 مروحة', 'PRP-1045'], 'ar').length;
    } catch (e) { o.hata = String(e && e.stack || e); }
    document.title = JSON.stringify(o);
  })()`);
  const o = calistir({ AC_SHOT_JS_FILE: jsFile, AC_OUT: out });
  assert.deepStrictEqual(o.errors, []);
  const t = JSON.parse(o.title);
  console.log(JSON.stringify(t));
  assert.strictEqual(t.hata, undefined);
  assert.strictEqual(t.en.dir, 'ltr'); assert.strictEqual(t.ar.dir, 'rtl'); assert.strictEqual(t.tr.dir, 'ltr');
  assert.strictEqual(t.en.baslik, 'Reports'); assert.strictEqual(t.ar.baslik, 'التقارير'); assert.strictEqual(t.tr.baslik, 'Raporlar');
  ['en', 'ar', 'tr'].forEach((l) => ['ayarlar', 'raporlar'].forEach((p) => assert.ok(t[l][p] >= 1, l + ' / ' + p + ' boş')));
  assert.deepStrictEqual(t.kartlar, ['seri', 'degisen', 'kirik', 'yanik', 'eksik', 'karar'], 'yeni raporda istenen başlıklar');
  assert.deepStrictEqual(t.sutunlar, ['#', 'Parça Adı', 'Adet', 'Açıklama'], 'P/N ve S/N sütunları yok');
  assert.deepStrictEqual(t.seriSutun, ['#', 'Seri Numarası (S/N)'], 'Seri Numaraları bölümünde yalnız seri numarası');
  assert.strictEqual(t.ilk.var, true, 'ayırıcı çizginin altındaki yazılar ilk sayfaya özel bulunur');
  assert.ok(t.ilk.bas > 39 && t.ilk.bas < 46 && t.ilk.son > 69 && t.ilk.son < 80, 'bölüm sınırları: ' + t.ilk.bas + '–' + t.ilk.son);
  assert.ok(t.ilk.ust >= t.ilk.son && t.ilk.ust2 < t.ilk.ust && t.ilk.html, 'sonraki sayfalarda içerik daha yukarıdan başlar');
  assert.deepStrictEqual(t.duzen, { kirik: false, sira: 'seri,degisen,kirik,eksik,yanik', bilgi: 'Rapor No,Tarih,Uçak Adı,Denetleme Sorumlusu,Kuyruk No', son: 'karar,isaret'.split(',').map((x) => x === 'karar' ? 'isaret' : x).join(','), sutun: 6 });
  assert.deepStrictEqual(t.yeniKartlar, ['seri', 'degisen', 'eksik', 'yanik', 'karar', 'oz'], 'pasif bölüm yok, yeni sıra, yeni işaret kutusu');
  assert.strictEqual(t.yeniAlan, true, 'yeni bilgi alanı rapor ekranında');
  assert.strictEqual(t.kaldirildi, true, 'başlık rapordan kaldırılır ve geri eklenebilir');
  assert.deepStrictEqual({ ucak: t.kayit.ucak, satir: t.kayit.satir, eksik: t.kayit.eksik, karar: t.kayit.karar }, { ucak: 'Deneme Hava Aracı', satir: 1, eksik: false, karar: true });
  assert.match(t.kayit.no, /^\d{4}-001$/);
  assert.strictEqual(t.antet.mod, 'tam'); assert.strictEqual(t.antet.vars, true, 'ilk antet varsayılan olur');
  assert.ok(t.antet.ust >= 40 && t.antet.ust <= 50, 'üst boşluk üst bandın (40 mm) altında: ' + t.antet.ust);
  assert.ok(t.antet.alt >= 20 && t.antet.alt <= 30, 'alt boşluk alt bandın (20 mm) üstünde: ' + t.antet.alt);
  assert.deepStrictEqual(t.html, { antet: true, baslik: true, eksikYok: true, karar: true });
  assert.match(t.pdf, /^%PDF- \d{4,}$/); assert.match(t.docx, /^PK \d{4,}$/);
  assert.ok(+t.onizleme.sayfa >= 1 && t.onizleme.tuval === +t.onizleme.sayfa && t.onizleme.en >= 900, 'önizleme PDF sayfalarını çizer');
  assert.deepStrictEqual(t.liste, { satir: 1, karar: true });
  assert.strictEqual(t.birlesim.added, 1, 'uzaktaki yeni rapor eklenir');
  assert.strictEqual(t.birlesim.conflicts, 1, 'farklı düzenlenen rapor çakışma yedeğine düşer');
  assert.strictEqual(t.sonra.n, 2); assert.strictEqual(t.sonra.ucak, 'Deneme Hava Aracı', 'yeni olan kalır, üstüne yazılmaz');
  assert.deepStrictEqual(t.cevEkran, { ucak: 'طائرة تجريبية', satir: ['المروحة', 'تلف OSD'], sorumlu: 'كرك أورنك', istek: 'ad,metin' }, 'arayüz Arapça: girdiler Arapça; adlar harf çevirisiyle');
  assert.strictEqual(t.cevBelge, true, 'Arapça önizlemede bütün girdiler Arapça');
  assert.strictEqual(t.cevTr, true, 'Türkçe raporda Türkçe girdiler aynen kalır');
  assert.deepStrictEqual(t.ayiklama, { ad: 'Batarya', pn: 'LB-6S', sn: 'B-5521', adet: '1', not: 'şişmiş' });
  assert.strictEqual(t.eksikCeviri, 1, 'hedef dildeki metin yeniden çevrilmez');
  assert.ok(fs.readFileSync(path.join(out, 'rapor.pdf')).length > 5000 && fs.readFileSync(path.join(out, 'rapor.docx')).length > 5000);
});

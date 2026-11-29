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
      const g = document.querySelectorAll('.ac-m-degisen tbody input'); g[0].value = 'Pervane'; g[0].dispatchEvent(new Event('input')); g[1].value = 'PRP-1045'; g[1].dispatchEvent(new Event('input'));
      document.querySelector('.ac-m-eksik .ac-kaldir').click(); await bekle(40);            // "kayıp parça yok": başlık rapordan kaldırılır
      o.kaldirildi = !document.querySelector('.ac-m-eksik') && !!document.querySelector('.ac-cip[data-modul="eksik"]');
      document.getElementById('acKarar').click();
      o.kayit = { ucak: r.ucak, satir: r.moduller.degisen.satir.length, eksik: r.moduller.eksik.acik, karar: r.moduller.karar.isaretli, no: r.no };
      AC.ortakYaz({ baslik: { kirik: { tr: 'Hasarlı Parçalar' } } });                        // başlık adı ayarlardan değişir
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
      const m = AC.onizle.ac(r); for (let i = 0; i < 60 && !m.el.getAttribute('data-sayfa'); i++) await bekle(250);
      o.onizleme = { sayfa: m.el.getAttribute('data-sayfa'), tuval: document.querySelectorAll('.ac-on-sayfa').length, en: (document.querySelector('.ac-on-sayfa') || {}).width };
      m.close();
      AC.go('raporlar'); await bekle(80);
      o.liste = { satir: document.querySelectorAll('.ac-table tbody tr').length, karar: !!document.querySelector('.ac-table tr.ac-karar') };
      o.birlesim = AC.birlestir([{ id: 'uzak1', no: 'U-1', tarih: '2026-01-02', ucak: 'Uzak', moduller: {}, updatedAt: '2030-01-01T00:00:00.000Z' },
        { id: r.id, no: r.no, tarih: r.tarih, ucak: 'Eski ad', moduller: {}, updatedAt: '2000-01-01T00:00:00.000Z' }], 'test');
      o.sonra = { n: AC.canli().length, ucak: AC.bul(r.id).ucak };
      o.ayiklama = (await AC.zeka.satirlar('Batarya; LB-6S; B-5521; 1; şişmiş')).rows[0];
      o.eksikCeviri = AC.zeka.eksikler(['Pervane', 'PRP-1045 مروحة'], 'ar').length;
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
  assert.deepStrictEqual(t.ayiklama, { ad: 'Batarya', pn: 'LB-6S', sn: 'B-5521', adet: '1', not: 'şişmiş' });
  assert.strictEqual(t.eksikCeviri, 1, 'hedef dildeki metin yeniden çevrilmez');
  assert.ok(fs.readFileSync(path.join(out, 'rapor.pdf')).length > 5000 && fs.readFileSync(path.join(out, 'rapor.docx')).length > 5000);
});

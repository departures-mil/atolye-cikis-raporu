// Atölye Çıkış Raporu — düğümsüz (Node) testler: üç dilin eşliği, sürüm dosyası, Wi-Fi taşıyıcısı.
// Veri modeli test/model.test.js'te, belge üretimi test/belge.test.js'te, arayüzün kendisi test/electron-smoke.test.js'te (gerçek Electron) denenir.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const M = require('../www/metin.js');
const DILLER = ['tr', 'en', 'ar'];
const AR = /[؀-ۿ]/;

function ucDil(x, yer) {
  assert.ok(x && typeof x === 'object', yer + ': metin nesnesi');
  DILLER.forEach((l) => assert.ok(typeof x[l] === 'string' && x[l].trim().length > 1, yer + ': ' + l + ' eksik'));
  assert.ok(AR.test(x.ar), yer + ': Arapça metin Arap harfi içermiyor');
  assert.ok(!AR.test(x.tr) && !AR.test(x.en), yer + ': tr/en içinde Arap harfi');
}

test('sürüm dosyası güncel (www/surum.js = package.json + release-notes.json)', () => {
  execFileSync(process.execPath, [path.join(ROOT, 'tools', 'surum.js'), '--check'], { stdio: 'pipe' });
  const pkg = require('../package.json');
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  const notes = require('../release-notes.json');
  assert.ok(notes[pkg.version], 'release-notes.json: bu sürümün notu yok');
  DILLER.forEach((l) => assert.strictEqual(notes[l], notes[pkg.version][l], 'üst düzey not = sürüm notu (' + l + ')'));
});

test('arayüz metinleri: tr / en / ar aynı anahtarlar ve aynı yer tutucular', () => {
  const k = Object.keys(M.tr).sort();
  assert.ok(k.length > 100);
  DILLER.forEach((l) => assert.deepStrictEqual(Object.keys(M[l]).sort(), k, l + ': anahtarlar farklı'));
  k.forEach((key) => {
    DILLER.forEach((l) => assert.ok(typeof M[l][key] === 'string' && M[l][key].length, key + ' (' + l + ') boş'));
    const ph = (s) => (s.match(/\{[a-z]+\}/g) || []).sort().join();
    assert.strictEqual(ph(M.en[key]), ph(M.tr[key]), key + ': en yer tutucuları');
    assert.strictEqual(ph(M.ar[key]), ph(M.tr[key]), key + ': ar yer tutucuları');
    assert.ok(AR.test(M.ar[key]), key + ': Arapça metin Arap harfi içermiyor');
  });
});

test('arayüz dosyaları: kullanılan metin anahtarları tanımlı', () => {
  const src = ['app.js', 'antet.js', 'zeka.js', 'onizle.js', 'esitle.js', 'wifi.js', 'kabuk.js'].map((f) => fs.readFileSync(path.join(ROOT, 'www', f), 'utf8')).join('\n');
  const used = new Set((src.match(/'ac\.[a-zA-Z0-9.]+'/g) || []).map((s) => s.slice(1, -1)).filter((s) => !/\.$/.test(s)));
  const eksik = Array.from(used).filter((key) => !M.tr[key] && !/^ac\.(nav|durum|ceviri|l\.f|l\.onizle|e\.ekle|e\.kaldir|a\.vars|a\.mod|sy\.kaydet|wf\.kaydet|ai\.kaydet|cikti|b\.g)$/.test(key) && !/^ac\.(cikti|nav|l\.f|a\.mod|b\.g)\./.test(key.replace(/\.[^.]+$/, '.x')) );
  assert.deepStrictEqual(eksik, [], 'tanımsız metin anahtarı');
  ['raporlar', 'yeni', 'ayarlar'].forEach((p) => assert.ok(M.tr['ac.nav.' + p], 'menü: ' + p));
  ['hepsi', 'karar', 'arsiv'].forEach((p) => assert.ok(M.tr['ac.l.f.' + p], 'süzgeç: ' + p));
  ['tam', 'ust'].forEach((p) => assert.ok(M.tr['ac.a.mod.' + p], 'antet yerleşimi: ' + p));
});

test('Wi-Fi taşıyıcısı: özel adres süzgeci', () => {
  const lan = require('../lan.js');
  ['10.0.0.5', '172.16.4.1', '172.31.255.254', '192.168.1.20', '169.254.10.1', '::ffff:192.168.1.7'].forEach((ip) => assert.ok(lan.ozelAdres(ip), ip));
  ['8.8.8.8', '172.32.0.1', '127.0.0.1', '192.169.1.1', '1.2.3', 'abc', '', '999.1.1.1'].forEach((ip) => assert.ok(!lan.ozelAdres(ip), ip));
  assert.ok(lan.ozelAdres('127.0.0.1', true));
  assert.ok(lan.yayinAdresleri().includes('255.255.255.255'));
});

test('Wi-Fi taşıyıcısı: iki bilgisayar aynı kodla veri alışverişi yapar, yanlış kod reddedilir', async () => {
  const lan = require('../lan.js');
  const sahte = () => ({ app: { on() {}, getPath: () => os.tmpdir() }, ipcMain: null });
  const dir = (n) => fs.mkdtempSync(path.join(os.tmpdir(), 'ac-lan-' + n + '-'));
  const A = lan.install(Object.assign(sahte(), { dir: dir('a'), httpPort: 41862, udp: false, yerelAdres: true }));
  const B = lan.install(Object.assign(sahte(), { dir: dir('b'), httpPort: 41863, udp: false, yerelAdres: true }));
  const C = lan.install(Object.assign(sahte(), { dir: dir('c'), httpPort: 41864, udp: false, yerelAdres: true }));
  try {
    assert.throws(() => A.ayar({ acik: true, kod: '123' }), /KOD/, 'kısa kod reddedilir');
    assert.strictEqual(A.ayar({ acik: true, kod: 'ortak-kod-1', ad: 'A' }).acik, true);
    B.ayar({ acik: true, kod: 'ortak-kod-1', ad: 'B' });
    C.ayar({ acik: true, kod: 'baska-kod-9', ad: 'C' });
    await new Promise((r) => setTimeout(r, 300));
    const snap = { app: 'atolye-cikis-raporu', kimden: A.durum().id, ad: 'A', kayit: [{ id: 'r1', ucak: 'Deneme', updatedAt: '2026-01-01T00:00:00.000Z' }] };
    A.yayinla(JSON.stringify(snap));
    const st = await B.ekle('127.0.0.1:41862');
    assert.strictEqual(st.esler.length, 1); assert.strictEqual(st.esler[0].ad, 'A');
    const got = await B.cek(st.esler[0].id);
    assert.deepStrictEqual(got, snap, 'eşin anlık görüntüsü aynen gelir');
    await B.gonder(st.esler[0].id, JSON.stringify(Object.assign({}, snap, { kimden: B.durum().id, ad: 'B' })));
    const inbox = A.gelen();
    assert.strictEqual(inbox.length, 1); assert.strictEqual(inbox[0].ad, 'B');
    assert.strictEqual(A.gelen().length, 0, 'gelen kutusu alınınca boşalır');
    await assert.rejects(() => C.ekle('127.0.0.1:41862'), /KOD/, 'farklı kodlu bilgisayar bağlanamaz');
    await assert.rejects(() => B.ekle('8.8.8.8'), /IP/, 'özel ağ dışındaki adres reddedilir');
    await assert.rejects(() => B.gonder(st.esler[0].id, JSON.stringify({ app: 'baska', kayit: [] })), /HTTP_400/, 'başka uygulamanın paketi reddedilir');
    assert.ok(!JSON.stringify(A.durum()).includes('ortak-kod-1'), 'durum eşleşme kodunu açığa çıkarmaz');
  } finally { A.durdur(); B.durdur(); C.durdur(); }
});

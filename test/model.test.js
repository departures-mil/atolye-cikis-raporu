// Atölye Çıkış Raporu — veri modeli testleri (www/model.js): başlıklar, modüller, belge modeli, A4 HTML, metin ayıklayıcı.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const M = require('../www/model.js');
const AR = /[؀-ۿ]/;

function ornek(ayar) {
  const r = M.yeniRapor(ayar || {}, { no: '2026-001', tarih: '2026-11-29' });
  r.ucak = 'Deneme Hava Aracı'; r.sorumlu = 'Deneme Sorumlu';
  r.moduller.seri.satir = [{ ad: 'Gövde', no: 'GV-1' }, { ad: '', no: '' }];
  r.moduller.degisen.satir = [{ ad: 'Pervane', pn: 'PRP-1045', sn: '', adet: '2', not: '' }];
  r.moduller.kirik.satir = [{ ad: 'İniş takımı', pn: '', sn: '', adet: '', not: 'Sert iniş' }];
  return r;
}

test('varsayılan başlıklar ve sabit metinler üç dilde eksiksiz', () => {
  [M.BASLIK, M.SABIT].forEach((G) => Object.keys(G).forEach((k) => {
    M.DILLER.forEach((l) => assert.ok(typeof G[k][l] === 'string' && G[k][l].trim(), k + ': ' + l + ' eksik'));
    assert.ok(AR.test(G[k].ar), k + ': Arapça metin Arap harfi içermiyor');
    assert.ok(!AR.test(G[k].tr) && !AR.test(G[k].en), k + ': tr/en içinde Arap harfi');
  }));
  ['ucak', 'seri', 'degisen', 'kirik', 'yanik', 'eksik', 'karar'].forEach((k) => assert.ok(M.BASLIK[k], 'istenen başlık: ' + k));
  assert.strictEqual(M.BASLIK.karar.tr, 'Şirkete gönderilmesine karar verildi');
});

test('yeni rapor: istenen modüller açık, not kapalı; numara sırası', () => {
  const r = M.yeniRapor({ sorumlu: 'A' });
  ['seri', 'degisen', 'kirik', 'yanik', 'eksik', 'karar'].forEach((id) => assert.strictEqual(r.moduller[id].acik, true, id));
  assert.strictEqual(r.moduller.not.acik, false);
  assert.strictEqual(r.moduller.karar.isaretli, false);
  assert.strictEqual(r.sorumlu, 'A');
  assert.strictEqual(M.siradakiNo([], 2026), '2026-001');
  assert.strictEqual(M.siradakiNo([{ no: '2026-007' }, { no: '2025-099' }, { no: 'serbest' }], 2026), '2026-008');
  assert.strictEqual(M.yeniRapor({ varsayilan: { eksik: false, not: true } }).moduller.eksik.acik, false, 'ayarlardan kapatılan başlık yeni raporda kapalı gelir');
  assert.strictEqual(M.yeniRapor({ varsayilan: { eksik: false, not: true } }).moduller.not.acik, true);
});

test('başlık adları ayarlardan değişir; boş bırakılan dil varsayılana döner', () => {
  const ayar = { baslik: { kirik: { tr: 'Hasarlı Parçalar' }, karar: { en: 'Returned to manufacturer' } } };
  assert.strictEqual(M.baslik(ayar, 'kirik', 'tr'), 'Hasarlı Parçalar');
  assert.strictEqual(M.baslik(ayar, 'kirik', 'en'), M.BASLIK.kirik.en);
  assert.strictEqual(M.baslik(ayar, 'karar', 'en'), 'Returned to manufacturer');
  const m = M.belgeModeli(ornek(ayar), ayar, 'tr');
  assert.ok(m.bolum.some((b) => b.baslik === 'Hasarlı Parçalar'));
});

test('özel başlık: eklenir, karar en sonda kalır, belgeye girer', () => {
  const ayar = { ozel: [{ id: 'ozabc123', ad: { tr: 'Sökülen Parçalar', en: 'Removed Parts' } }] };
  const ids = M.moduller(ayar).map((m) => m.id);
  assert.ok(ids.includes('ozabc123'));
  assert.strictEqual(ids[ids.length - 1], 'karar');
  const r = ornek(ayar); r.moduller.ozabc123.satir = [{ ad: 'Kamera', pn: '', sn: '', adet: '1', not: '' }];
  const m = M.belgeModeli(r, ayar, 'en');
  assert.ok(m.bolum.some((b) => b.baslik === 'Removed Parts' && b.satir.length === 1));
  assert.strictEqual(M.baslik(ayar, 'ozabc123', 'ar'), 'Sökülen Parçalar', 'çevirisi yazılmamış dil Türkçe adı kullanır');
});

test('belge modeli: kapalı modül ve boş sütun belgeye girmez, boş satır atılır', () => {
  const r = ornek(); r.moduller.eksik.acik = false;
  const m = M.belgeModeli(r, {}, 'tr');
  assert.deepStrictEqual(m.bolum.map((b) => b.id), ['seri', 'degisen', 'kirik', 'yanik', 'karar']);
  assert.strictEqual(m.rtl, false);
  const seri = m.bolum[0], deg = m.bolum[1], kir = m.bolum[2], yan = m.bolum[3];
  assert.strictEqual(seri.satir.length, 1, 'boş satır atılır');
  assert.deepStrictEqual(deg.kolon.map((c) => c.k), ['sira', 'ad', 'pn', 'adet'], 'doldurulmamış S/N ve açıklama sütunu yok');
  assert.deepStrictEqual(kir.kolon.map((c) => c.k), ['sira', 'ad', 'not']);
  assert.deepStrictEqual(deg.satir[0], ['1', 'Pervane', 'PRP-1045', '2']);
  assert.strictEqual(yan.satir.length, 0); assert.strictEqual(yan.bos, 'Kayıt yok');
  assert.deepStrictEqual(m.ust.map((u) => u[1]), ['2026-001', '29.11.2026', 'Deneme Hava Aracı', 'Deneme Sorumlu']);
  const k = m.bolum[4];
  assert.strictEqual(k.tur, 'karar'); assert.strictEqual(k.isaretli, false); assert.strictEqual(k.metin, 'Şirkete gönderilmesine karar verildi');
});

test('belge modeli: Arapça sağdan sola; çeviri yalnız serbest metne uygulanır, kodlara dokunmaz', () => {
  const r = ornek(); r.moduller.karar.isaretli = true;
  const cev = (x) => ({ 'Pervane': 'المروحة', 'PRP-1045': 'YANLIS', 'Gövde': 'الهيكل' }[x] || x);
  const m = M.belgeModeli(r, {}, 'ar', cev);
  assert.strictEqual(m.rtl, true);
  assert.strictEqual(m.baslik, M.BASLIK.belge.ar);
  const deg = m.bolum.find((b) => b.id === 'degisen');
  assert.deepStrictEqual(deg.satir[0], ['1', 'المروحة', 'PRP-1045', '2']);
  assert.strictEqual(m.bolum.find((b) => b.id === 'karar').isaretli, true);
  assert.deepStrictEqual(M.cevrilecekler(r, {}), ['Deneme Hava Aracı', 'Gövde', 'Pervane', 'İniş takımı', 'Sert iniş']);
});

test('A4 HTML: yön, antet yerleşimi, kaçış', () => {
  const r = ornek(); r.ucak = '<b>x</b> & "y"'; r.moduller.karar.isaretli = true;
  const tr = M.belgeHtml(M.belgeModeli(r, {}, 'tr'), {});
  assert.ok(tr.includes('dir="ltr"') && tr.includes('&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;') && !tr.includes('<b>x</b>'));
  assert.ok(tr.includes('class="kar var"'), 'işaretli karar vurgulanır');
  assert.ok(!tr.includes('class="ant'), 'antetsiz belgede görsel yok');
  const ar = M.belgeHtml(M.belgeModeli(r, {}, 'ar'), { antet: { mod: 'tam', img: 'data:image/png;base64,AAAA', ust: 52, alt: 31, yan: 20 } });
  assert.ok(ar.includes('dir="rtl"') && ar.includes('class="ant tam"'));
  assert.ok(ar.includes('.bu{height:52mm}') && ar.includes('.ba{height:31mm}') && ar.includes('padding:0 20mm'), 'içerik antet boşluklarının arasına yazılır');
  const bant = M.yerlesim({ mod: 'ust', img: 'x', ustY: 30, altImg: 'y', altY: 15 });
  assert.strictEqual(bant.ust, 38); assert.strictEqual(bant.alt, 21);
  assert.deepStrictEqual(M.yerlesim(null), { mod: 'yok', ust: 20, alt: 18, yan: 18 });
  assert.strictEqual(M.yerlesim({ mod: 'tam', img: 'x', ust: 999, alt: -5 }).ust, 150, 'boşluklar sınırlanır');
});

test('düzelt: dışarıdan gelen kayıt temizlenir, silme işareti korunur', () => {
  assert.strictEqual(M.duzelt(null), null); assert.strictEqual(M.duzelt({}), null);
  const d = M.duzelt({ id: 7, tarih: 'bozuk', ucak: 5, moduller: { degisen: { acik: 1, satir: [{ ad: 3 }, null, 'x'] }, karar: { acik: true, isaretli: 'evet' }, not: { acik: 0, metin: 9 }, x: 'bozuk' } });
  assert.strictEqual(d.id, '7'); assert.match(d.tarih, /^\d{4}-\d{2}-\d{2}$/); assert.strictEqual(d.ucak, '5');
  assert.deepStrictEqual(d.moduller.degisen, { acik: true, satir: [{ ad: '3' }] });
  assert.deepStrictEqual(d.moduller.karar, { acik: true, isaretli: true });
  assert.deepStrictEqual(d.moduller.not, { acik: false, metin: '9' });
  assert.ok(!d.moduller.x);
  const sil = { id: 'a', deleted: true, updatedAt: 'z' }; assert.strictEqual(M.duzelt(sil), sil);
});

test('metinden parça satırı: ayrılmış sütunlar ve düz cümle', () => {
  const s = M.satirAyikla('Pervane; PRP-1045; ; 2\n- Sol kanat servosu P/N: SV-220 S/N: 88213\n\n2) Batarya x3 - şişmiş\nİniş takımı\t\t\t1\tkırık\nKonnektör | 4\n3 adet vida');
  assert.deepStrictEqual(s[0], { ad: 'Pervane', pn: 'PRP-1045', sn: '', adet: '2', not: '' });
  assert.deepStrictEqual(s[1], { ad: 'Sol kanat servosu', pn: 'SV-220', sn: '88213', adet: '', not: '' });
  assert.deepStrictEqual(s[2], { ad: 'Batarya', pn: '', sn: '', adet: '3', not: 'şişmiş' });
  assert.deepStrictEqual(s[3], { ad: 'İniş takımı', pn: '', sn: '', adet: '1', not: 'kırık' });
  assert.deepStrictEqual(s[4], { ad: 'Konnektör', pn: '', sn: '', adet: '4', not: '' });
  assert.deepStrictEqual(s[5], { ad: 'vida', pn: '', sn: '', adet: '3', not: '' });
  assert.strictEqual(s.length, 6);
  assert.deepStrictEqual(M.satirAyikla('  \n\n'), []);
});

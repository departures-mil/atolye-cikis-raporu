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
  assert.deepStrictEqual(deg.kolon.map((c) => c.k), ['sira', 'ad', 'adet'], 'P/N ve S/N varsayılan pasif; doldurulmamış açıklama sütunu yok');
  assert.deepStrictEqual(seri.kolon.map((c) => c.k), ['sira', 'no'], 'Seri Numaraları bölümünde yalnız seri numarası');
  assert.deepStrictEqual(kir.kolon.map((c) => c.k), ['sira', 'ad', 'not']);
  assert.deepStrictEqual(deg.satir[0], ['1', 'Pervane', '2']);
  assert.strictEqual(yan.satir.length, 0); assert.strictEqual(yan.bos, 'Kayıt yok');
  assert.deepStrictEqual(m.ust.map((u) => u[1]), ['2026-001', '29.11.2026', 'Deneme Hava Aracı'], 'sorumlu satırı varsayılan kapalı');
  assert.strictEqual(m.baslik, '', 'belge başlığı varsayılan olarak çıktıda yok');
  assert.deepStrictEqual(m.alan, { tarih: '29/11/2026', sorumlu: null });
  const k = m.bolum[4];
  assert.strictEqual(k.tur, 'karar'); assert.strictEqual(k.isaretli, false); assert.strictEqual(k.metin, 'Şirkete gönderilmesine karar verildi');
});

test('belge modeli: Arapça sağdan sola; çeviri yalnız serbest metne uygulanır, kodlara dokunmaz', () => {
  const r = ornek(); r.moduller.karar.isaretli = true;
  const cev = (x) => ({ 'Pervane': 'المروحة', 'PRP-1045': 'YANLIS', 'Gövde': 'الهيكل' }[x] || x);
  const m = M.belgeModeli(r, {}, 'ar', cev);
  assert.strictEqual(m.rtl, true);
  assert.strictEqual(m.belgeAdi, M.BASLIK.belge.ar);
  assert.strictEqual(M.belgeModeli(r, { duzen: { surum: 3, belgeGoster: true } }, 'ar').baslik, M.BASLIK.belge.ar, 'Ayarlar\'dan açılınca başlık çıktıda');
  const deg = m.bolum.find((b) => b.id === 'degisen');
  assert.deepStrictEqual(deg.satir[0], ['1', 'المروحة', '2']);
  assert.strictEqual(m.bolum.find((b) => b.id === 'karar').isaretli, true);
  assert.deepStrictEqual(M.cevrilecekler(r, {}), ['Pervane', 'İniş takımı', 'Sert iniş'], 'pasif sütundaki metin çevrilmez; adlar ayrı');
  assert.deepStrictEqual(M.cevrilecekAdlar(r, {}), [], 'uçak ve kişi adları çevrilmez');
  assert.strictEqual(M.belgeModeli(r, {}, 'ar', () => 'YANLIS').ust.find((u) => u[2] === 'ucak')[1], 'Deneme Hava Aracı', 'uçak adı yazıldığı gibi');
  const pn = { duzen: { bolum: [{ id: 'degisen', kolon: [{ id: 'pn', aktif: true }] }] } };
  assert.deepStrictEqual(M.belgeModeli(r, pn, 'ar', cev).bolum.find((b) => b.id === 'degisen').satir[0], ['1', 'PRP-1045', 'المروحة', '2'], 'açılan kod sütunu çevrilmez; kayıtlı sütun sırası önce');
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
  assert.deepStrictEqual(M.yerlesim(null), { mod: 'yok', ust: 20, ust2: 20, alt: 18, yan: 18 });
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

test('rapor düzeni: sıra, aktif/pasif, yeni madde, eski ayarların taşınması', () => {
  const D0 = M.duzen({});
  assert.deepStrictEqual(D0.bilgi.map((b) => b.id), ['raporNo', 'tarih', 'ucak', 'sorumlu']);
  assert.deepStrictEqual(D0.bolum.map((b) => b.id), ['seri', 'degisen', 'kirik', 'yanik', 'eksik', 'not', 'karar']);
  assert.ok(D0.bolum.every((b) => b.yerlesik));
  const duzen = {
    bilgi: [{ id: 'ucak', aktif: true }, { id: 'kuyruk', tur: 'metin', aktif: true, ad: { tr: 'Kuyruk No', en: 'Tail No.' } }, { id: 'raporNo', aktif: false }, { id: 'tarih', aktif: true }],
    bolum: [
      { id: 'eksik', aktif: true, kolon: [{ id: 'not', aktif: true }, { id: 'ad', aktif: true }, { id: 'kmz', tur: 'kod', aktif: true, ad: { tr: 'Kutu No' } }, { id: 'adet', aktif: false }] },
      { id: 'kirik', aktif: false },
      { id: 'oz1', tur: 'isaret', aktif: true, yeni: true, ad: { tr: 'Yeniden test edilecek' } },
      { id: 'karar', aktif: true }
    ]
  };
  const D = M.duzen({ duzen });
  assert.deepStrictEqual(D.bilgi.map((b) => b.id), ['ucak', 'kuyruk', 'raporNo', 'tarih', 'sorumlu'], 'kayıtlı sıra; kayıtta olmayan yerleşik sona');
  assert.deepStrictEqual(D.bolum.slice(0, 4).map((b) => b.id), ['eksik', 'kirik', 'oz1', 'karar']);
  assert.deepStrictEqual(D.bolum.find((b) => b.id === 'eksik').kolon.map((c) => c.id), ['not', 'ad', 'kmz', 'adet', 'pn', 'sn']);
  assert.strictEqual(D.bolum.find((b) => b.id === 'oz1').yerlesik, false);
  const r = M.yeniRapor({ duzen }, { no: '2026-009', tarih: '2026-11-29' });
  assert.ok(!r.moduller.kirik, 'pasif bölüm yeni rapora girmez');
  assert.strictEqual(r.moduller.oz1.isaretli, false);
  r.ucak = 'A'; r.bilgi.kuyruk = 'TC-14';
  r.moduller.eksik.satir = [{ ad: 'GPS', not: 'kayıp', kmz: 'K-7', adet: '9' }];
  r.moduller.oz1.isaretli = true; r.moduller.karar.isaretli = true;
  r.moduller.kirik = { acik: true, satir: [{ ad: 'X' }] };
  const m = M.belgeModeli(r, { duzen }, 'tr');
  assert.deepStrictEqual(m.ust.map((u) => u.slice(0, 2)), [['Uçak Adı', 'A'], ['Kuyruk No', 'TC-14'], ['Tarih', '29.11.2026']], 'pasif Rapor No belgede yok, yeni alan yerinde');
  assert.deepStrictEqual(m.bolum.map((b) => b.id), ['eksik', 'oz1', 'karar', 'seri', 'degisen', 'yanik', 'not'].filter((id) => r.moduller[id] && r.moduller[id].acik));
  const ek = m.bolum[0];
  assert.deepStrictEqual(ek.kolon.map((c) => c.ad), ['Sıra', 'Açıklama', 'Parça Adı', 'Kutu No'], 'sütun sırası ve adları düzenden; pasif adet yok');
  assert.deepStrictEqual(ek.satir[0], ['1', 'kayıp', 'GPS', 'K-7']);
  assert.strictEqual(m.bolum[1].metin, 'Yeniden test edilecek');
  const h = M.belgeHtml(m, {});
  assert.strictEqual((h.match(/<h2>Karar<\/h2>/g) || []).length, 1, 'art arda işaret kutuları tek Karar başlığı altında');
  assert.strictEqual(M.maddeAd(D.bilgi[1], 'ar'), 'Kuyruk No', 'çevrilmemiş dil başka dildeki adı kullanır');
  const y = M.duzenYalin(D);
  assert.ok(!JSON.stringify(y).includes('yerlesik'));
  assert.deepStrictEqual(M.duzen({ duzen: y }).bolum.map((b) => b.id), D.bolum.map((b) => b.id), 'yalın biçim aynı düzeni verir');
  const eski = M.duzen({ baslik: { kirik: { tr: 'Hasarlı' } }, ozel: [{ id: 'ozx', ad: { tr: 'Sökülen' } }], varsayilan: { eksik: false } });
  assert.strictEqual(M.maddeAd(eski.bolum.find((b) => b.id === 'kirik'), 'tr'), 'Hasarlı');
  assert.strictEqual(eski.bolum.find((b) => b.id === 'eksik').yeni, false);
  assert.deepStrictEqual(eski.bolum.map((b) => b.id).slice(-3), ['ozx', 'not', 'karar'], 'v1.0.0 özel başlığı nottan önce');
});

test('antet: ilk sayfaya özel bölüm', () => {
  const a = { mod: 'tam', img: 'data:image/png;base64,AA', imgDiger: 'data:image/png;base64,BB', imgIlk: 'data:image/png;base64,CC', ust: 80, alt: 20, yan: 18, ilk: true, ilkBas: 40, ilkSon: 74 };
  const Y = M.yerlesim(a);
  assert.deepStrictEqual(Y.ilk, { bas: 40, son: 74 }); assert.strictEqual(Y.ust, 80); assert.strictEqual(Y.ust2, 44);
  const h = M.belgeHtml(M.belgeModeli(M.yeniRapor({}), {}, 'ar'), { antet: a });
  assert.ok(h.includes('.bu{height:44mm}'), 'sonraki sayfalarda içerik bölümün başından başlar');
  assert.ok(h.includes('class="ant tam"><img src="data:image/png;base64,BB"'), 'her sayfada bölümü silinmiş antet');
  assert.ok(h.includes('class="ilk" style="height:36mm') && h.includes('src="data:image/png;base64,CC"') && h.includes('top:-4mm;height:34mm'), 'bölüm yalnız ilk sayfada, yerinde');
  assert.strictEqual(M.yerlesim(Object.assign({}, a, { ilk: false })).ust2, 80);
  assert.ok(!M.yerlesim(Object.assign({}, a, { ilkBas: 90, ilkSon: 95 })).ilk, 'içerik alanının altındaki bölüm yok sayılır');
});

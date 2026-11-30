# Atölye Çıkış Raporu — çalışma notları

- Amaç: ürün bakım atölyesinden çıkarken durumunu takip eden denetleme sorumlusunun raporu (denetleme sorumlusu ↔ bakım atölyesi).
  Atölyeye kabul kaydı, teslim alan kişi, imza alanı ve fotoğraf YOKTUR (kullanıcı istemedi).
- Yapı: Electron (`main.js`, `preload.js`, `lan.js`, `belge.js`) + düz JS arayüz (`www/`). `cekirdek/` ve `www/cekirdek/` ortak çekirdeğin kopyasıdır
  (değiştirmeyin; ortak-cekirdek'ten kopyalanır, sürüm `cekirdek/VERSION`). `www/lib/` pdf.js'in kopyasıdır (önizleme ve PDF antet).
- `www/model.js`: başlık varsayılanları (tr/en/ar), modüller, belge modeli, A4 HTML, metin ayıklayıcı — arayüzden bağımsız, Node testleri kullanır.
  PDF = bu HTML'in gizli pencerede `printToPDF` çıktısı (önizleme aynı PDF'tir). DOCX = aynı modelden `belge.js` (`docx` kitaplığı).
- Rapor düzeni (`ortak.duzen`, `model.js` → `duzen()`): bilgi alanları, bölümler (liste / metin / işaret kutusu) ve liste sütunları Ayarlar → Rapor düzeni'nden
  eklenir / kaldırılır, sıralanır, aktif / pasif yapılır, üç dilde adlandırılır. Yerleşik maddeler kaldırılmaz, pasif yapılır; pasif madde ekranda ve belgede
  görünmez, verisi silinmez. P/N, S/N ve Seri Numaraları'ndaki "Tanım" varsayılan pasiftir (kullanıcı isteği). Bölümler ayrıca rapor başına açılıp kapatılır
  (`rapor.moduller[id].acik`). v1.0.0 ayarları (`ortak.baslik`, `ortak.ozel`, `ortak.varsayilan`) ilk okumada düzene taşınır. Ortak ayar `_ayar` kimlikli
  tek kayıt olarak raporlarla birlikte eşitlenir.
- Antet: görsel / PDF / Word kabul edilir, bu bilgisayarda PNG olarak saklanır (`%APPDATA%\AtolyeCikisRaporu\antetler`), eşitlenmez.
  Word antet (şablon): rapor şablonun İÇİNE yazılır (`belge.js` → `sablonaYaz`): üstbilgi/altbilgi her sayfada, şablon gövdesi (besmele, tarih,
  "raporu hazırlayan", başlık) yalnız 1. sayfada; tarih / hazırlayan içerik denetimleri (ReportDate / ReportAuthor) rapordan doldurulur, alan kapalıysa
  satırı kaldırılır. PDF ve önizleme bu Word belgesinden LibreOffice / Word ile üretilir (`belge:docxPdf`); çevirici yoksa görsel yoluna düşülür.
  Tam sayfa antette içerik alanı kendiliğinden ölçülür (`antet.js` → `tamSayfaBosluk`). İlk sayfaya özel bölüm (besmele ve altındaki satırlar gibi;
  `antet.ilk / ilkBas / ilkSon`) ayırıcı çizgiye göre bulunur (`ilkSayfaBul`): PDF'te akış içinde yalnız 1. sayfada, Word'de "ilk sayfa farklı" üstbilgi. Word antet: DOCX çıktısı şablonun üzerine yazılır;
  PDF için görünüm LibreOffice ya da Word ile çıkarılır, ikisi de yoksa üstbilgi/altbilgi görselleri kullanılır.
- Veri: `%APPDATA%\AtolyeCikisRaporu\raporlar.json` (+ `.bak`) ve localStorage `fc.ac.durum`. Veri klasörünün adı `main.js` içinde sabittir ve ASLA değişmez.
  Gerçek rapor, kişi adı ya da antet depoya girmez; testlerdeki adlar uydurma örneklerdir.
- Sürüm tek kaynak: `package.json` → `node tools/surum.js X.Y.Z`. Her sürümde `release-notes.json`'a hem `"X.Y.Z"` anahtarı hem üst düzey tr/en/ar yazılır.
- Kurallar: masaüstü yalnız kurulumlu (NSIS), taşınabilir yok, APK yok; her açılış tam ekran; Ayarlar'ın sonunda "Admin ile iletişim"; yapay zekâ ve
  eşitleme kullanıcının kendi hesabıyla (kendi anahtarı, kendi özel GitHub deposu); Firebase yok; güncelleme GitHub Releases + FCD1 yama.
- Eşitleme kuralı: hiçbir kayıt silinmez / üstüne yazılmaz (`FC.lanMerge`); kaybeden hal çakışma yedeğine düşer. Rapor "silme" = arşivleme.
- Terimler resmî havacılık bakım dilindedir (tr/en/ar); çeviri sözlüğü `www/zeka.js` → `TERIM`.
- Otomatik çeviri (kullanıcı isteği: "her şeyi çevir"): rapor ekranı girdileri arayüz dilinde, önizleme / PDF / Word rapor dilinde gösterilir. Çeviriler raporda
  `r.ceviri[dil][kaynak]` olarak saklanır (eşitlenir) + yerel bellek. Kodlar çevrilmez; uçak ve kişi adları HİÇ çevrilmez (kullanıcı isteği). Girdiler genelde Türkçe ve Türkçe
  harfsiz büyük harfle yazılır ("OSD TELEF OLMUS"): harf/İngilizce sözcük yoksa kaynak dil Türkçe sayılır. Belge başlığı ve "Denetleme Sorumlusu"
  satırı varsayılan kapalı (düzen.surum 3 geçişi). Ayarlar → Rapor varsayılanları'ndan kapatılır.
- Test: `npm test`. Yayın: `node tools/surum.js X.Y.Z` + release-notes.json, main'e gönder → CI yeni sürümü kendiliğinden yayınlar.

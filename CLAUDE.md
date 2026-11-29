# Atölye Çıkış Raporu — çalışma notları

- Amaç: ürün bakım atölyesinden çıkarken durumunu takip eden denetleme sorumlusunun raporu (denetleme sorumlusu ↔ bakım atölyesi).
  Atölyeye kabul kaydı, teslim alan kişi, imza alanı ve fotoğraf YOKTUR (kullanıcı istemedi).
- Yapı: Electron (`main.js`, `preload.js`, `lan.js`, `belge.js`) + düz JS arayüz (`www/`). `cekirdek/` ve `www/cekirdek/` ortak çekirdeğin kopyasıdır
  (değiştirmeyin; ortak-cekirdek'ten kopyalanır, sürüm `cekirdek/VERSION`). `www/lib/` pdf.js'in kopyasıdır (önizleme ve PDF antet).
- `www/model.js`: başlık varsayılanları (tr/en/ar), modüller, belge modeli, A4 HTML, metin ayıklayıcı — arayüzden bağımsız, Node testleri kullanır.
  PDF = bu HTML'in gizli pencerede `printToPDF` çıktısı (önizleme aynı PDF'tir). DOCX = aynı modelden `belge.js` (`docx` kitaplığı).
- Başlıklar modülerdir: kayıt başına açılıp kapatılır (`rapor.moduller[id].acik`), adları Ayarlar → Başlıklar'dan üç dilde değişir (`ortak.baslik`),
  kullanıcı kendi parça listesi başlığını ekler (`ortak.ozel`). Bu ortak ayar `_ayar` kimlikli tek kayıt olarak raporlarla birlikte eşitlenir.
- Antet: görsel / PDF / Word kabul edilir, bu bilgisayarda PNG olarak saklanır (`%APPDATA%\AtolyeCikisRaporu\antetler`), eşitlenmez.
  Tam sayfa antette içerik alanı kendiliğinden ölçülür (`antet.js` → `tamSayfaBosluk`). Word antet: DOCX çıktısı şablonun üzerine yazılır;
  PDF için görünüm LibreOffice ya da Word ile çıkarılır, ikisi de yoksa üstbilgi/altbilgi görselleri kullanılır.
- Veri: `%APPDATA%\AtolyeCikisRaporu\raporlar.json` (+ `.bak`) ve localStorage `fc.ac.durum`. Veri klasörünün adı `main.js` içinde sabittir ve ASLA değişmez.
  Gerçek rapor, kişi adı ya da antet depoya girmez; testlerdeki adlar uydurma örneklerdir.
- Sürüm tek kaynak: `package.json` → `node tools/surum.js X.Y.Z`. Her sürümde `release-notes.json`'a hem `"X.Y.Z"` anahtarı hem üst düzey tr/en/ar yazılır.
- Kurallar: masaüstü yalnız kurulumlu (NSIS), taşınabilir yok, APK yok; her açılış tam ekran; Ayarlar'ın sonunda "Admin ile iletişim"; yapay zekâ ve
  eşitleme kullanıcının kendi hesabıyla (kendi anahtarı, kendi özel GitHub deposu); Firebase yok; güncelleme GitHub Releases + FCD1 yama.
- Eşitleme kuralı: hiçbir kayıt silinmez / üstüne yazılmaz (`FC.lanMerge`); kaybeden hal çakışma yedeğine düşer. Rapor "silme" = arşivleme.
- Terimler resmî havacılık bakım dilindedir (tr/en/ar); çeviri sözlüğü `www/zeka.js` → `TERIM`.
- Test: `npm test`. Yayın: `git tag vX.Y.Z && git push --tags` (ya da Actions → release → Run workflow, main).

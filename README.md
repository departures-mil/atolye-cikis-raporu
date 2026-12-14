# Atölye Çıkış Raporu

Bakım atölyesinden çıkan hava aracının durumunu denetleme sorumlusu için kaydeden ve antetli rapor üreten Windows masaüstü programı.
Türkçe, İngilizce ve Arapça (sağdan sola). Kurulumlu.

- **Rapor** — uçak adı, seri numaraları ve satır satır parça listeleri: değiştirilen, kırılan, yanan ve kullanılamaz, eksik veya kayıp parçalar
  (parça adı, parça numarası, seri numarası, adet, açıklama).
- **Modüler başlıklar** — gerekmeyen başlık kayıt sırasında rapordan kaldırılır (ör. kayıp parça yoksa). Başlık adları Ayarlar'dan üç dilde
  değiştirilir; kendi parça listesi başlığınızı ekleyebilirsiniz.
- **Karar** — ürün kabul edilemez durumdaysa sorumlu "Şirkete gönderilmesine karar verildi" kutusunu işaretler.
- **Antet** — görsel (PNG, JPG, WEBP, BMP, GIF, SVG), PDF ve Word (DOCX) antetler eklenir, biri varsayılan seçilir. İçerik alanı antetle
  çakışmayacak şekilde kendiliğinden ölçülür.
- **Çıktı** — önizlemeli PDF ve Word (DOCX), yazdırma. Rapor dili arayüz dilinden bağımsız seçilir.
- **Yapay zekâ** — rapor içeriğini rapor diline çevirme ve yapıştırılan metinden parça listesi doldurma: kendi anahtarınızla çevrim içi,
  anahtar ya da internet yokken çevrimdışı paket ve yerleşik ayıklayıcı.
- **Eşitleme** — kendi özel GitHub deponuz; internet yokken aynı ağdaki bilgisayarlar arasında Wi-Fi. Hiçbir kayıt silinmez ya da üstüne
  yazılmaz; çakışan eski hal yedeklenir.
- **Güncelleme** — uygulama içinden tek tuşla; yalnızca değişen kısımlar iner (yama), olmazsa tam dosyaya geçer.

Raporlar ve antetler bu depoya girmez: yalnız kullanıcının bilgisayarında (`%APPDATA%\AtolyeCikisRaporu`) durur.

## Kurulum

[Releases](https://github.com/departures-mil/atolye-cikis-raporu/releases/latest) sayfasından `AtolyeCikisRaporu-<sürüm>-win-setup.exe`
dosyasını indirip açın. Sonraki sürümler programın içinden gelir.

## Geliştirme

```
npm ci
npm start          # geliştirme penceresi
npm test           # model, belge ve dil testleri, Wi-Fi taşıyıcısı, Electron uçtan uca testi
```

## Windows sürümü yayınlama

Değişiklikleri önce main dalına kaydedin. Aynı sürümü iki yerden başlatmayın.

### GitHub üzerinden

[Actions → Sürüm hazırla ve yayınla](../../actions/workflows/yayin.yml) ekranında Run workflow ile main dalını seçin.
Yeni sürüm numarasını ve Türkçe notu girin. Diğer diller boşsa Türkçe not kullanılır.
Yayın kutusu kapalıyken yalnızca hazırlık denenir. Yayın için kutuyu işaretleyip çalıştırın.

### Laptop veya Codex üzerinden

Güncel, temiz main dalında Node.js 22 ile çalıştırın. Örnekteki sürümü ve notları değiştirin.

```sh
git pull --ff-only
node tools/yayin.js 1.0.6 "Türkçe not" "English note" "ملاحظات"
git diff --stat
git add package.json package-lock.json release-notes.json www/surum.js
git commit -m "v1.0.6"
git push origin main
```

İki yöntem de [release](../../actions/workflows/release.yml) sürecine bağlanır.
Testler ve Windows derlemesi başarılı olunca kurulum, uygulama ve güncelleme dosyaları GitHub Releases alanına yüklenir.
Sürüm main dalına yazıldığı halde release başlamadıysa release ekranından Run workflow ile main dalını seçin.
Yayımlanan sürümü tekrar kullanmayın. Merkezi depo kayıtlı sürümleri saatlik olarak eşitler.

Ortak çekirdek (`cekirdek/`, `www/cekirdek/`) [ortak-cekirdek](https://github.com/departures-mil/ortak-cekirdek) deposundan
kopyalanır; burada değiştirilmez. Sürümü `cekirdek/VERSION` dosyasındadır.

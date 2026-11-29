/* Atölye Çıkış Raporu — ortak çekirdek kabuğu (www/cekirdek/fc-core.js).
   Burada: çekirdeğin başlatılması, sağ üst sıra (Duyuru · Asistan · Eşitle · Wi-Fi · Güncelle · Tema · Dil | Küçült · Orta · Tam ekran · Kapat),
   ayarlar düzeni (Admin ile iletişim EN SON), Kullanım Limitleri, ilk açılış sihirbazı, "neler yeni", duyurular, çökme raporu.
   En son yüklenir; app.js / antet.js / zeka.js / onizle.js / esitle.js / wifi.js window.AC'yi doldurmuştur. */
(function () {
  'use strict';
  var K = window.AC, ui = FC.ui;
  var APP = 'atolye-cikis-raporu', REPO = 'atolye-cikis-raporu';
  var REL = window.APP_RELEASE || { version: '0.0.0', notes: {} };
  var VER = REL.version;
  var OB = { firebase: false };   // bu program Firebase kullanmaz; yapay zekâ adımı çeviri ve metinden doldurma içindir (kullanıcının kendi anahtarı)
  var tb = null;

  window.__acErrors = [];
  window.addEventListener('error', function (e) { if (e && e.message) window.__acErrors.push(String(e.message)); });
  window.addEventListener('unhandledrejection', function (e) { window.__acErrors.push('rejection: ' + String(e && e.reason && (e.reason.message || e.reason))); });

  function usageCard() {
    // Firebase yok; yapay zekâ yalnız kullanıcının kendi anahtarıyla çalışır ve burada sayılır.
    var c = FC.usage.card({ firebase: false, providers: ['gemini', 'openai', 'anthropic', 'groq'] });
    c.appendChild(ui.el('div.notice.ok', { text: K.t('ac.kul.not') }));
    return c;
  }
  function buildSettings(grid, cards) {
    FC.settings.build(grid, { cards: cards.concat([usageCard()]), usage: false, about: { version: VER }, onboarding: OB });
  }
  function topbar() {
    if (tb) return;
    tb = FC.topbar.mount(document.getElementById('topbar'), {
      before: [FC.announcements.button()],
      sync: { state: 'off', onClick: function () { K.esitle.sync(true); } },
      lan: { state: 'off', onClick: function () { K.wifi.dialog(); } }
    });
  }
  K.kabuk = {
    buildSettings: buildSettings, version: VER,
    setSync: function (s) { if (tb) tb.setSync(s); },
    setLan: function (s) { if (tb) tb.setLan(s); }
  };

  async function start() {
    FC.init({ app: APP, repo: REPO, version: VER, setupChannel: 'win-setup', announcements: true, whatsnew: false, onboarding: false });
    await K.load();
    K.renderNav(); topbar(); K.render();
    var vb = document.getElementById('verBadge'); if (vb) vb.textContent = 'v' + VER;
    var sp = document.getElementById('splash'); if (sp) sp.remove();
    K.esitle.start(); K.wifi.start();
    window.__acHazir = true;
    var wn = FC.whatsnew.start({ version: VER, notes: function (v) { return v === VER ? REL.notes : null; } });
    if (!wn) setTimeout(function () { FC.onboarding.maybeStart(OB); }, 700);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

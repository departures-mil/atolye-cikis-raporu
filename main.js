// Atölye Çıkış Raporu — Electron ana süreç.
// Pencere, tam ekran açılış, sağ üst pencere düğmeleri, GitHub Releases güncellemesi (yama + tam dosya) ve ana süreç hata raporu
// ortak çekirdekten gelir (cekirdek/electron/fc-electron-main.js). Burada yalnız uygulamaya özgü IPC kalır:
// veri dosyası (raporlar.json), dosya kaydet/aç, belge üretimi ve antetler (belge.js), Wi-Fi eşitleme taşıyıcısı (lan.js) ve çevrimdışı yapay zekâ (cekirdek/yerel-zeka).
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

// Veri klasörü ASCII adla sabittir: %APPDATA%\AtolyeCikisRaporu (program adı "Atölye Çıkış Raporu" olsa da). Böylece yerel zekâ
// kitaplıkları ve model dosyaları Türkçe karakterli yoldan yüklenmek zorunda kalmaz. Bu ad ASLA değişmez (kayıtlar burada).
if (!app.commandLine.hasSwitch('user-data-dir')) app.setPath('userData', path.join(app.getPath('appData'), 'AtolyeCikisRaporu'));

const fc = require('./cekirdek/electron/fc-electron-main');
const lan = require('./lan');
const belge = require('./belge');

const WWW = path.join(__dirname, 'www');
const SMOKE = !!process.env.AC_SMOKE;
const DATA_FILE = () => path.join(app.getPath('userData'), 'raporlar.json');

// Tek kopya: ikinci açılış mevcut pencereyi öne getirir (iki pencerenin aynı veri dosyasına yazması önlenir)
const gotLock = SMOKE || app.requestSingleInstanceLock();
if (!gotLock) app.quit();
else app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

let win;
function createWindow() {
  win = new BrowserWindow(fc.windowOptions({
    minWidth: 1024, minHeight: 640,
    title: 'Atölye Çıkış Raporu',
    backgroundColor: '#070b14',
    icon: path.join(WWW, 'assets', 'icon.png'),
    // sandbox:false → preload ortak çekirdeğin fc-preload.js'ini require edebilir (contextIsolation açık kalır)
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: false }
  }));
  fc.install(win, { channel: 'win-app' });
  win.loadFile(path.join(WWW, 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); if (/^https:\/\//i.test(url)) shell.openExternal(url); } });
  if (SMOKE) smoke();
}

// Electron açılış testi (npm run test:electron): pencere yüklendi mi, çekirdek başladı mi, rapor listesi çizildi mi?
// AC_SHOT=<dosya.png> verilirse ekran görüntüsü de alınır; AC_SHOT_JS ile görüntüden önce arayüzde çalışacak kod verilebilir;
// AC_OUT=<klasör> verilirse arayüzün window.__acDosyalar'a koyduğu dosyalar (PDF, DOCX) o klasöre yazılır.
function smoke() {
  const out = (o) => { process.stdout.write('AC_SMOKE ' + JSON.stringify(o) + '\n'); };
  const consoleErrors = [];
  win.webContents.on('console-message', (e, level, message) => { if (level >= 3) consoleErrors.push(String(message).slice(0, 300)); });
  const fail = setTimeout(() => { out({ ok: false, error: 'timeout' }); app.exit(2); }, 150000);
  win.webContents.on('did-finish-load', () => {
    setTimeout(async () => {
      try {
        const js = process.env.AC_SHOT_JS_FILE ? fs.readFileSync(process.env.AC_SHOT_JS_FILE, 'utf8') : process.env.AC_SHOT_JS;
        if (js) { await win.webContents.executeJavaScript(js); await new Promise((r) => setTimeout(r, 900)); }
        const r = await win.webContents.executeJavaScript(`({
          fc: !!(window.FC && FC.updater && FC.topbar), host: window.FC && FC.host.kind, fcHost: !!window.fcHost, api: !!(window.electronAPI && window.electronAPI.lan),
          yz: !!window.fcYerelZeka, hazir: !!window.__acHazir, belge: !!(window.electronAPI && window.electronAPI.belge && window.electronAPI.antet), version: window.APP_RELEASE && APP_RELEASE.version, scheme: document.documentElement.dataset.scheme,
          topbar: !!document.querySelector('#topbar .topbar-actions'), winBtns: document.querySelectorAll('#topbar .win-controls button').length,
          nav: document.querySelectorAll('#nav .nav-item').length, liste: !!document.querySelector('.ac-liste'),
          title: document.title, errors: (window.__acErrors || []).slice(0, 5)
        })`);
        r.fullscreen = win.isFullScreen(); r.appVersion = app.getVersion(); r.userData = path.basename(app.getPath('userData'));
        r.errors = r.errors.concat(consoleErrors.filter((m) => !/net::|Failed to load resource|ERR_/.test(m)));
        if (process.env.AC_OUT) {   // test: arayüzün ürettiği dosyalar (window.__acDosyalar = {ad: base64}) diske yazılır
          const d = await win.webContents.executeJavaScript('window.__acDosyalar || {}');
          fs.mkdirSync(process.env.AC_OUT, { recursive: true });
          Object.keys(d).forEach((k) => fs.writeFileSync(path.join(process.env.AC_OUT, path.basename(k)), Buffer.from(String(d[k]), 'base64')));
        }
        if (process.env.AC_SHOT) { const img = await win.webContents.capturePage(); fs.writeFileSync(process.env.AC_SHOT, img.toPNG()); }
        clearTimeout(fail);
        out(Object.assign({ ok: r.fc && r.host === 'electron' && r.hazir && r.topbar && r.nav > 0 && r.liste && !r.errors.length }, r));
        app.exit(0);
      } catch (e) { out({ ok: false, error: String(e && e.message || e) }); app.exit(3); }
    }, 2500);
  });
}

app.whenReady().then(() => {
  if (!gotLock) return;
  lan.install({ app, ipcMain });
  belge.install({ app, ipcMain, dialog, shell, BrowserWindow, getWin: () => win });
  try { require('./cekirdek/yerel-zeka/fc-yerel-zeka-main').install({ app, ipcMain }); } catch (e) { console.error('yerel zeka', e && e.message); }
  createWindow();
  app.on('activate', () => { if (!win || win.isDestroyed()) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
// ana pencere kapanınca belge üretimi için açılmış gizli pencereler programı açık tutmasın

// ---- Veri dosyası (localStorage'a ek olarak diske de yazılır) ----
// Yazma atomiktir: önce .tmp, sonra yeniden adlandırma; önceki dosya .bak olarak kalır (veri asla yarım yazılmaz).
ipcMain.handle('data:load', () => {
  for (const f of [DATA_FILE(), DATA_FILE() + '.bak']) { try { const s = fs.readFileSync(f, 'utf8'); JSON.parse(s); return s; } catch (e) { /* sıradaki */ } }
  return null;
});
ipcMain.handle('data:save', (e, json) => {
  try {
    JSON.parse(json);
    const f = DATA_FILE(), tmp = f + '.tmp';
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(tmp, json, 'utf8');
    if (fs.existsSync(f)) { try { fs.copyFileSync(f, f + '.bak'); } catch (err) { /* önemli değil */ } }
    fs.renameSync(tmp, f);
    return true;
  } catch (err) { return false; }
});

// ---- Dosya kaydetme / açma (yedek, JSON metni) ----
ipcMain.handle('file:save', async (e, o) => {
  o = o || {};
  const r = await dialog.showSaveDialog(win, { defaultPath: String(o.name || 'yedek.json'), filters: o.filters || [{ name: 'JSON', extensions: ['json'] }] });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, String(o.text == null ? '' : o.text), 'utf8');
  return r.filePath;
});
ipcMain.handle('file:open', async (e, o) => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: (o && o.filters) || [{ name: 'JSON', extensions: ['json'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const st = fs.statSync(r.filePaths[0]);
  if (st.size > 40 * 1024 * 1024) return { name: path.basename(r.filePaths[0]), text: null };
  return { name: path.basename(r.filePaths[0]), text: fs.readFileSync(r.filePaths[0], 'utf8') };
});

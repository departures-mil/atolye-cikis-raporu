/* EŞİTLEME — kullanıcının KENDİ (özel) GitHub deposu üzerinden bilgisayarlar arası eşitleme.
   Depo düzeni: veri/raporlar.json (raporlar + başlık ayarları kaydı "_ayar"; kayıt başına bir satır, id sırasıyla).
   Birleştirme AC.birlestir → FC.lanMerge: hiçbir kayıt silinmez, üstüne yazılmaz; iki bilgisayarda farklı düzenlenen kaydın
   eskisi "çakışma yedekleri"ne düşer (Ayarlar → Veri ve yedek). Tek dosya, tek commit: GitHub Contents API (GET → birleştir → PUT, sha ile).
   Program sahibinin hesabı kullanılmaz; anahtar yalnız bu bilgisayarda (uygulama verisinde) durur. Wi-Fi eşitlemesi (wifi.js) aynı birleştiriciyi kullanır. */
(function () {
  'use strict';
  var K = window.AC, ui = FC.ui, el = ui.el, esc = ui.esc, icon = ui.icon, t = K.t;
  var API = 'https://api.github.com', DOSYA = 'veri/raporlar.json', VARSAYILAN_DEPO = 'atolye-cikis-raporu-veri';
  var running = null, lastErr = '', state = 'off', cards = [];

  function tr(s) { return String(s == null ? '' : s).trim(); }
  function gcfg() { var g = K.ayar().gh || {}; return { owner: tr(g.owner), repo: tr(g.repo), token: tr(g.token), branch: tr(g.branch) || 'main' }; }
  function configured() { var g = gcfg(); return !!(g.owner && g.repo && g.token); }
  function setState(s) { state = s; if (K.kabuk && K.kabuk.setSync) K.kabuk.setSync(s); }

  function u8ToB64(u8) { var s = '', CH = 0x8000; for (var i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH)); return btoa(s); }
  function b64ToU8(b) { var s = atob(String(b || '').replace(/\s/g, '')), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function strToB64(s) { return u8ToB64(new TextEncoder().encode(s)); }
  function b64ToStr(b) { return new TextDecoder().decode(b64ToU8(b)); }
  /* kararlı çıktı: id sırası, kayıt başına bir satır (git farkı okunur kalır) */
  function stable(list) { return '[\n' + list.slice().sort(function (a, b) { return String(a.id) < String(b.id) ? -1 : 1; }).map(function (x) { return JSON.stringify(x); }).join(',\n') + '\n]\n'; }

  async function gh(path, o) {
    o = o || {}; var g = gcfg();
    var r = await fetch(path.indexOf('http') === 0 ? path : API + path, {
      method: o.method || 'GET', cache: 'no-store',
      headers: Object.assign({ Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + g.token, 'X-GitHub-Api-Version': '2022-11-28' }, o.body ? { 'Content-Type': 'application/json' } : {}),
      body: o.body ? JSON.stringify(o.body) : undefined
    });
    var j = null; try { j = await r.json(); } catch (e) { }
    if (!r.ok) { var e2 = new Error((j && j.message) || ('HTTP ' + r.status)); e2.status = r.status; throw e2; }
    return j;
  }
  function repoPath() { var g = gcfg(); return '/repos/' + encodeURIComponent(g.owner) + '/' + encodeURIComponent(g.repo); }
  /* depo yoksa ÖZEL olarak oluşturulur (kullanıcının kendi hesabında) */
  async function ensureRepo(create) {
    var g = gcfg();
    try { return await gh(repoPath()); }
    catch (e) {
      if (e.status !== 404 || !create) throw e;
      var me = await gh('/user');
      if (String(me.login).toLowerCase() === g.owner.toLowerCase()) return gh('/user/repos', { method: 'POST', body: { name: g.repo, private: true, auto_init: true, description: 'Atölye Çıkış Raporu — eşitleme verisi' } });
      return gh('/orgs/' + encodeURIComponent(g.owner) + '/repos', { method: 'POST', body: { name: g.repo, private: true, auto_init: true } });
    }
  }

  async function syncOnce() {
    var g = gcfg(), remote = [], sha = null, remoteTxt = null;
    try {
      var f = await gh(repoPath() + '/contents/' + DOSYA + '?ref=' + encodeURIComponent(g.branch));
      sha = f.sha; remoteTxt = b64ToStr(f.content);
      try { remote = JSON.parse(remoteTxt); } catch (e) { remote = []; }
    } catch (e) { if (e.status !== 404) throw e; }
    var res = K.birlestir(remote, 'GitHub');
    var body = stable(K.liste());
    res.pushed = 0;
    if (remoteTxt !== body && (K.liste().length || sha)) {
      var put = { message: 'Eşitleme: ' + K.cihaz() + ' · ' + K.now().slice(0, 16).replace('T', ' '), content: strToB64(body), branch: g.branch };
      if (sha) put.sha = sha;
      await gh(repoPath() + '/contents/' + DOSYA, { method: 'PUT', body: put });
      res.pushed = 1;
    }
    K.ayarYaz({ lastSync: K.now() });
    return res;
  }

  /* manual: kullanıcı bastı (sonuç bildirilir) */
  async function sync(manual) {
    if (!configured()) { setState('off'); if (manual) { ui.toast(t('ac.sy.notSet'), 'info'); K.go('ayarlar'); } return null; }
    if (navigator.onLine === false) { setState('offline'); if (manual) ui.toast(t('fc.sync.offline'), 'info'); return null; }
    if (running) return running;
    setState('syncing');
    running = (async function () {
      var r = null;
      for (var attempt = 0; attempt < 3; attempt++) {
        try { r = await syncOnce(); lastErr = ''; break; }
        catch (e) {
          lastErr = e && (e.status === 401 || e.status === 403) ? t('ac.sy.badToken') : String(e && e.message || e);
          if (e && (e.status === 401 || e.status === 403 || e.status === 404)) break;
          if (attempt < 2) await new Promise(function (ok) { setTimeout(ok, 1500 * (attempt + 1)); });   // 409: araya başka commit girdi → yeniden dene
        }
      }
      running = null;
      if (r) {
        setState('idle');
        if (manual) ui.toast(t('ac.sy.done', { a: r.added, u: r.updated, c: r.conflicts }));
      } else {
        setState('error');
        if (manual) ui.toast(t('ac.sy.failed', { e: lastErr }), 'error', 7000);
      }
      draw();
      return r;
    })();
    return running;
  }

  /* otomatik: açılışta, her 15 dakikada ve değişiklikten 90 sn sonra */
  var debounce = null, timer = null, started = false;
  function start() {
    setState(configured() ? 'idle' : 'off');
    if (!configured()) return;
    setTimeout(function () { sync(false); }, 4000);
    if (!timer) timer = setInterval(function () { sync(false); }, 15 * 60000);
    if (started) return; started = true;
    K.onChange(function (kind) { if (kind !== 'kayit' || !configured()) return; clearTimeout(debounce); debounce = setTimeout(function () { sync(false); }, 90000); });
    window.addEventListener('online', function () { sync(false); });
    window.addEventListener('offline', function () { if (configured()) setState('offline'); });
  }

  /* ---------------- Ayarlar kartı ---------------- */
  function draw() { cards = cards.filter(function (c) { return c.isConnected; }); cards.forEach(function (c) { if (!c.contains(document.activeElement)) c._draw(); }); }
  function card() {
    var c = ui.card({ key: 'ac-sync', title: t('ac.sy.title'), icon: 'cloud', desc: t('ac.sy.desc') });
    var body = el('div'); c.appendChild(body);
    c._draw = function () {
      var g = gcfg(), a = K.ayar();
      body.innerHTML = '';
      var iOwner = el('input', { type: 'text', value: g.owner, placeholder: 'kullanici-adi', autocomplete: 'off', dir: 'ltr' });
      var iRepo = el('input', { type: 'text', value: g.repo || VARSAYILAN_DEPO, autocomplete: 'off', dir: 'ltr' });
      var iTok = el('input', { type: 'password', value: g.token, placeholder: 'github_pat_…', autocomplete: 'off', dir: 'ltr' });
      var iBr = el('input', { type: 'text', value: g.branch, autocomplete: 'off', dir: 'ltr' });
      var st = el('p.ac-status.muted', { text: (a.lastSync ? t('ac.sy.last', { d: K.tarih(a.lastSync) }) : t('ac.sy.never')) + (lastErr ? ' · ' + lastErr : '') });
      var link = el('a', { href: '#', text: t('ac.sy.tokenLink'), onclick: function (e) { e.preventDefault(); ui.openUrl('https://github.com/settings/personal-access-tokens/new'); } });
      body.appendChild(el('div.ac-form', null, [
        el('label.field', null, [el('span.field-label', { text: t('ac.sy.owner') }), iOwner]),
        el('label.field', null, [el('span.field-label', { text: t('ac.sy.repo') }), iRepo]),
        el('label.field.genis', null, [el('span.field-label', { text: t('ac.sy.token') }), iTok, el('span.field-hint', null, [t('ac.sy.tokenHint') + ' ', link])]),
        el('label.field', null, [el('span.field-label', { text: t('ac.sy.branch') }), iBr])
      ]));
      var bSave = el('button.btn.small.primary', { type: 'button', 'data-fc-track': 'ac.sy.kaydet', html: icon('check') + esc(t('ac.sy.saveTest')) });
      bSave.addEventListener('click', async function () {
        bSave.disabled = true;
        var v = { owner: tr(iOwner.value).replace(/^https?:\/\/github\.com\//, '').split('/')[0], repo: tr(iRepo.value), token: tr(iTok.value), branch: tr(iBr.value) || 'main' };
        K.ayarYaz({ gh: v });
        st.textContent = t('ac.sy.working');
        try { await ensureRepo(true); start(); await sync(true); }
        catch (e) { lastErr = e.status === 401 || e.status === 403 ? t('ac.sy.badToken') : String(e.message || e); setState('error'); st.textContent = t('ac.sy.failed', { e: lastErr }); }
        bSave.disabled = false;
        if (!c.contains(document.activeElement) || document.activeElement === bSave) c._draw();
      });
      var row = el('div.ac-row', null, [bSave]);
      if (configured()) {
        row.appendChild(el('button.btn.small', { type: 'button', html: icon('sync') + esc(t('ac.sy.now')), onclick: function () { st.textContent = t('ac.sy.working'); sync(true); } }));
        row.appendChild(el('button.btn.small.ghost', { type: 'button', text: t('ac.sy.off'), onclick: function () { K.ayarYaz({ gh: null }); lastErr = ''; setState('off'); c._draw(); } }));
      }
      body.appendChild(row); body.appendChild(st);
    };
    c._draw(); cards.push(c);
    return c;
  }

  K.esitle = { sync: sync, start: start, card: card, configured: configured, state: function () { return state; }, _stable: stable, _b64: { strToB64: strToB64, b64ToStr: b64ToStr } };
})();

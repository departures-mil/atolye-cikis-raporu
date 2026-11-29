/* WI-FI EŞİTLEME — internet yokken aynı yönlendiricideki (router) bilgisayarlar arasında eşitleme. Normal (GitHub) eşitlemenin
   altındaki ikinci seçenek. Kabuk (lan.js, ana süreç) bilgisayarları UDP ile bulur, eşleşme koduyla korur ve aktarır.
   Akış (bir eşle):  1) kendi anlık görüntünü yayınla  2) eşin anlık görüntüsünü çek → AC.birlestir (FC.lanMerge)
                     3) birleşmiş halini eşin gelen kutusuna gönder (o da birleştirir).
   Birleştirme GitHub eşitlemesiyle aynıdır: silme yok, üstüne yazma yok, çakışan eski hal yedeklenir. */
(function () {
  'use strict';
  var K = window.AC, ui = FC.ui, el = ui.el, esc = ui.esc, icon = ui.icon, t = K.t;
  var lan = K.host && K.host.lan || null;
  var info = null, busy = false, poll = null, autoT = null, cards = [];

  function setTop() { if (K.kabuk && K.kabuk.setLan) K.kabuk.setLan(busy ? 'busy' : info && info.acik ? 'on' : 'off'); }
  async function status() { if (!lan) return null; try { info = await lan.durum(); } catch (e) { info = null; } draw(); setTop(); return info; }
  function anlik() {
    var o = { app: 'atolye-cikis-raporu', kimden: info && info.id, ad: info && info.ad, zaman: K.now(), kayit: K.liste() };
    try { if (FC.agent && FC.agent.exportShare) o.agent = FC.agent.exportShare(); } catch (e) { }
    return o;
  }
  function al(paket, kaynak) {
    var r = K.birlestir(paket && paket.kayit, kaynak);
    try { if (paket && paket.agent && FC.agent && FC.agent.importShare) FC.agent.importShare(paket.agent); } catch (e) { }
    return r;
  }
  function errText(e) {
    var m = String(e && e.message || e).match(/ULASILAMADI|KOD|ES_YOK|ANLIK_YOK|IP/);
    return { ULASILAMADI: t('ac.wf.unreach'), KOD: t('ac.wf.badCode'), ES_YOK: t('ac.wf.unreach'), ANLIK_YOK: t('ac.wf.unreach'), IP: t('ac.wf.badIp') }[m && m[0]] || String(e && e.message || e);
  }
  /* bir eşle tam eşitleme */
  async function syncWith(peer, quiet) {
    if (busy || !lan) return null;
    busy = true; setTop(); draw();
    var res = null, err = '';
    try {
      await lan.yayinla(JSON.stringify(anlik()));
      var pulled = await lan.cek(peer.id);
      res = al(pulled, 'Wi-Fi: ' + (peer.ad || peer.ip));
      try { await lan.gonder(peer.id, JSON.stringify(anlik())); } catch (e) { }
      K.ayarYaz({ wifiLast: K.now() });
    } catch (e) { err = errText(e); }
    busy = false; setTop(); draw();
    if (res) { if (!quiet) ui.toast(t('ac.wf.done', { p: peer.ad || peer.ip, a: res.added, u: res.updated, c: res.conflicts })); }
    else if (!quiet) ui.toast(t('ac.wf.failed', { e: err }), 'error', 7000);
    return res;
  }
  async function syncAll(quiet) { var st = await status(); if (!st || !st.acik) return; for (var i = 0; i < st.esler.length; i++) await syncWith(st.esler[i], quiet); }

  /* gelen kutusu: eşin gönderdiği veri birleştirilir */
  async function inbox() {
    if (busy || !lan || !info || !info.acik) return;
    var list; try { list = await lan.gelen(); } catch (e) { return; }
    (list || []).forEach(function (msg) {
      if (!msg || msg.app !== 'atolye-cikis-raporu') return;
      var r = al(msg, 'Wi-Fi: ' + (msg.ad || msg.kimden || ''));
      if (r.added || r.updated) ui.toast(t('ac.wf.got', { p: msg.ad || '', a: r.added, u: r.updated }));
    });
  }
  function start() {
    setTop();
    if (!lan) return;
    status();
    if (!poll) poll = setInterval(function () { if (info && info.acik) inbox(); }, 5000);
    if (!autoT) autoT = setInterval(function () { if (K.ayar().wifiAuto && info && info.acik && navigator.onLine === false) syncAll(true); }, 120000);
    setInterval(function () { if (cards.some(function (c) { return c.isConnected; })) status(); }, 6000);
  }

  /* ---------------- kart (Ayarlar ve üst çubuktaki Wi-Fi düğmesi) ---------------- */
  function draw() { cards = cards.filter(function (c) { return c.isConnected; }); cards.forEach(function (c) { if (!c.contains(document.activeElement)) c._draw(); }); }
  function card() {
    var c = ui.card({ key: 'ac-wifi', title: t('ac.wf.title'), icon: 'wifi', desc: t('ac.wf.desc') });
    var body = el('div'); c.appendChild(body);
    c._draw = function () {
      body.innerHTML = '';
      if (!lan) { body.appendChild(el('div.notice.info', { text: t('ac.wf.onlyDesktop') })); return; }
      var st = info;
      if (!st) { body.appendChild(el('p.muted', { text: '…' })); return; }
      var iName = el('input', { type: 'text', value: st.ad || '', autocomplete: 'off', dir: 'auto' });
      var iCode = el('input', { type: 'password', placeholder: st.kodVar ? '••••••' : t('ac.wf.codePh'), autocomplete: 'off', dir: 'ltr' });
      var cOn = el('input', { type: 'checkbox' }); cOn.checked = !!st.acik;
      var cAuto = el('input', { type: 'checkbox' }); cAuto.checked = !!K.ayar().wifiAuto;
      body.appendChild(el('div.ac-form', null, [
        el('label.field', null, [el('span.field-label', { text: t('ac.wf.name') }), iName]),
        el('label.field', null, [el('span.field-label', { text: t('ac.wf.code') }), iCode, el('span.field-hint', { text: t('ac.wf.codeHint') })]),
        el('label.check.genis', null, [cOn, el('span', { text: t('ac.wf.enable') })]),
        el('label.check.genis', null, [cAuto, el('span', { text: t('ac.wf.auto') })])
      ]));
      var bSave = el('button.btn.small.primary', { type: 'button', 'data-fc-track': 'ac.wf.kaydet', html: icon('check') + esc(t('fc.save')) });
      bSave.addEventListener('click', async function () {
        var b = { ad: iName.value.trim(), acik: cOn.checked }, code = iCode.value.trim();
        if (code) b.kod = code;
        if (b.acik && !st.kodVar && code.length < 6) { iCode.focus(); ui.toast(t('ac.wf.needCode'), 'error'); return; }
        if (code && code.length < 6) { iCode.focus(); ui.toast(t('ac.wf.needCode'), 'error'); return; }
        try { await lan.ayar(b); K.ayarYaz({ wifiAuto: cAuto.checked ? true : null, cihaz: b.ad || null }); ui.toast(t('ac.kaydedildi')); } catch (e) { ui.toast(errText(e), 'error'); }
        await status(); c._draw();
      });
      body.appendChild(el('div.ac-row', null, [bSave, el('span.badge', { text: st.acik ? t('ac.wf.on') : t('ac.wf.offS') })]));
      if (st.acik) {
        body.appendChild(el('h4.ac-alt', { text: t('ac.wf.peers') }));
        if (st.esler.length) body.appendChild(el('ul.fc-list', null, st.esler.map(function (p) {
          return el('li', null, [
            el('span', null, [el('b', { text: p.ad || p.id }), el('small.muted', { text: ' · ' + p.ip })]),
            el('button.btn.small', busy ? { type: 'button', disabled: true, html: icon('sync') + esc(t('fc.lan.busy')) } : { type: 'button', html: icon('sync') + esc(t('ac.wf.syncNow')), onclick: function () { syncWith(p); } })
          ]);
        })));
        else body.appendChild(el('p.muted', { text: t('ac.wf.searching') }));
        var iIp = el('input', { type: 'text', placeholder: '192.168.1.20', dir: 'ltr', autocomplete: 'off' });
        body.appendChild(el('div.ac-row', null, [iIp, el('button.btn.small', { type: 'button', text: t('ac.wf.addIp'), onclick: async function () {
          try { await lan.ekle(iIp.value.trim()); await status(); c._draw(); } catch (e) { ui.toast(errText(e), 'error'); }
        } })]));
        body.appendChild(el('p.ac-status.muted', { text: t('ac.wf.myIp', { ip: (st.ip || []).join(', ') || '—' }) + (K.ayar().wifiLast ? ' · ' + t('ac.sy.last', { d: K.tarih(K.ayar().wifiLast) }) : '') }));
      }
      if (st.acik) body.appendChild(el('p.field-hint', { text: t('ac.wf.fw') }));
      if (st.hata) body.appendChild(el('div.notice', { text: st.hata }));
    };
    c._draw(); cards.push(c);
    if (lan) status();
    return c;
  }
  function dialog() { ui.modal({ title: t('ac.wf.title'), icon: 'wifi', body: card(), buttons: [{ label: t('fc.close'), cls: 'primary' }] }); }

  K.wifi = { start: start, card: card, dialog: dialog, syncWith: syncWith, syncAll: syncAll, status: status };
})();

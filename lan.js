/* Atölye Çıkış Raporu — Wi-Fi (aynı ağ / aynı modem) eşitleme taşıyıcısı, ana süreç. İnternet gerekmez.
   Eşitleme AÇIKKEN her bilgisayar:
     - UDP 41773'e 3 sn'de bir "buradayım" yayını yapar ve aynı porttan başkalarını dinler (eş listesi);
     - 0.0.0.0:41772'de küçük bir HTTP ucu açar: /lan/kimlik, /lan/anlik (son yayınlanan anlık görüntü), /lan/gelen (eşin gönderdiği veri).
   Birleştirmeyi ARAYÜZ yapar (www/wifi.js → AC.birlestir → FC.lanMerge: hiçbir kayıt silinmez / ezilmez). Burası yalnız taşır.
   Erişim: aynı "eşleşme kodu" girilmiş bilgisayarlar birbirini görür; yayın, kodun özetinden türetilen bir etiket taşır; her HTTP isteği
   kodun SHA-256'sını (x-ac-kod) taşır. Yalnız özel ağ adresleri (10/8, 172.16/12, 192.168/16, 169.254/16) kabul edilir.
   IPC (preload → window.electronAPI.lan):  lan:durum · lan:ayar {acik, kod, ad} · lan:yayinla (json) · lan:cek (esId) · lan:gonder (esId, json)
                                            lan:gelen (alınır ve boşaltılır) · lan:ekle (ip[:port]) */
'use strict';
const dgram = require('dgram');
const http = require('http');
const os = require('os');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const APP = 'atolye-cikis-raporu', MAX_BODY = 24 * 1024 * 1024, PEER_TTL = 15000;
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const v4 = (ip) => String(ip || '').replace(/^::ffff:/, '');

function ozelAdres(ip, yerelDe) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(v4(ip)); if (!m) return false;
  const a = +m[1], b = +m[2]; if ([a, b, +m[3], +m[4]].some((x) => x > 255)) return false;
  if (yerelDe && a === 127) return true;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}
function adresler() {
  const out = [], n = os.networkInterfaces();
  Object.keys(n).forEach((k) => (n[k] || []).forEach((i) => { if ((i.family === 'IPv4' || i.family === 4) && !i.internal && ozelAdres(i.address)) out.push({ ip: i.address, mask: i.netmask }); }));
  return out;
}
function yayinAdresleri() {
  const set = new Set(['255.255.255.255']);
  adresler().forEach((a) => { const ip = a.ip.split('.').map(Number), m = a.mask.split('.').map(Number); set.add(ip.map((x, i) => (x | (~m[i] & 255))).join('.')); });
  return Array.from(set);
}
function esit(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}
function hata(kod) { const e = new Error(kod); e.code = kod; return e; }

function install(opt) {
  const { app, ipcMain } = opt;
  const UDP_PORT = opt.udpPort || 41773, HTTP_PORT = opt.httpPort || 41772, YEREL = !!opt.yerelAdres;   // yerelAdres: yalnız test (127.0.0.1)
  const file = path.join(opt.dir || app.getPath('userData'), 'wifi.json');
  const cfg = { acik: false, kodHash: '', ad: os.hostname(), id: crypto.randomBytes(8).toString('hex') };
  try { const o = JSON.parse(fs.readFileSync(file, 'utf8')); ['acik', 'kodHash', 'ad', 'id'].forEach((k) => { if (o[k] != null) cfg[k] = o[k]; }); } catch (e) { /* ilk açılış */ }
  const kaydet = () => { try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(cfg)); } catch (e) { /* yoksay */ } };
  let udp = null, srv = null, timer = null, sonHata = '';
  const peers = new Map();   // id → {id, ad, ip, port, gorulme, elle}
  let anlik = null;          // son yayınlanan anlık görüntü (JSON metni)
  let gelen = [];            // eşlerin gönderdiği paketler

  const etiket = () => sha(cfg.kodHash + ':duyuru').slice(0, 16);
  function duyur() {
    if (!udp) return;
    const msg = Buffer.from(JSON.stringify({ a: APP, id: cfg.id, ad: cfg.ad, p: HTTP_PORT, t: etiket() }));
    yayinAdresleri().forEach((adr) => { try { udp.send(msg, UDP_PORT, adr, () => {}); } catch (e) { /* ağ yok */ } });
  }
  function durdur() {
    if (timer) { clearInterval(timer); timer = null; }
    if (udp) { try { udp.close(); } catch (e) { } udp = null; }
    if (srv) { try { srv.close(); } catch (e) { } srv = null; }
    peers.forEach((p, id) => { if (!p.elle) peers.delete(id); });
  }
  function baslat() {
    durdur(); sonHata = '';
    if (!cfg.acik || !cfg.kodHash) return;
    srv = http.createServer(istekAl);
    srv.on('error', (e) => { sonHata = 'HTTP ' + (e.code || e.message); });
    srv.listen(HTTP_PORT, YEREL ? '127.0.0.1' : '0.0.0.0');
    if (opt.udp === false) return;
    udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    udp.on('error', (e) => { sonHata = 'UDP ' + (e.code || e.message); });
    udp.on('message', (buf, r) => {
      let m; try { m = JSON.parse(buf.toString('utf8')); } catch (e) { return; }
      if (!m || m.a !== APP || m.id === cfg.id || m.t !== etiket() || !ozelAdres(r.address, YEREL)) return;
      const eski = peers.get(String(m.id));
      peers.set(String(m.id), { id: String(m.id), ad: String(m.ad || '').slice(0, 60), ip: v4(r.address), port: (+m.p | 0) || HTTP_PORT, gorulme: Date.now(), elle: !!(eski && eski.elle) });
    });
    udp.bind(UDP_PORT, () => { try { udp.setBroadcast(true); } catch (e) { } duyur(); timer = setInterval(duyur, 3000); });
  }

  /* ---- eşlerden gelen istekler ---- */
  function istekAl(req, res) {
    const yanit = (kod, o) => { const b = Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)); res.writeHead(kod, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': b.length, 'Cache-Control': 'no-store' }); res.end(b); };
    if (!ozelAdres(req.socket.remoteAddress, YEREL)) { req.destroy(); return; }
    if (!esit(req.headers['x-ac-kod'] || '', cfg.kodHash)) return yanit(403, { hata: 'KOD' });
    const yol = String(req.url || '').split('?')[0];
    if (req.method === 'GET' && yol === '/lan/kimlik') return yanit(200, { a: APP, id: cfg.id, ad: cfg.ad });
    if (req.method === 'GET' && yol === '/lan/anlik') return anlik ? yanit(200, anlik) : yanit(404, { hata: 'ANLIK_YOK' });
    if (req.method === 'POST' && yol === '/lan/gelen') {
      const parca = []; let n = 0, bitti = false;
      req.on('data', (c) => { n += c.length; if (n > MAX_BODY) { bitti = true; yanit(413, { hata: 'BUYUK' }); req.destroy(); } else parca.push(c); });
      req.on('end', () => {
        if (bitti) return;
        let o; try { o = JSON.parse(Buffer.concat(parca).toString('utf8')); } catch (e) { return yanit(400, { hata: 'JSON' }); }
        if (!o || o.app !== APP || !Array.isArray(o.kayit) || o.kayit.length > 20000) return yanit(400, { hata: 'BICIM' });
        gelen.push(o); if (gelen.length > 20) gelen = gelen.slice(-20);
        yanit(200, { ok: true });
      });
      return;
    }
    yanit(404, { hata: 'YOK' });
  }
  /* ---- eşe istek ---- */
  function istek(peer, method, yol, govde) {
    return new Promise((ok, red) => {
      const veri = govde != null ? Buffer.from(String(govde)) : null;
      const r = http.request({ host: peer.ip, port: peer.port, method, path: yol, timeout: 6000, headers: Object.assign({ 'x-ac-kod': cfg.kodHash }, veri ? { 'Content-Type': 'application/json', 'Content-Length': veri.length } : {}) }, (res) => {
        const parca = []; let n = 0;
        res.on('data', (c) => { n += c.length; if (n > MAX_BODY) { r.destroy(); red(hata('BUYUK')); } else parca.push(c); });
        res.on('end', () => {
          if (res.statusCode === 403) return red(hata('KOD'));
          if (res.statusCode === 404) return red(hata('ANLIK_YOK'));
          if (res.statusCode !== 200) return red(hata('HTTP_' + res.statusCode));
          try { ok(JSON.parse(Buffer.concat(parca).toString('utf8'))); } catch (e) { red(hata('JSON')); }
        });
      });
      r.on('timeout', () => { r.destroy(); red(hata('ULASILAMADI')); });
      r.on('error', () => red(hata('ULASILAMADI')));
      if (veri) r.write(veri);
      r.end();
    });
  }
  function es(id) { const p = peers.get(String(id)); if (!p) throw hata('ES_YOK'); return p; }
  function durum() {
    const t = Date.now();
    peers.forEach((p, id) => { if (!p.elle && t - p.gorulme > PEER_TTL) peers.delete(id); });
    return { acik: !!(cfg.acik && cfg.kodHash), id: cfg.id, ad: cfg.ad, kodVar: !!cfg.kodHash, port: HTTP_PORT, ip: adresler().map((a) => a.ip), hata: sonHata,
      esler: Array.from(peers.values()).map((p) => ({ id: p.id, ad: p.ad, ip: p.ip, port: p.port, elle: !!p.elle })) };
  }

  const api = {
    durum: () => durum(),
    ayar: (o) => {
      o = o || {};
      if (typeof o.ad === 'string' && o.ad.trim()) cfg.ad = o.ad.trim().slice(0, 60);
      if (typeof o.kod === 'string' && o.kod.trim()) { if (o.kod.trim().length < 6) throw hata('KOD'); cfg.kodHash = sha(APP + ':' + o.kod.trim()); peers.clear(); }
      if (typeof o.acik === 'boolean') cfg.acik = o.acik && !!cfg.kodHash;
      kaydet(); baslat();
      return durum();
    },
    yayinla: (json) => { const s = String(json); if (s.length > MAX_BODY) throw hata('BUYUK'); JSON.parse(s); anlik = s; return true; },
    cek: (id) => istek(es(id), 'GET', '/lan/anlik'),
    gonder: (id, json) => { const s = String(json); if (s.length > MAX_BODY) throw hata('BUYUK'); JSON.parse(s); return istek(es(id), 'POST', '/lan/gelen', s).then(() => true); },
    gelen: () => { const g = gelen; gelen = []; return g; },
    ekle: async (adr) => {
      const m = /^\s*([0-9.]+)(?::(\d{1,5}))?\s*$/.exec(String(adr || ''));
      if (!m || !ozelAdres(m[1], YEREL)) throw hata('IP');
      const p = { ip: m[1], port: m[2] ? +m[2] : HTTP_PORT };
      const k = await istek(p, 'GET', '/lan/kimlik');
      if (!k || k.a !== APP || !k.id || k.id === cfg.id) throw hata('ULASILAMADI');
      peers.set(String(k.id), { id: String(k.id), ad: String(k.ad || '').slice(0, 60), ip: p.ip, port: p.port, gorulme: Date.now(), elle: true });
      return durum();
    },
    durdur: durdur
  };
  if (ipcMain) ['durum', 'ayar', 'yayinla', 'cek', 'gonder', 'gelen', 'ekle'].forEach((ad) => ipcMain.handle('lan:' + ad, (_e, a, b) => api[ad](a, b)));
  if (app && app.on) app.on('before-quit', durdur);
  baslat();
  return api;
}

module.exports = { install, ozelAdres, yayinAdresleri };

// Atölye Çıkış Raporu — preload.
// window.fcHost (ortak çekirdek: pencere düğmeleri, güncelleme, asistan paylaşımı) + window.fcYerelZeka (çevrimdışı yapay zekâ)
// + window.electronAPI (uygulama verisi, yedek dosyası, belge üretimi, antetler, Wi-Fi eşitleme taşıyıcısı).
const { contextBridge, ipcRenderer } = require('electron');
const os = require('os');
require('./cekirdek/electron/fc-preload.js');
try { require('./cekirdek/yerel-zeka/fc-yerel-zeka-preload').expose(contextBridge, ipcRenderer); } catch (e) { /* yerel zekâ yoksa program yine çalışır */ }

contextBridge.exposeInMainWorld('electronAPI', {
  shell: 'fc',
  computer: os.hostname(),
  loadData: () => ipcRenderer.invoke('data:load'),
  saveData: (json) => ipcRenderer.invoke('data:save', json),
  saveFile: (opts) => ipcRenderer.invoke('file:save', opts),
  openFile: (opts) => ipcRenderer.invoke('file:open', opts),
  antet: {
    sec: () => ipcRenderer.invoke('antet:sec'),
    docx: (veri) => ipcRenderer.invoke('antet:docx', veri),
    kaydet: (a) => ipcRenderer.invoke('antet:kaydet', a),
    oku: (id) => ipcRenderer.invoke('antet:oku', id),
    sil: (id) => ipcRenderer.invoke('antet:sil', id)
  },
  belge: {
    pdf: (html) => ipcRenderer.invoke('belge:pdf', html),
    yazdir: (html) => ipcRenderer.invoke('belge:yazdir', html),
    docx: (o) => ipcRenderer.invoke('belge:docx', o),
    docxPdf: (veri) => ipcRenderer.invoke('belge:docxPdf', veri),
    kaydet: (o) => ipcRenderer.invoke('belge:kaydet', o),
    ac: (p) => ipcRenderer.invoke('belge:ac', p)
  },
  lan: {
    durum: () => ipcRenderer.invoke('lan:durum'),
    ayar: (o) => ipcRenderer.invoke('lan:ayar', o),
    yayinla: (json) => ipcRenderer.invoke('lan:yayinla', json),
    cek: (id) => ipcRenderer.invoke('lan:cek', id),
    gonder: (id, json) => ipcRenderer.invoke('lan:gonder', id, json),
    gelen: () => ipcRenderer.invoke('lan:gelen'),
    ekle: (ip) => ipcRenderer.invoke('lan:ekle', ip)
  }
});

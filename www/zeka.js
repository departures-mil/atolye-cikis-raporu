/* Atölye Çıkış Raporu — yapay zekâ: rapor içeriğinin çevirisi ve yapıştırılan metinden parça satırı çıkarma.
   Çevrim içi: kullanıcının KENDİ yapay zekâ anahtarı (FC.storage 'ai' = {provider, key, model}; ilk açılış rehberi ve Ayarlar kartı
   aynı kaydı kullanır). Program sahibinin kotası hiç kullanılmaz. Sağlayıcıya yalnız çevrilecek metin / ayrıştırılacak liste gider.
   Çevrim dışı (anahtar ya da internet yoksa, istek başarısız olursa):
     çeviri  → çevrimdışı paket (FCYZ: TranslateGemma / NLLB), terimler sözlükten zorunlu;
     satırlar → yerleşik ayıklayıcı (model.js satirAyikla).
   Çeviriler bu bilgisayarda saklanır (fc.ac.ceviri): aynı metin ikinci kez çevrilmez. */
(function () {
  'use strict';
  var K = window.AC, M = K.M, ui = FC.ui, el = ui.el, esc = ui.esc, icon = ui.icon, t = K.t;
  var CEV = 'ac.ceviri', MAX_CEV = 3000;
  var GEMINI_MODELS = ['gemini-flash-latest', 'gemini-flash-lite-latest'];
  var PROV = {
    gemini: { ad: 'Google Gemini', url: 'https://aistudio.google.com/app/apikey' },
    openai: { ad: 'OpenAI', url: 'https://platform.openai.com/api-keys' },
    anthropic: { ad: 'Anthropic Claude', url: 'https://console.anthropic.com/settings/keys' },
    groq: { ad: 'Groq', url: 'https://console.groq.com/keys' }
  };
  var DIL = { tr: 'Turkish', en: 'English', ar: 'Arabic' };
  /* hava aracı bakım terimleri (tr, en, ar) — çeviride zorunlu sözlük */
  var TERIM = [
    ['pervane', 'propeller', 'المروحة'], ['motor', 'engine', 'المحرك'], ['gövde', 'fuselage', 'جسم الطائرة'], ['kanat', 'wing', 'الجناح'],
    ['iniş takımı', 'landing gear', 'معدات الهبوط'], ['batarya', 'battery', 'البطارية'], ['uçuş kontrol kartı', 'flight controller', 'وحدة التحكم بالطيران'],
    ['hız kontrol ünitesi', 'electronic speed controller', 'منظم السرعة الإلكتروني'], ['servo', 'servo actuator', 'محرك السيرفو'], ['anten', 'antenna', 'الهوائي'],
    ['kumanda yüzeyi', 'control surface', 'سطح التحكم'], ['kanatçık', 'aileron', 'الجنيح'], ['irtifa dümeni', 'elevator', 'الرافع'], ['istikamet dümeni', 'rudder', 'الدفة'],
    ['pitot tüpü', 'pitot tube', 'أنبوب بيتو'], ['kablo demeti', 'wiring harness', 'ضفيرة الأسلاك'], ['konnektör', 'connector', 'الموصّل'], ['alıcı', 'receiver', 'المستقبِل'],
    ['verici', 'transmitter', 'المرسِل'], ['yakıt tankı', 'fuel tank', 'خزان الوقود'], ['kuyruk', 'empennage', 'مجموعة الذيل'], ['faydalı yük', 'payload', 'الحمولة'],
    ['kullanılamaz', 'unserviceable', 'غير صالح للاستخدام'], ['kullanılabilir', 'serviceable', 'صالح للاستخدام'], ['hasarlı', 'damaged', 'متضرر'], ['kırık', 'broken', 'مكسور'],
    ['çatlak', 'cracked', 'متشقق'], ['yanık', 'burnt', 'محترق'], ['kayıp', 'missing', 'مفقود'], ['eksik', 'missing', 'ناقص'], ['değiştirildi', 'replaced', 'تم الاستبدال'],
    ['onarıldı', 'repaired', 'تم الإصلاح'], ['sökme', 'removal', 'الفك'], ['takma', 'installation', 'التركيب'], ['seri numarası', 'serial number', 'الرقم التسلسلي'],
    ['parça numarası', 'part number', 'رقم القطعة'], ['bakım atölyesi', 'maintenance workshop', 'ورشة الصيانة'], ['kalibrasyon', 'calibration', 'المعايرة']
  ];

  function aiCfg() { var a = FC.storage.get('ai', null); return a && a.key && a.provider && PROV[a.provider] ? a : null; }
  function onlineOk() { return !!aiCfg() && K.ayar().aiOnline !== false && navigator.onLine !== false; }

  /* msgs: [{role:'user'|'assistant', text}] → yanıt metni */
  async function iste(msgs, system) {
    var a = aiCfg(); if (!a) throw new Error('ANAHTAR_YOK');
    var prov = a.provider, hd = { 'Content-Type': 'application/json' }, u, body, r, j;
    if (FC.usage) FC.usage.count('ai.' + prov);
    var oa = msgs.map(function (m) { return { role: m.role === 'user' ? 'user' : 'assistant', content: m.text }; });
    if (prov === 'gemini') {
      hd['x-goog-api-key'] = a.key;
      body = { systemInstruction: { parts: [{ text: system }] }, contents: msgs.map(function (m) { return { role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.text }] }; }), generationConfig: { temperature: 0.1 } };
      var models = a.model ? [a.model] : GEMINI_MODELS, last = null;
      for (var i = 0; i < models.length; i++) {
        r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(models[i]) + ':generateContent', { method: 'POST', headers: hd, body: JSON.stringify(body) });
        if (r.ok) { j = await r.json(); return ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(function (p) { return p.text || ''; }).join('').trim(); }
        if (r.status === 429 && FC.usage) FC.usage.count('ai.gemini.full');
        last = r.status;
        if (r.status === 400 || r.status === 401 || r.status === 403) break;
      }
      throw new Error('HTTP_' + last);
    }
    if (prov === 'anthropic') {
      u = 'https://api.anthropic.com/v1/messages'; hd['x-api-key'] = a.key; hd['anthropic-version'] = '2023-06-01'; hd['anthropic-dangerous-direct-browser-access'] = 'true';
      body = { model: a.model || 'claude-haiku-5-5', max_tokens: 4000, system: system, messages: oa };
    } else {
      u = prov === 'groq' ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://api.openai.com/v1/chat/completions';
      hd.Authorization = 'Bearer ' + a.key;
      body = { model: a.model || (prov === 'groq' ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini'), temperature: 0.1, messages: [{ role: 'system', content: system }].concat(oa) };
    }
    r = await fetch(u, { method: 'POST', headers: hd, body: JSON.stringify(body) });
    if (!r.ok) { if (r.status === 429 && FC.usage) FC.usage.count('ai.' + prov + '.full'); throw new Error('HTTP_' + r.status); }
    j = await r.json();
    if (prov === 'anthropic') return (j.content || []).map(function (p) { return p.text || ''; }).join('').trim();
    return String((((j.choices || [])[0] || {}).message || {}).content || '').trim();
  }
  /* yanıttaki JSON dizisini çıkar (kod çitleri ve çevresindeki metin atılır) */
  function jsonDizi(s) {
    s = String(s || ''); var a = s.indexOf('['), b = s.lastIndexOf(']');
    if (a < 0 || b <= a) throw new Error('JSON');
    var j = JSON.parse(s.slice(a, b + 1)); if (!Array.isArray(j)) throw new Error('JSON');
    return j;
  }

  /* ---------------- çeviri ---------------- */
  var AR = /[؀-ۿ]/;
  /* metnin dili: Arap harfi → ar; Türkçeye özgü harf → tr; yoksa arayüz dili (hedefle aynıysa diğer Latin dil) */
  function kaynakDil(metin, hedef) {
    if (AR.test(metin)) return 'ar';
    if (/[çğıöşüÇĞİÖŞÜ]/.test(metin)) return 'tr';
    var l = K.lang(); if (l === 'ar') l = 'tr';
    return l === hedef ? (hedef === 'tr' ? 'en' : 'tr') : l;
  }
  function sozluk(metin, from) {
    var idx = { tr: 0, en: 1, ar: 2 }[from] || 0, s = String(metin).toLocaleLowerCase(from === 'tr' ? 'tr' : undefined);
    return TERIM.filter(function (r) { return s.indexOf(String(r[idx]).toLocaleLowerCase(from === 'tr' ? 'tr' : undefined)) >= 0; });
  }
  function bellek() { var c = FC.storage.get(CEV, null); return c && typeof c === 'object' ? c : { tr: {}, en: {}, ar: {} }; }
  function bellekYaz(c) {
    M.DILLER.forEach(function (l) { var k = Object.keys(c[l] || {}); if (k.length > MAX_CEV) k.slice(0, k.length - MAX_CEV).forEach(function (x) { delete c[l][x]; }); });
    FC.storage.set(CEV, c);
  }
  /* cev(metin) işlevi: kayıtlı çeviri varsa onu, yoksa metnin kendisini verir */
  function cevirici(hedef) { var c = bellek()[hedef] || {}; return function (x) { return (x && c[x]) || x; }; }
  /* hedef dilde olmayan ve henüz çevrilmemiş metinler */
  function eksikler(liste, hedef) {
    var c = bellek()[hedef] || {};
    return liste.filter(function (x) { return !c[x] && kaynakDil(x, hedef) !== hedef; });
  }
  /* liste: çevrilecek metinler → { n, engine }. ilerleme(i, n). Çevrim içi tek istekte; olmazsa çevrimdışı tek tek. */
  async function cevirToplu(liste, hedef, ilerleme) {
    var is = eksikler(liste, hedef); if (!is.length) return { n: 0, engine: '' };
    var c = bellek(); c[hedef] = c[hedef] || {};
    var engine = '', n = 0;
    if (onlineOk()) {
      try {
        if (ilerleme) ilerleme(0, is.length);
        var ti = { tr: 0, en: 1, ar: 2 }[hedef], gl = {};
        is.forEach(function (x) { var f = kaynakDil(x, hedef); sozluk(x, f).forEach(function (r) { gl[r[{ tr: 0, en: 1, ar: 2 }[f]] + ' = ' + r[ti]] = 1; }); });
        var sys = 'You are a professional translator for aircraft maintenance documentation. Translate every item of the JSON array given by the user into ' + DIL[hedef] + '. ' +
          'The items are part names, defect remarks and inspection notes from a workshop release inspection report for an aircraft. ' +
          'Use a formal register and standard aviation maintenance terminology (ICAO / EASA usage); never colloquial wording. ' +
          'Keep part numbers, serial numbers, model codes, units and digits exactly as they are. An item that is already in ' + DIL[hedef] + ' is returned unchanged. ' +
          'Return ONLY a JSON array of strings with the same length and order, no notes.' +
          (Object.keys(gl).length ? '\nMandatory glossary (source = target):\n' + Object.keys(gl).join('\n') : '');
        var out = jsonDizi(await iste([{ role: 'user', text: JSON.stringify(is) }], sys));
        if (out.length === is.length) {
          is.forEach(function (x, i) { var v = String(out[i] == null ? '' : out[i]).trim(); if (v) { c[hedef][x] = v; n++; } });
          engine = PROV[aiCfg().provider].ad;
        }
      } catch (e) { /* çevrimdışına düş */ }
    }
    if (!n) {
      if (!(window.FCYZ && FCYZ.available())) throw new Error('CEVIRI_YOK');
      for (var i = 0; i < is.length; i++) {
        if (ilerleme) ilerleme(i + 1, is.length);
        var f = kaynakDil(is[i], hedef);
        var r = await FCYZ.translate(is[i], f, hedef, { memory: sozluk(is[i], f) });
        if (r && r.text) { c[hedef][is[i]] = String(r.text).trim(); n++; engine = r.engine || t('ac.dn.cevrimdisi'); }
      }
      if (!n) throw new Error('CEVIRI_YOK');
    }
    bellekYaz(c);
    return { n: n, engine: engine };
  }

  /* ---------------- metinden parça satırları ---------------- */
  async function satirlar(metin) {
    if (onlineOk()) {
      try {
        var sys = 'You extract an aircraft parts list from free text written by a maintenance workshop inspector. ' +
          'Return ONLY a JSON array; each element is an object with the string fields "ad" (part name, in the original language and wording), "pn" (part number), "sn" (serial number), "adet" (quantity as digits) and "not" (remark about the defect or condition). ' +
          'Use an empty string for anything that is not in the text. Never invent part numbers, serial numbers or quantities. One element per part.';
        var out = jsonDizi(await iste([{ role: 'user', text: metin }], sys)).map(function (q) {
          q = q && typeof q === 'object' ? q : {};
          return { ad: M.kirp(q.ad), pn: M.kirp(q.pn), sn: M.kirp(q.sn), adet: M.kirp(q.adet), not: M.kirp(q.not) };
        }).filter(function (q) { return q.ad || q.pn || q.sn; });
        if (out.length) return { rows: out, engine: PROV[aiCfg().provider].ad };
      } catch (e) { /* yerleşik ayıklayıcıya düş */ }
    }
    return { rows: M.satirAyikla(metin), engine: t('ac.e.yerlesik') };
  }

  /* ---------------- Ayarlar kartı ---------------- */
  function card() {
    var c = ui.card({ key: 'ac-ai', title: t('ac.z.kart'), icon: 'sparkles', desc: t('ac.z.kartM') });
    var body = el('div'); c.appendChild(body);
    function draw() {
      var a = FC.storage.get('ai', null) || { provider: 'gemini', key: '' };
      body.innerHTML = '';
      var sProv = el('select', null, Object.keys(PROV).map(function (p) { var o = el('option', { value: p, text: PROV[p].ad }); if (p === a.provider) o.selected = true; return o; }));
      var iKey = el('input', { type: 'password', value: a.key || '', autocomplete: 'off', dir: 'ltr' });
      var iModel = el('input', { type: 'text', value: a.model || '', autocomplete: 'off', dir: 'ltr', placeholder: (a.provider || 'gemini') === 'gemini' ? GEMINI_MODELS[0] : '' });
      var cOn = el('input', { type: 'checkbox' }); cOn.checked = K.ayar().aiOnline !== false;
      var st = el('span.ac-status.muted');
      var link = el('a', { href: '#', text: t('ac.ai.al'), onclick: function (e) { e.preventDefault(); ui.openUrl(PROV[sProv.value].url); } });
      body.appendChild(el('div.ac-form', null, [
        el('label.field', null, [el('span.field-label', { text: t('ac.ai.saglayici') }), sProv]),
        el('label.field', null, [el('span.field-label', { text: t('ac.ai.model') }), iModel]),
        el('label.field.genis', null, [el('span.field-label', { text: t('ac.ai.anahtar') }), iKey, el('span.field-hint', null, [link])]),
        el('label.check.genis', null, [cOn, el('span', { text: t('ac.ai.acik') })])
      ]));
      var bSave = el('button.btn.small.primary', { type: 'button', 'data-fc-track': 'ac.ai.kaydet', html: icon('check') + esc(t('ac.ai.dene')) });
      bSave.addEventListener('click', async function () {
        var v = { provider: sProv.value, key: iKey.value.trim() }; if (iModel.value.trim()) v.model = iModel.value.trim();
        K.ayarYaz({ aiOnline: cOn.checked ? null : false });
        if (!v.key) { FC.storage.remove('ai'); ui.toast(t('ac.ai.silindi')); draw(); return; }
        FC.storage.set('ai', v);
        bSave.disabled = true; st.textContent = '…';
        try { await iste([{ role: 'user', text: 'ping' }], 'Reply with the single word OK.'); st.textContent = t('ac.ai.gecerli'); }
        catch (e) { st.textContent = /HTTP_(400|401|403)/.test(String(e.message)) ? t('ac.ai.gecersiz') : t('ac.ai.denenemedi'); }
        bSave.disabled = false;
      });
      var row = el('div.ac-row', null, [bSave]);
      if (a.key) row.appendChild(el('button.btn.small.ghost', { type: 'button', text: t('ac.ai.sil'), onclick: function () { FC.storage.remove('ai'); ui.toast(t('ac.ai.silindi')); draw(); } }));
      row.appendChild(el('span.badge', { text: onlineOk() ? t('ac.dn.cevrimici') + ' · ' + PROV[aiCfg().provider].ad : t('ac.dn.cevrimdisi') }));
      row.appendChild(st);
      body.appendChild(row);
    }
    draw();
    return c;
  }

  K.zeka = { card: card, satirlar: satirlar, cevirToplu: cevirToplu, cevirici: cevirici, eksikler: eksikler, kaynakDil: kaynakDil, sozluk: sozluk, onlineOk: onlineOk, jsonDizi: jsonDizi, TERIM: TERIM };
})();

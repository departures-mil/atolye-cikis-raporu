'use strict';
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
process.chdir(require('node:path').resolve(__dirname, '..'));
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const [version, tr, en, ar] = process.argv.slice(2).map(s => s.trim());
const current = read('package.json').version;
const history = read('release-notes.json');
const valid = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
if (!valid.test(version) || !tr || process.argv.length > 6)
  throw Error('node tools/yayin.js X.Y.Z "Türkçe not" ["English" "العربية"]');
const parts = version.split('.').map(Number);
const old = current.split('.').map(Number);
const i = parts.findIndex((n, j) => n !== old[j]);
if (i < 0 || parts[i] < old[i] || history[version] || parts.some(n => n > 65535))
  throw Error('Yeni ve daha büyük bir Windows sürümü gerekli. Mevcut sürüm ' + current);
const lock = read('package-lock.json');
if (!lock.packages?.['']) throw Error('package-lock.json geçersiz');
const notes = {tr, en: en || tr, ar: ar || tr};
fs.writeFileSync('release-notes.json', JSON.stringify({[version]: notes, ...history, ...notes}, null, 2) + '\n');
const run = arg => execFileSync(process.execPath, ['tools/surum.js', arg], {stdio:'inherit'});
run(version);
run('--check');
const updated = read('package-lock.json');
if (updated.version !== version || updated.packages[''].version !== version)
  throw Error('Kilit dosyası güncellenemedi');
console.log('Sürüm hazır. Yayın için dört dosyayı birlikte main dalına gönderin.');

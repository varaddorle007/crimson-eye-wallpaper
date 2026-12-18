// Builds the Windows packages from web/ and the settings schema:
//   dist/<Name>-Lively.zip               – import into Lively Wallpaper (drag the zip onto Lively)
//   dist/<Name>-WallpaperEngine/         – a Wallpaper Engine "web" project folder
// Usage: node tools/build-windows.mjs [wallpaper id, e.g. slipstream]   (crimson-eye when left out)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'web'), dist = path.join(root, 'dist'), assets = path.join(root, 'windows', 'assets');

const id = process.argv[2] || 'crimson-eye';
const box = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(web,'catalog.js'),'utf8'), box);
const entry = box.window.GLYPHWALL.wallpapers.find(w => w.id === id);
if (!entry) throw new Error('Unknown wallpaper ' + id);
const dir = path.join(web,'wallpapers',id);
vm.runInNewContext(fs.readFileSync(path.join(dir,'schema.js'),'utf8'), box);
const { SCHEMA, VERSION } = box.window.GW_SCHEMA || box.window.CE_SCHEMA;
const { name:TITLE, about:DESC } = entry;
const legacy = id === 'crimson-eye';
const stem = TITLE.replace(/[^A-Za-z0-9]/g, '');
const hears = fs.readFileSync(path.join(dir, 'index.html'), 'utf8').includes("hears: '");      // it moves to music, so the host has to send it the sound
const preview = legacy ? 'preview.gif' : 'thumb.jpg';

function copyScene(out) {
  fs.cpSync(dir, out, {recursive:true, filter:src=>path.basename(src) !== '.DS_Store'});
  if (legacy) return;
  fs.cpSync(path.join(web,'lib'),path.join(out,'lib'),{recursive:true});
  const file = path.join(out, 'index.html');
  fs.writeFileSync(file, fs.readFileSync(file,'utf8').replaceAll('../../lib/', 'lib/'));
  fs.copyFileSync(path.join(root, 'THIRD-PARTY.md'),path.join(out, 'THIRD-PARTY.txt'));
}

// Lively ---------------------------------------------------------------------------------------
function livelyProps() {
  const out = {};
  for (const g of SCHEMA) {
    out['group_' + g.group.replace(/\W+/g, '_')] = { type: 'label', value: '— ' + g.group + ' —' };
    for (const it of g.items) {
      if (it.t === 'select') out[it.k] = { type: 'dropdown', text: it.label, value: Math.max(0, it.opts.findIndex(o => o[0] === it.def)), items: it.opts.map(o => o[1]) };
      else if (it.t === 'range') out[it.k] = { type: 'slider', text: it.label, value: it.def, min: it.min, max: it.max, step: it.step };
      else if (it.t === 'bool') out[it.k] = { type: 'checkbox', text: it.label, value: !!it.def };
      else if (it.t === 'color') out[it.k] = { type: 'color', text: it.label, value: it.def };
      else if (it.t === 'action') out[it.k] = { type: 'button', text: it.label, value: it.label };
    }
  }
  return out;
}

function copyAssets(dir) {
  for (const f of ['thumbnail.jpg', 'preview.gif']) {
    const src = path.join(assets, f);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dir, f));
  }
}

const lively = path.join(dist, 'windows', legacy ? 'lively' : id+'-lively');
fs.rmSync(lively, { recursive: true, force: true });
fs.mkdirSync(lively, { recursive: true });
copyScene(lively);
if (legacy) copyAssets(lively);
fs.writeFileSync(path.join(lively, 'LivelyInfo.json'), JSON.stringify({
  AppVersion: '2.0.6.1', Title: TITLE, Thumbnail: legacy ? 'thumbnail.jpg' : preview, Preview: legacy ? preview : '', Desc: DESC,
  Author: 'Glyphwall', License: legacy ? 'MIT' : 'See THIRD-PARTY.txt', Contact: '', Type: hears ? 2 : 1, FileName: 'index.html',
  Arguments: '--pause-event true', IsAbsolutePath: false,
}, null, 2));
fs.writeFileSync(path.join(lively, 'LivelyProperties.json'), JSON.stringify(livelyProps(), null, 2));
const zip = path.join(dist, stem+'-Lively.zip');
fs.rmSync(zip, { force: true });
execFileSync('zip', ['-qr', zip, '.'], { cwd: lively });

// Wallpaper Engine -----------------------------------------------------------------------------
const hexToWe = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => (v / 255).toFixed(3)).join(' '); };
function weProps() {
  const out = {}; let order = 100;
  for (const g of SCHEMA) for (const it of g.items) {
    const base = { order: order++, text: it.label };
    if (it.t === 'select') out[it.k] = { ...base, type: 'combo', value: String(it.def), options: it.opts.map(o => ({ label: o[1], value: String(o[0]) })) };
    else if (it.t === 'range') out[it.k] = { ...base, type: 'slider', value: it.def, min: it.min, max: it.max, step: it.step, fraction: !Number.isInteger(it.step), precision: Number.isInteger(it.step) ? 0 : 2 };
    else if (it.t === 'bool') out[it.k] = { ...base, type: 'bool', value: !!it.def };
    else if (it.t === 'color') out[it.k] = { ...base, type: 'color', value: hexToWe(it.def) };
  }
  out.schemecolor = { order: 0, text: 'ui_browse_properties_scheme_color', type: 'color', value: '0.8 0.1 0.08' };
  return out;
}
const we = path.join(dist, stem+'-WallpaperEngine');
fs.rmSync(we, { recursive: true, force: true });
fs.mkdirSync(we, { recursive: true });
copyScene(we);
if (legacy && fs.existsSync(path.join(assets, 'preview.gif'))) fs.copyFileSync(path.join(assets, 'preview.gif'), path.join(we, 'preview.gif'));
fs.writeFileSync(path.join(we, 'project.json'), JSON.stringify({
  title: TITLE, description: DESC, file: 'index.html', preview, type: 'web', version: 1,
  tags: ['Abstract', 'Relaxing'], general: { properties: weProps(), supportsaudioprocessing: hears },
}, null, 2));

console.log(`✓ ${path.relative(root, zip)}  (v${VERSION}, ${Object.keys(livelyProps()).length} Lively properties)`);
console.log(`✓ ${path.relative(root, we)}/`);

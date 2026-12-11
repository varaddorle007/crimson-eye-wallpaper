// Builds the Windows packages from web/ and the settings schema:
//   dist/CrimsonEye-Lively.zip           – import into Lively Wallpaper (drag the zip onto Lively)
//   dist/CrimsonEye-WallpaperEngine/     – a Wallpaper Engine "web" project folder
// Usage: node tools/build-windows.mjs   (thumbnail.jpg / preview.gif are taken from windows/assets if present)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'web'), dist = path.join(root, 'dist'), assets = path.join(root, 'windows', 'assets');

const box = {};
vm.runInNewContext(fs.readFileSync(path.join(web, 'schema.js'), 'utf8'), box);
const { SCHEMA, VERSION } = box.CE_SCHEMA;

const TITLE = 'Crimson Eye';
const DESC = 'Interactive ASCII eye live wallpaper. It follows your cursor; click to spin into a new pattern, ' +
  'double-click for the seal, right-click for a hundred eyes, middle-click to cross to the other side, hold for the ultimate.';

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

const lively = path.join(dist, 'windows', 'lively');
fs.rmSync(lively, { recursive: true, force: true });
fs.mkdirSync(lively, { recursive: true });
for (const f of ['index.html', 'schema.js']) fs.copyFileSync(path.join(web, f), path.join(lively, f));
copyAssets(lively);
fs.writeFileSync(path.join(lively, 'LivelyInfo.json'), JSON.stringify({
  AppVersion: '2.0.6.1', Title: TITLE, Thumbnail: 'thumbnail.jpg', Preview: 'preview.gif', Desc: DESC,
  Author: 'Crimson Eye contributors', License: 'MIT', Contact: '', Type: 1, FileName: 'index.html',
  Arguments: '--pause-event true', IsAbsolutePath: false,
}, null, 2));
fs.writeFileSync(path.join(lively, 'LivelyProperties.json'), JSON.stringify(livelyProps(), null, 2));
const zip = path.join(dist, 'CrimsonEye-Lively.zip');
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
const we = path.join(dist, 'CrimsonEye-WallpaperEngine');
fs.rmSync(we, { recursive: true, force: true });
fs.mkdirSync(we, { recursive: true });
for (const f of ['index.html', 'schema.js']) fs.copyFileSync(path.join(web, f), path.join(we, f));
if (fs.existsSync(path.join(assets, 'preview.gif'))) fs.copyFileSync(path.join(assets, 'preview.gif'), path.join(we, 'preview.gif'));
fs.writeFileSync(path.join(we, 'project.json'), JSON.stringify({
  title: TITLE, description: DESC, file: 'index.html', preview: 'preview.gif', type: 'web', version: 1,
  tags: ['Abstract', 'Relaxing'], general: { properties: weProps(), supportsaudioprocessing: false },
}, null, 2));

console.log(`✓ ${path.relative(root, zip)}  (v${VERSION}, ${Object.keys(livelyProps()).length} Lively properties)`);
console.log(`✓ ${path.relative(root, we)}/`);

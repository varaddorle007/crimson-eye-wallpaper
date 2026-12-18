/* Memento Mori: settings schema. The settings panel, the Glyphwall app and the generated
 * Lively / Wallpaper Engine property files all read this. */
(function (root) {
  'use strict';

  const THEMES = {
    nightmare: { label: 'Nightmare',  inkDeep: '#8a1a52', inkMid: '#ff2d6f', inkLight: '#e6fdff', inkCold: '#2fd8e8', emberColor: '#ff5a2a', eyeColor: '#ff2a4a', smokeColor: '#cfd6e6' },
    gogh:      { label: 'Van Gogh',   inkDeep: '#3a3a1c', inkMid: '#9a9a5a', inkLight: '#f0ead0', inkCold: '#3a5a4a', emberColor: '#ff7a1a', eyeColor: '#ff5a1a', smokeColor: '#d8d8c8' },
    blood:     { label: 'Blood',      inkDeep: '#5a0810', inkMid: '#d01c2c', inkLight: '#ffe6e6', inkCold: '#ff6a3a', emberColor: '#ffb43a', eyeColor: '#ff1010', smokeColor: '#e6d0d0' },
    frost:     { label: 'Frost',      inkDeep: '#1c3a5a', inkMid: '#5aa8ff', inkLight: '#f2f8ff', inkCold: '#a070ff', emberColor: '#ff6a3a', eyeColor: '#a0e8ff', smokeColor: '#dfe8ff' },
    gold:      { label: 'Gold',       inkDeep: '#3a2606', inkMid: '#c8902a', inkLight: '#fff0c0', inkCold: '#5a3a14', emberColor: '#ff7a1a', eyeColor: '#ffd24a', smokeColor: '#e8d6a8' },
    mono:      { label: 'Monochrome', inkDeep: '#3a3a3a', inkMid: '#9a9a9a', inkLight: '#ffffff', inkCold: '#5a5a5a', emberColor: '#ffffff', eyeColor: '#ffffff', smokeColor: '#e0e0e0' },
  };
  const COLORS = ['inkDeep', 'inkMid', 'inkLight', 'inkCold', 'emberColor', 'eyeColor', 'smokeColor'];
  const themeOpts = Object.keys(THEMES).map(k => [k, THEMES[k].label]).concat([['custom', 'Custom']]);
  const STYLES = [
    ['pixels', 'Square dots'], ['ascii', 'ASCII letters'], ['dense', 'Dense ASCII'], ['blocks', 'Shade blocks'],
    ['dots', 'Halftone dots'], ['braille', 'Braille dots'],
  ];

  // t: select | range | bool | color | action
  const SCHEMA = [
    { group: 'The skull', items: [
      { k: 'smoke', t: 'range', label: 'Smoke', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'drags', t: 'range', label: 'It takes a drag every (s, 0 = never)', def: 11, min: 0, max: 60, step: 1 },
      { k: 'emberLight', t: 'range', label: 'Ember light on the bone', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'depth', t: 'range', label: 'Depth as you move', def: 1, min: 0, max: 2, step: 0.05 },
    ] },
    { group: 'Colours', items: [
      { k: 'theme', t: 'select', label: 'Theme', def: 'nightmare', opts: themeOpts, presets: 'THEMES', colors: COLORS },
      { k: 'inkDeep', t: 'color', label: 'Dark ink', def: THEMES.nightmare.inkDeep },
      { k: 'inkMid', t: 'color', label: 'Middle ink', def: THEMES.nightmare.inkMid },
      { k: 'inkLight', t: 'color', label: 'Light ink', def: THEMES.nightmare.inkLight },
      { k: 'inkCold', t: 'color', label: 'Cold ink (deep shadow)', def: THEMES.nightmare.inkCold },
      { k: 'emberColor', t: 'color', label: 'Ember', def: THEMES.nightmare.emberColor },
      { k: 'eyeColor', t: 'color', label: 'Its eyes', def: THEMES.nightmare.eyeColor },
      { k: 'smokeColor', t: 'color', label: 'Smoke', def: THEMES.nightmare.smokeColor },
      { k: 'contrast', t: 'range', label: 'Contrast', def: 1, min: 0.5, max: 2, step: 0.05 },
      { k: 'brightness', t: 'range', label: 'Brightness', def: 1, min: 0.4, max: 1.8, step: 0.05 },
    ] },
    { group: 'Render style', items: [
      { k: 'style', t: 'select', label: 'Style', def: 'pixels', opts: STYLES },
      { k: 'detail', t: 'range', label: 'Detail (dots across)', def: 1000, min: 120, max: 1000, step: 10 },
      { k: 'bloom', t: 'range', label: 'Glow', def: 0.5, min: 0, max: 1.5, step: 0.05 },
      { k: 'hud', t: 'bool', label: 'Show HUD text', def: false },
    ] },
    { group: 'Interaction', items: [
      { k: 'click', t: 'select', label: 'Click', def: 'drag', opts: [['drag', 'It takes a deep drag'], ['exhale', 'A long exhale, the smoke hangs round it'], ['off', 'Nothing']] },
      { k: 'rightclick', t: 'select', label: 'Right-click', def: 'exhale', opts: [['exhale', 'A long exhale, the smoke hangs round it'], ['drag', 'It takes a deep drag'], ['eyes', 'Its eyes open'], ['off', 'Nothing']] },
      { k: 'dblclick', t: 'select', label: 'Double-click', def: 'eyes', opts: [['eyes', 'Its eyes open and follow you'], ['exhale', 'A long exhale, the smoke hangs round it'], ['off', 'Nothing']] },
      { k: 'middleclick', t: 'select', label: 'Middle-click', def: 'burn', opts: [['burn', 'Burn through to the other side (toggle)'], ['exhale', 'A long exhale, the smoke hangs round it'], ['off', 'Nothing']] },
      { k: 'wheel', t: 'select', label: 'Scroll wheel', def: 'puff', opts: [['puff', 'Short drags'], ['off', 'Nothing']] },
      { k: 'ultimate', t: 'select', label: 'The last cigarette', def: 'both', opts: [['both', 'Hold or triple-click'], ['hold', 'Hold left button'], ['triple', 'Triple-click'], ['off', 'Off']] },
    ] },
    { group: 'Sound', items: [
      { k: 'sound', t: 'bool', label: 'All sound', def: true },
      { k: 'volume', t: 'range', label: 'Volume', def: 0.6, min: 0, max: 1, step: 0.05 },
      { k: 'ambience', t: 'bool', label: 'The dark (a low hum)', def: true },
      { k: 'sfx', t: 'bool', label: 'The ember, the smoke', def: true },
    ] },
    { group: 'Performance', items: [
      { k: 'fps', t: 'range', label: 'Frame rate cap', def: 60, min: 15, max: 120, step: 5 },
      { k: 'quality', t: 'select', label: 'Sharpness', def: 'sharp', opts: [['eco', 'Eco (lowest GPU)'], ['balanced', 'Balanced'], ['sharp', 'Sharp (Retina)']] },
      { k: 'saver', t: 'bool', label: 'Save power when still (full rate while you move; 30 fps when still, 20 when away)', def: true },
    ] },
    { group: 'Actions', items: [
      { k: 'actDrag', t: 'action', label: 'A deep drag', act: 'drag' },
      { k: 'actExhale', t: 'action', label: 'A long exhale', act: 'exhale' },
      { k: 'actEyes', t: 'action', label: 'Open its eyes', act: 'eyes' },
      { k: 'actBurn', t: 'action', label: 'Burn through (toggle)', act: 'burn' },
      { k: 'actTheme', t: 'action', label: 'Next colours', act: 'theme' },
      { k: 'actUlt', t: 'action', label: 'The last cigarette', act: 'ultimate', big: true },
      { k: 'actReset', t: 'action', label: 'Reset all settings', act: 'reset' },
    ] },
  ];

  const DEFAULTS = {};
  for (const g of SCHEMA) for (const it of g.items) if (it.t !== 'action') DEFAULTS[it.k] = it.def;

  root.GW_SCHEMA = { id: 'memento-mori', name: 'Memento Mori', THEMES, SCHEMA, DEFAULTS, VERSION: '2.0.0' };
})(typeof window !== 'undefined' ? window : globalThis);

/* Neon Rain: settings schema. The settings panel, the Glyphwall app and the generated
 * Lively / Wallpaper Engine property files all read this. */
(function (root) {
  'use strict';

  // Inks for the city, and the neon of each sign.
  const THEMES = {
    neon:   { label: 'Neon',      inkDeep: '#2a0f4a', inkMid: '#5a6ad8', inkLight: '#fff0fb', inkCold: '#05d9e8', neonA: '#ff2a6d', neonB: '#05d9e8', neonC: '#ffb000', neonD: '#d64dff', neonE: '#39ff7a' },
    synth:  { label: 'Synthwave', inkDeep: '#1a0b3a', inkMid: '#7a3aff', inkLight: '#fff2ff', inkCold: '#ff2a9a', neonA: '#ff3ad0', neonB: '#3af0ff', neonC: '#ff9a3a', neonD: '#a04aff', neonE: '#ff5a8a' },
    noir:   { label: 'Noir',      inkDeep: '#1e1e22', inkMid: '#6e6e78', inkLight: '#f4f4f4', inkCold: '#3a3a46', neonA: '#ff2a2a', neonB: '#ffffff', neonC: '#ff2a2a', neonD: '#dddddd', neonE: '#ff2a2a' },
    toxic:  { label: 'Toxic',     inkDeep: '#0a2a1a', inkMid: '#2a8a5a', inkLight: '#f0fff4', inkCold: '#b6ff3a', neonA: '#b6ff3a', neonB: '#3affd0', neonC: '#ffe23a', neonD: '#3aff7a', neonE: '#e6ff9a' },
    mono:   { label: 'Monochrome', inkDeep: '#2a2a2a', inkMid: '#8a8a8a', inkLight: '#ffffff', inkCold: '#5a5a5a', neonA: '#ffffff', neonB: '#dddddd', neonC: '#ffffff', neonD: '#cccccc', neonE: '#ffffff' },
  };
  const COLORS = ['inkDeep', 'inkMid', 'inkLight', 'inkCold', 'neonA', 'neonB', 'neonC', 'neonD', 'neonE'];
  const themeOpts = Object.keys(THEMES).map(k => [k, THEMES[k].label]).concat([['custom', 'Custom']]);
  const STYLES = [
    ['pixels', 'Square dots'], ['ascii', 'ASCII letters'], ['dense', 'Dense ASCII'], ['blocks', 'Shade blocks'],
    ['dots', 'Halftone dots'], ['braille', 'Braille dots'],
  ];

  // t: select | range | bool | color | action
  const SCHEMA = [
    { group: 'The street', items: [
      { k: 'rain', t: 'range', label: 'Rain', def: 1, min: 0, max: 2.5, step: 0.05 },
      { k: 'reflections', t: 'range', label: 'Neon on the wet street', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'storm', t: 'range', label: 'Lightning by itself (s, 0 = never)', def: 40, min: 0, max: 180, step: 5 },
    ] },
    { group: 'Colours', items: [
      { k: 'theme', t: 'select', label: 'Theme', def: 'neon', opts: themeOpts, presets: 'THEMES', colors: COLORS },
      { k: 'inkDeep', t: 'color', label: 'Dark ink', def: THEMES.neon.inkDeep },
      { k: 'inkMid', t: 'color', label: 'Middle ink', def: THEMES.neon.inkMid },
      { k: 'inkLight', t: 'color', label: 'Light ink', def: THEMES.neon.inkLight },
      { k: 'inkCold', t: 'color', label: 'Cold ink (deep shadow)', def: THEMES.neon.inkCold },
      { k: 'neonA', t: 'color', label: 'Neon 1', def: THEMES.neon.neonA },
      { k: 'neonB', t: 'color', label: 'Neon 2', def: THEMES.neon.neonB },
      { k: 'neonC', t: 'color', label: 'Neon 3', def: THEMES.neon.neonC },
      { k: 'neonD', t: 'color', label: 'Neon 4', def: THEMES.neon.neonD },
      { k: 'neonE', t: 'color', label: 'Neon 5', def: THEMES.neon.neonE },
      { k: 'contrast', t: 'range', label: 'Contrast', def: 1, min: 0.5, max: 2, step: 0.05 },
      { k: 'brightness', t: 'range', label: 'Brightness', def: 1, min: 0.4, max: 1.8, step: 0.05 },
    ] },
    { group: 'Render style', items: [
      { k: 'style', t: 'select', label: 'Style', def: 'pixels', opts: STYLES },
      { k: 'detail', t: 'range', label: 'Detail (dots across)', def: 1000, min: 120, max: 1000, step: 10 },
      { k: 'bloom', t: 'range', label: 'Glow', def: 0.7, min: 0, max: 1.5, step: 0.05 },
      { k: 'hud', t: 'bool', label: 'Show HUD text', def: false },
    ] },
    { group: 'Interaction', items: [
      { k: 'click', t: 'select', label: 'Click', def: 'lightning', opts: [['lightning', 'Lightning'], ['surge', 'Neon surge'], ['off', 'Nothing']] },
      { k: 'rightclick', t: 'select', label: 'Right-click', def: 'storm', opts: [['storm', 'The storm breaks'], ['lightning', 'Lightning'], ['surge', 'Neon surge'], ['off', 'Nothing']] },
      { k: 'dblclick', t: 'select', label: 'Double-click', def: 'surge', opts: [['surge', 'Neon surge'], ['lightning', 'Lightning'], ['off', 'Nothing']] },
      { k: 'middleclick', t: 'select', label: 'Middle-click', def: 'puddle', opts: [['puddle', 'Through the puddle (toggle)'], ['storm', 'The storm breaks'], ['off', 'Nothing']] },
      { k: 'wheel', t: 'select', label: 'Scroll wheel', def: 'rain', opts: [['rain', 'More rain or less'], ['off', 'Nothing']] },
      { k: 'ultimate', t: 'select', label: 'Power surge', def: 'both', opts: [['both', 'Hold or triple-click'], ['hold', 'Hold left button'], ['triple', 'Triple-click'], ['off', 'Off']] },
    ] },
    { group: 'Sound', items: [
      { k: 'sound', t: 'bool', label: 'All sound', def: true },
      { k: 'volume', t: 'range', label: 'Volume', def: 0.6, min: 0, max: 1, step: 0.05 },
      { k: 'ambience', t: 'bool', label: 'The street (rain, cars going by)', def: true },
      { k: 'sfx', t: 'bool', label: 'Thunder, the signs', def: true },
    ] },
    { group: 'Performance', items: [
      { k: 'fps', t: 'range', label: 'Frame rate cap', def: 60, min: 15, max: 120, step: 5 },
      { k: 'quality', t: 'select', label: 'Sharpness', def: 'sharp', opts: [['eco', 'Eco (lowest GPU)'], ['balanced', 'Balanced'], ['sharp', 'Sharp (Retina)']] },
      { k: 'saver', t: 'bool', label: 'Save power when still (full rate while you move; 30 fps when still, 20 when away)', def: true },
    ] },
    { group: 'Actions', items: [
      { k: 'actBolt', t: 'action', label: 'Lightning', act: 'lightning' },
      { k: 'actStorm', t: 'action', label: 'The storm breaks', act: 'storm' },
      { k: 'actSurge', t: 'action', label: 'Neon surge', act: 'surge' },
      { k: 'actPuddle', t: 'action', label: 'Through the puddle (toggle)', act: 'puddle' },
      { k: 'actTheme', t: 'action', label: 'Next colours', act: 'theme' },
      { k: 'actUlt', t: 'action', label: 'Power surge', act: 'ultimate', big: true },
      { k: 'actReset', t: 'action', label: 'Reset all settings', act: 'reset' },
    ] },
  ];

  const DEFAULTS = {};
  for (const g of SCHEMA) for (const it of g.items) if (it.t !== 'action') DEFAULTS[it.k] = it.def;

  root.GW_SCHEMA = { id: 'neon-rain', name: 'Neon Rain', THEMES, SCHEMA, DEFAULTS, VERSION: '2.0.0' };
})(typeof window !== 'undefined' ? window : globalThis);

/* Vanitas: settings schema. The settings panel, the Glyphwall app and the generated
 * Lively / Wallpaper Engine property files all read this. */
(function (root) {
  'use strict';

  // Inks: the dark one, the middle one, the light one, and a cold one for the deepest shadows.
  const THEMES = {
    nightmare: { label: 'Nightmare', inkDeep: '#8a1a52', inkMid: '#ff2d6f', inkLight: '#e6fdff', inkCold: '#2fd8e8', flameColor: '#fff2c8', eyeColor: '#ff2a4a' },
    bone:      { label: 'Bone',      inkDeep: '#5a3a1c', inkMid: '#c8955a', inkLight: '#fff4dc', inkCold: '#6a4a8a', flameColor: '#ffd27a', eyeColor: '#ff7a1a' },
    blood:     { label: 'Blood',     inkDeep: '#5a0810', inkMid: '#d01c2c', inkLight: '#ffe6e6', inkCold: '#ff6a3a', flameColor: '#fff0c0', eyeColor: '#ff1010' },
    ghost:     { label: 'Ghost',     inkDeep: '#1c3a5a', inkMid: '#5aa8ff', inkLight: '#f2f8ff', inkCold: '#a070ff', flameColor: '#dff4ff', eyeColor: '#a0e8ff' },
    mono:      { label: 'Monochrome', inkDeep: '#3a3a3a', inkMid: '#9a9a9a', inkLight: '#ffffff', inkCold: '#5a5a5a', flameColor: '#ffffff', eyeColor: '#ffffff' },
  };
  const COLORS = ['inkDeep', 'inkMid', 'inkLight', 'inkCold', 'flameColor', 'eyeColor'];
  const themeOpts = Object.keys(THEMES).map(k => [k, THEMES[k].label]).concat([['custom', 'Custom']]);
  const STYLES = [
    ['pixels', 'Square dots'], ['ascii', 'ASCII letters'], ['dense', 'Dense ASCII'], ['blocks', 'Shade blocks'],
    ['dots', 'Halftone dots'], ['braille', 'Braille dots'],
  ];

  // t: select | range | bool | color | action
  const SCHEMA = [
    { group: 'The painting', items: [
      { k: 'candle', t: 'bool', label: 'The candle is lit', def: true },
      { k: 'flicker', t: 'range', label: 'Flicker', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'candleLight', t: 'range', label: 'Candlelight on the skull', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'smoke', t: 'range', label: 'Smoke', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'dust', t: 'range', label: 'Dust in the light', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'depth', t: 'range', label: 'Depth as you move', def: 1, min: 0, max: 2, step: 0.05 },
    ] },
    { group: 'Colours', items: [
      { k: 'theme', t: 'select', label: 'Theme', def: 'nightmare', opts: themeOpts, presets: 'THEMES', colors: COLORS },
      { k: 'inkDeep', t: 'color', label: 'Dark ink', def: THEMES.nightmare.inkDeep },
      { k: 'inkMid', t: 'color', label: 'Middle ink', def: THEMES.nightmare.inkMid },
      { k: 'inkLight', t: 'color', label: 'Light ink', def: THEMES.nightmare.inkLight },
      { k: 'inkCold', t: 'color', label: 'Cold ink (deep shadow)', def: THEMES.nightmare.inkCold },
      { k: 'flameColor', t: 'color', label: 'Flame', def: THEMES.nightmare.flameColor },
      { k: 'eyeColor', t: 'color', label: 'Its eyes', def: THEMES.nightmare.eyeColor },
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
      { k: 'click', t: 'select', label: 'Click', def: 'gust', opts: [['gust', 'A gust puts the candle out'], ['age', 'Five hundred years'], ['off', 'Nothing']] },
      { k: 'rightclick', t: 'select', label: 'Right-click', def: 'age', opts: [['age', 'Five hundred years'], ['gust', 'A gust puts the candle out'], ['watch', 'Its eyes open'], ['off', 'Nothing']] },
      { k: 'dblclick', t: 'select', label: 'Double-click', def: 'watch', opts: [['watch', 'Its eyes open and follow you'], ['gust', 'A gust puts the candle out'], ['off', 'Nothing']] },
      { k: 'middleclick', t: 'select', label: 'Middle-click', def: 'dark', opts: [['dark', 'Lights out (toggle)'], ['gust', 'A gust puts the candle out'], ['off', 'Nothing']] },
      { k: 'wheel', t: 'select', label: 'Scroll wheel', def: 'burn', opts: [['burn', 'The candle burns down or grows back'], ['off', 'Nothing']] },
      { k: 'ultimate', t: 'select', label: 'Memento mori', def: 'both', opts: [['both', 'Hold or triple-click'], ['hold', 'Hold left button'], ['triple', 'Triple-click'], ['off', 'Off']] },
    ] },
    { group: 'Sound', items: [
      { k: 'sound', t: 'bool', label: 'All sound', def: true },
      { k: 'volume', t: 'range', label: 'Volume', def: 0.6, min: 0, max: 1, step: 0.05 },
      { k: 'ambience', t: 'bool', label: 'The room (a low hum, a clock)', def: true },
      { k: 'sfx', t: 'bool', label: 'The candle, the jaw, the eyes', def: true },
    ] },
    { group: 'Performance', items: [
      { k: 'fps', t: 'range', label: 'Frame rate cap', def: 60, min: 15, max: 120, step: 5 },
      { k: 'quality', t: 'select', label: 'Sharpness', def: 'sharp', opts: [['eco', 'Eco (lowest GPU)'], ['balanced', 'Balanced'], ['sharp', 'Sharp (Retina)']] },
      { k: 'saver', t: 'bool', label: 'Save power when still (full rate while you move; 30 fps when still, 20 when away)', def: true },
    ] },
    { group: 'Actions', items: [
      { k: 'actGust', t: 'action', label: 'Blow the candle out', act: 'gust' },
      { k: 'actAge', t: 'action', label: 'Five hundred years', act: 'age' },
      { k: 'actWatch', t: 'action', label: 'Open its eyes', act: 'watch' },
      { k: 'actDark', t: 'action', label: 'Lights out (toggle)', act: 'dark' },
      { k: 'actTheme', t: 'action', label: 'Next colours', act: 'theme' },
      { k: 'actUlt', t: 'action', label: 'Memento mori', act: 'ultimate', big: true },
      { k: 'actReset', t: 'action', label: 'Reset all settings', act: 'reset' },
    ] },
  ];

  const DEFAULTS = {};
  for (const g of SCHEMA) for (const it of g.items) if (it.t !== 'action') DEFAULTS[it.k] = it.def;

  root.GW_SCHEMA = { id: 'vanitas', name: 'Vanitas', THEMES, SCHEMA, DEFAULTS, VERSION: '2.0.0' };
})(typeof window !== 'undefined' ? window : globalThis);

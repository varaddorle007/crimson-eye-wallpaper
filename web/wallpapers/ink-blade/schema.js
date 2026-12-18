/* Ink Blade: settings schema. The settings panel, the Glyphwall app and the generated
 * Lively / Wallpaper Engine property files all read this. */
(function (root) {
  'use strict';

  const THEMES = {
    moonlight: { label: 'Moonlight',  moonColor: '#f3efe2', mistColor: '#b7c3d6', inkColor: '#a9b4c6', petalColor: '#ffb3c8', bladeColor: '#e6f0ff', bloodColor: '#ff2626' },
    bloodmoon: { label: 'Blood moon', moonColor: '#ff3a2c', mistColor: '#c99c9c', inkColor: '#b89494', petalColor: '#ff6f8f', bladeColor: '#ffe2dc', bloodColor: '#ff1a1a' },
    dawn:      { label: 'Dawn',       moonColor: '#ffd7a6', mistColor: '#e8c6bd', inkColor: '#b9a4b6', petalColor: '#ffc3d6', bladeColor: '#fff3df', bloodColor: '#ff3b30' },
    jade:      { label: 'Jade',       moonColor: '#e8fff1', mistColor: '#9ec8b4', inkColor: '#8db79f', petalColor: '#ffd0e0', bladeColor: '#e0fff0', bloodColor: '#ff2f55' },
    violet:    { label: 'Violet dusk', moonColor: '#f0e5ff', mistColor: '#aaa0cd', inkColor: '#9c94c2', petalColor: '#ffaee6', bladeColor: '#f1e9ff', bloodColor: '#ff2a6a' },
    sumi:      { label: 'Sumi ink',   moonColor: '#ffffff', mistColor: '#bcbcbc', inkColor: '#a3a3a3', petalColor: '#e4e4e4', bladeColor: '#ffffff', bloodColor: '#d9d9d9' },
  };
  const COLORS = ['moonColor', 'mistColor', 'inkColor', 'petalColor', 'bladeColor', 'bloodColor'];
  const themeOpts = Object.keys(THEMES).map(k => [k, THEMES[k].label]).concat([['custom', 'Custom']]);
  const STYLES = [
    ['ascii', 'ASCII letters'], ['dense', 'Dense ASCII'], ['shinobi', 'Katakana'], ['binary', 'Binary 0 1'], ['blocks', 'Shade blocks'],
    ['dots', 'Halftone dots'], ['braille', 'Braille dots'], ['slashes', 'Slashes / hatching'], ['pixels', 'Pixels'],
  ];

  // t: select | range | bool | color | action
  const SCHEMA = [
    { group: 'Landscape', items: [
      { k: 'moonSize', t: 'range', label: 'Moon size', def: 0.32, min: 0.12, max: 0.6, step: 0.01 },
      { k: 'moonX', t: 'range', label: 'Moon left / right', def: 0.42, min: -0.9, max: 0.9, step: 0.01 },
      { k: 'moonY', t: 'range', label: 'Moon height', def: 0.36, min: -0.1, max: 0.75, step: 0.01 },
      { k: 'moonBright', t: 'range', label: 'Moonlight', def: 1, min: 0.3, max: 1.8, step: 0.05 },
      { k: 'mist', t: 'range', label: 'Mist', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'peaks', t: 'range', label: 'Mountain height', def: 1, min: 0.5, max: 1.6, step: 0.05 },
      { k: 'bamboo', t: 'range', label: 'Bamboo stalks', def: 6, min: 0, max: 8, step: 1 },
      { k: 'pagoda', t: 'bool', label: 'Pagoda on the hill', def: true },
      { k: 'stars', t: 'range', label: 'Stars', def: 0.6, min: 0, max: 2, step: 0.05 },
    ] },
    { group: 'Wind and petals', items: [
      { k: 'wind', t: 'range', label: 'Wind', def: 0.35, min: 0, max: 1.5, step: 0.05 },
      { k: 'petals', t: 'range', label: 'Cherry petals', def: 0.45, min: 0, max: 2, step: 0.05 },
      { k: 'cursorWind', t: 'range', label: 'Your movement stirs the wind', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'parallax', t: 'range', label: 'Depth follows the cursor', def: 1, min: 0, max: 2, step: 0.05 },
    ] },
    { group: 'Colours', items: [
      { k: 'theme', t: 'select', label: 'Theme', def: 'moonlight', opts: themeOpts, presets: 'THEMES', colors: COLORS },
      { k: 'moonColor', t: 'color', label: 'Moon', def: THEMES.moonlight.moonColor },
      { k: 'mistColor', t: 'color', label: 'Mist and sky', def: THEMES.moonlight.mistColor },
      { k: 'inkColor', t: 'color', label: 'Mountains and bamboo', def: THEMES.moonlight.inkColor },
      { k: 'petalColor', t: 'color', label: 'Petals', def: THEMES.moonlight.petalColor },
      { k: 'bladeColor', t: 'color', label: 'The blade\'s light', def: THEMES.moonlight.bladeColor },
      { k: 'bloodColor', t: 'color', label: 'Blood (impact frame, storm moon)', def: THEMES.moonlight.bloodColor },
      { k: 'saturation', t: 'range', label: 'Saturation', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'brightness', t: 'range', label: 'Brightness', def: 1, min: 0.4, max: 1.8, step: 0.05 },
      { k: 'contrast', t: 'range', label: 'Contrast', def: 1, min: 0.5, max: 2, step: 0.05 },
    ] },
    { group: 'Render style', items: [
      { k: 'style', t: 'select', label: 'Style', def: 'ascii', opts: STYLES },
      { k: 'detail', t: 'range', label: 'Detail (columns)', def: 600, min: 90, max: 1000, step: 10 },
      { k: 'edges', t: 'bool', label: 'Slashes on edges (ASCII)', def: true },
      { k: 'bloom', t: 'range', label: 'Glow', def: 0.55, min: 0, max: 1.5, step: 0.05 },
      { k: 'scanlines', t: 'range', label: 'Scanlines', def: 0, min: 0, max: 1, step: 0.05 },
      { k: 'hud', t: 'bool', label: 'Show HUD text', def: true },
    ] },
    { group: 'Life', items: [
      { k: 'autoGust', t: 'range', label: 'A gust now and then (s, 0 = never)', def: 40, min: 0, max: 300, step: 5 },
      { k: 'autoCut', t: 'range', label: 'An unseen blade cuts now and then (s, 0 = never)', def: 0, min: 0, max: 300, step: 5 },
    ] },
    { group: 'Interaction', items: [
      { k: 'click', t: 'select', label: 'Click', def: 'slash', opts: [['slash', 'Sword cut'], ['off', 'Nothing']] },
      { k: 'dblclick', t: 'select', label: 'Double-click', def: 'cross', opts: [['cross', 'Cross cut'], ['gust', 'Gust of wind'], ['off', 'Nothing']] },
      { k: 'rightclick', t: 'select', label: 'Right-click', def: 'gust', opts: [['theme', 'Next colours'], ['gust', 'Gust of wind'], ['cross', 'Cross cut'], ['off', 'Nothing']] },
      { k: 'middleclick', t: 'select', label: 'Middle-click', def: 'gust', opts: [['gust', 'Gust of wind'], ['cross', 'Cross cut'], ['theme', 'Next colours'], ['off', 'Nothing']] },
      { k: 'wheel', t: 'select', label: 'Scroll wheel', def: 'wind', opts: [['wind', 'Wind up and down'], ['off', 'Nothing']] },
      { k: 'ultimate', t: 'select', label: 'Blossom storm trigger', def: 'both', opts: [['both', 'Hold or triple-click'], ['hold', 'Hold left button'], ['triple', 'Triple-click'], ['off', 'Off']] },
    ] },
    { group: 'Sound', items: [
      { k: 'sound', t: 'bool', label: 'All sound', def: true },
      { k: 'volume', t: 'range', label: 'Volume', def: 0.6, min: 0, max: 1, step: 0.05 },
      { k: 'music', t: 'bool', label: 'Koto', def: true },
      { k: 'ambience', t: 'bool', label: 'Night air (held reed chord)', def: true },
      { k: 'knock', t: 'bool', label: 'Bamboo knocker in the garden', def: true },
      { k: 'sfx', t: 'bool', label: 'Blade and wind sounds', def: true },
    ] },
    { group: 'Performance', items: [
      { k: 'fps', t: 'range', label: 'Frame rate cap', def: 60, min: 15, max: 120, step: 5 },
      { k: 'quality', t: 'select', label: 'Sharpness', def: 'sharp', opts: [['eco', 'Eco (lowest GPU)'], ['balanced', 'Balanced'], ['sharp', 'Sharp (Retina)']] },
      { k: 'saver', t: 'bool', label: 'Save power when still (full rate while you move; 30 fps when still, 20 when away)', def: true },
    ] },
    { group: 'Actions', items: [
      { k: 'actCut', t: 'action', label: 'Sword cut', act: 'slash' },
      { k: 'actCross', t: 'action', label: 'Cross cut', act: 'cross' },
      { k: 'actGust', t: 'action', label: 'Gust of wind', act: 'gust' },
      { k: 'actTheme', t: 'action', label: 'Next colours', act: 'theme' },
      { k: 'actStorm', t: 'action', label: 'Blossom storm', act: 'ultimate', big: true },
      { k: 'actReset', t: 'action', label: 'Reset all settings', act: 'reset' },
    ] },
  ];

  const DEFAULTS = {};
  for (const g of SCHEMA) for (const it of g.items) if (it.t !== 'action') DEFAULTS[it.k] = it.def;

  root.GW_SCHEMA = { id: 'ink-blade', name: 'Ink Blade', THEMES, SCHEMA, DEFAULTS, VERSION: '2.0.0' };
})(typeof window !== 'undefined' ? window : globalThis);

/* Crimson Eye — settings schema.
 * One source of truth for every setting: the in-page settings panel, the macOS app,
 * and the generated Lively (Windows) / Wallpaper Engine property files all read this. */
(function (root) {
  'use strict';

  const PATTERNS = [
    '1 TOMOE', '2 TOMOE', '3 TOMOE', 'BLOOD SEAL', 'PINWHEEL', 'TRIQUETRA',
    'HEXAGRAM', 'SIX BLADES', 'RIPPLE', 'ECLIPSE', 'VORTEX', 'THORN CROWN',
    'LOTUS', 'PENTACLE', 'FIVE SCYTHES', 'SERPENT', 'BLOOD MOON', 'ETERNAL',
  ];

  const STYLES = [
    ['ascii', 'ASCII letters'],
    ['dense', 'Dense ASCII'],
    ['shinobi', 'Shinobi glyphs (katakana)'],
    ['binary', 'Binary 0 1'],
    ['blocks', 'Shade blocks'],
    ['dots', 'Halftone dots'],
    ['braille', 'Braille dots'],
    ['slashes', 'Slashes / hatching'],
    ['pixels', 'Pixels'],
  ];

  const THEMES = {
    crimson:   { label: 'Crimson',        irisColor: '#ff2418', scleraColor: '#ffe4dc', veinColor: '#d0141c', inkColor: '#0a0003', glowColor: '#ffa094', spellColor: '#ff2a1a' },
    bloodmoon: { label: 'Blood Moon',     irisColor: '#c0000e', scleraColor: '#ffd0c8', veinColor: '#9a0012', inkColor: '#000000', glowColor: '#ff6050', spellColor: '#c00010' },
    hellfire:  { label: 'Hellfire',       irisColor: '#ff5a00', scleraColor: '#ffe6cc', veinColor: '#e02000', inkColor: '#0c0200', glowColor: '#ffd080', spellColor: '#ff4000' },
    violet:    { label: 'Violet Ripple',  irisColor: '#a070ff', scleraColor: '#eee6ff', veinColor: '#8040ff', inkColor: '#0c0018', glowColor: '#e0d0ff', spellColor: '#9050ff' },
    ghost:     { label: 'Ghost',          irisColor: '#a8ecff', scleraColor: '#f2fcff', veinColor: '#40b4e8', inkColor: '#001018', glowColor: '#ffffff', spellColor: '#60d4ff' },
    frost:     { label: 'Frost',          irisColor: '#3c8cff', scleraColor: '#eaf2ff', veinColor: '#2a62d8', inkColor: '#000818', glowColor: '#cfe2ff', spellColor: '#4a90ff' },
    toxic:     { label: 'Toxic',          irisColor: '#7cff3c', scleraColor: '#ecffe0', veinColor: '#30a400', inkColor: '#020e00', glowColor: '#e0ffc8', spellColor: '#40ff58' },
    serpent:   { label: 'Serpent Gold',   irisColor: '#ffb400', scleraColor: '#fff2d0', veinColor: '#e06a00', inkColor: '#120700', glowColor: '#fff2a8', spellColor: '#ff9400' },
    mono:      { label: 'Monochrome',     irisColor: '#d8d8d8', scleraColor: '#ffffff', veinColor: '#7a7a7a', inkColor: '#000000', glowColor: '#ffffff', spellColor: '#bdbdbd' },
    eclipse:   { label: 'Eclipse Gold',   irisColor: '#ffcc33', scleraColor: '#fff6dc', veinColor: '#c41010', inkColor: '#000000', glowColor: '#fff0b0', spellColor: '#e01818' },
    sakura:    { label: 'Sakura',         irisColor: '#ff5ca8', scleraColor: '#fff0f6', veinColor: '#e0206e', inkColor: '#14000a', glowColor: '#ffd0e6', spellColor: '#ff4f9a' },
    abyssal:   { label: 'Abyssal Teal',   irisColor: '#00d0b0', scleraColor: '#e0fff8', veinColor: '#007a8a', inkColor: '#00100e', glowColor: '#b0fff0', spellColor: '#00b4a0' },
    neon:      { label: 'Neon Hex',       irisColor: '#ff2bd6', scleraColor: '#f0f0ff', veinColor: '#7a2bff', inkColor: '#0a0014', glowColor: '#6ff7ff', spellColor: '#20e0ff' },
    bone:      { label: 'Bone & Blood',   irisColor: '#e8dcc4', scleraColor: '#fffaf0', veinColor: '#a0000c', inkColor: '#100800', glowColor: '#ffffff', spellColor: '#b02018' },
    jade:      { label: 'Jade Curse',     irisColor: '#2fd27a', scleraColor: '#eafff2', veinColor: '#c8a020', inkColor: '#001208', glowColor: '#f8f0b0', spellColor: '#20b060' },
  };

  // Colours of the other dimension (the Hollow, inside the eye).
  const DIM_THEMES = {
    spectral: { label: 'Spectral',       dimWall: '#9ff3ff', dimVein: '#a040ff', dimEye: '#e8f6ff', dimGlow: '#7ff4ff' },
    molten:   { label: 'Molten Gold',    dimWall: '#ffb020', dimVein: '#ff3a00', dimEye: '#fff0c0', dimGlow: '#ffd060' },
    bone:     { label: 'Bone & Blood',   dimWall: '#e8e0d0', dimVein: '#c00010', dimEye: '#ffffff', dimGlow: '#ff3020' },
    toxic:    { label: 'Toxic',          dimWall: '#90ff40', dimVein: '#a000ff', dimEye: '#e0ffd0', dimGlow: '#c0ff60' },
    abyss:    { label: 'Deep Abyss',     dimWall: '#2a7dff', dimVein: '#00e0c0', dimEye: '#d0e8ff', dimGlow: '#60c0ff' },
    crimson:  { label: 'Crimson Void',   dimWall: '#ff2a1a', dimVein: '#7a0010', dimEye: '#ffd8d0', dimGlow: '#ff6040' },
  };

  const pat = PATTERNS.map((n, i) => [i, n]);
  const themeOpts = Object.keys(THEMES).map(k => [k, THEMES[k].label]).concat([['custom', 'Custom']]);
  const dimThemeOpts = [['eye', 'Same as the eye']].concat(Object.keys(DIM_THEMES).map(k => [k, DIM_THEMES[k].label]), [['custom', 'Custom']]);

  // t: select | range | bool | color | action
  const SCHEMA = [
    { group: 'Eye', items: [
      { k: 'pattern', t: 'select', label: 'Pattern', def: 2, opts: pat },
      { k: 'eyes', t: 'range', label: 'Number of eyes', def: 1, min: 1, max: 10, step: 1 },
      { k: 'pattern2', t: 'select', label: 'Left eye pattern (two eyes)', def: -1, opts: [[-1, 'Same as right eye']].concat(pat) },
      { k: 'eyeSize', t: 'range', label: 'Eye size', def: 1, min: 0.5, max: 1.6, step: 0.05 },
      { k: 'follow', t: 'bool', label: 'Follow the cursor', def: true },
      { k: 'sensitivity', t: 'range', label: 'Look range', def: 1, min: 0.3, max: 2, step: 0.05 },
      { k: 'blink', t: 'bool', label: 'Blink', def: true },
      { k: 'spin', t: 'range', label: 'Spin speed', def: 1, min: 0, max: 3, step: 0.05 },
      { k: 'pupilSize', t: 'range', label: 'Pupil size', def: 1, min: 0.5, max: 1.8, step: 0.05 },
    ] },
    { group: 'Render style', items: [
      { k: 'style', t: 'select', label: 'Style', def: 'ascii', opts: STYLES },
      { k: 'detail', t: 'range', label: 'Detail (columns)', def: 600, min: 90, max: 1000, step: 10 },
      { k: 'edges', t: 'bool', label: 'Slashes on edges (ASCII)', def: true },
      { k: 'bloom', t: 'range', label: 'Glow', def: 0.6, min: 0, max: 1.5, step: 0.05 },
      { k: 'glitch', t: 'range', label: 'Glitch', def: 0.35, min: 0, max: 1, step: 0.05 },
      { k: 'scanlines', t: 'range', label: 'Scanlines', def: 0, min: 0, max: 1, step: 0.05 },
      { k: 'hud', t: 'bool', label: 'Show HUD text', def: true },
    ] },
    { group: 'Colours', items: [
      { k: 'theme', t: 'select', label: 'Theme', def: 'crimson', opts: themeOpts },
      { k: 'irisColor', t: 'color', label: 'Iris', def: THEMES.crimson.irisColor },
      { k: 'scleraColor', t: 'color', label: 'Eye white', def: THEMES.crimson.scleraColor },
      { k: 'veinColor', t: 'color', label: 'Veins', def: THEMES.crimson.veinColor },
      { k: 'inkColor', t: 'color', label: 'Pattern ink', def: THEMES.crimson.inkColor },
      { k: 'glowColor', t: 'color', label: 'Highlights', def: THEMES.crimson.glowColor },
      { k: 'spellColor', t: 'color', label: 'Background / spells', def: THEMES.crimson.spellColor },
      { k: 'saturation', t: 'range', label: 'Saturation', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'brightness', t: 'range', label: 'Brightness', def: 1, min: 0.4, max: 1.8, step: 0.05 },
      { k: 'contrast', t: 'range', label: 'Contrast', def: 1, min: 0.5, max: 2, step: 0.05 },
    ] },
    { group: 'Other dimension', items: [
      { k: 'dimTheme', t: 'select', label: 'Colours', def: 'spectral', opts: dimThemeOpts },
      { k: 'dimWall', t: 'color', label: 'Tunnel walls', def: DIM_THEMES.spectral.dimWall },
      { k: 'dimVein', t: 'color', label: 'Veins', def: DIM_THEMES.spectral.dimVein },
      { k: 'dimEye', t: 'color', label: 'Eyes in the walls', def: DIM_THEMES.spectral.dimEye },
      { k: 'dimGlow', t: 'color', label: 'Light', def: DIM_THEMES.spectral.dimGlow },
      { k: 'dimSpeed', t: 'range', label: 'Falling speed', def: 1, min: 0.2, max: 2.5, step: 0.05 },
      { k: 'dimEyes', t: 'range', label: 'Eyes in the walls (amount)', def: 0.5, min: 0, max: 1, step: 0.05 },
    ] },
    { group: 'Background', items: [
      { k: 'spells', t: 'bool', label: 'Spell circles', def: true },
      { k: 'runes', t: 'bool', label: 'Runes', def: true },
      { k: 'watchers', t: 'bool', label: 'Eyes in the dark', def: true },
      { k: 'tendrils', t: 'range', label: 'Tendrils', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'smoke', t: 'range', label: 'Smoke', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'bgIntensity', t: 'range', label: 'Background intensity', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'bgSpeed', t: 'range', label: 'Background speed', def: 1, min: 0, max: 3, step: 0.05 },
    ] },
    { group: 'Evolution', items: [
      { k: 'creep', t: 'select', label: 'Creep mode', def: 'cycle', opts: [['cycle', 'Rise and fall (loop)'], ['rise', 'Rise and stay'], ['fixed', 'Fixed level']] },
      { k: 'creepMinutes', t: 'range', label: 'Minutes to full wrath', def: 8, min: 1, max: 60, step: 1 },
      { k: 'level', t: 'range', label: 'Fixed level', def: 0.3, min: 0, max: 1, step: 0.01 },
      { k: 'anger', t: 'range', label: 'Anger (eye reddens)', def: 1, min: 0, max: 1.5, step: 0.05 },
      { k: 'veins', t: 'range', label: 'Vein visibility', def: 1.2, min: 0.2, max: 2.5, step: 0.05 },
      { k: 'tears', t: 'bool', label: 'Blood tears', def: true },
      { k: 'rage', t: 'bool', label: 'Clicks feed the rage', def: true },
    ] },
    { group: 'Interaction', items: [
      { k: 'click', t: 'select', label: 'Click', def: 'next', opts: [['next', 'Spin, next pattern'], ['random', 'Spin, random pattern'], ['spin', 'Spin only'], ['off', 'Nothing']] },
      { k: 'dblclick', t: 'select', label: 'Double-click', def: 'seal', opts: [['seal', 'Summon the seal'], ['off', 'Nothing']] },
      { k: 'rightclick', t: 'select', label: 'Right-click', def: 'eyes', opts: [['eyes', 'A hundred eyes'], ['dimension', 'Other dimension (toggle)'], ['prev', 'Spin, previous pattern'], ['off', 'Nothing']] },
      { k: 'middleclick', t: 'select', label: 'Middle-click', def: 'dimension', opts: [['dimension', 'Other dimension (toggle)'], ['eyes', 'A hundred eyes'], ['off', 'Nothing']] },
      { k: 'wheel', t: 'select', label: 'Scroll wheel', def: 'spin', opts: [['spin', 'Spin and pupil'], ['pattern', 'Change pattern'], ['off', 'Nothing']] },
      { k: 'ultimate', t: 'select', label: 'Ultimate trigger', def: 'both', opts: [['both', 'Hold or triple-click'], ['hold', 'Hold left button'], ['triple', 'Triple-click'], ['off', 'Off']] },
      { k: 'autoCycle', t: 'range', label: 'Auto-change pattern (s, 0 = off)', def: 0, min: 0, max: 120, step: 5 },
    ] },
    { group: 'Sound', items: [
      { k: 'sound', t: 'bool', label: 'All sound', def: true },
      { k: 'volume', t: 'range', label: 'Volume', def: 0.6, min: 0, max: 1, step: 0.05 },
      { k: 'music', t: 'bool', label: 'Background music', def: true },
      { k: 'heartbeat', t: 'bool', label: 'Heartbeat & monitor beep', def: true },
      { k: 'ambience', t: 'bool', label: 'Creepy ambience (whispers, creaks)', def: true },
      { k: 'sfx', t: 'bool', label: 'Click & action sounds', def: true },
      { k: 'glitchSound', t: 'bool', label: 'Glitch sounds', def: true },
      { k: 'dimMusic', t: 'bool', label: 'Other-dimension voices', def: true },
    ] },
    { group: 'Performance', items: [
      { k: 'fps', t: 'range', label: 'Frame rate cap', def: 60, min: 15, max: 120, step: 5 },
      { k: 'quality', t: 'select', label: 'Sharpness', def: 'sharp', opts: [['eco', 'Eco (lowest GPU)'], ['balanced', 'Balanced'], ['sharp', 'Sharp (Retina)']] },
      { k: 'saver', t: 'bool', label: 'Save power when still (full rate while you move; 30 fps when still, 20 when away)', def: true },
    ] },
    { group: 'Actions', items: [
      { k: 'actNext', t: 'action', label: 'Next pattern', act: 'next' },
      { k: 'actSeal', t: 'action', label: 'Summon the seal', act: 'seal' },
      { k: 'actEyes', t: 'action', label: 'A hundred eyes', act: 'eyes' },
      { k: 'actDim', t: 'action', label: 'Other dimension (toggle)', act: 'dimension' },
      { k: 'actUltimate', t: 'action', label: 'Ultimate', act: 'ultimate' },
      { k: 'actReset', t: 'action', label: 'Reset all settings', act: 'reset' },
    ] },
  ];

  const DEFAULTS = {};
  for (const g of SCHEMA) for (const it of g.items) if (it.t !== 'action') DEFAULTS[it.k] = it.def;

  root.CE_SCHEMA = { PATTERNS, STYLES, THEMES, DIM_THEMES, SCHEMA, DEFAULTS, VERSION: '1.0.0' };
})(typeof window !== 'undefined' ? window : globalThis);

/* Slipstream: settings schema. The settings panel, the Glyphwall app and the generated
 * Lively / Wallpaper Engine property files all read this. */
(function (root) {
  'use strict';

  // deep / line / glow / light: the lines from their shadow to their shine. thread: the one line the ball rides.
  // trailA..C: the hot trail, from the ball outwards.
  const T = (label, deepColor, lineColor, glowColor, lightColor, threadColor, trailA, trailB, trailC) =>
    ({ label, deepColor, lineColor, glowColor, lightColor, threadColor, trailA, trailB, trailC });
  const THEMES = {
    dusk:     T('Dusk violet',  '#160a4d', '#5a39ea', '#bf9cff', '#fff2ff', '#e8262c', '#ff4f93', '#ff7a1a', '#ffd23f'),
    tide:     T('Tide',         '#03203a', '#0f7fb8', '#7fe3ee', '#f0fffd', '#ff5a36', '#ff8a5c', '#ffc46b', '#fff0b0'),
    ember:    T('Ember',        '#2a0606', '#c8321e', '#ffa06a', '#fff3e2', '#35d0ff', '#7ae4ff', '#b8c8ff', '#f2ecff'),
    jade:     T('Jade',         '#04261c', '#14946a', '#8ff0c0', '#f2fff6', '#ff3d6e', '#ff6f91', '#ffab73', '#ffe27a'),
    rose:     T('Rose quartz',  '#3a0c2e', '#d0468f', '#ffb3d4', '#fff5fa', '#4a5bff', '#6f8bff', '#86d0ff', '#d8fbff'),
    acid:     T('Acid',         '#10240a', '#57b81c', '#d2ff6a', '#fbffe6', '#ff2bd0', '#ff5cf0', '#c05cff', '#7a7dff'),
    gold:     T('Gold leaf',    '#2a1804', '#b87a1a', '#ffd98a', '#fffaec', '#f03a2a', '#ff6a3c', '#ff9c4a', '#ffe2a0'),
    frost:    T('Frost',        '#0c1a33', '#5f86c8', '#c6dcff', '#ffffff', '#ff3b4f', '#ff8fa0', '#ffc2b0', '#fff0dc'),
    phosphor: T('Phosphor',     '#00140a', '#1a8c40', '#73f28c', '#d9ffe0', '#ffbf33', '#ff9933', '#ffcc4d', '#fff299'),
    mono:     T('Monochrome',   '#141414', '#6b6b6b', '#c4c4c4', '#ffffff', '#f2f2f2', '#b3b3b3', '#d9d9d9', '#ffffff'),
  };
  const COLORS = ['deepColor', 'lineColor', 'glowColor', 'lightColor', 'threadColor', 'trailA', 'trailB', 'trailC'];

  const O = (label, otherDeep, otherLine, otherGlow, otherLight, otherArm) => ({ label, otherDeep, otherLine, otherGlow, otherLight, otherArm });
  const OTHER = {
    furnace:  O('Furnace',     '#2b0500', '#d8361a', '#ff9a3c', '#fff0c8', '#8f6bff'),
    abyss:    O('Abyss',       '#001a2b', '#0a6f9c', '#55d6e8', '#eafffb', '#ff4f7a'),
    spectre:  O('Spectre',     '#0b0b16', '#5c6488', '#c3cbea', '#ffffff', '#ff2f3f'),
    orchid:   O('Orchid',      '#26042e', '#b026c8', '#ff8af0', '#fff0ff', '#ffc83d'),
    absinthe: O('Absinthe',    '#081f08', '#3f9c22', '#c8f060', '#fbffe0', '#ff5ad0'),
    ink:      O('White on black', '#0a0a0a', '#7a7a7a', '#d0d0d0', '#ffffff', '#ffffff'),
  };
  const OCOLORS = ['otherDeep', 'otherLine', 'otherGlow', 'otherLight', 'otherArm'];
  const opts = t => Object.keys(t).map(k => [k, t[k].label]).concat([['custom', 'Custom']]);
  const STYLES = [
    ['ascii', 'ASCII letters'], ['dense', 'Dense ASCII'], ['shinobi', 'Katakana'], ['binary', 'Binary 0 1'], ['blocks', 'Shade blocks'],
    ['dots', 'Halftone dots'], ['braille', 'Braille dots'], ['slashes', 'Slashes / hatching'], ['pixels', 'Pixels'],
  ];
  const ACTS = [['ripple', 'Ripple through the lines'], ['ball', 'Send a ball rolling'], ['surge', 'Surge'], ['other', 'The undertow (toggle)'], ['theme', 'Next colours'], ['off', 'Nothing']];

  // t: select | range | bool | color | action
  const SCHEMA = [
    { group: 'Lines', items: [
      { k: 'sky', t: 'range', label: 'Black sky at the top (0 = none)', def: 0, min: 0, max: 1, step: 0.01 },
      { k: 'lines', t: 'range', label: 'How many lines', def: 1, min: 0.4, max: 1.8, step: 0.05 },
      { k: 'speed', t: 'range', label: 'Flow speed', def: 1, min: -2, max: 4, step: 0.05 },
      { k: 'wave', t: 'range', label: 'Waviness', def: 1, min: 0, max: 3, step: 0.05 },
      { k: 'gloss', t: 'range', label: 'Shine', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'cursorPush', t: 'range', label: 'Lines part around the cursor', def: 1, min: 0, max: 2, step: 0.05 },
    ] },
    { group: 'Music', items: [
      { k: 'react', t: 'bool', label: 'Move to the music this computer plays', def: true },
      { k: 'reactBeat', t: 'range', label: 'The beat kicks the ball', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'reactNotes', t: 'range', label: 'Notes run down the lines', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'reactFlow', t: 'range', label: 'Loud parts speed it up', def: 1, min: 0, max: 2, step: 0.05 },
    ] },
    { group: 'Ball', items: [
      { k: 'ballSize', t: 'range', label: 'Size', def: 1, min: 0.4, max: 2, step: 0.05 },
      { k: 'ballX', t: 'range', label: 'Left / right', def: 0.68, min: 0.1, max: 0.9, step: 0.01 },
      { k: 'ballY', t: 'range', label: 'Height', def: 0.4, min: 0.12, max: 0.62, step: 0.01 },
      { k: 'push', t: 'range', label: 'How far it shoves the lines', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'trail', t: 'range', label: 'Hot trail', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'thread', t: 'bool', label: 'The line it rides is lit', def: true },
    ] },
    { group: 'Colours', items: [
      { k: 'theme', t: 'select', label: 'Theme', def: 'dusk', opts: opts(THEMES), presets: 'THEMES', colors: COLORS },
      { k: 'deepColor', t: 'color', label: 'Lines, in shadow', def: THEMES.dusk.deepColor },
      { k: 'lineColor', t: 'color', label: 'Lines', def: THEMES.dusk.lineColor },
      { k: 'glowColor', t: 'color', label: 'Lines, lit', def: THEMES.dusk.glowColor },
      { k: 'lightColor', t: 'color', label: 'Shine and ball', def: THEMES.dusk.lightColor },
      { k: 'threadColor', t: 'color', label: 'The line it rides', def: THEMES.dusk.threadColor },
      { k: 'trailA', t: 'color', label: 'Trail, at the ball', def: THEMES.dusk.trailA },
      { k: 'trailB', t: 'color', label: 'Trail, middle', def: THEMES.dusk.trailB },
      { k: 'trailC', t: 'color', label: 'Trail, far end', def: THEMES.dusk.trailC },
      { k: 'saturation', t: 'range', label: 'Saturation', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'brightness', t: 'range', label: 'Brightness', def: 1, min: 0.4, max: 1.8, step: 0.05 },
      { k: 'contrast', t: 'range', label: 'Contrast', def: 1, min: 0.5, max: 2, step: 0.05 },
    ] },
    { group: 'The undertow', items: [
      { k: 'other', t: 'select', label: 'Colours', def: 'furnace', opts: opts(OTHER), presets: 'OTHER', colors: OCOLORS },
      { k: 'otherDeep', t: 'color', label: 'Lines, in shadow', def: OTHER.furnace.otherDeep },
      { k: 'otherLine', t: 'color', label: 'Lines', def: OTHER.furnace.otherLine },
      { k: 'otherGlow', t: 'color', label: 'Lines, lit', def: OTHER.furnace.otherGlow },
      { k: 'otherLight', t: 'color', label: 'Shine', def: OTHER.furnace.otherLight },
      { k: 'otherArm', t: 'color', label: 'The lit arm', def: OTHER.furnace.otherArm },
      { k: 'twist', t: 'range', label: 'Twist', def: 1, min: 0, max: 2, step: 0.05 },
    ] },
    { group: 'Render style', items: [
      { k: 'style', t: 'select', label: 'Style', def: 'ascii', opts: STYLES },
      { k: 'detail', t: 'range', label: 'Detail (columns)', def: 600, min: 90, max: 1000, step: 10 },
      { k: 'edges', t: 'bool', label: 'Strokes follow the lines (ASCII)', def: true },
      { k: 'bloom', t: 'range', label: 'Glow', def: 0.7, min: 0, max: 1.5, step: 0.05 },
      { k: 'scanlines', t: 'range', label: 'Scanlines', def: 0, min: 0, max: 1, step: 0.05 },
      { k: 'hud', t: 'bool', label: 'Show HUD text', def: false },
    ] },
    { group: 'Life', items: [
      { k: 'pulse', t: 'range', label: 'Pulse', def: 0.4, min: 0, max: 1, step: 0.05 },
      { k: 'tempo', t: 'range', label: 'Pulses a minute', def: 48, min: 10, max: 180, step: 1 },
      { k: 'autoBall', t: 'range', label: 'Another ball rolls by (s, 0 = never)', def: 60, min: 0, max: 300, step: 5 },
    ] },
    { group: 'Interaction', items: [
      { k: 'click', t: 'select', label: 'Click', def: 'ripple', opts: ACTS },
      { k: 'dblclick', t: 'select', label: 'Double-click', def: 'surge', opts: ACTS },
      { k: 'rightclick', t: 'select', label: 'Right-click', def: 'ball', opts: ACTS },
      { k: 'middleclick', t: 'select', label: 'Middle-click', def: 'other', opts: ACTS },
      { k: 'wheel', t: 'select', label: 'Scroll wheel', def: 'flow', opts: [['flow', 'Push the lines on or back (they coast)'], ['lines', 'More or fewer lines'], ['off', 'Nothing']] },
      { k: 'ultimate', t: 'select', label: 'Let it go, trigger', def: 'both', opts: [['both', 'Hold or triple-click'], ['hold', 'Hold left button'], ['triple', 'Triple-click'], ['off', 'Off']] },
    ] },
    { group: 'Sound', items: [
      { k: 'sound', t: 'bool', label: 'All sound', def: true },
      { k: 'volume', t: 'range', label: 'Volume', def: 0.55, min: 0, max: 1, step: 0.05 },
      { k: 'music', t: 'bool', label: 'Electric piano', def: true },
      { k: 'ambience', t: 'bool', label: 'Low held chord', def: true },
      { k: 'sfx', t: 'bool', label: 'Ball, ripple and surge sounds', def: true },
    ] },
    { group: 'Performance', items: [
      { k: 'fps', t: 'range', label: 'Frame rate cap', def: 60, min: 15, max: 120, step: 5 },
      { k: 'quality', t: 'select', label: 'Sharpness', def: 'sharp', opts: [['eco', 'Eco (lowest GPU)'], ['balanced', 'Balanced'], ['sharp', 'Sharp (Retina)']] },
      { k: 'saver', t: 'bool', label: 'Save power when still (full rate while you move; 30 fps when still, 20 when away)', def: true },
    ] },
    { group: 'Actions', items: [
      { k: 'actRipple', t: 'action', label: 'Ripple', act: 'ripple' },
      { k: 'actBall', t: 'action', label: 'Send a ball rolling', act: 'ball' },
      { k: 'actSurge', t: 'action', label: 'Surge', act: 'surge' },
      { k: 'actOther', t: 'action', label: 'The undertow (toggle)', act: 'other' },
      { k: 'actTheme', t: 'action', label: 'Next colours', act: 'theme' },
      { k: 'actUlt', t: 'action', label: 'Let it go', act: 'ultimate', big: true },
      { k: 'actReset', t: 'action', label: 'Reset all settings', act: 'reset' },
    ] },
  ];

  const DEFAULTS = {};
  for (const g of SCHEMA) for (const it of g.items) if (it.t !== 'action') DEFAULTS[it.k] = it.def;

  root.GW_SCHEMA = { id: 'slipstream', name: 'Slipstream', THEMES, OTHER, SCHEMA, DEFAULTS, VERSION: '2.1.0' };
})(typeof window !== 'undefined' ? window : globalThis);

/* Event Horizon: settings schema. The settings panel, the Glyphwall app and the generated
 * Lively / Wallpaper Engine property files all read this. */
(function (root) {
  'use strict';

  // hot: the side of the disk that comes toward you; cold: the side that goes away; core: the inner edge.
  const THEMES = {
    blueshift:   { label: 'Blueshift',   hotColor: '#b4d0ff', coldColor: '#ff6a1a', coreColor: '#fff1dc', starColor: '#dde6ff', jetColor: '#8fb0ff' },
    ember:       { label: 'Ember',       hotColor: '#ffd99a', coldColor: '#ff4a0c', coreColor: '#fff4dc', starColor: '#ffe6cc', jetColor: '#ffa860' },
    ultraviolet: { label: 'Ultraviolet', hotColor: '#b39cff', coldColor: '#ff2f86', coreColor: '#f3eaff', starColor: '#e4d8ff', jetColor: '#c084ff' },
    glacier:     { label: 'Glacier',     hotColor: '#9cf2ff', coldColor: '#2c72ff', coreColor: '#ecfcff', starColor: '#dcf4ff', jetColor: '#70e6ff' },
    crimson:     { label: 'Crimson',     hotColor: '#ffae98', coldColor: '#d00c1c', coreColor: '#ffe6dc', starColor: '#ffd6cc', jetColor: '#ff4a38' },
    toxic:       { label: 'Toxic',       hotColor: '#d4ff86', coldColor: '#14a84a', coreColor: '#f2ffe2', starColor: '#e4ffdc', jetColor: '#78ff64' },
    mono:        { label: 'Monochrome',  hotColor: '#ffffff', coldColor: '#808080', coreColor: '#ffffff', starColor: '#e6e6e6', jetColor: '#cccccc' },
  };
  const COLORS = ['hotColor', 'coldColor', 'coreColor', 'starColor', 'jetColor'];
  const themeOpts = Object.keys(THEMES).map(k => [k, THEMES[k].label]).concat([['custom', 'Custom']]);
  const STYLES = [
    ['ascii', 'ASCII letters'], ['dense', 'Dense ASCII'], ['shinobi', 'Katakana'], ['binary', 'Binary 0 1'], ['blocks', 'Shade blocks'],
    ['dots', 'Halftone dots'], ['braille', 'Braille dots'], ['slashes', 'Slashes / hatching'], ['pixels', 'Pixels'],
  ];

  // t: select | range | bool | color | action
  const SCHEMA = [
    { group: 'Black hole', items: [
      { k: 'size', t: 'range', label: 'Size', def: 1, min: 0.6, max: 1.6, step: 0.05 },
      { k: 'tilt', t: 'range', label: 'View angle (90 = edge-on)', def: 80, min: 60, max: 88, step: 1 },
      { k: 'diskSize', t: 'range', label: 'Disk size', def: 12, min: 7, max: 18, step: 0.5 },
      { k: 'diskBright', t: 'range', label: 'Disk brightness', def: 1, min: 0.3, max: 2, step: 0.05 },
      { k: 'spin', t: 'range', label: 'Disk speed', def: 1, min: 0, max: 3, step: 0.05 },
      { k: 'doppler', t: 'range', label: 'Bright side / dark side', def: 0.6, min: 0, max: 1.5, step: 0.05 },
      { k: 'ring', t: 'range', label: 'Photon ring', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'reverse', t: 'bool', label: 'Reverse the spin', def: false },
    ] },
    { group: 'Stars', items: [
      { k: 'stars', t: 'range', label: 'Number of stars', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'starBright', t: 'range', label: 'Star brightness', def: 1, min: 0.3, max: 2, step: 0.05 },
      { k: 'twinkle', t: 'range', label: 'Twinkle', def: 0.5, min: 0, max: 1, step: 0.05 },
      { k: 'nebula', t: 'range', label: 'Milky Way', def: 0.6, min: 0, max: 2, step: 0.05 },
      { k: 'drift', t: 'range', label: 'Sky drift', def: 1, min: 0, max: 4, step: 0.1 },
      { k: 'gravity', t: 'range', label: 'Cursor gravity', def: 1, min: 0, max: 2, step: 0.05 },
    ] },
    { group: 'Colours', items: [
      { k: 'theme', t: 'select', label: 'Theme', def: 'blueshift', opts: themeOpts, presets: 'THEMES', colors: COLORS },
      { k: 'hotColor', t: 'color', label: 'Coming toward you', def: THEMES.blueshift.hotColor },
      { k: 'coldColor', t: 'color', label: 'Going away', def: THEMES.blueshift.coldColor },
      { k: 'coreColor', t: 'color', label: 'Inner edge', def: THEMES.blueshift.coreColor },
      { k: 'starColor', t: 'color', label: 'Starlight', def: THEMES.blueshift.starColor },
      { k: 'jetColor', t: 'color', label: 'Jets', def: THEMES.blueshift.jetColor },
      { k: 'saturation', t: 'range', label: 'Saturation', def: 1, min: 0, max: 2, step: 0.05 },
      { k: 'brightness', t: 'range', label: 'Brightness', def: 1, min: 0.4, max: 1.8, step: 0.05 },
      { k: 'contrast', t: 'range', label: 'Contrast', def: 1, min: 0.5, max: 2, step: 0.05 },
    ] },
    { group: 'Render style', items: [
      { k: 'style', t: 'select', label: 'Style', def: 'ascii', opts: STYLES },
      { k: 'detail', t: 'range', label: 'Detail (columns)', def: 600, min: 90, max: 1000, step: 10 },
      { k: 'edges', t: 'bool', label: 'Slashes on edges (ASCII)', def: true },
      { k: 'bloom', t: 'range', label: 'Glow', def: 0.6, min: 0, max: 1.5, step: 0.05 },
      { k: 'scanlines', t: 'range', label: 'Scanlines', def: 0, min: 0, max: 1, step: 0.05 },
      { k: 'hud', t: 'bool', label: 'Show HUD text', def: true },
    ] },
    { group: 'Life', items: [
      { k: 'autoFeed', t: 'range', label: 'A star falls in by itself (s, 0 = never)', def: 45, min: 0, max: 300, step: 5 },
    ] },
    { group: 'Interaction', items: [
      { k: 'click', t: 'select', label: 'Click', def: 'feed', opts: [['feed', 'Drop a star in'], ['off', 'Nothing']] },
      { k: 'dblclick', t: 'select', label: 'Double-click', def: 'jets', opts: [['jets', 'Fire the jets'], ['off', 'Nothing']] },
      { k: 'rightclick', t: 'select', label: 'Right-click', def: 'merger', opts: [['merger', 'A second black hole falls in and merges'], ['starfall', 'Starfall'], ['jets', 'Fire the jets'], ['off', 'Nothing']] },
      { k: 'middleclick', t: 'select', label: 'Middle-click', def: 'dimension', opts: [['dimension', 'Through to the other side (toggle)'], ['starfall', 'Starfall'], ['jets', 'Fire the jets'], ['off', 'Nothing']] },
      { k: 'drag', t: 'bool', label: 'Hold and drag to turn the black hole', def: true },
      { k: 'wheel', t: 'select', label: 'Scroll wheel', def: 'zoom', opts: [['zoom', 'Zoom in and out'], ['off', 'Nothing']] },
      { k: 'ultimate', t: 'select', label: 'Merger, also on', def: 'triple', opts: [['triple', 'Triple-click'], ['both', 'Hold or triple-click'], ['hold', 'Hold left button'], ['off', 'Right-click only']] },
    ] },
    { group: 'Sound', items: [
      { k: 'sound', t: 'bool', label: 'All sound', def: true },
      { k: 'volume', t: 'range', label: 'Volume', def: 0.6, min: 0, max: 1, step: 0.05 },
      { k: 'music', t: 'bool', label: 'Glass chords', def: true },
      { k: 'ambience', t: 'bool', label: 'Deep-space drone', def: true },
      { k: 'sfx', t: 'bool', label: 'Event sounds', def: true },
    ] },
    { group: 'Performance', items: [
      { k: 'fps', t: 'range', label: 'Frame rate cap', def: 60, min: 15, max: 120, step: 5 },
      { k: 'quality', t: 'select', label: 'Sharpness', def: 'sharp', opts: [['eco', 'Eco (lowest GPU)'], ['balanced', 'Balanced'], ['sharp', 'Sharp (Retina)']] },
      { k: 'saver', t: 'bool', label: 'Save power when still (full rate while you move; 30 fps when still, 20 when away)', def: true },
    ] },
    { group: 'Actions', items: [
      { k: 'actFeed', t: 'action', label: 'Drop a star in', act: 'feed' },
      { k: 'actJets', t: 'action', label: 'Fire the jets', act: 'jets' },
      { k: 'actFall', t: 'action', label: 'Starfall', act: 'starfall' },
      { k: 'actDim', t: 'action', label: 'Through to the other side (toggle)', act: 'dimension' },
      { k: 'actTheme', t: 'action', label: 'Next colours', act: 'theme' },
      { k: 'actMerge', t: 'action', label: 'Merger', act: 'ultimate', big: true },
      { k: 'actReset', t: 'action', label: 'Reset all settings', act: 'reset' },
    ] },
  ];

  const DEFAULTS = {};
  for (const g of SCHEMA) for (const it of g.items) if (it.t !== 'action') DEFAULTS[it.k] = it.def;

  root.GW_SCHEMA = { id: 'event-horizon', name: 'Event Horizon', THEMES, SCHEMA, DEFAULTS, VERSION: '2.0.0' };
})(typeof window !== 'undefined' ? window : globalThis);

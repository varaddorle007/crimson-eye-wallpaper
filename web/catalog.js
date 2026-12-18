// The Glyphwall library: every wallpaper the app ships. Each lives in wallpapers/<id>/ with an index.html,
// a schema.js and a thumb.jpg. `store` is the key the wallpaper keeps its settings under in a browser.
window.GLYPHWALL = {
  name: 'Glyphwall',
  version: '2.1.0',
  wallpapers: [
    {
      id: 'slipstream', name: 'Slipstream', accent: '#a98bff', store: 'glyphwall.slipstream.v1', isNew: true,
      tagline: 'A steel ball holding its place in a river of glossy lines.',
      about: 'It moves to the music you play. The lines part around your cursor. Click to send a ripple through them, double-click for a surge, right-click to drop another ball and watch it roll away over the horizon. Middle-click opens the undertow, where the same lines wind down into a whirlpool. Scroll to push the lines on or back. Hold to let it all go.',
      tags: ['Abstract', 'Interactive', 'Sound'],
    },
    {
      id: 'vanitas', name: 'Vanitas', accent: '#ff2d6f', store: 'glyphwall.vanitas.v1', isNew: true,
      tagline: 'A skull, its jaw and a candle, printed in dots.',
      about: 'Barthel Bruyn\'s old painting of a skull on a shelf, brought to life: the candle burns, its light moves over the bone, smoke curls up and dust turns in the light. Click and a gust puts the candle out; in the dark, its eyes light up and watch you. Hold and the candle burns down, and the whole picture crumbles away like sand.',
      tags: ['Dark', 'Interactive', 'Sound'],
    },
    {
      id: 'memento-mori', name: 'Memento Mori', accent: '#ff2d6f', store: 'glyphwall.memento-mori.v1', isNew: true,
      tagline: 'Van Gogh\'s skull, smoking in the dark.',
      about: "Van Gogh's skull with a burning cigarette, printed in dots. The ember glows and it breathes smoke through its teeth. Click and it takes a deep drag; right-click and it breathes out a long cloud that hangs round it; middle-click and the painting burns through to the other side, where the skull is charcoal and its cracks glow. Hold for the last cigarette.",
      tags: ['Dark', 'Interactive', 'Sound'],
    },
    {
      id: 'ink-blade', name: 'Ink Blade', accent: '#ff5a5a', store: 'glyphwall.ink-blade.v1', isNew: true,
      tagline: 'An ink-wash night. One cut and the screen slides apart.',
      about: 'A mountain night in ink wash: a huge moon, mist, bamboo and a pagoda, cherry petals on the wind. Click and a blade cuts the whole screen, which slides apart along the cut; double-click for a cross cut; right-click or middle-click for a gust. Hold for the blossom storm.',
      tags: ['Japan', 'Interactive', 'Sound'],
    },
    {
      id: 'neon-rain', name: 'Neon Rain', accent: '#ff2a6d', store: 'glyphwall.neon-rain.v1', isNew: true,
      tagline: 'Times Square in the rain, 1940s. Call the storm down.',
      about: 'A real night photograph of Times Square, every sign turned to neon, rain falling through it and the street holding it upside down. Click for lightning. Right-click and the storm breaks: a downpour on the wind and strike after strike. Middle-click to go through the puddle. Hold for a power surge.',
      tags: ['City', 'Interactive', 'Sound'],
    },
    {
      id: 'event-horizon', name: 'Event Horizon', accent: '#a9c4ff', store: 'glyphwall.event-horizon.v1', isNew: true,
      tagline: 'A black hole made of text. Its light is bent for real.',
      about: 'Drop stars in and watch them torn into streams. Fire the jets. Hold to grow a second black hole and let the two merge.',
      tags: ['Space', 'Interactive', 'Sound'],
    },
    {
      id: 'crimson-eye', name: 'Crimson Eye', accent: '#ff3030', store: 'crimsonEye.settings.v1',
      tagline: 'An eye of glyphs that watches, spins and strikes.',
      about: 'Seventeen patterns, a strike that tears the screen, a flip-board return, and another dimension behind it.',
      tags: ['Eye', 'Interactive', 'Sound'],
    },
  ],
};
// Hidden ones stay in the folder but are left out of the library and the app until they are good enough.
window.GLYPHWALL.wallpapers = window.GLYPHWALL.wallpapers.filter(w => !w.hidden);

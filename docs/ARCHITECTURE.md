# How Glyphwall is put together

Glyphwall is a library page, a catalogue, a shared engine and one folder per wallpaper:

| Part | What it does |
| --- | --- |
| `web/index.html` | the library: cards, a live preview, and the settings panel of the wallpaper you picked |
| `web/catalog.js` | the list of wallpapers the library and the macOS app read (the Windows app lists the folders) |
| `web/lib/glyphwall.js` | the shared engine: the character renderer, input and gestures, sound, settings, the host interface |
| `web/wallpapers/<id>/` | one wallpaper: `index.html` (its scene, physics and sounds), `schema.js` (its settings), `thumb.jpg` |

Every wallpaper answers to the same interface on `window.Glyphwall`, which is what the apps call: `pointer`, `input`,
`action`, `actions`, `set`, `get`, `pause`, `mute`, `hear`, `hears` and `state`. The rest of this page was written for Crimson Eye, the
first wallpaper, which carries its own renderer in its one page. The host interface it describes is the same one;
read `Glyphwall` for `CrimsonEye`, and `web/wallpapers/crimson-eye/` for the page's own files.

## Hearing music

A wallpaper that moves to music names the setting that turns it on (`hears: 'react'` in `GW.start`). The host asks
`Glyphwall.hears()` after the page loads and after a settings change, and while the answer is yes it calls
`Glyphwall.hear([rms, b1 … b32])` about 50 times a second: the loudness, then 32 bands from 40 Hz to 14 kHz in even
musical steps, 0 to 255 for -72 to -6 dB. `null`, silence and gaps are fine. A host that has left the app's own sounds
out, as the macOS app does, passes `true` after the array.

| Where | Who listens |
| --- | --- |
| macOS app | `macos/Ears.swift`: a Core Audio process tap (macOS 14.2+), open only while another app is playing |
| Windows app | `windows/host/Ears.cs`: WASAPI loopback on the default speakers |
| Lively, Wallpaper Engine | their own audio listeners, turned into the same 32 bands in `glyphwall.js` |

`macos/Bands.swift` and `windows/host/Bands.cs` do the same sums and have to stay the same.

The engine does the musical part once, for every host (`web/lib/glyphwall.js`, *Hearing*): it subtracts the wallpaper's
own sounds if they are in there, finds the beats, and keeps `GW.heard` (`playing`, `level`, `bass`, `mid`, `treble`, `bands`) up to date. A
wallpaper can also be told of each `beat(strength)`, `snap(strength)` (snares and hats) and `drop()`. A beat is a rise in
the low end that stands out from the last second and is near the loudest thing playing; with no drums for a while, the
notes carry the beat instead.

## Crimson Eye, and what a host does

```
          ┌───────────────────────────── the wallpaper page ─────────────────────────┐
          │  WebGL2 renderer  ·  effects  ·  Web Audio synth  ·  settings panel       │
          │  settings, presets, defaults come from its schema.js                       │
          └───────▲───────────────────────────────▲──────────────────────────────────┘
                  │ window.CrimsonEye (JS API)    │ window.__CE_HOST (injected before the page runs)
        ┌─────────┴──────────┐        ┌───────────┴───────────┐        ┌──────────────────────┐
        │ macOS host         │        │ Windows host          │        │ Lively / Wallpaper   │
        │ macos/main.swift   │        │ windows/host/*.cs     │        │ Engine (their own    │
        │ WKWebView          │        │ WebView2              │        │ property listeners)  │
        └────────────────────┘        └───────────────────────┘        └──────────────────────┘
```

The wallpaper is **one HTML file with no dependencies**. A host is a small native program that does the three
things a web page cannot: sit behind the desktop icons, see the mouse while it is behind them, and remember the
settings.

## The eye's renderer (web/wallpapers/crimson-eye/index.html)

A two-pass WebGL2 ASCII renderer. Pass A samples the scene once per character cell (eye, background, the other
dimension's tunnel); pass B stamps a glyph from an atlas for each cell. Keep `scene()` and `tunnel()` in the
shader at a single call site each: ANGLE's HLSL backend (used by Chrome/Edge/WebView2 on Windows) unrolls
repeated calls and compile times explode.

Sound is entirely synthesised with the Web Audio API (no audio files).

## What a host has to do

1. Create a borderless window per monitor, **behind the desktop icons**, and load the active wallpaper's `index.html` in a web view.
2. Before the page's scripts run, define `window.__CE_HOST`:

   | Field | Meaning |
   | --- | --- |
   | `config` | the saved settings: only the values that differ from the defaults |
   | `noAudio` | true on every monitor except one, so only one window makes sound |
   | `paused` | start paused |
   | `insetTop` / `insetRight` | pixels to keep the corner HUD clear of a menu bar or notch |
   | `platform` | `"macos"`, `"windows"`, … (informational) |
   | `preview` | true for the Settings window: the page shows its settings panel instead of the wallpaper |

3. Forward input, because a window behind the icons never receives the mouse:

   ```js
   CrimsonEye.pointer(x, y)                       // cursor position in CSS pixels, relative to this monitor
   CrimsonEye.input({t:'down', b:0, x, y})        // b: 0 left, 1 middle, 2 right      (t:'up' ends a left press)
   CrimsonEye.input({t:'wheel', dy, mode:0})      // dy in pixels, positive = scroll down
   ```
   Send clicks only when they land on the bare desktop, not on another window.

4. Drive it:

   ```js
   CrimsonEye.action('next' | 'prev' | 'random' | 'seal' | 'eyes' | 'dimension' | 'ultimate')
   CrimsonEye.set({ eyes: 3, sound: false })      // any keys from the wallpaper's schema.js
   CrimsonEye.pause(true | false)                 // stops drawing; call it when the monitor is covered or asleep
   CrimsonEye.openPanel()  /  CrimsonEye.get()  /  CrimsonEye.state()
   ```

5. Persist settings. The Settings window (the page loaded with `preview:true`) reports changes through the native
   bridge `window.webkit.messageHandlers.ce.postMessage(msg)`:

   ```
   { type: 'config', config: {…only non-default values…}, changed: {…keys that just changed…} }
   { type: 'action', name: 'next' | … }
   ```
   Store `config`, and forward `changed` to every wallpaper window with `CrimsonEye.set(changed)`.
   The macOS host receives this natively; the Windows host defines a one-line shim that forwards
   `webkit.messageHandlers.ce.postMessage` to `chrome.webview.postMessage`.

Lively and Wallpaper Engine do not use any of this: they call `livelyPropertyListener` /
`wallpaperPropertyListener`, which the page also implements, with the property list generated from its `schema.js`
by `tools/build-windows.mjs`.

## Adding a setting

Add it to the wallpaper's `schema.js` (key, label, type, default). The panel, the Lively properties, the Wallpaper Engine
`project.json` and the saved-settings diff all come from that one table; then read `cfg.yourKey` in
its `index.html`.

## The Windows host in a nutshell

- `Desktop.cs`: finds Explorer's `Progman` window, asks it to create the wallpaper layer (message `0x052C`), and
  parents a window under the icons. Three layouts are supported (classic `WorkerW`, Windows 11 24H2's `Progman`
  children, and an alternative); the tray menu can force one, and a plain bottom-most window is the fallback.
- `App.cs`: tray menu, a 30 Hz cursor poll, a low-level mouse hook that forwards clicks only if the click
  landed on the desktop, pause on lock, sleep, full-screen apps and covered monitors, run-at-startup, and
  restart-on-Explorer-crash.
- `WebForms.cs`: one WebView2 window per monitor plus the Settings window.
- `Store.cs`: one settings file per wallpaper in `%APPDATA%\Glyphwall`, and `%LOCALAPPDATA%\Glyphwall\log.txt`.
- `windows/installer/`: a per-user installer that carries the app as an embedded zip and doubles as the uninstaller.

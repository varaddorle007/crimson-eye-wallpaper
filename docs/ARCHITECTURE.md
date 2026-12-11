# How Crimson Eye is put together

```
          ┌───────────────────────────── web/index.html ─────────────────────────────┐
          │  WebGL2 renderer  ·  effects  ·  Web Audio synth  ·  settings panel       │
          │  settings, presets, defaults come from web/schema.js                       │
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

## The renderer (web/index.html)

A two-pass WebGL2 ASCII renderer. Pass A samples the scene once per character cell (eye, background, the other
dimension's tunnel); pass B stamps a glyph from an atlas for each cell. Keep `scene()` and `tunnel()` in the
shader at a single call site each: ANGLE's HLSL backend (used by Chrome/Edge/WebView2 on Windows) unrolls
repeated calls and compile times explode.

Sound is entirely synthesised with the Web Audio API (no audio files).

## What a host has to do

1. Create a borderless window per monitor, **behind the desktop icons**, and load `web/index.html` in a web view.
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
   CrimsonEye.set({ eyes: 3, sound: false })      // any keys from web/schema.js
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
`wallpaperPropertyListener`, which the page also implements, with the property list generated from `web/schema.js`
by `tools/build-windows.mjs`.

## Adding a setting

Add it to `web/schema.js` (key, label, type, default). The panel, the Lively properties, the Wallpaper Engine
`project.json` and the saved-settings diff all come from that one table; then read `cfg.yourKey` in
`web/index.html`.

## The Windows host in a nutshell

- `Desktop.cs`: finds Explorer's `Progman` window, asks it to create the wallpaper layer (message `0x052C`), and
  parents a window under the icons. Three layouts are supported (classic `WorkerW`, Windows 11 24H2's `Progman`
  children, and an alternative); the tray menu can force one, and a plain bottom-most window is the fallback.
- `App.cs`: tray menu, a 30 Hz cursor poll, a low-level mouse hook that forwards clicks only if the click
  landed on the desktop, pause on lock, sleep, full-screen apps and covered monitors, run-at-startup, and
  restart-on-Explorer-crash.
- `WebForms.cs`: one WebView2 window per monitor plus the Settings window.
- `Store.cs`: `%APPDATA%\CrimsonEye\config.json` and `%LOCALAPPDATA%\CrimsonEye\log.txt`.
- `windows/installer/`: a per-user installer that carries the app as an embedded zip and doubles as the uninstaller.

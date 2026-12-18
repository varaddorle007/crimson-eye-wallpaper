# Glyphwall

**Interactive live wallpapers made of text, for macOS and Windows.**

A small library of wallpapers drawn entirely in characters (letters, dots, slashes, braille, pixels and more). They
sit behind your desktop icons, move by themselves, and answer the mouse: left click, right click, middle click,
scroll, double-click and press-and-hold all do something different in each one.

Everything is drawn live on the GPU (WebGL2) and the sound is synthesised as it plays. There are no video files, no
network access and no third-party code in the wallpapers.

[MIT licensed](LICENSE) · no account, no ads, no telemetry

## The wallpapers

| Wallpaper | What it is | Left click | Right click | Middle click |
| --- | --- | --- | --- | --- |
| **Slipstream** | A steel ball holding its place in a river of glossy lines | A ripple runs through the lines | Drops another ball, which rolls away over the horizon | The undertow: the same lines wind down into a whirlpool |
| **Vanitas** | A skull, its jaw and a candle, printed in dots | A gust puts the candle out | The picture ages | The dark, where its eyes light up |
| **Memento Mori** | Van Gogh's skull, smoking in the dark | A deep drag | A long cloud of smoke | Burns through to the other side |
| **Ink Blade** | An ink-wash night | One cut, and the screen slides apart | A gust of wind | A gust of wind |
| **Neon Rain** | Times Square in the rain, 1940s | Lightning | The storm breaks | Through the puddle |
| **Event Horizon** | A black hole made of text, its light bent for real | Drops a star in | A second black hole falls in and merges | Through to the other side |
| **Crimson Eye** | An eye that watches, spins and strikes | The next pattern, and a strike | A hundred eyes | The other dimension |

Every click can be given a different action in the wallpaper's settings, under *Interaction*.

### Slipstream

The lines part around your cursor and close behind it; the ball stays where it is. Double-click sends a surge down the
lines, scrolling pushes them on or pulls them back, and holding the button for a second lets everything go at once.

**It moves to your music.** Play something on the computer, in any app, and each beat knocks the ball and sends a ring
out through the lines. The notes run down the lines as light, bass on one side and treble on the other, and loud parts
speed everything up. The wallpaper's own piano makes way while your music plays. *Music* in the settings turns each of
these up, down or off. It works in the macOS app (14.2 or later), the Windows app, Lively and Wallpaper Engine; on macOS
it needs a permission, [below](#hearing-your-music).

The lines fill the screen. For a black night sky above them, raise *Lines → Black sky at the top*.

It has 10 colour themes, or your own colours, 6 more colour sets for the undertow, 9 render styles and a detail slider
from 90 to 1000 columns. Its sounds are its own: there is no recorded music in it.

## Use it

Open **Glyphwall** to see the library. Pick a wallpaper to try it, make it yours with the settings beside it, and set it
as your wallpaper. Close the window and the wallpaper keeps running; the icon in the menu bar (macOS) or the system tray
(Windows) has the wallpaper's actions, sound, pause, start at login and Quit.

- Clicks reach the wallpaper when you click bare desktop. Clicks on windows, icons and the Dock are left alone.
- It rests when you can't see it, and slows down when the mouse is still. *Performance* in the settings has a
  frame-rate cap, sharpness, and *Detail* is the quickest way to make it lighter.
- With several displays each gets its own wallpaper, and only one of them makes sound.

### Hearing your music

The first time music plays with Slipstream on the desktop, macOS asks whether Glyphwall may record system audio. That is
the only permission that lets an app hear what others play. Glyphwall turns the sound into 32 loudness levels as it
arrives and draws with those: nothing is recorded, kept or sent anywhere. It stops listening when the wallpaper is
covered or paused, when the setting is off and, on macOS, when the music stops. Windows does not ask.

If you said no and changed your mind, it is in *System Settings → Privacy & Security → Screen & System Audio Recording*.
A copy you build yourself is signed ad hoc, so macOS may ask again after each new build.

## Get it

Glyphwall 2.0 has no packaged release yet, so for now it is built from source, below. The
[latest release](https://github.com/varaddorle007/crimson-eye-wallpaper/releases/latest) is still Crimson Eye 1.0.2,
the eye on its own; [its guide](docs/CRIMSON-EYE.md) covers installing it, every setting, and troubleshooting on
Windows.

## Build from source

You need a Mac for the macOS app. The Windows app builds on any system, because it targets .NET Framework 4.8, which
ships with Windows 10 and 11. It is cross-compiled on a Mac, so reports from real PCs are especially welcome.

| To build | You need | Command |
| --- | --- | --- |
| macOS app, zip and disk image | macOS 13+, Xcode command line tools (`xcode-select --install`) | `bash macos/build.sh` |
| Windows installer and portable zip | [.NET SDK 8+](https://dotnet.microsoft.com/download), `bash`, `zip` | `bash windows/build.sh` |
| One wallpaper for Lively and Wallpaper Engine | [Node.js](https://nodejs.org) 18+ | `node tools/build-windows.mjs slipstream` |

Everything lands in `dist/`. The builds are not signed with a paid certificate, so on first launch macOS wants
*right-click → Open* and Windows SmartScreen wants *More info → Run anyway*.

To look at the wallpapers without building anything, serve `web/` and open it in a browser:

```bash
python3 -m http.server 8771 --directory web
```

## Project layout

```
web/index.html           the library page
web/catalog.js           the list of wallpapers, with their names and descriptions
web/lib/glyphwall.js     the shared engine: renderer, input, sound, settings panel
web/wallpapers/<id>/     one wallpaper: index.html, schema.js (its settings), thumb.jpg
macos/                   the macOS app (Swift, WKWebView)
windows/host/            the Windows app (C#, .NET Framework 4.8 and WebView2)
windows/installer/       the Windows installer and uninstaller (per user, no admin rights)
tools/build-windows.mjs  the Lively zip and the Wallpaper Engine folder
docs/ARCHITECTURE.md     how the pages and the apps talk to each other
```

To add a wallpaper, make a folder in `web/wallpapers/` and an entry in `web/catalog.js`; both apps pick it up from
there. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits and notices

Glyphwall is released under the [MIT License](LICENSE). Vanitas, Memento Mori and Neon Rain are drawn from public-domain
pictures, credited in [THIRD-PARTY.md](THIRD-PARTY.md), which also covers Microsoft's WebView2 SDK in the Windows app.
Glyphwall is not affiliated with or endorsed by any artist, label, game, film or other franchise.

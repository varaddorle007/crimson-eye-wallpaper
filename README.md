# Crimson Eye

**An interactive ASCII eye live wallpaper for macOS and Windows.**

An eye drawn entirely in characters (letters, dots, slashes, pixels and more) that lives on your desktop.
It follows your cursor, spins and changes pattern when you click, slowly grows angrier the longer it watches,
and opens a door to another dimension inside its own pupil.

Everything is generated live on the GPU (WebGL2) and the sound is synthesised on the fly. There are no video
files, no downloads, no network access and no third-party code in the wallpaper itself.

[MIT licensed](LICENSE) · tiny installers (about 1 MB) · no account, no ads, no telemetry

---

## Download and install

Get the file for your system from the [**latest release**](https://github.com/varaddorle007/crimson-eye-wallpaper/releases/latest).

| You have | Download | Size |
| --- | --- | --- |
| **Mac** (Apple silicon or Intel) | `CrimsonEye-macOS.dmg` | 1.2 MB |
| **Windows 10 / 11** | `CrimsonEye-Setup.exe` | 0.85 MB |
| Windows, no installer | `CrimsonEye-Windows-portable.zip` | 0.65 MB |
| Windows with Lively Wallpaper | `CrimsonEye-Lively.zip` | 1.7 MB |
| Windows with Wallpaper Engine | `CrimsonEye-WallpaperEngine.zip` | 1.6 MB |

### macOS

1. Open `CrimsonEye-macOS.dmg` and drag **Crimson Eye** onto **Applications**. (If you just double-click the app
   inside the disk image instead, it offers to move itself to Applications for you.)
2. Open it from Applications, Launchpad or Spotlight. The first time macOS may say it can't verify the developer
   (the app is not notarised): **right-click the app → Open → Open**. You only do this once. If there is no Open
   button, go to *System Settings → Privacy & Security* and choose **Open Anyway**.
3. The eye appears behind your desktop icons, and the **app window** opens: a live preview of the eye with every
   setting beside it. macOS shows "Login Item Added": from now on **the wallpaper starts by itself every time you
   log in**, silently, with no window.

How it behaves
- **The wallpaper is always on**: it starts at every login. The **eye icon in the menu bar** controls it any time
  (settings, patterns, the seal, a hundred eyes, the other dimension, the ultimate, number of eyes, sound, pause,
  **Open at Login**, Quit).
- **The app is only there when you want it**: opening Crimson Eye from Launchpad or Spotlight shows its window (and
  a Dock icon while it's open). Close the window and the wallpaper keeps running. Quit (⌘Q or the menu bar) stops
  the wallpaper until your next login.
- Don't want it at login? Menu-bar eye → untick **Open at Login**. It stays off until you tick it again.

To remove it: menu-bar eye → untick Open at Login, Quit, then drag the app from Applications to the Bin.

Notes
- Built for macOS 13 (Ventura) and newer. Developed and tested on current macOS only.
- Clicks reach the wallpaper when you click bare desktop. Clicks on windows, the Dock or widgets are left alone.
- With **Stage Manager** or "Click wallpaper to reveal desktop" (macOS 14+) turned on, macOS itself moves windows
  aside when you click the wallpaper. Turn that off in *System Settings → Desktop & Dock* if it gets in the way.
- With several displays each display gets its own eye; only one makes sound.

### Windows — the installer (recommended)

1. Run `CrimsonEye-Setup.exe`. Windows SmartScreen may say *"Windows protected your PC"* because the installer is
   not code-signed: choose **More info → Run anyway**.
2. Click **Install**. It installs for your user only (no administrator rights, nothing in Program Files) into
   `%LOCALAPPDATA%\Programs\Crimson Eye`, adds a Start menu entry, and — if you leave the box ticked — starts
   with Windows.
3. The eye appears behind your desktop icons on every monitor. A small eye icon in the **system tray** (near the
   clock; it may be in the ^ overflow) holds everything: Settings…, patterns, seal, a hundred eyes, other
   dimension, ultimate, eyes 1–10, sound, pause, start with Windows, Troubleshooting, Quit.

Starting from the Start menu opens the app window (settings and live preview); at logon Windows starts it silently,
so the wallpaper is simply there.

To remove it: *Settings → Apps → Installed apps → Crimson Eye → Uninstall* (it asks whether to delete your
settings too). Silent install/uninstall for IT use: `CrimsonEye-Setup.exe /S` (add `/nostartup` and/or
`/nolaunch`) and `"%LOCALAPPDATA%\Programs\Crimson Eye\Uninstall.exe" /uninstall /S` (add `/purge` to delete
settings).

**Requirement: the Microsoft Edge WebView2 Runtime.** It already ships with Windows 11 and with every current
Windows 10 (it arrives with Edge updates). If it is missing the installer tells you and links to Microsoft's
free download: <https://developer.microsoft.com/microsoft-edge/webview2/> (choose the *Evergreen Bootstrapper*).

> **Status of the Windows app.** The Windows host was written and compiled on a Mac, because that is the machine
> it was developed on. It has not yet been run on a real Windows PC by its author. The wallpaper itself is the same
> page that runs on the Mac, but the part that puts it behind the desktop icons uses undocumented shell behaviour
> that differs between Windows versions, so please report what you see (open an issue and attach `log.txt`, see
> Troubleshooting below). If it does not work for you, the Lively and Wallpaper Engine packages below run the
> same wallpaper inside those apps.

### Windows — portable

Unzip `CrimsonEye-Windows-portable.zip` anywhere and run `CrimsonEye.exe`. Settings are kept in
`%APPDATA%\CrimsonEye`. Add `--window` to run as a plain window at the bottom of the stack instead of embedding
behind the icons, and `--background` to start without opening the settings window.

### Windows — Lively Wallpaper (free)

1. Install [Lively Wallpaper](https://www.rocksdanister.com/lively/) (Microsoft Store or its website).
2. Drag `CrimsonEye-Lively.zip` onto the Lively window (or **+ Add Wallpaper** → choose the zip).
3. In Lively → *Settings → Wallpaper → Wallpaper Input* choose **Mouse**, so the eye can see your cursor and clicks.
4. Click the wallpaper's **Customise** (sliders) icon for every setting.

Lively forwards left and right clicks. Middle-click may not be forwarded on every setup: if the other dimension
won't open, set *Right-click → Other dimension (toggle)* in Customise, or use its **Other dimension** button.

### Windows — Wallpaper Engine (Steam)

Unzip `CrimsonEye-WallpaperEngine.zip` and copy the `CrimsonEye-WallpaperEngine` folder into
`…\Steam\steamapps\common\wallpaper_engine\projects\myprojects\`, then pick **Crimson Eye** in Wallpaper Engine.
All settings appear in its properties panel. Make sure *Settings → General → Mouse input* is on.

---

## Controls

| Input | Default action (changeable in Settings → Interaction) |
| --- | --- |
| Move the mouse | The eye follows the cursor (with more than one eye, every eye does) |
| Click | The iris spins up and morphs into the next pattern, then strikes: two impact frames struck like a drum (rim, then skin), a blast of text flung out of the eye, letters knocked loose |
| Double-click | Summon the seal |
| Right-click | A hundred eyes open around you |
| **Middle-click** (mouse wheel) | **Fall into the eye: the other dimension.** It stays until you middle-click again |
| Press and hold (≈1 s), or triple-click | The ultimate |
| Scroll | Spins the iris; in the other dimension, scroll flies you deeper or back |

Keyboard (when the page has focus, for example in a browser preview): Space / → next pattern, ← previous,
U ultimate, E seal, Y hundred eyes, M or D other dimension, S sound on/off, H HUD, P settings, F fullscreen.

### The other dimension

Middle-click and the camera dives into the pupil, then you are falling down a tunnel built from rings of the
iris. The walls carry your selected pattern, eyes in the walls watch you with the same pattern, and at the far
end the iris itself waits. Move the cursor to steer, click to lunge forward, scroll to fly faster or back,
right-click to make every wall eye open at once, and use the ultimate in there too. Middle-click again to burst
back out through the far iris: you arrive home seeing the world the way that eye saw it, upside down and in
negative, washed in the other world's colour, and hear it muffled while a glass chord plays backwards. Then every
character turns back over like the cards of a departures board, row by row out from the eye, riffling through
letters and clacking as it lands home, and the world's sound clears as it goes. The dimension has its own colour presets (Settings →
Other dimension), including **Same as the eye**.

## Settings

The Settings window is the same on Mac and Windows (and appears as Customise in Lively and as properties in
Wallpaper Engine).

- **Eye**: 18 patterns, number of eyes (1–10), left-eye pattern for two-eye mode, size, follow cursor,
  look range, blink, spin speed, pupil size.
- **Render style**: ASCII letters, dense ASCII, katakana glyphs, binary, shade blocks, halftone dots, braille,
  slashes, pixels; detail 90–1000 columns (default 600); glow, glitch, scanlines, HUD text.
- **Colours**: 15 presets (Crimson, Blood Moon, Hellfire, Violet Ripple, Ghost, Frost, Toxic, Serpent Gold,
  Monochrome, Eclipse Gold, Sakura, Abyssal Teal, Neon Hex, Bone & Blood, Jade Curse) or Custom, plus
  saturation, brightness and contrast.
- **Other dimension**: colour presets (Spectral, Same as the eye, Molten Gold, Bone & Blood, Toxic, Deep Abyss,
  Crimson Void, Custom), wall, vein, eye and light colours, falling speed, amount of wall eyes.
- **Background**: spell circles, runes, eyes in the dark, tendrils, smoke, intensity, speed.
- **Evolution**: how the wrath rises (loop, rise and stay, or fixed level), minutes to full wrath, anger (the
  iris turns pinkish), vein visibility, blood tears, whether clicks feed the rage.
- **Interaction**: what click, double-click, right-click, middle-click, scroll and the ultimate trigger; auto-cycle.
- **Sound**: all sound, volume, and separate switches for background music, heartbeat and monitor beep, creepy
  ambience, click and action sounds, glitch sounds, other-dimension voices.
- **Performance**: frame-rate cap (default 60, up to 120 on high-refresh screens), sharpness (default Sharp),
  save power when still (full rate while you move or click, 30 fps when the mouse is still, 20 when you're away).

Settings are stored per user, as only the values you changed: macOS in the app's preferences, Windows in
`%APPDATA%\CrimsonEye\config.json`.

---

## Performance: small and quiet

- **Disk**: the macOS app is 1.5 MB unpacked; the Windows app is about 1.7 MB (of which the host program is
  0.2 MB). The wallpaper is a single 170 KB web page.
- **CPU and GPU**: all drawing is one WebGL2 pass pair on the GPU. The host programs do almost nothing: they
  forward the cursor at 30 Hz and sleep otherwise.
- **It rests when you can't see it**: it pauses completely while a window covers the monitor, while a full-screen
  app or game runs, while the screen is locked or asleep, and when you choose Pause. When the mouse is still it
  drops to 30 fps, and to 20 fps after 30 seconds away. On Windows it also asks WebView2 to trim memory while
  resting.
- **Measured on a MacBook Pro (Apple silicon, 3024×1964, default settings: 60 fps, detail 600, Sharp)**: about
  10 % of one CPU core while the mouse is still and up to about 25 % while you move it, which is 1–2.5 % of the
  whole processor; about 150 MB of memory across the app's processes (the web engine accounts for most of it).
- **Windows** memory is dominated by the Microsoft WebView2 processes (comparable to one browser tab), which is
  the price of a 1 MB installer instead of bundling a browser. Figures for Windows have not been measured yet.
- **Make it lighter**: Settings → Performance: lower the frame-rate cap, lower *Detail* (e.g. 300), set
  sharpness to Standard. Raise Detail toward 1000 on a strong GPU for a finer image.

---

## Troubleshooting

**Windows: I see the eye on top of everything / a black window / nothing at all.**
Tray icon → **Troubleshooting → Wallpaper layer** and try the other options. Windows has no official API for
drawing behind the icons and the method differs across versions: *Classic* is for Windows 10 and Windows 11 up to
23H2, *Windows 11 24H2* is for the newest builds, *Automatic* picks for you, and *Plain window* always works but
sits above the desktop icons. Then *Restart wallpaper*. The choice is remembered.

**Windows: it doesn't start / closes immediately.** Install the WebView2 Runtime (link above). Then look at
`%LOCALAPPDATA%\CrimsonEye\log.txt` (tray → Troubleshooting → Open log folder) and, if it isn't obvious, open an
issue with that file attached.

**Windows: the eye doesn't react to clicks.** Clicks are read from the desktop itself, so they work on bare
desktop only, not over windows. Antivirus or "game mode" tools that block low-level mouse hooks can stop it;
the eye then still follows the cursor but ignores clicks.

**There is no sound.** The first user click on the desktop wakes the audio engine on some systems; click the
wallpaper once. Check Settings → Sound, and that *All sound* is on. Only the main monitor plays sound.

**It's heavy on my laptop.** See *Make it lighter* above, or Pause when on battery.

---

## Build from source

You need a Mac for the macOS app; the Windows app builds on **any** OS because it targets .NET Framework 4.8
(which ships with Windows 10/11), so a Mac or Linux box with the .NET SDK can produce the Windows installer.

| To build | You need | Command |
| --- | --- | --- |
| macOS app, zip, DMG | macOS, Xcode command line tools (`xcode-select --install`) | `bash macos/build.sh` |
| Windows app and installer | [.NET SDK 8+](https://dotnet.microsoft.com/download), `bash`, `zip` | `bash windows/build.sh` |
| Lively and Wallpaper Engine packages | [Node.js](https://nodejs.org) 18+ | `node tools/build-windows.mjs` |
| Everything, ready to upload | all of the above | `bash tools/release.sh` |

Outputs land in `dist/` (and `dist/release/` for the release script, with `SHA256SUMS.txt`).

To try the wallpaper in a browser without building anything, open `web/index.html`. Add `?preview` for the
settings panel on its own.

Signing: `macos/build.sh` signs ad-hoc. For a build that opens without the right-click step, sign with a
Developer ID certificate and notarise it (`CODESIGN_IDENTITY="Developer ID Application: …" bash macos/build.sh`).
The Windows installer is unsigned; sign `CrimsonEye-Setup.exe` and `CrimsonEye.exe` with a code-signing
certificate to remove the SmartScreen warning.

## Project layout

```
web/index.html           the whole wallpaper: renderer, effects, sound, settings panel
web/schema.js            every setting, preset and default; single source of truth for all hosts
macos/main.swift         macOS host: desktop-level window, cursor and click forwarding, menu bar
macos/build.sh           builds the .app, the zip and the DMG
windows/host/            Windows host (C#, .NET Framework 4.8 + WebView2): behind-the-icons window, tray menu
windows/installer/       Windows installer / uninstaller (per-user, no admin rights)
windows/build.sh         builds the Windows host, the installer and the portable zip
tools/build-windows.mjs  builds the Lively zip and the Wallpaper Engine folder
tools/release.sh         builds everything and writes dist/release/
docs/ARCHITECTURE.md     how the page and the hosts talk to each other
```

Want to add another host (Linux, another wallpaper engine)? [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
describes the small `window.CrimsonEye` interface a host has to drive. Contributions are welcome, see
[CONTRIBUTING.md](CONTRIBUTING.md).

## Credits and notices

Crimson Eye is an original work released under the [MIT License](LICENSE). It is inspired by the look of ASCII
eye wallpapers shared on social media but contains none of their code or art. It is not affiliated with or
endorsed by any anime, manga, game or other franchise, and any resemblance of an iris pattern to a fictional
design is a matter of style, not licensing. If you redistribute or sell a build, describe it as what it is, an
"interactive ASCII eye live wallpaper", and don't use third-party franchise names, logos or character art in the
name, icon or store listing.

The Windows app redistributes Microsoft's WebView2 SDK libraries; see [THIRD-PARTY.md](THIRD-PARTY.md).

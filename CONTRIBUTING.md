# Contributing

Thanks for helping. The most useful things right now:

1. **Testing the Windows app on real machines.** Windows 10, Windows 11 23H2, Windows 11 24H2, multiple monitors,
   mixed DPI. Open an issue with your Windows version and the file from tray → Troubleshooting → Open log folder.
2. **A Linux host** (see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for what a host has to do).
3. New wallpapers, colour presets, sounds and render styles. Each wallpaper keeps everything configurable in its own
   `web/wallpapers/<id>/schema.js`.

## Working on the wallpaper

Run `python3 -m http.server 8771 --directory web` and open `http://localhost:8771/wallpapers/<id>/index.html`; each
wallpaper runs on its own in a browser. Useful query parameters:

| Parameter | Effect |
| --- | --- |
| `?preview` | the settings panel on its own |
| `?fresh` | ignore saved settings |
| `?debug` | exposes the wallpaper's internals on `window`, for the console |

Keep the wallpaper dependency-free and offline: no libraries, no fonts, no network requests.

## Building

See "Build from source" in the [README](README.md). Quick check that everything still builds:

```bash
bash macos/build.sh && bash windows/build.sh && node tools/build-windows.mjs
```

## Pull requests

- Keep a change focused, and describe how you tried it (OS, host, what you looked at).
- Don't commit build output (`dist/` is ignored) or binaries.
- Don't add franchise names, logos or character art to code, text or assets.

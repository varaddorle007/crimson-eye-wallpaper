# Third-party notices

The wallpapers themselves (`web/`) have **no third-party code**: no libraries, no fonts, no network requests.
Everything is drawn by their own WebGL shaders and their own Web Audio synthesis.

Three wallpapers are drawn from pictures in the public domain:

- **Vanitas**: Barthel Bruyn the Elder, *Vanitas*. Wikimedia Commons, `Barthel_(Bartholomäus)_Bruyn_-_Vanitas.JPG`.
- **Memento Mori**: Vincent van Gogh, *Head of a Skeleton with a Burning Cigarette* (1886). Wikimedia Commons, Google
  Art Project scan.
- **Neon Rain**: Gottscho-Schleisner, *New York City views: Times Square at night*. Library of Congress, by way of
  Wikimedia Commons, `New_York_City_views._LOC_gsc.5a22644.jpg`.

The **Windows app** (`windows/`) links against Microsoft's WebView2 SDK, which is redistributed in the
Windows installer and the portable zip:

| Component | Files | License |
| --- | --- | --- |
| Microsoft.Web.WebView2 (NuGet) | `Microsoft.Web.WebView2.Core.dll`, `Microsoft.Web.WebView2.WinForms.dll`, `runtimes/*/native/WebView2Loader.dll` | Microsoft WebView2 SDK license (BSD-3-Clause style; see https://www.nuget.org/packages/Microsoft.Web.WebView2/ ) |

The WebView2 **Runtime** that does the drawing is not included; it is part of Windows 11 and current
Windows 10, or a free Microsoft download: https://developer.microsoft.com/microsoft-edge/webview2/

The **macOS app** (`macos/`) uses only Apple system frameworks (AppKit, WebKit, ServiceManagement).

Build tooling (`dotnet`, `swiftc`, `node`) is not distributed with the project.

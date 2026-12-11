# Third-party notices

Crimson Eye's wallpaper itself (`web/`) has **no third-party code**: no libraries, no fonts, no network
requests. Everything is drawn by its own WebGL shader and its own Web Audio synthesis.

The **Windows app** (`windows/`) links against Microsoft's WebView2 SDK, which is redistributed in the
Windows installer and the portable zip:

| Component | Files | License |
| --- | --- | --- |
| Microsoft.Web.WebView2 (NuGet) | `Microsoft.Web.WebView2.Core.dll`, `Microsoft.Web.WebView2.WinForms.dll`, `runtimes/*/native/WebView2Loader.dll` | Microsoft WebView2 SDK license (BSD-3-Clause style; see https://www.nuget.org/packages/Microsoft.Web.WebView2/ ) |

The WebView2 **Runtime** that does the drawing is not included; it is part of Windows 11 and current
Windows 10, or a free Microsoft download: https://developer.microsoft.com/microsoft-edge/webview2/

The **macOS app** (`macos/`) uses only Apple system frameworks (AppKit, WebKit, ServiceManagement).

Build tooling (`dotnet`, `swiftc`, `node`) is not distributed with the project.

// Crimson Eye — macOS host.
//
// Puts the web renderer (web/index.html) behind the desktop icons on every screen.
// The wallpaper windows ignore the mouse; the app polls the cursor position and listens
// to global mouse events, and forwards clicks only when they land on the bare desktop.

import Cocoa
import WebKit
import ServiceManagement

let kConfigKey = "config.v1"
let kPausedKey = "paused"

// MARK: - Shared settings

final class Settings {
    static let shared = Settings()
    /// Only the values that differ from the defaults (what the page persists).
    var diff: [String: Any] {
        get {
            guard let s = UserDefaults.standard.string(forKey: kConfigKey),
                  let d = s.data(using: .utf8),
                  let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return [:] }
            return o
        }
        set {
            if let d = try? JSONSerialization.data(withJSONObject: newValue), let s = String(data: d, encoding: .utf8) {
                UserDefaults.standard.set(s, forKey: kConfigKey)
            }
        }
    }
    func json(_ o: Any) -> String {
        guard let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) else { return "{}" }
        return s
    }
}

func webRoot() -> URL {
    if let r = Bundle.main.resourceURL?.appendingPathComponent("web"), FileManager.default.fileExists(atPath: r.appendingPathComponent("index.html").path) { return r }
    // Running unbundled during development: ../web next to the executable's folder.
    return URL(fileURLWithPath: CommandLine.arguments[0]).deletingLastPathComponent().appendingPathComponent("../web").standardized
}

/// A WKWebView configured for the renderer: audio without a gesture, a host object injected
/// before the page's own script runs, and a message channel back to the app.
func makeWebView(frame: NSRect, host: [String: Any], handler: WKScriptMessageHandler?) -> WKWebView {
    let conf = WKWebViewConfiguration()
    conf.mediaTypesRequiringUserActionForPlayback = []
    conf.suppressesIncrementalRendering = true
    let ucc = WKUserContentController()
    let script = "window.__CE_HOST = \(Settings.shared.json(host));"
    ucc.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    if let h = handler { ucc.add(h, name: "ce") }
    conf.userContentController = ucc
    let wv = WKWebView(frame: frame, configuration: conf)
    wv.setValue(false, forKey: "drawsBackground")
    wv.autoresizingMask = [.width, .height]
    return wv
}

// MARK: - Wallpaper window (one per screen)

final class WallpaperWindow: NSWindow {
    let web: WKWebView
    let screenRef: NSScreen
    var occluded = false

    init(screen: NSScreen, primary: Bool) {
        screenRef = screen
        let menuBar = max(0, screen.frame.maxY - screen.visibleFrame.maxY)
        let host: [String: Any] = [
            "config": Settings.shared.diff,
            "noAudio": !primary,
            "insetTop": menuBar,
            "paused": UserDefaults.standard.bool(forKey: kPausedKey),
            "platform": "macos",
        ]
        web = makeWebView(frame: NSRect(origin: .zero, size: screen.frame.size), host: host, handler: nil)
        super.init(contentRect: screen.frame, styleMask: [.borderless], backing: .buffered, defer: false)
        setFrame(screen.frame, display: false)
        level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopIconWindow)) - 1)
        collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle, .fullScreenNone]
        ignoresMouseEvents = true
        isOpaque = true
        hasShadow = false
        backgroundColor = .black
        isReleasedWhenClosed = false
        animationBehavior = .none
        contentView = web
        let root = webRoot()
        web.loadFileURL(root.appendingPathComponent("index.html"), allowingReadAccessTo: root)
        orderFrontRegardless()
    }
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }

    func js(_ s: String) { web.evaluateJavaScript(s, completionHandler: nil) }
}

// MARK: - App

final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, NSWindowDelegate, NSMenuDelegate {
    var walls: [WallpaperWindow] = []
    var statusItem: NSStatusItem!
    var settingsWindow: NSWindow?
    var settingsWeb: WKWebView?
    var pollTimer: Timer?
    var lastMouse = NSPoint(x: -1, y: -1)
    var monitors: [Any] = []
    var userPaused = UserDefaults.standard.bool(forKey: kPausedKey)
    var systemPaused = false
    var desktopCache: (t: TimeInterval, p: NSPoint, v: Bool) = (0, .zero, false)
    var mouseHeld = false
    var lastBlocker = ""
    let debugLog = UserDefaults.standard.bool(forKey: "debugLog")

    /// Opt-in trace for support: `defaults write app.crimsoneye.wallpaper debugLog -bool true`.
    func dlog(_ s: @autoclosure () -> String) {
        guard debugLog else { return }
        let url = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Logs/CrimsonEye.log")
        let line = "\(Date()) \(s())\n"
        if let h = try? FileHandle(forWritingTo: url) { h.seekToEndOfFile(); h.write(line.data(using: .utf8)!); try? h.close() }
        else { try? line.write(to: url, atomically: true, encoding: .utf8) }
    }

    func applicationDidFinishLaunching(_ n: Notification) {
        let atLogin = launchedAtLogin()
        dlog("launch: atLogin=\(atLogin) path=\(Bundle.main.bundlePath)")
        buildMainMenu()
        buildWalls()
        buildMenu()
        startInput()
        observeSystem()
        ensureLoginItem()
        // Two ways to start: at login the wallpaper just appears, silently. Opening the app yourself (Launchpad,
        // Spotlight, Finder, the disk image) is you wanting its window, so the Settings window comes up too.
        if !atLogin {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) {
                if !self.installedLocation && !UserDefaults.standard.bool(forKey: "declinedInstall") && self.offerInstall() { return }
                self.openSettings()
            }
        }
    }

    // Start-up and installation -------------------------------------------------
    /// True when macOS started the app because it is a login item (or it was started with --background).
    func launchedAtLogin() -> Bool {
        if CommandLine.arguments.contains("--background") { return true }
        guard let ev = NSAppleEventManager.shared().currentAppleEvent else { return false }
        return ev.eventID == AEEventID(kAEOpenApplication)
            && ev.paramDescriptor(forKeyword: AEKeyword(keyAEPropData))?.enumCodeValue == OSType(keyAELaunchedAsLogInItem)
    }

    var installedLocation: Bool {
        let p = Bundle.main.bundlePath
        return p.hasPrefix("/Applications/") || p.hasPrefix(NSHomeDirectory() + "/Applications/")
    }

    /// The wallpaper is meant to always be there after you log in, so it registers itself as a login item
    /// (once it lives in Applications) and stays registered unless you turn "Open at Login" off yourself.
    func ensureLoginItem() {
        guard installedLocation, !UserDefaults.standard.bool(forKey: "loginOptOut") else { return }
        let svc = SMAppService.mainApp
        dlog("login item status: \(svc.status.rawValue)")
        if svc.status == .notRegistered || svc.status == .notFound {
            do { try svc.register() } catch { dlog("login item register failed: \(error)") }
        }
    }

    /// Offers to copy the app into Applications (so Launchpad, Spotlight and the login item all find it), then
    /// opens that copy. Returns true when the app is moving and this copy is quitting.
    func offerInstall() -> Bool {
        NSApp.activate(ignoringOtherApps: true)
        let a = NSAlert()
        a.messageText = "Move Crimson Eye to your Applications folder?"
        a.informativeText = "From there it starts by itself every time you log in, and you can open its settings any time from Launchpad or Spotlight."
        a.addButton(withTitle: "Move to Applications")
        a.addButton(withTitle: "Not Now")
        guard a.runModal() == .alertFirstButtonReturn else {
            UserDefaults.standard.set(true, forKey: "declinedInstall")
            return false
        }
        let src = URL(fileURLWithPath: Bundle.main.bundlePath)
        let dst = URL(fileURLWithPath: "/Applications/Crimson Eye.app")
        do {
            let fm = FileManager.default
            if fm.fileExists(atPath: dst.path) { try fm.trashItem(at: dst, resultingItemURL: nil) }
            try fm.copyItem(at: src, to: dst)
        } catch {
            let e = NSAlert()
            e.messageText = "Could not copy Crimson Eye to Applications"
            e.informativeText = "\(error.localizedDescription)\n\nYou can drag it there yourself in Finder."
            e.runModal()
            return false
        }
        let cfg = NSWorkspace.OpenConfiguration()
        cfg.createsNewApplicationInstance = true
        NSWorkspace.shared.openApplication(at: dst, configuration: cfg) { _, _ in
            DispatchQueue.main.async { NSApp.terminate(nil) }
        }
        return true
    }

    // The app's own menu bar (shown while its window is open) ---------------------
    func buildMainMenu() {
        let main = NSMenu()
        let appItem = NSMenuItem(); main.addItem(appItem)
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "About Crimson Eye", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(item("Settings…", #selector(openSettings), ","))
        let login = item("Open at Login", #selector(toggleLogin), ""); login.tag = 8; appMenu.addItem(login)
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Hide Crimson Eye", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(.separator())
        appMenu.addItem(item("Quit Crimson Eye (stops the wallpaper)", #selector(quit), "q"))
        appItem.submenu = appMenu
        let winItem = NSMenuItem(); main.addItem(winItem)
        let win = NSMenu(title: "Window")
        win.addItem(withTitle: "Close Window", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        win.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        winItem.submenu = win
        NSApp.mainMenu = main
        NSApp.windowsMenu = win
    }

    func validateMenuItem(_ item: NSMenuItem) -> Bool {
        if item.action == #selector(toggleLogin) { item.state = SMAppService.mainApp.status == .enabled ? .on : .off }
        return true
    }

    // Windows ------------------------------------------------------------------
    func buildWalls() {
        walls.forEach { $0.orderOut(nil); $0.web.removeFromSuperview() }
        walls = NSScreen.screens.enumerated().map { (i, s) in
            let w = WallpaperWindow(screen: s, primary: i == 0)
            w.delegate = self
            return w
        }
        applyPause()
    }

    func broadcast(_ s: String) { walls.forEach { $0.js(s) } }

    func windowDidChangeOcclusionState(_ n: Notification) {
        guard let w = n.object as? WallpaperWindow else { return }
        w.occluded = !w.occlusionState.contains(.visible)
        applyPause()
    }

    func applyPause() {
        for w in walls {
            let p = userPaused || systemPaused || w.occluded
            w.js("window.CrimsonEye && CrimsonEye.pause(\(p))")
        }
        if let item = statusItem?.menu?.item(withTag: 7) { item.state = userPaused ? .on : .off }
    }

    // Input --------------------------------------------------------------------
    func startInput() {
        // The cursor position is polled (30 Hz) rather than tracked by events: it needs no permission
        // and keeps working over other apps, so the eye always follows.
        pollTimer = Timer(timeInterval: 1.0 / 30.0, repeats: true) { [weak self] _ in self?.pollMouse() }
        RunLoop.main.add(pollTimer!, forMode: .common)

        // Clicks and scrolls come from a global monitor (no permission needed for mouse events);
        // isDesktop(at:) then decides whether the click landed on the wallpaper.
        let m1 = NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown, .otherMouseDown, .leftMouseUp, .scrollWheel]) { [weak self] e in
            self?.handle(e)
        }
        if let m1 = m1 { monitors.append(m1) }
    }

    func pollMouse() {
        if userPaused || systemPaused { return }
        let p = NSEvent.mouseLocation
        if p == lastMouse { return }
        lastMouse = p
        for w in walls where !w.occluded {
            let f = w.screenRef.frame
            let x = p.x - f.minX, y = f.maxY - p.y
            w.js("window.CrimsonEye && CrimsonEye.pointer(\(Int(x)),\(Int(y)))")
        }
    }

    /// True when a click at the point (global, bottom-left origin) lands on the desktop.
    /// The window server's own hit-test is used, so click-through overlays (notch and menu-bar
    /// utilities, the Dock's Stage Manager layer, transparent panels) don't count as covering it.
    func isDesktop(at p: NSPoint) -> Bool {
        let now = ProcessInfo.processInfo.systemUptime
        if now - desktopCache.t < 0.12 && hypot(desktopCache.p.x - p.x, desktopCache.p.y - p.y) < 4 { return desktopCache.v }
        var desk = true
        lastBlocker = ""
        let n = NSWindow.windowNumber(at: p, belowWindowWithWindowNumber: 0)
        if n > 0, let info = (CGWindowListCopyWindowInfo([.optionIncludingWindow], CGWindowID(n)) as? [[String: Any]])?.first {
            let layer = info[kCGWindowLayer as String] as? Int ?? 0
            if layer >= 0 {
                var overlay = false
                if layer > 0, let bd = info[kCGWindowBounds as String] as? [String: Any],
                   let r = CGRect(dictionaryRepresentation: bd as CFDictionary),
                   let scr = NSScreen.screens.first(where: { $0.frame.contains(p) }) {
                    overlay = r.width >= scr.frame.width * 0.95 && r.height >= scr.frame.height * 0.85
                }
                desk = overlay
                if !desk { lastBlocker = "\(info[kCGWindowOwnerName as String] ?? "?") layer \(layer)" }
            }
        }
        desktopCache = (now, p, desk)
        return desk
    }

    func handle(_ e: NSEvent) {
        if userPaused || systemPaused { return }
        let p = NSEvent.mouseLocation
        let onDesk: Bool
        switch e.type {
        case .leftMouseUp:
            if mouseHeld { mouseHeld = false; broadcast("window.CrimsonEye && CrimsonEye.input({t:'up',b:0})") }
            return
        default:
            onDesk = isDesktop(at: p)
        }
        if e.type != .scrollWheel { dlog("click \(e.type.rawValue) at \(Int(p.x)),\(Int(p.y)) desktop=\(onDesk)\(onDesk ? "" : " blocked by " + lastBlocker)") }
        guard onDesk else { return }
        for w in walls where !w.occluded {
            let f = w.screenRef.frame
            let x = Int(p.x - f.minX), y = Int(f.maxY - p.y)
            switch e.type {
            case .leftMouseDown:
                mouseHeld = true
                w.js("window.CrimsonEye && CrimsonEye.input({t:'down',b:0,x:\(x),y:\(y)})")
            case .rightMouseDown:
                w.js("window.CrimsonEye && CrimsonEye.input({t:'down',b:2,x:\(x),y:\(y)})")
            case .otherMouseDown where e.buttonNumber == 2:     // middle button: cross to the other side
                w.js("window.CrimsonEye && CrimsonEye.input({t:'down',b:1,x:\(x),y:\(y)})")
            case .scrollWheel:
                var dy = -e.scrollingDeltaY
                if !e.hasPreciseScrollingDeltas { dy *= 33 }
                if abs(dy) < 0.5 { continue }
                w.js("window.CrimsonEye && CrimsonEye.input({t:'wheel',dy:\(dy),mode:0})")
            default: break
            }
        }
    }

    // System events ------------------------------------------------------------
    func observeSystem() {
        let ws = NSWorkspace.shared.notificationCenter
        let off: (Notification) -> Void = { [weak self] _ in self?.systemPaused = true; self?.applyPause() }
        let on: (Notification) -> Void = { [weak self] _ in self?.systemPaused = false; self?.applyPause() }
        ws.addObserver(forName: NSWorkspace.screensDidSleepNotification, object: nil, queue: .main, using: off)
        ws.addObserver(forName: NSWorkspace.screensDidWakeNotification, object: nil, queue: .main, using: on)
        ws.addObserver(forName: NSWorkspace.willSleepNotification, object: nil, queue: .main, using: off)
        ws.addObserver(forName: NSWorkspace.didWakeNotification, object: nil, queue: .main, using: on)
        ws.addObserver(forName: NSWorkspace.sessionDidResignActiveNotification, object: nil, queue: .main, using: off)
        ws.addObserver(forName: NSWorkspace.sessionDidBecomeActiveNotification, object: nil, queue: .main, using: on)
        let dn = DistributedNotificationCenter.default()
        dn.addObserver(forName: .init("com.apple.screenIsLocked"), object: nil, queue: .main, using: off)
        dn.addObserver(forName: .init("com.apple.screenIsUnlocked"), object: nil, queue: .main, using: on)
        dn.addObserver(forName: .init("com.apple.screensaver.didstart"), object: nil, queue: .main, using: off)
        dn.addObserver(forName: .init("com.apple.screensaver.didstop"), object: nil, queue: .main, using: on)
        NotificationCenter.default.addObserver(forName: NSApplication.didChangeScreenParametersNotification, object: nil, queue: .main) { [weak self] _ in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { self?.buildWalls() }
        }
    }

    // Menu bar -----------------------------------------------------------------
    func buildMenu() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        if let b = statusItem.button {
            let img = NSImage(systemSymbolName: "eye.circle", accessibilityDescription: "Crimson Eye")
            img?.isTemplate = true
            b.image = img
        }
        let m = NSMenu()
        m.delegate = self
        m.addItem(withTitle: "Crimson Eye", action: nil, keyEquivalent: "").isEnabled = false
        m.addItem(.separator())
        m.addItem(item("Settings…", #selector(openSettings), ","))
        m.addItem(.separator())
        m.addItem(item("Next Pattern", #selector(actNext), "n"))
        m.addItem(item("Summon the Seal", #selector(actSeal), "e"))
        m.addItem(item("A Hundred Eyes", #selector(actEyes), "y"))
        m.addItem(item("Other Dimension (toggle)", #selector(actDimension), "d"))
        m.addItem(item("Ultimate", #selector(actUltimate), "u"))
        m.addItem(.separator())
        let eyesItem = NSMenuItem(title: "Eyes", action: nil, keyEquivalent: "")
        let sub = NSMenu()
        for n in 1...10 {
            let it = item(n == 1 ? "1 eye" : "\(n) eyes", #selector(setEyes(_:)), ""); it.tag = 100 + n; sub.addItem(it)
        }
        eyesItem.submenu = sub
        m.addItem(eyesItem)
        let snd = item("Sound", #selector(toggleSound), ""); snd.tag = 5; m.addItem(snd)
        m.addItem(.separator())
        let pause = item("Pause Wallpaper", #selector(togglePause), "p"); pause.tag = 7; m.addItem(pause)
        let login = item("Open at Login", #selector(toggleLogin), ""); login.tag = 8; m.addItem(login)
        m.addItem(.separator())
        m.addItem(item("Quit Crimson Eye", #selector(quit), "q"))
        statusItem.menu = m
    }
    func item(_ t: String, _ a: Selector, _ k: String) -> NSMenuItem {
        let i = NSMenuItem(title: t, action: a, keyEquivalent: k); i.target = self; return i
    }
    func menuWillOpen(_ menu: NSMenu) {
        let d = Settings.shared.diff
        let eyes = (d["eyes"] as? Int) ?? Int("\(d["eyes"] ?? 1)") ?? 1
        if let sub = menu.items.first(where: { $0.title == "Eyes" })?.submenu {
            for it in sub.items { it.state = it.tag == 100 + eyes ? .on : .off }
        }
        let sound = (d["sound"] as? Bool) ?? true
        menu.item(withTag: 5)?.state = sound ? .on : .off
        menu.item(withTag: 7)?.state = userPaused ? .on : .off
        menu.item(withTag: 8)?.state = SMAppService.mainApp.status == .enabled ? .on : .off
    }

    func action(_ name: String) {
        broadcast("window.CrimsonEye && CrimsonEye.action('\(name)')")
        settingsWeb?.evaluateJavaScript("window.CrimsonEye && CrimsonEye.action('\(name)')", completionHandler: nil)
    }
    @objc func actNext() { action("next") }
    @objc func actSeal() { action("seal") }
    @objc func actEyes() { action("eyes") }
    @objc func actDimension() { action("dimension") }
    @objc func actUltimate() { action("ultimate") }

    func setValue(_ k: String, _ v: Any) {
        var d = Settings.shared.diff
        d[k] = v
        Settings.shared.diff = d
        let js = "window.CrimsonEye && CrimsonEye.set(\(Settings.shared.json([k: v])))"
        broadcast(js)
        settingsWeb?.evaluateJavaScript(js, completionHandler: nil)
    }
    @objc func setEyes(_ sender: NSMenuItem) { setValue("eyes", sender.tag - 100) }
    @objc func toggleSound() { setValue("sound", !((Settings.shared.diff["sound"] as? Bool) ?? true)) }
    @objc func togglePause() {
        userPaused.toggle()
        UserDefaults.standard.set(userPaused, forKey: kPausedKey)
        applyPause()
    }
    @objc func toggleLogin() {
        do {
            if SMAppService.mainApp.status == .enabled {
                try SMAppService.mainApp.unregister()
                UserDefaults.standard.set(true, forKey: "loginOptOut")      // you turned it off: stay off
            } else {
                UserDefaults.standard.set(false, forKey: "loginOptOut")
                try SMAppService.mainApp.register()
            }
        } catch {
            let a = NSAlert()
            a.messageText = "Could not change the login item"
            a.informativeText = "\(error.localizedDescription)\n\nMove Crimson Eye to the Applications folder and try again."
            a.runModal()
        }
    }
    @objc func quit() { NSApp.terminate(nil) }

    // Settings window ----------------------------------------------------------
    /// Brings the app and its window to the front. macOS may refuse to activate an app that was started in the
    /// background (login, a script), so the window is also ordered front by force.
    func raise(_ w: NSWindow) {
        if #available(macOS 14.0, *) { NSApp.activate() } else { NSApp.activate(ignoringOtherApps: true) }
        NSRunningApplication.current.activate(options: [.activateAllWindows])
        w.makeKeyAndOrderFront(nil)
        w.orderFrontRegardless()
    }

    @objc func openSettings() {
        if let w = settingsWindow { if w.isMiniaturized { w.deminiaturize(nil) }; raise(w); return }
        let rect = NSRect(x: 0, y: 0, width: 1200, height: 740)
        let w = NSWindow(contentRect: rect, styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        w.title = "Crimson Eye — Settings"
        w.minSize = NSSize(width: 860, height: 560)
        w.isReleasedWhenClosed = false
        w.delegate = self
        w.backgroundColor = .black
        w.appearance = NSAppearance(named: .darkAqua)
        let host: [String: Any] = ["config": Settings.shared.diff, "preview": true, "noAudio": true, "platform": "macos"]
        let wv = makeWebView(frame: rect, host: host, handler: self)
        w.contentView = wv
        let root = webRoot()
        wv.loadFileURL(root.appendingPathComponent("index.html"), allowingReadAccessTo: root)   // preview mode comes from the host object
        w.center()
        settingsWindow = w
        settingsWeb = wv
        NSApp.setActivationPolicy(.regular)                         // show in the Dock and app switcher while open
        raise(w)
    }
    func windowWillClose(_ n: Notification) {
        guard let w = n.object as? NSWindow, w === settingsWindow else { return }
        settingsWeb?.configuration.userContentController.removeScriptMessageHandler(forName: "ce")
        settingsWeb = nil
        settingsWindow = nil
        NSApp.setActivationPolicy(.accessory)
    }

    func userContentController(_ c: WKUserContentController, didReceive msg: WKScriptMessage) {
        guard let body = msg.body as? [String: Any], let type = body["type"] as? String else { return }
        if type == "config" {
            if let diff = body["config"] as? [String: Any] { Settings.shared.diff = diff }
            if let ch = body["changed"] as? [String: Any], !ch.isEmpty { broadcast("window.CrimsonEye && CrimsonEye.set(\(Settings.shared.json(ch)))") }
        } else if type == "action", let name = body["name"] as? String {
            broadcast("window.CrimsonEye && CrimsonEye.action('\(name.filter { $0.isLetter })')")
        }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        openSettings(); return true
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()

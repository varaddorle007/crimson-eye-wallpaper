// Glyphwall — macOS host.
//
// Puts one wallpaper from the library (web/wallpapers/<id>/index.html) behind the desktop icons on every
// screen, and opens the library (web/index.html) in a window to pick one and customise it.
// The wallpaper windows ignore the mouse; the app polls the cursor position and listens to global mouse
// events, and forwards clicks only when they land on the bare desktop.

import Cocoa
import WebKit
import ServiceManagement
import JavaScriptCore

let kConfigsKey = "configs.v1"      // { wallpaper id: settings that differ from its defaults }
let kActiveKey = "active"
let kPausedKey = "paused"
let kOldBundle = "app.crimsoneye.wallpaper"   // the app's name before it became a library

// MARK: - The library on disk

func webRoot() -> URL {
    if let r = Bundle.main.resourceURL?.appendingPathComponent("web"), FileManager.default.fileExists(atPath: r.appendingPathComponent("index.html").path) { return r }
    // Running unbundled during development: ../web next to the executable's folder.
    return URL(fileURLWithPath: CommandLine.arguments[0]).deletingLastPathComponent().appendingPathComponent("../web").standardized
}

struct Wallpaper { let id: String; let name: String }

/// The wallpapers the library ships, read from web/catalog.js (the same list the library page shows).
let catalog: [Wallpaper] = {
    let url = webRoot().appendingPathComponent("catalog.js")
    guard let src = try? String(contentsOf: url, encoding: .utf8), let ctx = JSContext() else { return [] }
    ctx.evaluateScript("var window = this;")
    ctx.evaluateScript(src)
    guard let list = ctx.evaluateScript("JSON.stringify((window.GLYPHWALL||{}).wallpapers||[])")?.toString(),
          let d = list.data(using: .utf8), let arr = try? JSONSerialization.jsonObject(with: d) as? [[String: Any]] else { return [] }
    return arr.compactMap { o in
        guard let id = o["id"] as? String, let name = o["name"] as? String else { return nil }
        return Wallpaper(id: id, name: name)
    }
}()

// MARK: - Settings

final class Settings {
    static let shared = Settings()
    let ud = UserDefaults.standard

    /// Every wallpaper's settings, as the differences from its defaults (what the pages persist).
    var configs: [String: [String: Any]] {
        get {
            guard let s = ud.string(forKey: kConfigsKey), let d = s.data(using: .utf8),
                  let o = try? JSONSerialization.jsonObject(with: d) as? [String: [String: Any]] else { return [:] }
            return o
        }
        set { ud.set(json(newValue), forKey: kConfigsKey) }
    }
    func config(_ id: String) -> [String: Any] { configs[id] ?? [:] }
    func setConfig(_ id: String, _ diff: [String: Any]) { var c = configs; c[id] = diff; configs = c }

    var active: String {
        get {
            let a = ud.string(forKey: kActiveKey) ?? ""
            if catalog.contains(where: { $0.id == a }) { return a }
            return catalog.first?.id ?? "event-horizon"
        }
        set { ud.set(newValue, forKey: kActiveKey) }
    }

    /// Crimson Eye's settings from before the rename come along, and it stays your wallpaper.
    func migrate() {
        guard !ud.bool(forKey: "migrated.v1") else { return }
        ud.set(true, forKey: "migrated.v1")
        guard let old = UserDefaults(suiteName: kOldBundle) else { return }
        if let s = old.string(forKey: "config.v1"), let d = s.data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] {
            setConfig("crimson-eye", o)
        }
        if old.object(forKey: "config.v1") != nil || old.object(forKey: "paused") != nil {
            if ud.string(forKey: kActiveKey) == nil { active = "crimson-eye" }
            if old.bool(forKey: "paused") { ud.set(true, forKey: kPausedKey) }
            if old.bool(forKey: "loginOptOut") { ud.set(true, forKey: "loginOptOut") }
        }
    }

    func json(_ o: Any) -> String {
        guard let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) else { return "{}" }
        return s
    }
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

    init(screen: NSScreen, primary: Bool, wallpaper id: String) {
        screenRef = screen
        let menuBar = max(0, screen.frame.maxY - screen.visibleFrame.maxY)
        let host: [String: Any] = [
            "config": Settings.shared.config(id),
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
        web.loadFileURL(root.appendingPathComponent("wallpapers/\(id)/index.html"), allowingReadAccessTo: root)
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
    var libraryWindow: NSWindow?
    var libraryWeb: WKWebView?
    var pollTimer: Timer?
    var lastMouse = NSPoint(x: -1, y: -1)
    var monitors: [Any] = []
    var userPaused = UserDefaults.standard.bool(forKey: kPausedKey)
    var systemPaused = false
    var desktopCache: (t: TimeInterval, p: NSPoint, v: Bool) = (0, .zero, false)
    var mouseHeld = false
    var lastBlocker = ""
    var actions: [String: [(String, String)]] = [:]       // each wallpaper's quick actions, as it reported them
    var previewSound = false                               // the library is playing a preview's sound: the desktop keeps quiet
    var wallHears = false, previewHears = false            // whether the wallpaper, or the one previewed in the library, moves to music
    private var earsBox: Any?
    let debugLog = UserDefaults.standard.bool(forKey: "debugLog")

    /// Opt-in trace for support: `defaults write app.glyphwall debugLog -bool true`.
    func dlog(_ s: @autoclosure () -> String) {
        guard debugLog else { return }
        let url = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Logs/Glyphwall.log")
        let line = "\(Date()) \(s())\n"
        if let h = try? FileHandle(forWritingTo: url) { h.seekToEndOfFile(); h.write(line.data(using: .utf8)!); try? h.close() }
        else { try? line.write(to: url, atomically: true, encoding: .utf8) }
    }

    func applicationDidFinishLaunching(_ n: Notification) {
        let atLogin = launchedAtLogin()
        dlog("launch: atLogin=\(atLogin) path=\(Bundle.main.bundlePath) wallpapers=\(catalog.map { $0.id })")
        Settings.shared.migrate()
        stopOldApp()
        buildMainMenu()
        buildWalls()
        buildMenu()
        startInput()
        observeSystem()
        ensureLoginItem()
        // Two ways to start: at login the wallpaper just appears, silently. Opening the app yourself (Launchpad,
        // Spotlight, Finder, the disk image) is you wanting its window, so the library comes up too.
        if !atLogin {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) {
                if !self.installedLocation && !UserDefaults.standard.bool(forKey: "declinedInstall") && self.offerInstall() { return }
                self.offerRemoveOld()
                self.openLibrary()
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

    /// The app this one replaces would put its own wallpaper over this one: it is asked to quit.
    func stopOldApp() {
        if CommandLine.arguments.contains("--keep-old") { return }      // development: run beside the old app
        for a in NSRunningApplication.runningApplications(withBundleIdentifier: kOldBundle) {
            dlog("quitting the old Crimson Eye app (pid \(a.processIdentifier))")
            if !a.terminate() { a.forceTerminate() }
        }
    }

    var oldAppURL: URL? {
        for p in ["/Applications/Crimson Eye.app", NSHomeDirectory() + "/Applications/Crimson Eye.app"] where FileManager.default.fileExists(atPath: p) {
            if Bundle(path: p)?.bundleIdentifier == kOldBundle { return URL(fileURLWithPath: p) }
        }
        return nil
    }

    /// The old Crimson Eye app would still start itself at login. Offers (once) to move it to the Bin.
    func offerRemoveOld() {
        guard let old = oldAppURL, !UserDefaults.standard.bool(forKey: "askedRemoveOld"), !CommandLine.arguments.contains("--keep-old") else { return }
        UserDefaults.standard.set(true, forKey: "askedRemoveOld")
        NSApp.activate(ignoringOtherApps: true)
        let a = NSAlert()
        a.messageText = "Move the old Crimson Eye app to the Bin?"
        a.informativeText = "Crimson Eye is now one of the wallpapers in Glyphwall, with your settings carried over. The old app would still start by itself at login and cover Glyphwall's wallpaper."
        a.addButton(withTitle: "Move to Bin")
        a.addButton(withTitle: "Keep It")
        guard a.runModal() == .alertFirstButtonReturn else { return }
        stopOldApp()
        do { try FileManager.default.trashItem(at: old, resultingItemURL: nil) }
        catch {
            let e = NSAlert()
            e.messageText = "Could not move Crimson Eye to the Bin"
            e.informativeText = "\(error.localizedDescription)\n\nYou can drag it from Applications to the Bin yourself."
            e.runModal()
        }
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
        a.messageText = "Move Glyphwall to your Applications folder?"
        a.informativeText = "From there it starts by itself every time you log in, and you can open the library any time from Launchpad or Spotlight."
            + (oldAppURL != nil ? "\n\nThe old Crimson Eye app goes to the Bin: Crimson Eye is now one of the wallpapers in Glyphwall, with your settings carried over." : "")
        a.addButton(withTitle: "Move to Applications")
        a.addButton(withTitle: "Not Now")
        guard a.runModal() == .alertFirstButtonReturn else {
            UserDefaults.standard.set(true, forKey: "declinedInstall")
            return false
        }
        let src = URL(fileURLWithPath: Bundle.main.bundlePath)
        let dst = URL(fileURLWithPath: "/Applications/Glyphwall.app")
        do {
            let fm = FileManager.default
            if let old = oldAppURL { stopOldApp(); try? fm.trashItem(at: old, resultingItemURL: nil); UserDefaults.standard.set(true, forKey: "askedRemoveOld") }
            if fm.fileExists(atPath: dst.path) { try fm.trashItem(at: dst, resultingItemURL: nil) }
            try fm.copyItem(at: src, to: dst)
        } catch {
            let e = NSAlert()
            e.messageText = "Could not copy Glyphwall to Applications"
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
        appMenu.addItem(withTitle: "About Glyphwall", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(item("Library…", #selector(openLibrary), ","))
        let login = item("Open at Login", #selector(toggleLogin), ""); login.tag = 8; appMenu.addItem(login)
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Hide Glyphwall", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(.separator())
        appMenu.addItem(item("Quit Glyphwall (stops the wallpaper)", #selector(quit), "q"))
        appItem.submenu = appMenu
        let editItem = NSMenuItem(); main.addItem(editItem)          // so ⌘C / ⌘V / ⌘A work in the library's fields
        let edit = NSMenu(title: "Edit")
        edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = edit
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

    // Wallpaper windows ----------------------------------------------------------
    func buildWalls() {
        walls.forEach { $0.orderOut(nil); $0.web.removeFromSuperview() }
        let id = Settings.shared.active
        wallHears = false
        walls = NSScreen.screens.enumerated().map { (i, s) in
            let w = WallpaperWindow(screen: s, primary: i == 0, wallpaper: id)
            w.delegate = self
            return w
        }
        applyPause()
        fetchActions(id)
    }

    /// Asks the wallpaper for its quick actions once it has loaded, for the menu-bar menu.
    func fetchActions(_ id: String, tries: Int = 8) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { [weak self] in
            guard let self = self, let w = self.walls.first, Settings.shared.active == id else { return }
            w.web.evaluateJavaScript("window.Glyphwall ? JSON.stringify(Glyphwall.actions()) : ''") { r, _ in
                if let s = r as? String, let d = s.data(using: .utf8), let a = try? JSONSerialization.jsonObject(with: d) as? [[String]] {
                    self.actions[id] = a.compactMap { $0.count == 2 ? ($0[0], $0[1]) : nil }
                    self.dlog("\(id) loaded: actions \(a.map { $0.first ?? "" })")
                    self.askHears()
                    if self.previewSound { w.js("window.Glyphwall && Glyphwall.mute(true)") }
                } else if tries > 0 { self.fetchActions(id, tries: tries - 1) }
            }
        }
    }

    func broadcast(_ s: String) { walls.forEach { $0.js(s) } }

    func windowDidChangeOcclusionState(_ n: Notification) {
        guard let w = n.object as? WallpaperWindow else { return }
        w.occluded = !w.occlusionState.contains(.visible)
        applyPause()
    }

    func resting(_ w: WallpaperWindow) -> Bool { userPaused || systemPaused || w.occluded }
    func applyPause() {
        for w in walls { w.js("window.Glyphwall && Glyphwall.pause(\(resting(w)))") }
        applyEars()
        if let item = statusItem?.menu?.item(withTag: 7) { item.state = userPaused ? .on : .off }
    }

    // Hearing ------------------------------------------------------------------
    /// What the Mac is playing goes to the wallpapers that asked for it (macOS 14.2 and later).
    @available(macOS 14.2, *)
    var ears: Ears {
        if let e = earsBox as? Ears { return e }
        let e = Ears()
        e.log = { [weak self] s in self?.dlog(s) }
        e.onFrame = { [weak self] f in
            guard let self = self else { return }
            if self.wallHears { for w in self.walls where !self.resting(w) { w.js("window.Glyphwall && Glyphwall.hear(\(f), true)") } }
            if self.previewHears { self.libraryWeb?.evaluateJavaScript("window.GlyphwallLibrary && GlyphwallLibrary.hear(\(f), true)", completionHandler: nil) }
        }
        earsBox = e
        return e
    }
    func applyEars() {
        guard #available(macOS 14.2, *) else { return }
        ears.wanted = previewHears || (wallHears && walls.contains { !resting($0) })
    }
    /// Asks the wallpaper whether it listens: that is one of its own settings.
    func askHears() {
        walls.first?.web.evaluateJavaScript("!!(window.Glyphwall && Glyphwall.hears && Glyphwall.hears())") { [weak self] r, _ in
            self?.wallHears = (r as? Bool) ?? false
            self?.applyEars()
        }
    }
    @objc func openHearingSettings() {
        if let u = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_AudioCapture") { NSWorkspace.shared.open(u) }
    }

    // Input --------------------------------------------------------------------
    func startInput() {
        // The cursor position is polled (30 Hz) rather than tracked by events: it needs no permission
        // and keeps working over other apps, so the wallpaper always follows.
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
            w.js("window.Glyphwall && Glyphwall.pointer(\(Int(x)),\(Int(y)))")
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
            if mouseHeld { mouseHeld = false; broadcast("window.Glyphwall && Glyphwall.input({t:'up',b:0})") }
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
                w.js("window.Glyphwall && Glyphwall.input({t:'down',b:0,x:\(x),y:\(y)})")
            case .rightMouseDown:
                w.js("window.Glyphwall && Glyphwall.input({t:'down',b:2,x:\(x),y:\(y)})")
            case .otherMouseDown where e.buttonNumber == 2:
                w.js("window.Glyphwall && Glyphwall.input({t:'down',b:1,x:\(x),y:\(y)})")
            case .scrollWheel:
                var dy = -e.scrollingDeltaY
                if !e.hasPreciseScrollingDeltas { dy *= 33 }
                if abs(dy) < 0.5 { continue }
                w.js("window.Glyphwall && Glyphwall.input({t:'wheel',dy:\(dy),mode:0})")
            default: break
            }
        }
    }

    // System events ------------------------------------------------------------
    func observeSystem() {
        let ws = NSWorkspace.shared.notificationCenter
        // macOS may still start the old Crimson Eye app at login (its login item outlives it): it would cover this wallpaper.
        ws.addObserver(forName: NSWorkspace.didLaunchApplicationNotification, object: nil, queue: .main) { [weak self] n in
            if let a = n.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication, a.bundleIdentifier == kOldBundle { self?.stopOldApp() }
        }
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
    // The menu is rebuilt each time it opens: the wallpaper list, and the quick actions of the one showing.
    func buildMenu() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        if let b = statusItem.button {
            let img = NSImage(systemSymbolName: "character.textbox", accessibilityDescription: "Glyphwall")
            img?.isTemplate = true
            b.image = img
        }
        let m = NSMenu()
        m.delegate = self
        statusItem.menu = m
        fillMenu(m)
    }
    func fillMenu(_ m: NSMenu) {
        m.removeAllItems()
        let id = Settings.shared.active
        let name = catalog.first(where: { $0.id == id })?.name ?? id
        m.addItem(withTitle: "Glyphwall · \(name)", action: nil, keyEquivalent: "").isEnabled = false
        m.addItem(.separator())
        m.addItem(item("Library…", #selector(openLibrary), ","))
        let wpItem = NSMenuItem(title: "Wallpaper", action: nil, keyEquivalent: "")
        let sub = NSMenu()
        for w in catalog {
            let it = item(w.name, #selector(chooseWallpaper(_:)), ""); it.representedObject = w.id; it.state = w.id == id ? .on : .off
            sub.addItem(it)
        }
        wpItem.submenu = sub
        m.addItem(wpItem)
        m.addItem(.separator())
        for (i, (act, label)) in (actions[id] ?? []).enumerated() {
            let it = item(label, #selector(runAction(_:)), i < 9 ? "\(i + 1)" : ""); it.representedObject = act
            m.addItem(it)
        }
        let snd = item("Sound", #selector(toggleSound), ""); snd.tag = 5
        snd.state = ((Settings.shared.config(id)["sound"] as? Bool) ?? true) ? .on : .off
        m.addItem(snd)
        if #available(macOS 14.2, *), wallHears, ears.unheard { m.addItem(item("Can’t Hear Your Music? Check the Permission…", #selector(openHearingSettings), "")) }
        m.addItem(.separator())
        let pause = item("Pause Wallpaper", #selector(togglePause), "p"); pause.tag = 7; pause.state = userPaused ? .on : .off; m.addItem(pause)
        let login = item("Open at Login", #selector(toggleLogin), ""); login.tag = 8
        login.state = SMAppService.mainApp.status == .enabled ? .on : .off
        m.addItem(login)
        m.addItem(.separator())
        m.addItem(item("Quit Glyphwall", #selector(quit), "q"))
    }
    func item(_ t: String, _ a: Selector, _ k: String) -> NSMenuItem {
        let i = NSMenuItem(title: t, action: a, keyEquivalent: k); i.target = self; return i
    }
    func menuNeedsUpdate(_ menu: NSMenu) { if menu === statusItem.menu { fillMenu(menu) } }

    func jsString(_ s: String) -> String { Settings.shared.json([s]).dropFirst().dropLast().description }

    @objc func runAction(_ sender: NSMenuItem) {
        guard let act = sender.representedObject as? String else { return }
        let js = "window.Glyphwall && Glyphwall.action(\(jsString(act)))"
        broadcast(js)
    }
    @objc func chooseWallpaper(_ sender: NSMenuItem) {
        guard let id = sender.representedObject as? String else { return }
        apply(id)
    }
    func apply(_ id: String) {
        guard catalog.contains(where: { $0.id == id }), id != Settings.shared.active || walls.isEmpty else { return }
        Settings.shared.active = id
        dlog("wallpaper: \(id)")
        buildWalls()
        libraryWeb?.evaluateJavaScript("window.GlyphwallLibrary && GlyphwallLibrary.setActive(\(jsString(id)))", completionHandler: nil)
    }

    func setValue(_ k: String, _ v: Any) {
        let id = Settings.shared.active
        var d = Settings.shared.config(id)
        d[k] = v
        Settings.shared.setConfig(id, d)
        broadcast("window.Glyphwall && Glyphwall.set(\(Settings.shared.json([k: v])))")
        libraryWeb?.evaluateJavaScript("window.GlyphwallLibrary && GlyphwallLibrary.setConfig(\(jsString(id)), \(Settings.shared.json(d)))", completionHandler: nil)
    }
    @objc func toggleSound() { setValue("sound", !((Settings.shared.config(Settings.shared.active)["sound"] as? Bool) ?? true)) }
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
            a.informativeText = "\(error.localizedDescription)\n\nMove Glyphwall to the Applications folder and try again."
            a.runModal()
        }
    }
    @objc func quit() { NSApp.terminate(nil) }

    // The library window ---------------------------------------------------------
    /// Brings the app and its window to the front. macOS may refuse to activate an app that was started in the
    /// background (login, a script), so the window is also ordered front by force.
    func raise(_ w: NSWindow) {
        if #available(macOS 14.0, *) { NSApp.activate() } else { NSApp.activate(ignoringOtherApps: true) }
        NSRunningApplication.current.activate(options: [.activateAllWindows])
        w.makeKeyAndOrderFront(nil)
        w.orderFrontRegardless()
    }

    @objc func openLibrary() {
        if let w = libraryWindow { if w.isMiniaturized { w.deminiaturize(nil) }; raise(w); return }
        let rect = NSRect(x: 0, y: 0, width: 1280, height: 800)
        let w = NSWindow(contentRect: rect, styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        w.title = "Glyphwall"
        w.minSize = NSSize(width: 900, height: 580)
        w.isReleasedWhenClosed = false
        w.delegate = self
        w.backgroundColor = NSColor(red: 0.03, green: 0.03, blue: 0.04, alpha: 1)
        w.appearance = NSAppearance(named: .darkAqua)
        w.setFrameAutosaveName("GlyphwallLibrary")
        let host: [String: Any] = [
            "app": true, "configs": Settings.shared.configs, "active": Settings.shared.active, "platform": "macos",
            "version": Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "",
        ]
        let wv = makeWebView(frame: rect, host: host, handler: self)
        w.contentView = wv
        let root = webRoot()
        wv.loadFileURL(root.appendingPathComponent("index.html"), allowingReadAccessTo: root)
        if !w.setFrameUsingName("GlyphwallLibrary") { w.center() }
        libraryWindow = w
        libraryWeb = wv
        NSApp.setActivationPolicy(.regular)                         // show in the Dock and app switcher while open
        raise(w)
    }
    func windowWillClose(_ n: Notification) {
        guard let w = n.object as? NSWindow, w === libraryWindow else { return }
        libraryWeb?.configuration.userContentController.removeScriptMessageHandler(forName: "ce")
        libraryWeb?.loadHTMLString("", baseURL: nil)                // the preview stops now, not when the view is freed
        libraryWeb = nil
        libraryWindow = nil
        setPreviewSound(false)
        previewHears = false
        applyEars()
        NSApp.setActivationPolicy(.accessory)
    }

    func userContentController(_ c: WKUserContentController, didReceive msg: WKScriptMessage) {
        guard let body = msg.body as? [String: Any], let type = body["type"] as? String else { return }
        let id = (body["id"] as? String) ?? Settings.shared.active
        guard catalog.contains(where: { $0.id == id }) else { return }
        let showing = id == Settings.shared.active
        dlog("library: \(type) \(id)")
        switch type {
        case "config":
            if let diff = body["config"] as? [String: Any] { Settings.shared.setConfig(id, diff) }
            if showing, let ch = body["changed"] as? [String: Any], !ch.isEmpty { broadcast("window.Glyphwall && Glyphwall.set(\(Settings.shared.json(ch)))"); askHears() }
        case "action":
            if showing, let name = body["name"] as? String { broadcast("window.Glyphwall && Glyphwall.action(\(jsString(name.filter { $0.isLetter || $0.isNumber })))") }
        case "apply":
            apply(id)
        case "previewSound":
            setPreviewSound((body["on"] as? Bool) ?? false)
        case "hears":
            previewHears = (body["on"] as? Bool) ?? false
            applyEars()
        case "ready":
            if let a = body["actions"] as? [[String]] { actions[id] = a.compactMap { $0.count == 2 ? ($0[0], $0[1]) : nil } }
        default: break
        }
    }

    func setPreviewSound(_ on: Bool) {
        guard on != previewSound else { return }
        previewSound = on
        broadcast("window.Glyphwall && Glyphwall.mute(\(on))")
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        openLibrary(); return true
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()

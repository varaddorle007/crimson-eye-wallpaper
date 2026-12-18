// Glyphwall — Windows host.
//
// Puts the web renderer (web/wallpapers/<id>/index.html) behind the desktop icons on every monitor. The wallpaper windows can't
// receive the mouse there, so the app polls the cursor, listens to a low-level mouse hook, and forwards clicks
// only when they land on the bare desktop. It rests while a window covers the monitor, while a full-screen app
// runs, on lock and on sleep, so it costs almost nothing when you can't see it.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;
using Microsoft.Web.WebView2.Core;

namespace CrimsonEye
{
    static class AppIcon
    {
        static Icon small;
        public static Icon Small
        {
            get
            {
                if (small == null)
                {
                    try { using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("app.ico")) small = new Icon(s, 32, 32); }
                    catch (Exception) { small = SystemIcons.Application; }
                }
                return small;
            }
        }
        public static Icon Tray
        {
            get
            {
                try { using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("app.ico")) return new Icon(s, SystemInformation.SmallIconSize); }
                catch (Exception) { return SystemIcons.Application; }
            }
        }
    }

    static class Program
    {
        const string MutexName = @"Local\CrimsonEyeWallpaperHost", ShowEvent = @"Local\CrimsonEyeShowSettings";
        static App app;
        public static string[] Args = new string[0];

        [STAThread]
        static void Main(string[] args)
        {
            Args = args;
            bool created;
            using (var mutex = new Mutex(true, MutexName, out created))
            {
                if (!created)    // already running: open its settings, as clicking the Start menu entry would expect
                {
                    try { EventWaitHandle.OpenExisting(ShowEvent).Set(); } catch (Exception) { }
                    return;
                }
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.ThreadException += (s, e) => Log.Write("unhandled: " + e.Exception);
                AppDomain.CurrentDomain.UnhandledException += (s, e) => Log.Write("fatal: " + e.ExceptionObject);
                Log.Write("start " + Assembly.GetExecutingAssembly().GetName().Version + " args=" + string.Join(" ", args));
                app = new App(args);
                Application.Run(app);
                app.Dispose();
            }
        }

        public static void Restart()
        {
            try
            {   // start the new copy a moment later, once this one has released its single-instance lock
                Process.Start(new ProcessStartInfo("cmd.exe", "/c ping 127.0.0.1 -n 3 >nul & start \"\" \"" + Application.ExecutablePath + "\" --background")
                    { CreateNoWindow = true, UseShellExecute = false });
            }
            catch (Exception) { }
            Environment.Exit(0);
        }

        public static void WebViewFailed(Exception ex)
        {
            if (app != null) app.ReportWebViewProblem(ex);
        }
    }

    sealed class App : ApplicationContext
    {
        const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
        readonly List<WallForm> walls = new List<WallForm>();
        readonly NotifyIcon tray = new NotifyIcon();
        readonly System.Windows.Forms.Timer pollTimer = new System.Windows.Forms.Timer { Interval = 33 };
        readonly System.Windows.Forms.Timer slowTimer = new System.Windows.Forms.Timer { Interval = 1500 };
        readonly System.Windows.Forms.Timer rebuildTimer = new System.Windows.Forms.Timer { Interval = 900 };
        readonly SynchronizationContext ui;
        readonly bool background;
        readonly LowLevelMouseProc hookProc;
        readonly EventWaitHandle showEvent = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\CrimsonEyeShowSettings");
        readonly uint ownPid = (uint)Process.GetCurrentProcess().Id;
        readonly uint taskbarCreated = Native.RegisterWindowMessage("TaskbarCreated");
        CoreWebView2Environment env;
        SettingsForm settings;
        IntPtr hook = IntPtr.Zero;
        EmbedMode embed;
        bool userPaused, systemPaused, fullscreenPaused, mouseHeld, webProblemShown;
        bool previewSound, wallHears, previewHears;      // the last two: whether the wallpaper, or the library's preview, moves to music
        readonly Ears ears;
        readonly ToolStripMenuItem powers = new ToolStripMenuItem("Actions");
        Point lastMouse = new Point(int.MinValue, 0);
        ToolStripMenuItem soundItem, pauseItem, startupItem;
        readonly List<ToolStripMenuItem> eyeItems = new List<ToolStripMenuItem>();
        readonly Dictionary<EmbedMode, ToolStripMenuItem> modeItems = new Dictionary<EmbedMode, ToolStripMenuItem>();

        public App(string[] args)
        {
            ui = SynchronizationContext.Current ?? new WindowsFormsSynchronizationContext();
            background = args.Contains("--background");
            userPaused = Store.HostBool("paused", false);
            embed = args.Contains("--window") ? EmbedMode.Window : ParseMode(Store.HostString("embed", "auto"));
            hookProc = HookCallback;
            ears = new Ears(f => ui.Post(_ => Hear(f), null));
            Store.ImportEye();
            if (Store.FirstRun) Store.SetHost("active", Store.Active);
            BuildTray();
            rebuildTimer.Tick += (s, e) => { rebuildTimer.Stop(); BuildWalls(); };
            pollTimer.Tick += (s, e) => PollMouse();
            slowTimer.Tick += (s, e) => CheckCoverage();
            ThreadPool.RegisterWaitForSingleObject(showEvent, (st, to) => ui.Post(_ => OpenSettings(), null), null, -1, false);
            SystemEvents.DisplaySettingsChanged += (s, e) => { rebuildTimer.Stop(); rebuildTimer.Start(); };
            SystemEvents.SessionSwitch += OnSession;
            SystemEvents.PowerModeChanged += OnPower;
            SystemEvents.SessionEnding += (s, e) => Shutdown();
            new TaskbarWatcher(this, taskbarCreated);
            var starter = new System.Windows.Forms.Timer { Interval = 60 };   // start once the message loop is running
            starter.Tick += (s, e) => { starter.Stop(); starter.Dispose(); Start(); };
            starter.Start();
        }

        static EmbedMode ParseMode(string s)
        {
            EmbedMode m;
            return Enum.TryParse(s, true, out m) ? m : EmbedMode.Auto;
        }

        async void Start()
        {
            try
            {
                var opts = new CoreWebView2EnvironmentOptions(
                    "--autoplay-policy=no-user-gesture-required --disable-features=CalculateNativeWinOcclusion " +
                    "--disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows");
                Directory.CreateDirectory(Paths.WebViewData);
                env = await CoreWebView2Environment.CreateAsync(null, Paths.WebViewData, opts);
            }
            catch (Exception ex) { Log.Write("webview2 environment: " + ex); ReportWebViewProblem(ex); return; }

            BuildWalls();
            StartInput();
            // Started by Windows at logon (--background): the wallpaper just appears. Started by you (Start menu, the
            // installer's "start it" box, a second launch): you want the app's window, so Settings opens too.
            if (!background) ui.Post(_ => OpenSettings(), null);
            if (Store.FirstRun) Store.SetHost("firstRunDone", true);
        }

        public void ReportWebViewProblem(Exception ex)
        {
            if (webProblemShown) return;
            webProblemShown = true;
            var r = MessageBox.Show(
                "Glyphwall needs the Microsoft Edge WebView2 Runtime, which could not be started.\n\n" +
                "It is included with Windows 11 and current Windows 10. Open the download page now?\n\n(" + ex.Message + ")",
                "Glyphwall", MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
            if (r == DialogResult.Yes) { try { Process.Start("https://go.microsoft.com/fwlink/p/?LinkId=2124703"); } catch (Exception) { } }
            Shutdown();
        }

        // Wallpaper windows -----------------------------------------------------------------------
        void BuildWalls()
        {
            if (env == null) return;
            foreach (var w in walls) { try { w.Close(); w.Dispose(); } catch (Exception) { } }
            walls.Clear();
            wallHears = false;
            powers.DropDownItems.Clear();
            Desktop.Locate();
            var mode = Desktop.Resolve(embed);
            Log.Write("embed mode " + embed + " -> " + mode);
            foreach (var s in Screen.AllScreens)
            {
                var w = new WallForm(env, s, s.Primary, userPaused, mode);
                w.PageLoaded += async () =>
                {
                    var items = await w.Actions();
                    if (!walls.Contains(w)) return;
                    ApplyPause();
                    if (previewSound) w.Js("window.Glyphwall && Glyphwall.mute(true)");
                    if (w != walls[0]) return;
                    AskHears();
                    powers.DropDownItems.Clear();
                    foreach (var action in items)
                        if (action.Length == 2) powers.DropDownItems.Add(action[1], null, (sender, e) => RunAction(action[0]));
                };
                walls.Add(w);
            }
            ApplyPause();
            CheckCoverage();
        }

        // Hearing: what the PC is playing goes to the wallpapers that asked for it -----------------
        static bool Seen(WallForm w) { return !w.Occluded; }
        bool Awake { get { return !(userPaused || systemPaused || fullscreenPaused); } }
        void Hear(string f)
        {
            if (wallHears && Awake) foreach (var w in walls) if (Seen(w)) w.Js("window.Glyphwall&&Glyphwall.hear(" + f + ")");
            if (previewHears && settings != null) settings.Js("window.GlyphwallLibrary&&GlyphwallLibrary.hear(" + f + ")");
        }
        void ApplyEars() { ears.Wanted = (previewHears && settings != null) || (wallHears && Awake && walls.Any(Seen)); }
        async void AskHears()      // it is one of the wallpaper's own settings
        {
            if (walls.Count == 0) return;
            wallHears = await walls[0].Hears();
            ApplyEars();
        }

        void Broadcast(string js) { foreach (var w in walls) w.Js(js); }

        void ApplyPause()
        {
            foreach (var w in walls)
            {
                bool p = userPaused || systemPaused || fullscreenPaused || w.Occluded;
                w.Js("window.Glyphwall&&Glyphwall.pause(" + (p ? "true" : "false") + ")");
                w.SetLowMemory(p);
            }
            ApplyEars();
            if (pauseItem != null) pauseItem.Checked = userPaused;
            bool running = !(userPaused || systemPaused);
            if (running) { if (!pollTimer.Enabled) pollTimer.Start(); if (!slowTimer.Enabled) slowTimer.Start(); }
            else pollTimer.Stop();
        }

        void CheckCoverage()
        {
            if (walls.Count == 0) return;
            bool full = false;
            try { full = Desktop.FullScreenAppRunning(); } catch (Exception) { }
            var screens = Screen.AllScreens;
            var covered = Desktop.CoveredScreens(screens, ownPid);
            bool changed = full != fullscreenPaused;
            fullscreenPaused = full;
            foreach (var w in walls)
            {
                int i = Array.FindIndex(screens, s => s.DeviceName == w.Screen.DeviceName);
                bool occ = i >= 0 && covered.Contains(i);
                if (occ != w.Occluded) { w.Occluded = occ; changed = true; }
            }
            if (changed) ApplyPause();
        }

        // Input ----------------------------------------------------------------------------------
        void StartInput()
        {
            pollTimer.Start(); slowTimer.Start();
            hook = Native.SetWindowsHookEx(Native.WH_MOUSE_LL, hookProc, Native.GetModuleHandle(Process.GetCurrentProcess().MainModule.ModuleName), 0);
            if (hook == IntPtr.Zero) Log.Write("mouse hook failed: " + System.Runtime.InteropServices.Marshal.GetLastWin32Error());
        }

        /// Screen pixels to the page's CSS pixels on a monitor (the monitor's scale factor is already in DeviceDpi).
        static void Rel(WallForm w, POINT p, out int x, out int y)
        {
            double s = Math.Max(1.0, w.DeviceDpi / 96.0);
            x = (int)((p.X - w.Screen.Bounds.X) / s); y = (int)((p.Y - w.Screen.Bounds.Y) / s);
        }

        void PollMouse()   // the eye follows the cursor everywhere, over any window
        {
            if (userPaused || systemPaused || fullscreenPaused) return;
            var c = Cursor.Position;
            if (c == lastMouse) return;
            lastMouse = c;
            var p = new POINT { X = c.X, Y = c.Y };
            foreach (var w in walls)
            {
                if (w.Occluded) continue;
                int x, y; Rel(w, p, out x, out y);
                w.Js("window.Glyphwall&&Glyphwall.pointer(" + x + "," + y + ")");
            }
        }

        IntPtr HookCallback(int code, IntPtr wParam, IntPtr lParam)
        {
            try
            {
                if (code >= 0 && !(userPaused || systemPaused || fullscreenPaused))
                {
                    int msg = (int)wParam;
                    if (msg == Native.WM_LBUTTONUP)
                    {
                        if (mouseHeld) { mouseHeld = false; ui.Post(_ => Broadcast("window.Glyphwall&&Glyphwall.input({t:'up',b:0})"), null); }
                    }
                    else if (msg == Native.WM_LBUTTONDOWN || msg == Native.WM_RBUTTONDOWN || msg == Native.WM_MBUTTONDOWN || msg == Native.WM_MOUSEWHEEL)
                    {
                        var info = (MSLLHOOKSTRUCT)System.Runtime.InteropServices.Marshal.PtrToStructure(lParam, typeof(MSLLHOOKSTRUCT));
                        if (Desktop.IsDesktopAt(info.pt))
                        {
                            var pt = info.pt; int delta = (short)((info.mouseData >> 16) & 0xFFFF);
                            if (msg == Native.WM_LBUTTONDOWN) mouseHeld = true;
                            ui.Post(_ => ForwardClick(msg, pt, delta), null);
                        }
                    }
                }
            }
            catch (Exception ex) { Log.Write("hook: " + ex.Message); }
            return Native.CallNextHookEx(hook, code, wParam, lParam);
        }

        void ForwardClick(int msg, POINT pt, int delta)
        {
            foreach (var w in walls)
            {
                if (w.Occluded) continue;
                int x, y; Rel(w, pt, out x, out y);
                switch (msg)
                {
                    case Native.WM_LBUTTONDOWN: w.Js("window.Glyphwall&&Glyphwall.input({t:'down',b:0,x:" + x + ",y:" + y + "})"); break;
                    case Native.WM_RBUTTONDOWN: w.Js("window.Glyphwall&&Glyphwall.input({t:'down',b:2,x:" + x + ",y:" + y + "})"); break;
                    case Native.WM_MBUTTONDOWN: w.Js("window.Glyphwall&&Glyphwall.input({t:'down',b:1,x:" + x + ",y:" + y + "})"); break;
                    case Native.WM_MOUSEWHEEL:
                        double dy = -delta / 120.0 * 100.0;          // a wheel notch is 100 px, the same as a browser
                        w.Js("window.Glyphwall&&Glyphwall.input({t:'wheel',dy:" + dy.ToString("0.##", System.Globalization.CultureInfo.InvariantCulture) + ",mode:0})");
                        break;
                }
            }
        }

        // System events --------------------------------------------------------------------------
        void OnSession(object s, SessionSwitchEventArgs e)
        {
            if (e.Reason == SessionSwitchReason.SessionLock || e.Reason == SessionSwitchReason.ConsoleDisconnect || e.Reason == SessionSwitchReason.RemoteDisconnect) { systemPaused = true; ApplyPause(); }
            else if (e.Reason == SessionSwitchReason.SessionUnlock || e.Reason == SessionSwitchReason.ConsoleConnect || e.Reason == SessionSwitchReason.RemoteConnect) { systemPaused = false; ApplyPause(); }
        }
        void OnPower(object s, PowerModeChangedEventArgs e)
        {
            if (e.Mode == PowerModes.Suspend) { systemPaused = true; ApplyPause(); }
            else if (e.Mode == PowerModes.Resume) { systemPaused = false; ApplyPause(); rebuildTimer.Stop(); rebuildTimer.Start(); }
        }
        public void ExplorerRestarted() { Log.Write("explorer restarted"); rebuildTimer.Stop(); rebuildTimer.Start(); }

        // Tray menu ------------------------------------------------------------------------------
        void BuildTray()
        {
            var m = new ContextMenuStrip();
            m.Items.Add(new ToolStripMenuItem("Glyphwall") { Enabled = false });
            m.Items.Add(new ToolStripSeparator());
            m.Items.Add("Library…", null, (s, e) => OpenSettings());
            m.Items.Add(powers);
            var eyes = new ToolStripMenuItem("Eyes");
            for (int n = 1; n <= 10; n++)
            {
                int k = n;
                var it = new ToolStripMenuItem(n == 1 ? "1 eye" : n + " eyes", null, (s, e) => SetValue("eyes", k)) { Tag = n };
                eyeItems.Add(it); eyes.DropDownItems.Add(it);
            }
            m.Items.Add(eyes);
            soundItem = new ToolStripMenuItem("Sound", null, (s, e) => SetValue("sound", !ConfigBool("sound", true)));
            m.Items.Add(soundItem);
            m.Items.Add(new ToolStripSeparator());
            pauseItem = new ToolStripMenuItem("Pause Wallpaper", null, (s, e) => TogglePause());
            m.Items.Add(pauseItem);
            startupItem = new ToolStripMenuItem("Start with Windows", null, (s, e) => SetStartup(!GetStartup()));
            m.Items.Add(startupItem);
            var trouble = new ToolStripMenuItem("Troubleshooting");
            var layer = new ToolStripMenuItem("Wallpaper layer");
            foreach (var pair in new[] {
                Tuple.Create(EmbedMode.Auto, "Automatic"), Tuple.Create(EmbedMode.Classic, "Classic (Windows 10 / 11 before 24H2)"),
                Tuple.Create(EmbedMode.Progman, "Windows 11 24H2"), Tuple.Create(EmbedMode.WorkerChild, "Alternative (wallpaper window)"),
                Tuple.Create(EmbedMode.Window, "Plain window (behind other windows)") })
            {
                var mode = pair.Item1;
                var it = new ToolStripMenuItem(pair.Item2, null, (s, e) => SetEmbed(mode));
                modeItems[mode] = it; layer.DropDownItems.Add(it);
            }
            trouble.DropDownItems.Add(layer);
            trouble.DropDownItems.Add("Open log folder", null, (s, e) => { try { Directory.CreateDirectory(Paths.Local); Process.Start("explorer.exe", Paths.Local); } catch (Exception) { } });
            trouble.DropDownItems.Add("Restart wallpaper", null, (s, e) => BuildWalls());
            m.Items.Add(trouble);
            m.Items.Add(new ToolStripSeparator());
            m.Items.Add("Quit Glyphwall", null, (s, e) => Shutdown());
            m.Opening += (s, e) =>
            {
                eyes.Visible = Store.Active == "crimson-eye";
                powers.Enabled = powers.DropDownItems.Count != 0;
                int eyesNow = ConfigInt("eyes", 1);
                foreach (var it in eyeItems) it.Checked = (int)it.Tag == eyesNow;
                soundItem.Checked = ConfigBool("sound", true);
                pauseItem.Checked = userPaused;
                startupItem.Checked = GetStartup();
                foreach (var kv in modeItems) kv.Value.Checked = kv.Key == embed;
            };
            tray.Icon = AppIcon.Tray;
            tray.Text = "Glyphwall";
            tray.ContextMenuStrip = m;
            tray.DoubleClick += (s, e) => OpenSettings();
            tray.Visible = true;
        }

        static int ConfigInt(string k, int def) { object v; var d = Store.Diff; try { return d.TryGetValue(k, out v) ? Convert.ToInt32(v) : def; } catch (Exception) { return def; } }
        static bool ConfigBool(string k, bool def) { object v; var d = Store.Diff; return d.TryGetValue(k, out v) && v is bool ? (bool)v : def; }

        void RunAction(string name)
        {
            string js = "window.Glyphwall&&Glyphwall.action(" + Store.Json(name) + ")";
            Broadcast(js);
        }

        void SetValue(string key, object value)
        {
            var d = Store.Diff; d[key] = value; Store.Diff = d;
            string js = "window.Glyphwall&&Glyphwall.set(" + Store.Json(new Dictionary<string, object> { { key, value } }) + ")";
            Broadcast(js);
            if (settings != null) settings.Js("window.GlyphwallLibrary && GlyphwallLibrary.setConfig(" + Store.Json(Store.Active) + "," + Store.Json(d) + ")");
        }

        void TogglePause()
        {
            userPaused = !userPaused;
            Store.SetHost("paused", userPaused);
            ApplyPause();
        }

        void SetEmbed(EmbedMode m)
        {
            embed = m;
            Store.SetHost("embed", m.ToString());
            BuildWalls();
        }

        static bool GetStartup()
        {
            using (var k = Registry.CurrentUser.OpenSubKey(RunKey)) return k != null && k.GetValue("Glyphwall") != null;
        }
        static void SetStartup(bool on)
        {
            try
            {
                using (var k = Registry.CurrentUser.OpenSubKey(RunKey, true))
                {
                    if (k == null) return;
                    if (on) k.SetValue("Glyphwall", "\"" + Application.ExecutablePath + "\" --background");
                    else k.DeleteValue("Glyphwall", false);
                }
            }
            catch (Exception ex) { MessageBox.Show("Could not change the startup entry.\n" + ex.Message, "Glyphwall"); }
        }

        // Settings window ------------------------------------------------------------------------
        public void OpenSettings()
        {
            if (env == null) return;
            if (settings != null && !settings.IsDisposed) { settings.WindowState = FormWindowState.Normal; settings.Activate(); settings.BringToFront(); return; }
            settings = new SettingsForm(env, this);
            settings.FormClosed += (s, e) => { settings = null; previewHears = false; ApplyEars(); MuteForPreview(false); };      // frees the panel's memory while it's closed
            settings.Show();
            settings.Activate();
        }

        /// Messages from the page in the settings window: saved settings, and action buttons.
        public void FromSettings(string json)
        {
            var o = new System.Web.Script.Serialization.JavaScriptSerializer { MaxJsonLength = int.MaxValue }.Deserialize<Dictionary<string, object>>(json);
            object t; if (!o.TryGetValue("type", out t)) return;
            if ((string)t == "previewSound")
            {
                object on;
                MuteForPreview(o.TryGetValue("on", out on) && true.Equals(on));
                return;
            }
            if ((string)t == "hears")
            {
                object on;
                previewHears = o.TryGetValue("on", out on) && true.Equals(on);
                ApplyEars();
                return;
            }
            object raw;
            if (!o.TryGetValue("id", out raw) || !Store.Ids.Contains(raw as string)) return;
            string id = (string)raw;
            if ((string)t == "apply" && id != Store.Active)
            {
                Store.Active = id;
                BuildWalls();
            }
            else if ((string)t == "config")
            {
                object cfg, changed;
                if (o.TryGetValue("config", out cfg) && cfg is Dictionary<string, object>) Store.Save(id, (Dictionary<string, object>)cfg);
                var ch = o.TryGetValue("changed", out changed) ? changed as Dictionary<string, object> : null;
                if (id == Store.Active && ch != null && ch.Count > 0) { Broadcast("window.Glyphwall&&Glyphwall.set(" + Store.Json(ch) + ")"); AskHears(); }
            }
            else if ((string)t == "action" && id == Store.Active)
            {
                object name;
                if (o.TryGetValue("name", out name) && name is string) RunAction((string)name);
            }
        }

        void MuteForPreview(bool on)
        {
            previewSound = on;
            Broadcast("window.Glyphwall && Glyphwall.mute(" + Store.Json(on) + ")");
        }

        void Shutdown()
        {
            ears.Wanted = false;
            try { if (hook != IntPtr.Zero) Native.UnhookWindowsHookEx(hook); hook = IntPtr.Zero; } catch (Exception) { }
            tray.Visible = false;
            foreach (var w in walls) { try { w.Close(); } catch (Exception) { } }
            Log.Write("quit");
            ExitThread();
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing) { tray.Dispose(); pollTimer.Dispose(); slowTimer.Dispose(); rebuildTimer.Dispose(); }
            base.Dispose(disposing);
        }
    }

    /// Listens for Explorer restarting (it broadcasts "TaskbarCreated"), because the desktop windows are new then.
    sealed class TaskbarWatcher : NativeWindow
    {
        readonly App app; readonly uint msg;
        public TaskbarWatcher(App app, uint msg) { this.app = app; this.msg = msg; CreateHandle(new CreateParams()); }
        protected override void WndProc(ref Message m)
        {
            if (m.Msg == msg) app.ExplorerRestarted();
            base.WndProc(ref m);
        }
    }
}

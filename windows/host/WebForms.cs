// The two kinds of window that show the renderer: one wallpaper window per monitor, and the settings window.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace CrimsonEye
{
    abstract class WebFormBase : Form
    {
        protected WebView2 wv;
        public bool Ready;
        public event Action PageLoaded;
        bool lastLow;
        readonly CoreWebView2Environment env;
        readonly Dictionary<string, object> hostObject;
        readonly bool settingsMode;

        protected WebFormBase(CoreWebView2Environment env, Dictionary<string, object> hostObject, bool settingsMode)
        {
            this.env = env; this.hostObject = hostObject; this.settingsMode = settingsMode;
            BackColor = Color.Black;
            Icon = AppIcon.Small;
        }

        /// Starts WebView2 inside this window and loads the page. The host object is injected before the page's own script runs.
        protected async void StartWeb()
        {
            try
            {
                wv = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.Black };
                Controls.Add(wv);
                await wv.EnsureCoreWebView2Async(env);
                var core = wv.CoreWebView2;
                core.Settings.AreDevToolsEnabled = false;
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.IsZoomControlEnabled = false;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.AreBrowserAcceleratorKeysEnabled = false;
                core.Settings.IsPinchZoomEnabled = false;
                core.Settings.IsSwipeNavigationEnabled = false;
                core.Settings.IsGeneralAutofillEnabled = false;
                core.Settings.IsPasswordAutosaveEnabled = false;
                if (!settingsMode) core.IsMuted = !(bool)hostObject["audio"];

                var host = new Dictionary<string, object>(hostObject); host.Remove("audio");
                string js = "if (window.top !== window) return; window.__CE_HOST=" + Store.Json(host) + ";";
                if (settingsMode)   // the page talks to its host through webkit.messageHandlers.ce on macOS; give it the same on WebView2
                    js += "window.webkit={messageHandlers:{ce:{postMessage:function(m){window.chrome.webview.postMessage(m);}}}};";
                await core.AddScriptToExecuteOnDocumentCreatedAsync("(() => {" + js + "})();");
                core.WebMessageReceived += (s, e) => OnMessage(e.WebMessageAsJson);
                core.ProcessFailed += (s, e) =>
                {
                    Log.Write("web process failed: " + e.ProcessFailedKind);
                    if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited) Program.Restart();
                    else BeginInvoke((Action)(() => { try { wv.Reload(); } catch (Exception) { } }));
                };
                core.NavigationCompleted += (s, e) => { Ready = true; var h = PageLoaded; if (h != null) h(); };
                core.Navigate(settingsMode ? Paths.IndexUrl : new Uri(System.IO.Path.Combine(Paths.Web, "wallpapers", Store.Active, "index.html")).AbsoluteUri);
            }
            catch (Exception ex)
            {
                Log.Write("web start: " + ex);
                Program.WebViewFailed(ex);
            }
        }

        public async System.Threading.Tasks.Task<string[][]> Actions()
        {
            // Wallpaper textures can finish decoding after NavigationCompleted.
            for (int attempt = 0; attempt < 12 && !IsDisposed; ++attempt)
            {
                try
                {
                    var json = await wv.CoreWebView2.ExecuteScriptAsync("window.Glyphwall ? Glyphwall.actions() : null");
                    var list = new System.Web.Script.Serialization.JavaScriptSerializer().Deserialize<string[][]>(json);
                    if (list != null) return list;
                }
                catch (Exception ex) { Log.Write("wallpaper actions: " + ex.Message); }
                await System.Threading.Tasks.Task.Delay(250);
            }
            return new string[0][];
        }

        public async System.Threading.Tasks.Task<bool> Hears()
        {
            try { return await wv.CoreWebView2.ExecuteScriptAsync("!!(window.Glyphwall && Glyphwall.hears && Glyphwall.hears())") == "true"; }
            catch (Exception) { return false; }
        }

        protected virtual void OnMessage(string json) { }

        public void Js(string script)
        {
            try { if (Ready && wv != null && wv.CoreWebView2 != null) wv.CoreWebView2.ExecuteScriptAsync(script); } catch (Exception) { /* closing */ }
        }

        /// Browsers hold less memory while nothing is drawn; ask for that whenever the wallpaper rests.
        public void SetLowMemory(bool low)
        {
            if (low == lastLow) return;
            lastLow = low;
            try { if (wv != null && wv.CoreWebView2 != null) wv.CoreWebView2.MemoryUsageTargetLevel = low ? CoreWebView2MemoryUsageTargetLevel.Low : CoreWebView2MemoryUsageTargetLevel.Normal; }
            catch (Exception) { /* older WebView2 runtime */ }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing && wv != null) { try { wv.Dispose(); } catch (Exception) { } }
            base.Dispose(disposing);
        }
    }

    /// One per monitor, placed behind the desktop icons. It never takes focus or the mouse.
    sealed class WallForm : WebFormBase
    {
        public readonly Screen Screen;
        public bool Occluded;
        EmbedMode mode;

        public WallForm(CoreWebView2Environment env, Screen screen, bool primary, bool paused, EmbedMode mode)
            : base(env, new Dictionary<string, object>
            {
                { "config", Store.Diff }, { "noAudio", !primary }, { "audio", primary }, { "paused", paused },
                { "platform", "windows" }, { "insetTop", 0 },
            }, false)
        {
            Screen = screen;
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            Bounds = screen.Bounds;
            var h = Handle;                                    // create the window, then move it behind the icons before it is ever shown
            this.mode = Desktop.Attach(h, screen.Bounds, mode);
            Show();
            Desktop.Place(h, screen.Bounds, this.mode);        // WinForms may have moved it while showing
            StartWeb();
        }

        protected override bool ShowWithoutActivation { get { return true; } }
        protected override CreateParams CreateParams
        {
            get { var cp = base.CreateParams; cp.ExStyle |= Native.WS_EX_TOOLWINDOW | Native.WS_EX_NOACTIVATE; return cp; }
        }
        protected override void WndProc(ref Message m)
        {
            if (m.Msg == 0x0021) { m.Result = (IntPtr)4; return; }      // WM_MOUSEACTIVATE: MA_NOACTIVATE
            base.WndProc(ref m);
        }
    }

    /// The library embeds the selected preview and owns its settings.
    sealed class SettingsForm : WebFormBase
    {
        readonly App app;
        public SettingsForm(CoreWebView2Environment env, App app)
            : base(env, new Dictionary<string, object>
            {
                { "app", true }, { "configs", Store.Configs }, { "active", Store.Active }, { "platform", "windows" },
            }, true)
        {
            this.app = app;
            Text = "Glyphwall";
            ClientSize = new Size(1200, 740);
            MinimumSize = new Size(860, 560);
            StartPosition = FormStartPosition.CenterScreen;
            ShowInTaskbar = true;
            StartWeb();
        }

        protected override void OnMessage(string json)
        {
            try { app.FromSettings(json); } catch (Exception ex) { Log.Write("settings message: " + ex.Message); }
        }
    }
}

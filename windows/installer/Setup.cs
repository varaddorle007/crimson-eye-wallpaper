// Crimson Eye installer / uninstaller for Windows (per-user, no administrator rights).
//   CrimsonEye-Setup.exe             install with a small window
//   CrimsonEye-Setup.exe /S          install silently (add /nostartup to skip "Start with Windows", /nolaunch to not start it)
//   Uninstall.exe /uninstall         remove it (add /S for no questions; /purge also deletes saved settings)
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Win32;

namespace CrimsonEyeSetup
{
    static class Setup
    {
        public const string AppName = "Crimson Eye", ExeName = "CrimsonEye.exe", Version = "1.0.1";
        public const string Home = "https://github.com/varaddorle007/crimson-eye-wallpaper";
        const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\CrimsonEye";
        const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";

        public static string InstallDir { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Crimson Eye"); } }
        static string StartMenuLink { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Crimson Eye.lnk"); } }

        [STAThread]
        static int Main(string[] args)
        {
            Func<string, bool> has = n => args.Any(a => a.Equals(n, StringComparison.OrdinalIgnoreCase));
            bool silent = has("/S") || has("--silent");
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            try
            {
                if (has("/uninstall") || has("--uninstall")) return Uninstall(silent, has("/purge"));
                if (silent) { Install(!has("/nostartup"), !has("/nolaunch"), null); return 0; }
                Application.Run(new InstallForm());
                return 0;
            }
            catch (Exception ex)
            {
                if (!silent) MessageBox.Show("Crimson Eye setup could not finish.\n\n" + ex.Message, "Crimson Eye Setup", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return 1;
            }
        }

        public static bool WebView2Installed()
        {
            const string guid = @"SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";
            foreach (var hive in new[] { RegistryHive.LocalMachine, RegistryHive.CurrentUser })
                foreach (var view in new[] { RegistryView.Registry32, RegistryView.Registry64 })
                    try
                    {
                        using (var b = RegistryKey.OpenBaseKey(hive, view))
                        using (var k = b.OpenSubKey(guid))
                        {
                            var pv = k == null ? null : k.GetValue("pv") as string;
                            if (!string.IsNullOrEmpty(pv) && pv != "0.0.0.0") return true;
                        }
                    }
                    catch (Exception) { }
            return false;
        }

        static void StopRunning()
        {
            foreach (var p in Process.GetProcessesByName("CrimsonEye"))
            {
                try { p.Kill(); p.WaitForExit(4000); } catch (Exception) { }
            }
            System.Threading.Thread.Sleep(300);
        }

        public static void Install(bool startWithWindows, bool launch, Action<int, string> progress)
        {
            Action<int, string> report = progress ?? ((a, b) => { });
            report(5, "Closing the running wallpaper…");
            StopRunning();

            var dir = InstallDir;
            Directory.CreateDirectory(dir);
            report(15, "Copying files…");
            using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip"))
            using (var zip = new ZipArchive(s, ZipArchiveMode.Read))
            {
                int n = 0, total = zip.Entries.Count;
                foreach (var e in zip.Entries)
                {
                    n++;
                    if (string.IsNullOrEmpty(e.Name)) continue;                         // a folder entry
                    var dest = Path.GetFullPath(Path.Combine(dir, e.FullName.Replace('/', Path.DirectorySeparatorChar)));
                    if (!dest.StartsWith(dir + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)) continue;   // never write outside the install folder
                    Directory.CreateDirectory(Path.GetDirectoryName(dest));
                    e.ExtractToFile(dest, true);
                    report(15 + 60 * n / total, "Copying files…");
                }
            }

            report(78, "Adding the uninstaller…");
            var uninstaller = Path.Combine(dir, "Uninstall.exe");
            var self = Assembly.GetExecutingAssembly().Location;
            if (!string.Equals(Path.GetFullPath(self), Path.GetFullPath(uninstaller), StringComparison.OrdinalIgnoreCase)) File.Copy(self, uninstaller, true);

            report(84, "Creating shortcuts…");
            var exe = Path.Combine(dir, ExeName);
            CreateShortcut(StartMenuLink, exe, dir, exe, "Crimson Eye — interactive ASCII eye live wallpaper");

            report(90, "Registering the app…");
            long bytes = 0; foreach (var f in Directory.GetFiles(dir, "*", SearchOption.AllDirectories)) bytes += new FileInfo(f).Length;
            using (var k = Registry.CurrentUser.CreateSubKey(UninstallKey))
            {
                k.SetValue("DisplayName", AppName);
                k.SetValue("DisplayVersion", Version);
                k.SetValue("Publisher", "Crimson Eye contributors");
                k.SetValue("InstallLocation", dir);
                k.SetValue("DisplayIcon", exe);
                k.SetValue("UninstallString", "\"" + uninstaller + "\" /uninstall");
                k.SetValue("QuietUninstallString", "\"" + uninstaller + "\" /uninstall /S");
                k.SetValue("URLInfoAbout", Home);
                k.SetValue("EstimatedSize", (int)(bytes / 1024), RegistryValueKind.DWord);
                k.SetValue("NoModify", 1, RegistryValueKind.DWord);
                k.SetValue("NoRepair", 1, RegistryValueKind.DWord);
            }
            using (var k = Registry.CurrentUser.CreateSubKey(RunKey))
            {
                if (startWithWindows) k.SetValue("CrimsonEye", "\"" + exe + "\" --background");
                else k.DeleteValue("CrimsonEye", false);
            }

            report(100, "Done.");
            if (launch) Process.Start(new ProcessStartInfo(exe) { WorkingDirectory = dir });
        }

        static int Uninstall(bool silent, bool purge)
        {
            if (!silent && MessageBox.Show("Remove Crimson Eye from this computer?", "Crimson Eye Setup", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return 0;
            if (!silent && !purge)
                purge = MessageBox.Show("Also delete your saved Crimson Eye settings?", "Crimson Eye Setup", MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes;
            StopRunning();
            try { using (var k = Registry.CurrentUser.OpenSubKey(RunKey, true)) if (k != null) k.DeleteValue("CrimsonEye", false); } catch (Exception) { }
            try { Registry.CurrentUser.DeleteSubKeyTree(UninstallKey, false); } catch (Exception) { }
            try { if (File.Exists(StartMenuLink)) File.Delete(StartMenuLink); } catch (Exception) { }
            if (purge)
            {
                foreach (var d in new[] {
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "CrimsonEye"),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "CrimsonEye") })
                    try { if (Directory.Exists(d)) Directory.Delete(d, true); } catch (Exception) { }
            }
            if (!silent) MessageBox.Show("Crimson Eye has been removed.", "Crimson Eye Setup", MessageBoxButtons.OK, MessageBoxIcon.Information);
            // This program lives in the folder being removed, so a helper deletes it once this process has ended.
            var dir = InstallDir;
            try
            {
                Process.Start(new ProcessStartInfo("cmd.exe", "/c ping 127.0.0.1 -n 3 >nul & rmdir /s /q \"" + dir + "\"") { CreateNoWindow = true, UseShellExecute = false });
            }
            catch (Exception) { }
            return 0;
        }

        static void CreateShortcut(string lnk, string target, string workDir, string icon, string description)
        {
            var t = Type.GetTypeFromProgID("WScript.Shell");
            if (t == null) return;
            object shell = Activator.CreateInstance(t);
            object sc = t.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { lnk });
            var st = sc.GetType();
            st.InvokeMember("TargetPath", BindingFlags.SetProperty, null, sc, new object[] { target });
            st.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, sc, new object[] { workDir });
            st.InvokeMember("IconLocation", BindingFlags.SetProperty, null, sc, new object[] { icon + ",0" });
            st.InvokeMember("Description", BindingFlags.SetProperty, null, sc, new object[] { description });
            st.InvokeMember("Save", BindingFlags.InvokeMethod, null, sc, null);
        }
    }

    sealed class InstallForm : Form
    {
        readonly CheckBox startup = new CheckBox(), launch = new CheckBox();
        readonly Button install = new Button(), cancel = new Button();
        readonly ProgressBar bar = new ProgressBar();
        readonly Label status = new Label();

        public InstallForm()
        {
            Text = "Crimson Eye Setup";
            ClientSize = new Size(500, 330);
            FormBorderStyle = FormBorderStyle.FixedDialog; MaximizeBox = false; MinimizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(10, 0, 3); ForeColor = Color.FromArgb(240, 220, 215);
            Font = new Font("Segoe UI", 9.5f);
            try { using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("app.ico")) Icon = new Icon(s, 32, 32); } catch (Exception) { }

            Controls.Add(new Label { Text = "Crimson Eye", Font = new Font("Segoe UI Semibold", 24f), ForeColor = Color.FromArgb(255, 60, 40), AutoSize = true, Location = new Point(28, 20) });
            Controls.Add(new Label { Text = "An interactive ASCII eye live wallpaper. It watches your cursor, and\nthe longer you stay, the more it sees.", AutoSize = true, Location = new Point(32, 74) });
            Controls.Add(new Label
            {
                Text = "Installs for you only, into\n" + Setup.InstallDir + "\nNo administrator rights needed. About 4 MB.",
                AutoSize = true, ForeColor = Color.FromArgb(170, 150, 148), Location = new Point(32, 118)
            });
            startup.Text = "Start Crimson Eye with Windows"; startup.Checked = true; startup.AutoSize = true; startup.Location = new Point(34, 186);
            launch.Text = "Start it when setup finishes"; launch.Checked = true; launch.AutoSize = true; launch.Location = new Point(34, 214);
            bar.Location = new Point(34, 252); bar.Size = new Size(432, 8); bar.Visible = false;
            status.Location = new Point(32, 266); status.AutoSize = true; status.ForeColor = Color.FromArgb(170, 150, 148);
            install.Text = "Install"; install.Size = new Size(110, 32); install.Location = new Point(250, 284); install.Click += OnInstall;
            cancel.Text = "Cancel"; cancel.Size = new Size(110, 32); cancel.Location = new Point(366, 284); cancel.Click += (s, e) => Close();
            foreach (var b in new[] { install, cancel }) { b.FlatStyle = FlatStyle.Flat; b.BackColor = Color.FromArgb(40, 8, 10); b.ForeColor = Color.White; b.FlatAppearance.BorderColor = Color.FromArgb(200, 40, 30); }
            install.BackColor = Color.FromArgb(150, 20, 20);
            Controls.AddRange(new Control[] { startup, launch, bar, status, install, cancel });
            AcceptButton = install; CancelButton = cancel;
        }

        void OnInstall(object s, EventArgs e)
        {
            if (!Setup.WebView2Installed())
            {
                var r = MessageBox.Show(
                    "Crimson Eye draws with the Microsoft Edge WebView2 Runtime, which comes with Windows 11 and current Windows 10, but it was not found on this computer.\n\n" +
                    "Open the Microsoft download page now? (You can install this first and then run setup again, or carry on and add it later.)",
                    "Crimson Eye Setup", MessageBoxButtons.YesNoCancel, MessageBoxIcon.Information);
                if (r == DialogResult.Yes) { try { Process.Start("https://go.microsoft.com/fwlink/p/?LinkId=2124703"); } catch (Exception) { } return; }
                if (r == DialogResult.Cancel) return;
            }
            install.Enabled = false; cancel.Enabled = false; startup.Enabled = false; launch.Enabled = false; bar.Visible = true;
            try
            {
                Setup.Install(startup.Checked, launch.Checked, (pct, msg) => { bar.Value = Math.Min(100, pct); status.Text = msg; status.Refresh(); });
                MessageBox.Show("Crimson Eye is installed.\n\nFind its settings in the system tray (the little eye near the clock), or the Start menu.", "Crimson Eye Setup", MessageBoxButtons.OK, MessageBoxIcon.Information);
                Close();
            }
            catch (Exception ex)
            {
                MessageBox.Show("Setup could not finish.\n\n" + ex.Message, "Crimson Eye Setup", MessageBoxButtons.OK, MessageBoxIcon.Error);
                install.Enabled = true; cancel.Enabled = true; startup.Enabled = true; launch.Enabled = true;
            }
        }
    }
}

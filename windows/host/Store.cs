// Settings on disk (%APPDATA%\Glyphwall\config.json holds only the values that differ from the defaults, the same
// thing the page persists) and a small log (%LOCALAPPDATA%\Glyphwall\log.txt).
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Web.Script.Serialization;

namespace CrimsonEye
{
    static class Paths
    {
        public static readonly string Config = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Glyphwall");
        public static readonly string Local = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Glyphwall");
        public static readonly string WebViewData = Path.Combine(Local, "WebView2");
        public static string Web { get { return Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "web"); } }
        public static string IndexUrl { get { return new Uri(Path.Combine(Web, "index.html")).AbsoluteUri; } }
    }

    static class Store
    {
        static readonly JavaScriptSerializer Js = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };

        public static string Json(object o) { return Js.Serialize(o); }

        static Dictionary<string, object> Read(string file)
        {
            try
            {
                if (File.Exists(file))
                {
                    var d = Js.Deserialize<Dictionary<string, object>>(File.ReadAllText(file));
                    if (d != null) return d;
                }
            }
            catch (Exception ex) { Log.Write("read " + file + ": " + ex.Message); }
            return new Dictionary<string, object>();
        }
        static void Write(string file, Dictionary<string, object> d)
        {
            try { Directory.CreateDirectory(Paths.Config); File.WriteAllText(file, Js.Serialize(d)); }
            catch (Exception ex) { Log.Write("write " + file + ": " + ex.Message); }
        }

        // Use only the wallpaper directories shipped with the app. Import old eye settings once.
        public static readonly string[] Ids = Directory.GetDirectories(Path.Combine(Paths.Web, "wallpapers"))
            .Where(d => File.Exists(Path.Combine(d, "index.html")) && File.Exists(Path.Combine(d, "schema.js")))
            .Select(d => Path.GetFileName(d)).ToArray();
        public static void ImportEye()
        {
            var old = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "CrimsonEye", "config.json");
            if (FirstRun && File.Exists(old) && !File.Exists(ConfigFile("crimson-eye"))) Save("crimson-eye", Read(old));
        }
        public static string Active
        {
            get
            {
                var id = HostString("active", "");
                return Ids.Contains(id) ? id : "crimson-eye";
            }
            set { if (Ids.Contains(value)) SetHost("active", value); }
        }
        static string ConfigFile(string id) { return Path.Combine(Paths.Config, id == "crimson-eye" ? "config.json" : id + ".json"); }
        public static void Save(string id, Dictionary<string, object> values)
        {
            if (Ids.Contains(id)) Write(ConfigFile(id), values);
        }
        public static object Configs { get { return Ids.ToDictionary(id => id, id => Read(ConfigFile(id))); } }
        static string HostFile { get { return Path.Combine(Paths.Config, "host.json"); } }

        public static bool FirstRun { get { return !File.Exists(HostFile); } }
        public static Dictionary<string, object> Diff { get { return Read(ConfigFile(Active)); } set { Save(Active, value); } }

        public static Dictionary<string, object> Host { get { return Read(HostFile); } }
        public static void SetHost(string key, object value) { var h = Host; h[key] = value; Write(HostFile, h); }
        public static bool HostBool(string key, bool def) { object v; return Host.TryGetValue(key, out v) && v is bool ? (bool)v : def; }
        public static string HostString(string key, string def) { object v; return Host.TryGetValue(key, out v) && v is string ? (string)v : def; }
    }

    static class Log
    {
        static readonly object gate = new object();
        public static void Write(string s)
        {
            try
            {
                lock (gate)
                {
                    Directory.CreateDirectory(Paths.Local);
                    var f = Path.Combine(Paths.Local, "log.txt");
                    var fi = new FileInfo(f);
                    if (fi.Exists && fi.Length > 200 * 1024) File.Delete(f);
                    File.AppendAllText(f, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss ") + s + Environment.NewLine);
                }
            }
            catch (Exception) { /* logging must never break the wallpaper */ }
        }
    }
}

// Puts a window between the desktop wallpaper and the desktop icons, and tells whether a click
// landed on the bare desktop. Windows has no official API for this, so there are a few layouts:
//   Classic   (Windows 10, Windows 11 up to 23H2): a top-level WorkerW window sits behind the icons.
//   Progman   (Windows 11 24H2 and later): the icons and the wallpaper layer are both children of Progman.
// Auto picks by looking at the window tree; the tray menu can force another one if a machine differs.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace CrimsonEye
{
    enum EmbedMode { Auto, Classic, Progman, WorkerChild, Window }

    static class Desktop
    {
        static IntPtr progman, classicWorker, childWorker, defView;

        /// Finds the shell windows; call again after Explorer restarts or the layout changes.
        public static void Locate()
        {
            classicWorker = childWorker = defView = IntPtr.Zero;
            progman = Native.FindWindow("Progman", null);
            if (progman == IntPtr.Zero) { Log.Write("desktop: no Progman window"); return; }
            UIntPtr r;
            Native.SendMessageTimeout(progman, 0x052C, new UIntPtr(0xD), new IntPtr(1), 0, 1000, out r);   // ask Explorer to create the wallpaper layer
            IntPtr found = IntPtr.Zero;
            Native.EnumWindows((top, _) =>
            {
                if (Native.FindWindowEx(top, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero)
                    found = Native.FindWindowEx(IntPtr.Zero, top, "WorkerW", null);
                return true;
            }, IntPtr.Zero);
            classicWorker = found;
            childWorker = Native.FindWindowEx(progman, IntPtr.Zero, "WorkerW", null);
            defView = Native.FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
            Log.Write(string.Format("desktop: progman={0} classicWorker={1} childWorker={2} defViewInProgman={3}", progman, classicWorker, childWorker, defView));
        }

        public static EmbedMode Resolve(EmbedMode want)
        {
            if (want != EmbedMode.Auto) return want;
            if (defView != IntPtr.Zero) return EmbedMode.Progman;
            if (classicWorker != IntPtr.Zero) return EmbedMode.Classic;
            if (childWorker != IntPtr.Zero) return EmbedMode.WorkerChild;
            return EmbedMode.Window;
        }

        static IntPtr ParentFor(EmbedMode mode)
        {
            switch (mode)
            {
                case EmbedMode.Classic: return classicWorker;
                case EmbedMode.Progman: return progman;
                case EmbedMode.WorkerChild: return childWorker;
                default: return IntPtr.Zero;
            }
        }

        /// Reparents the (already created, not yet shown) window behind the icons and sizes it to cover a monitor.
        /// Returns the mode that really took effect: if the shell refuses the reparenting, the window falls back to a
        /// plain full-screen window kept at the very bottom of the stack, never on top of anything.
        public static EmbedMode Attach(IntPtr hwnd, Rectangle bounds, EmbedMode mode)
        {
            IntPtr parent = ParentFor(mode);
            if (parent != IntPtr.Zero)
            {
                try { Native.SetThreadDpiHostingBehavior(1); } catch (Exception) { /* older Windows 10 */ }   // let windows of different DPI awareness share a parent
                IntPtr prev = Native.SetParent(hwnd, parent);
                int err = System.Runtime.InteropServices.Marshal.GetLastWin32Error();
                bool took = Native.GetParent(hwnd) == parent;
                Log.Write(string.Format("desktop: attach mode={0} parent={1} prev={2} err={3} took={4}", mode, parent, prev, err, took));
                if (!took) { mode = EmbedMode.Window; parent = IntPtr.Zero; }
            }
            else if (mode != EmbedMode.Window)
            {
                Log.Write("desktop: mode " + mode + " unavailable, using a plain window");
                mode = EmbedMode.Window;
            }
            Place(hwnd, bounds, mode);
            return mode;
        }

        /// Positions an attached window. Run it again after the window is shown: WinForms can reset the bounds then,
        /// in screen coordinates, which a child of the desktop windows would read the wrong way.
        public static void Place(IntPtr hwnd, Rectangle bounds, EmbedMode mode)
        {
            IntPtr parent = ParentFor(mode);
            if (mode == EmbedMode.Window || parent == IntPtr.Zero)
            {
                Native.SetWindowPos(hwnd, Native.HWND_BOTTOM, bounds.X, bounds.Y, bounds.Width, bounds.Height, Native.SWP_NOACTIVATE | Native.SWP_SHOWWINDOW);
                return;
            }
            IntPtr after = mode == EmbedMode.Progman ? (defView != IntPtr.Zero ? defView : Native.HWND_BOTTOM) : Native.HWND_TOP;   // Progman: just under the icons, above the wallpaper layer
            var p = new POINT { X = bounds.Left, Y = bounds.Top };
            Native.ScreenToClient(parent, ref p);
            bool ok = Native.SetWindowPos(hwnd, after, p.X, p.Y, bounds.Width, bounds.Height, Native.SWP_NOACTIVATE | Native.SWP_SHOWWINDOW);
            Log.Write(string.Format("desktop: place mode={0} at {1},{2} {3}x{4} ok={5}", mode, p.X, p.Y, bounds.Width, bounds.Height, ok));
        }

        /// True when the point is on the desktop itself and not on another window.
        public static bool IsDesktopAt(POINT pt)
        {
            IntPtr h = Native.WindowFromPoint(pt);
            if (h == IntPtr.Zero) return false;
            string cls = Native.ClassName(Native.GetAncestor(h, Native.GA_ROOT));
            return cls == "Progman" || cls == "WorkerW";
        }

        /// Monitors that a visible window currently covers, so the wallpaper there can rest.
        public static HashSet<int> CoveredScreens(Screen[] screens, uint ownPid)
        {
            var covered = new HashSet<int>();
            Native.EnumWindows((h, _) =>
            {
                if (!Native.IsWindowVisible(h) || Native.IsIconic(h)) return true;
                int ex = Native.GetWindowLong(h, Native.GWL_EXSTYLE);
                if ((ex & (Native.WS_EX_TRANSPARENT | Native.WS_EX_TOOLWINDOW | Native.WS_EX_NOACTIVATE)) != 0) return true;   // overlays, tool windows
                int cloaked;
                if (Native.DwmGetWindowAttribute(h, 14, out cloaked, 4) == 0 && cloaked != 0) return true;                        // hidden UWP windows
                uint pid; Native.GetWindowThreadProcessId(h, out pid);
                if (pid == ownPid) return true;
                string cls = Native.ClassName(h);
                if (cls == "Progman" || cls == "WorkerW" || cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd" || cls == "Windows.UI.Core.CoreWindow") return true;
                RECT r;
                if (!Native.GetWindowRect(h, out r)) return true;
                for (int i = 0; i < screens.Length; i++)
                {
                    var wa = screens[i].WorkingArea;
                    if (r.Left <= wa.Left + 8 && r.Top <= wa.Top + 8 && r.Right >= wa.Right - 8 && r.Bottom >= wa.Bottom - 8) covered.Add(i);
                }
                return true;
            }, IntPtr.Zero);
            return covered;
        }

        /// A full-screen game, video or presentation is running.
        public static bool FullScreenAppRunning()
        {
            int s;
            if (Native.SHQueryUserNotificationState(out s) != 0) return false;
            return s == 2 || s == 3 || s == 4;   // busy, Direct3D full screen, presentation mode
        }
    }
}

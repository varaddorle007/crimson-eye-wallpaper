// What this PC is playing, for wallpapers that move to it.
//
// WASAPI loopback hands an app the mix going to the speakers; Windows asks no permission for it. The sound is turned
// into 32 loudness bands as it arrives and is never kept. It only runs while a wallpaper wants it and can be seen.
using System;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

namespace CrimsonEye
{
    sealed class Ears
    {
        readonly Action<string> onFrame;                // "[rms, 32 bands]", on the listening thread
        Thread thread;
        volatile bool run;
        public Ears(Action<string> onFrame) { this.onFrame = onFrame; }

        public bool Wanted
        {
            set
            {
                if (value == run) return;
                run = value;
                if (!value) { thread = null; return; }
                var t = new Thread(Loop) { IsBackground = true, Name = "ears" };
                t.SetApartmentState(ApartmentState.MTA);
                thread = t;
                t.Start();
            }
        }
        bool Mine { get { return run && thread == Thread.CurrentThread; } }      // a newer thread may have taken over

        void Loop()
        {
            string last = null;
            while (Mine)
            {
                try { Listen(); }
                catch (Exception ex) { if (ex.Message != last) { last = ex.Message; Log.Write("ears: " + ex.Message); } }
                for (int i = 0; i < 20 && Mine; i++) Thread.Sleep(100);          // no speakers, or they changed: try again shortly
            }
        }

        static void Ok(int hr) { if (hr < 0) Marshal.ThrowExceptionForHR(hr); }

        void Listen()
        {
            IMMDeviceEnumerator all = null; IMMDevice dev = null; IAudioClient client = null; IAudioCaptureClient cap = null; IntPtr fmt = IntPtr.Zero;
            try
            {
                all = (IMMDeviceEnumerator)new MMDeviceEnumerator();
                Ok(all.GetDefaultAudioEndpoint(0, 0, out dev));                  // what the speakers play
                string id; Ok(dev.GetId(out id));
                object o; var iid = typeof(IAudioClient).GUID;
                Ok(dev.Activate(ref iid, 23, IntPtr.Zero, out o)); client = (IAudioClient)o;
                Ok(client.GetMixFormat(out fmt));
                int tag = (ushort)Marshal.ReadInt16(fmt, 0), ch = Marshal.ReadInt16(fmt, 2), rate = Marshal.ReadInt32(fmt, 4), bits = Marshal.ReadInt16(fmt, 14);
                if (tag == 0xFFFE) tag = Marshal.ReadInt32(fmt, 24);             // extensible: the real kind starts its sub-format
                bool isFloat = tag == 3 && bits == 32, is16 = tag == 1 && bits == 16, is32 = tag == 1 && bits == 32;
                if (ch < 1 || !(isFloat || is16 || is32)) throw new NotSupportedException("sound format " + tag + "/" + bits);
                Ok(client.Initialize(0, 0x00020000, 2000000, 0, fmt, IntPtr.Zero));      // shared, loopback, 200 ms of room
                iid = typeof(IAudioCaptureClient).GUID;
                Ok(client.GetService(ref iid, out o)); cap = (IAudioCaptureClient)o;
                Ok(client.Start());
                Log.Write("ears: listening at " + rate + " Hz");

                int quiet = 0, checks = 0;
                var sb = new StringBuilder(200);
                var bands = new Bands(rate, (rms, b) =>
                {
                    quiet = rms < 0.0002 ? quiet + 1 : 0;
                    if (quiet > 10) return;                                      // silence is not worth passing on
                    sb.Length = 0;
                    sb.Append('[').Append(rms.ToString("0.####", CultureInfo.InvariantCulture));
                    foreach (var v in b) sb.Append(',').Append(v);
                    onFrame(sb.Append(']').ToString());
                });
                var mono = new float[4096]; var f = new float[0]; var s = new short[0]; var l = new int[0];
                while (Mine)
                {
                    uint next; Ok(cap.GetNextPacketSize(out next));
                    while (next > 0)
                    {
                        IntPtr data; uint frames, flags; ulong a, q;
                        Ok(cap.GetBuffer(out data, out frames, out flags, out a, out q));
                        int n = (int)frames, all1 = n * ch;
                        if (mono.Length < n) mono = new float[n];
                        if ((flags & 2) != 0) Array.Clear(mono, 0, n);           // marked silent: the buffer holds nothing
                        else if (isFloat) { if (f.Length < all1) f = new float[all1]; Marshal.Copy(data, f, 0, all1); for (int i = 0; i < n; i++) { float m = 0; for (int c = 0; c < ch; c++) m += f[i * ch + c]; mono[i] = m / ch; } }
                        else if (is16) { if (s.Length < all1) s = new short[all1]; Marshal.Copy(data, s, 0, all1); for (int i = 0; i < n; i++) { float m = 0; for (int c = 0; c < ch; c++) m += s[i * ch + c] / 32768f; mono[i] = m / ch; } }
                        else { if (l.Length < all1) l = new int[all1]; Marshal.Copy(data, l, 0, all1); for (int i = 0; i < n; i++) { float m = 0; for (int c = 0; c < ch; c++) m += l[i * ch + c] / 2147483648f; mono[i] = m / ch; } }
                        Ok(cap.ReleaseBuffer(frames));
                        bands.Feed(mono, n);
                        Ok(cap.GetNextPacketSize(out next));
                    }
                    Thread.Sleep(10);
                    if (++checks % 200 == 0)                                     // other speakers or headphones by now?
                    {
                        IMMDevice d2; string id2;
                        if (all.GetDefaultAudioEndpoint(0, 0, out d2) >= 0) { d2.GetId(out id2); Marshal.ReleaseComObject(d2); if (id2 != id) break; }
                    }
                }
                client.Stop();
            }
            finally
            {
                if (fmt != IntPtr.Zero) Marshal.FreeCoTaskMem(fmt);
                foreach (var c in new object[] { cap, client, dev, all }) if (c != null) Marshal.ReleaseComObject(c);
            }
        }

        [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumerator { }

        [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IMMDeviceEnumerator
        {
            [PreserveSig] int EnumAudioEndpoints(int flow, int states, out IntPtr list);
            [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice device);
        }
        [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IMMDevice
        {
            [PreserveSig] int Activate(ref Guid iid, int context, IntPtr options, [MarshalAs(UnmanagedType.IUnknown)] out object o);
            [PreserveSig] int OpenPropertyStore(int access, out IntPtr store);
            [PreserveSig] int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
        }
        [ComImport, Guid("1CB9AD4C-DBFA-4C32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IAudioClient
        {
            [PreserveSig] int Initialize(int shareMode, uint flags, long buffer, long period, IntPtr format, IntPtr session);
            [PreserveSig] int GetBufferSize(out uint frames);
            [PreserveSig] int GetStreamLatency(out long latency);
            [PreserveSig] int GetCurrentPadding(out uint frames);
            [PreserveSig] int IsFormatSupported(int shareMode, IntPtr format, out IntPtr closest);
            [PreserveSig] int GetMixFormat(out IntPtr format);
            [PreserveSig] int GetDevicePeriod(out long def, out long min);
            [PreserveSig] int Start();
            [PreserveSig] int Stop();
            [PreserveSig] int Reset();
            [PreserveSig] int SetEventHandle(IntPtr handle);
            [PreserveSig] int GetService(ref Guid iid, [MarshalAs(UnmanagedType.IUnknown)] out object o);
        }
        [ComImport, Guid("C8ADBD64-E71E-48A0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IAudioCaptureClient
        {
            [PreserveSig] int GetBuffer(out IntPtr data, out uint frames, out uint flags, out ulong position, out ulong time);
            [PreserveSig] int ReleaseBuffer(uint frames);
            [PreserveSig] int GetNextPacketSize(out uint frames);
        }
    }
}

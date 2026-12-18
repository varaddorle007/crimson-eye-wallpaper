// Sound in, 32 bands out: what web/lib/glyphwall.js calls hear(). The same sums as macos/Bands.swift.
using System;

namespace CrimsonEye
{
    public sealed class Bands
    {
        public const int Count = 32;
        readonly int size, hop;
        readonly double[] window, re, im, edges;
        readonly float[] buf;
        int held;
        readonly Action<double, byte[]> emit;

        public Bands(double rate, Action<double, byte[]> emit)
        {
            this.emit = emit;
            size = rate > 60000 ? 4096 : 2048;          // about 40 ms: short enough to place a drum, long enough to tell low notes apart
            hop = (int)(rate / 50);
            window = new double[size]; re = new double[size]; im = new double[size]; buf = new float[size];
            for (int i = 0; i < size; i++) window[i] = Math.Sqrt(2.0 / 3.0) * (1 - Math.Cos(2 * Math.PI * i / size));      // Hann, keeping the energy
            edges = new double[Count + 1];
            for (int b = 0; b <= Count; b++) edges[b] = 40 * Math.Pow(14000.0 / 40, (double)b / Count) / (rate / size);
        }

        public void Feed(float[] p, int n)
        {
            for (int at = 0; at < n;)
            {
                int k = Math.Min(n - at, size - held);
                Array.Copy(p, at, buf, held, k);
                at += k; held += k;
                if (held < size) break;
                Frame();
                Array.Copy(buf, hop, buf, 0, size - hop);
                held = size - hop;
            }
        }

        void Frame()
        {
            double e = 0;
            for (int i = size - hop; i < size; i++) e += (double)buf[i] * buf[i];
            for (int i = 0; i < size; i++) { re[i] = buf[i] * window[i]; im[i] = 0; }
            Fft();
            double scale = 4.0 / ((double)size * size) / 1.5;
            var o = new byte[Count];
            for (int b = 0; b < Count; b++)
            {
                double a = edges[b], z = edges[b + 1], v = 0;
                int lo = (int)Math.Ceiling(a), hi = Math.Min((int)z, size / 2 - 1);
                if (hi >= lo) { for (int k = lo; k <= hi; k++) v = Math.Max(v, Power(k)); }
                else { double m = (a + z) / 2, f; int k = (int)m; f = m - k; v = Power(k) * (1 - f) + Power(k + 1) * f; }
                double db = 10 * Math.Log10(v * scale + 1e-12);
                o[b] = (byte)Math.Max(0, Math.Min(255, (db + 72) / 66 * 255));
            }
            emit(Math.Sqrt(e / hop), o);
        }
        double Power(int k) { return re[k] * re[k] + im[k] * im[k]; }

        void Fft()
        {
            for (int i = 1, j = 0; i < size; i++)
            {
                int bit = size >> 1;
                for (; (j & bit) != 0; bit >>= 1) j ^= bit;
                j ^= bit;
                if (i < j) { double t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
            }
            for (int len = 2; len <= size; len <<= 1)
            {
                double ang = -2 * Math.PI / len, wr = Math.Cos(ang), wi = Math.Sin(ang);
                for (int i = 0; i < size; i += len)
                {
                    double cr = 1, ci = 0;
                    for (int k = 0; k < len / 2; k++)
                    {
                        int p = i + k, q = p + len / 2;
                        double xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr;
                        re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
                        double t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
                    }
                }
            }
        }
    }
}

// Sound in, 32 bands out: what web/lib/glyphwall.js calls hear(). The same sums as windows/host/Bands.cs.

import Foundation
import Accelerate

final class Bands {
    static let count = 32
    private let size: Int, hop: Int, log2n: vDSP_Length, fft: FFTSetup
    private var window: [Float], buf: [Float] = [], re: [Float], im: [Float], work: [Float], power: [Float]
    private let edges: [Double]                    // in bins: where each band starts, and the last one ends
    private let emit: (_ rms: Float, _ bands: [UInt8]) -> Void

    init(rate: Double, emit: @escaping (Float, [UInt8]) -> Void) {
        self.emit = emit
        size = rate > 60000 ? 4096 : 2048          // about 40 ms: short enough to place a drum, long enough to tell low notes apart
        hop = Int(rate / 50)
        log2n = vDSP_Length(log2(Double(size)))
        fft = vDSP_create_fftsetup(log2n, FFTRadix(kFFTRadix2))!
        window = [Float](repeating: 0, count: size)
        vDSP_hann_window(&window, vDSP_Length(size), Int32(vDSP_HANN_NORM))
        re = [Float](repeating: 0, count: size / 2); im = re; power = re
        work = window
        let bin = rate / Double(size)
        edges = (0...Bands.count).map { 40 * pow(14000.0 / 40, Double($0) / Double(Bands.count)) / bin }
    }
    deinit { vDSP_destroy_fftsetup(fft) }

    func feed(_ p: UnsafeBufferPointer<Float>) {
        buf.append(contentsOf: p)
        var at = 0
        while buf.count - at >= size { frame(at); at += hop }
        if at > 0 { buf.removeFirst(at) }
    }

    private func frame(_ at: Int) {
        var rms: Float = 0
        buf.withUnsafeBufferPointer { b in
            vDSP_rmsqv(b.baseAddress! + at + size - hop, 1, &rms, vDSP_Length(hop))
            vDSP_vmul(b.baseAddress! + at, 1, window, 1, &work, 1, vDSP_Length(size))
        }
        re.withUnsafeMutableBufferPointer { r in
            im.withUnsafeMutableBufferPointer { i in
                var z = DSPSplitComplex(realp: r.baseAddress!, imagp: i.baseAddress!)
                work.withUnsafeBytes { vDSP_ctoz($0.bindMemory(to: DSPComplex.self).baseAddress!, 2, &z, 1, vDSP_Length(size / 2)) }
                vDSP_fft_zrip(fft, &z, 1, log2n, FFTDirection(FFT_FORWARD))
                z.imagp[0] = 0
                vDSP_zvmags(&z, 1, &power, 1, vDSP_Length(size / 2))
            }
        }
        // vDSP's forward transform is doubled, and the normalised window keeps the energy: a full-scale tone is about 0 dB
        let scale = 1 / (Double(size) * Double(size)) / 1.5
        var out = [UInt8](repeating: 0, count: Bands.count)
        for b in 0..<Bands.count {
            let a = edges[b], z = edges[b + 1], lo = Int(a.rounded(.up)), hi = min(Int(z), size / 2 - 1)
            var v: Double
            if hi >= lo { v = 0; for k in lo...hi { v = max(v, Double(power[k])) } }
            else { let m = (a + z) / 2, k = Int(m), f = m - Double(k); v = Double(power[k]) * (1 - f) + Double(power[k + 1]) * f }
            let db = 10 * log10(v * scale + 1e-12)
            out[b] = UInt8(max(0, min(255, (db + 72) / 66 * 255)))
        }
        emit(rms, out)
    }
}

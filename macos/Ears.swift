// What this Mac is playing, for wallpapers that move to it.
//
// Core Audio's process tap (macOS 14.2) gives an app the sound the others play, with the "System Audio Recording"
// permission, which macOS asks for the first time. The sound is turned into 32 loudness bands as it arrives and is
// never kept. The tap is open only while a wallpaper wants it and another app is playing.

import Foundation
import CoreAudio

@available(macOS 14.2, *)
final class Ears {
    var onFrame: ((String) -> Void)?                // "[rms, 32 bands]", on the main thread
    var log: (String) -> Void = { _ in }
    private(set) var unheard = false                // an app is playing, but all that arrives is silence: the permission is off, or it plays nothing
    var wanted = false { didSet { if wanted != oldValue { wanted ? begin() : end() } } }

    private var timer: Timer?
    private struct Line { var tap = AudioObjectID(kAudioObjectUnknown), device = AudioObjectID(kAudioObjectUnknown), proc: AudioDeviceIOProcID? }
    private var line: Line?, opening = false, wait = 0
    private let setup = DispatchQueue(label: "app.glyphwall.ears.setup")     // macOS holds the caller until its question is answered: never the main thread
    private let queue = DispatchQueue(label: "app.glyphwall.ears", qos: .userInteractive)
    private var leftOut = Set<AudioObjectID>()
    private var withOutput = false                  // a tap on its own does not run on every system: then it rides on the output device
    private var quietChecks = 0, deafChecks = 0, openChecks = 0
    private var lock = os_unfair_lock(), buffers = 0, sounding = false       // written by the audio queue, read by the timer

    private func begin() {
        let t = Timer(timeInterval: 1, repeats: true) { [weak self] _ in self?.check() }
        RunLoop.main.add(t, forMode: .common); timer = t
        check()
    }
    private func end() { timer?.invalidate(); timer = nil; close(); unheard = false; wait = 0 }

    private func check() {
        if opening { return }
        if wait > 0 { wait -= 1; return }
        let now = processes()
        guard now.othersPlay else {
            quietChecks += 1
            if quietChecks >= 6, line != nil { close(); unheard = false }       // a pause between songs keeps it open
            return
        }
        quietChecks = 0
        if line != nil, now.own != leftOut { close() }                            // the wallpaper started a sound process of its own: leave that one out too
        if line == nil { open(leavingOut: now.own); return }
        os_unfair_lock_lock(&lock); let n = buffers, s = sounding; buffers = 0; sounding = false; os_unfair_lock_unlock(&lock)
        openChecks += 1
        if n == 0, openChecks == 3, !withOutput { log("ears: the tap does not run alone, trying it with the output device"); close(); withOutput = true; open(leavingOut: now.own); return }
        deafChecks = s ? 0 : deafChecks + 1
        if unheard != (deafChecks >= 6) { unheard = deafChecks >= 6; log("ears: \(unheard ? "only silence arrives" : "sound arrives")") }
    }

    // Core Audio properties ----------------------------------------------------
    private func addr(_ s: AudioObjectPropertySelector) -> AudioObjectPropertyAddress {
        AudioObjectPropertyAddress(mSelector: s, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
    }
    private func read<T>(_ o: AudioObjectID, _ s: AudioObjectPropertySelector, _ v: T) -> T? {
        var a = addr(s), v = v, n = UInt32(MemoryLayout<T>.size)
        return withUnsafeMutablePointer(to: &v) { AudioObjectGetPropertyData(o, &a, 0, nil, &n, $0) } == noErr ? v : nil
    }

    /// The process an audio helper works for: WebKit plays a page's sound from a process of its own.
    private static let owner: (@convention(c) (pid_t) -> pid_t)? = {
        guard let f = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "responsibility_get_pid_responsible_for_pid") else { return nil }
        return unsafeBitCast(f, to: (@convention(c) (pid_t) -> pid_t).self)
    }()

    /// Who is making sound right now, and which of the sound-makers are this app's own (its wallpapers' music and effects).
    private func processes() -> (othersPlay: Bool, own: Set<AudioObjectID>) {
        let sys = AudioObjectID(kAudioObjectSystemObject), me = getpid()
        var a = addr(kAudioHardwarePropertyProcessObjectList), n: UInt32 = 0, others = false, own = Set<AudioObjectID>()
        guard AudioObjectGetPropertyDataSize(sys, &a, 0, nil, &n) == noErr, n > 0 else { return (false, own) }
        var ids = [AudioObjectID](repeating: 0, count: Int(n) / MemoryLayout<AudioObjectID>.size)
        guard AudioObjectGetPropertyData(sys, &a, 0, nil, &n, &ids) == noErr else { return (false, own) }
        for id in ids.prefix(Int(n) / MemoryLayout<AudioObjectID>.size) {
            guard let pid = read(id, kAudioProcessPropertyPID, pid_t(0)) else { continue }
            if pid == me || Ears.owner?(pid) == me { own.insert(id); continue }
            if others || read(id, kAudioProcessPropertyIsRunningOutput, UInt32(0)) != 1 { continue }
            // Siri's listener counts as playing all day long
            others = (read(id, kAudioProcessPropertyBundleID, "" as CFString) as String?) != "com.apple.CoreSpeech"
        }
        return (others, own)
    }

    // The tap ------------------------------------------------------------------
    private func open(leavingOut own: Set<AudioObjectID>) {
        leftOut = own; opening = true
        let out = withOutput
        setup.async { [weak self] in
            guard let made = self?.make(leavingOut: own, withOutput: out) else { return }
            DispatchQueue.main.async {
                guard let self = self, self.wanted, made.line.proc != nil else { Ears.drop(made.line); self?.opening = false; self?.wait = 30; self?.log(made.note); return }
                self.line = made.line; self.opening = false
                self.openChecks = 0; self.deafChecks = 0
                self.log(made.note)
            }
        }
    }

    private func make(leavingOut own: Set<AudioObjectID>, withOutput: Bool) -> (line: Line, note: String) {
        var l = Line()
        let d = CATapDescription(monoGlobalTapButExcludeProcesses: Array(own))
        d.name = "Glyphwall"; d.isPrivate = true; d.muteBehavior = .unmuted
        var err = AudioHardwareCreateProcessTap(d, &l.tap)
        guard err == noErr, let f = read(l.tap, kAudioTapPropertyFormat, AudioStreamBasicDescription()), f.mSampleRate > 0 else { return (l, "ears: no tap (\(err))") }
        var desc: [String: Any] = [
            kAudioAggregateDeviceNameKey: "Glyphwall", kAudioAggregateDeviceUIDKey: UUID().uuidString, kAudioAggregateDeviceIsPrivateKey: true,
            kAudioAggregateDeviceTapAutoStartKey: true,
            kAudioAggregateDeviceTapListKey: [[kAudioSubTapUIDKey: d.uuid.uuidString, kAudioSubTapDriftCompensationKey: true] as [String: Any]],
        ]
        if withOutput, let out = read(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyDefaultSystemOutputDevice, AudioObjectID(0)),
           let uid = read(out, kAudioDevicePropertyDeviceUID, "" as CFString) {
            desc[kAudioAggregateDeviceMainSubDeviceKey] = uid
            desc[kAudioAggregateDeviceSubDeviceListKey] = [[kAudioSubDeviceUIDKey: uid]]
        }
        err = AudioHardwareCreateAggregateDevice(desc as CFDictionary, &l.device)
        guard err == noErr else { return (l, "ears: no device (\(err))") }

        var quiet = 0
        let bands = Bands(rate: f.mSampleRate) { [weak self] rms, b in
            quiet = rms < 0.0002 ? quiet + 1 : 0
            if quiet > 10 { return }                                             // silence is not worth passing on
            let s = "[\(Float(Int(rms * 10000)) / 10000),\(b.map { String($0) }.joined(separator: ","))]"
            DispatchQueue.main.async { self?.onFrame?(s) }
        }
        var mono = [Float]()
        err = AudioDeviceCreateIOProcIDWithBlock(&l.proc, l.device, queue) { [weak self] _, input, _, _, _ in
            let list = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: input))
            guard let b = list.last, let data = b.mData, b.mNumberChannels > 0 else { return }      // the tap comes after any output device's own inputs
            let ch = Int(b.mNumberChannels), n = Int(b.mDataByteSize) / MemoryLayout<Float>.size / ch
            let p = data.assumingMemoryBound(to: Float.self)
            var loud = false
            if ch == 1 {
                let u = UnsafeBufferPointer(start: p, count: n)
                loud = u.contains { $0 != 0 }
                bands.feed(u)
            } else {
                mono.removeAll(keepingCapacity: true)
                for i in 0..<n { var s: Float = 0; for c in 0..<ch { s += p[i * ch + c] }; mono.append(s / Float(ch)); if s != 0 { loud = true } }
                mono.withUnsafeBufferPointer { bands.feed($0) }
            }
            guard let self = self else { return }
            os_unfair_lock_lock(&self.lock); self.buffers += 1; if loud { self.sounding = true }; os_unfair_lock_unlock(&self.lock)
        }
        guard err == noErr, let p = l.proc else { l.proc = nil; return (l, "ears: no reader (\(err))") }
        err = AudioDeviceStart(l.device, p)
        return (l, "ears: listening at \(Int(f.mSampleRate)) Hz (\(err))")
    }

    private static func drop(_ l: Line) {
        if let p = l.proc { AudioDeviceStop(l.device, p); AudioDeviceDestroyIOProcID(l.device, p) }
        if l.device != kAudioObjectUnknown { AudioHardwareDestroyAggregateDevice(l.device) }
        if l.tap != kAudioObjectUnknown { AudioHardwareDestroyProcessTap(l.tap) }
    }
    private func close() {
        guard let l = line else { return }
        line = nil
        Ears.drop(l)
        log("ears: closed")
    }
}

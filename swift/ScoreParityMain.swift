import Foundation

// Score parity driver (Swift): prints the composed score for a seed
// as JSON in the shared score schema, so CI can check the Swift
// driver's output against the shared contract (loop duration,
// schema, determinism). Build with the audio driver alone:
//   swiftc Sources/XrEngineProviders/XrAudioDriver.swift \
//          ScoreParityMain.swift -o score-parity
// Usage: score-parity [seed]   (default seed 20261010)

@main
struct ScoreParityMain {
    static func main() throws {
        let seed: UInt32 = CommandLine.arguments.count > 1
            ? UInt32(CommandLine.arguments[1]) ?? 20261010
            : 20261010
        let driver = VisionAudioDriver()
        let events = driver.compose(seed: seed)
        let doc: [String: Any] = [
            "seed": Int(seed),
            "loopDur": driver.loopDur(bars: 4, bpm: 96.0),
            "events": events.map { e in
                ["t": e.t, "dur": e.dur, "freq": e.freq, "kind": e.kind, "gain": e.gain]
            },
        ]
        let data = try JSONSerialization.data(withJSONObject: doc, options: [.sortedKeys])
        print(String(decoding: data, as: UTF8.self))
    }
}

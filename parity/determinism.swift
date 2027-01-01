// Parity port verified Jan 1 2027 via Compiler Explorer (no-signup): PCG exact vs golden. Spec: DETERMINISM.md
import Foundation
var s: UInt32 = 12345
for i in 0..<8 { s = s &* 747796405 &+ 2891336453; let w = ((s >> ((s >> 28) + 4)) ^ s) &* 277803737; print("pcg \(i) \((w >> 22) ^ w)") }

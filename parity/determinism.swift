// UNCOMPILED here (no Swift toolchain); golden vectors in parity/golden-vectors.json. Spec: DETERMINISM.md
import Foundation
var s: UInt32 = 12345
for i in 0..<8 { s = s &* 747796405 &+ 2891336453; let w = ((s >> ((s >> 28) + 4)) ^ s) &* 277803737; print("pcg \(i) \((w >> 22) ^ w)") }

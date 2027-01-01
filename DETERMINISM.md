# Deterministic math specification (polyglot-world/1)

Canonical generator: PCG RXS-M-XS 32-bit. All arithmetic mod 2^32,
unsigned 32-bit wraparound, logical right shifts only:
  s = s*747796405 + 2891336453 (mod 2^32)
  w = ((s >> ((s >> 28) + 4)) ^ s) * 277803737 (mod 2^32)
  h = (w >> 22) ^ w
unit() = (h >> 8) * 2^-24, exact dyadic in float32 and float64.
Languages without unsigned 32 (JS, Kotlin Int, Swift UInt32 ok, C#
uint, Python mask & 0xFFFFFFFF after every multiply/add, C++
uint32_t) must mask/wrap identically. Signed overflow is forbidden.

Tolerance classes:
- EXACT_INT: PRNG/hash/ids. Bit-identical, zero tolerance.
- EXACT_F64: + - * / sqrt in written order, IEEE-754 binary64,
  round-to-nearest-even, no FMA contraction, no fast-math, no libm
  transcendentals (sinPoly/quinticFade polynomials only). Bit-identical
  where the platform honours IEEE-754 (TS, Python, C++ -ffp-contract=off,
  C# double, Swift Double, Kotlin Double).
- F32_NARROWED: f32() after every operation on the float32 path.
- TOLERANT: shader/GPU/SIMD presentation only, |a-b| <= 1e-5 relative;
  never feeds gameplay, collision, or save state.

SDF parity: primitives are EXACT_F64 formulas in fixed term order
(sphere: len3(p-c)-r). DSP parity: oscillator sample =
sinPoly(2*pi*f*n/sampleRate) evaluated EXACT_F64; mixing sums in
voice-index order. Golden vectors: parity/golden-vectors.json,
generated from TypeScript (scripts/gen-golden.mjs). Ports:
parity/determinism.{py,cpp,cs,swift,kt} print identical lines;
scripts/parity-check.sh verifies every toolchain present and reports
absent ones as UNCOMPILED, never as passed.

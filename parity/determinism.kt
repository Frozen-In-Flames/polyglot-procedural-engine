// UNCOMPILED here (no Kotlin toolchain); golden vectors in parity/golden-vectors.json. Spec: DETERMINISM.md
fun main(){ var s=12345; for(i in 0 until 8){ s=s*747796405+2891336453; val w=((s ushr ((s ushr 28)+4)) xor s)*277803737; println("pcg $i ${(w ushr 22) xor w}") } }

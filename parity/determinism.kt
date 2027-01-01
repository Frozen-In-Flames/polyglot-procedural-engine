// Parity port verified Jan 1 2027 via Compiler Explorer (no-signup): PCG exact vs golden. Spec: DETERMINISM.md
fun main(){ var s=12345u; for(i in 0 until 8){ s=s*747796405u+2891336453u; val w=((s shr ((s shr 28).toInt()+4)) xor s)*277803737u; println("pcg $i ${(w shr 22) xor w}") } }

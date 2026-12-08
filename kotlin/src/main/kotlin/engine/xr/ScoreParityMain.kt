package engine.xr

// Score parity driver: prints the composed score for a seed as JSON
// in the shared score schema, so CI can compare the Kotlin driver's
// output against the canonical score document field by field.
// Usage: ScoreParityMain [seed]   (default seed 20261010)
fun main(args: Array<String>) {
    val seed = if (args.isNotEmpty()) args[0].toInt() else 20261010
    val driver = AndroidXrAudioDriver()
    val events = driver.compose(seed)
    val sb = StringBuilder()
    sb.append("{\"seed\": ").append(seed)
    sb.append(", \"loopDur\": ").append(driver.loopDur())
    sb.append(", \"events\": [")
    events.forEachIndexed { i, e ->
        if (i > 0) sb.append(", ")
        sb.append("{\"t\": ").append(e.t)
            .append(", \"dur\": ").append(e.dur)
            .append(", \"freq\": ").append(e.freq)
            .append(", \"kind\": \"").append(e.kind).append("\"")
            .append(", \"gain\": ").append(e.gain)
            .append("}")
    }
    sb.append("]}")
    println(sb.toString())
}

package com.jhonata.music

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

// Matemática de áudio pura: sem dependência de Android, testável na JVM.

data class EqConfig(
    val enabled: Boolean = false,
    val normalize: Boolean = false,
    val gains: List<Float> = List(BANDS) { 0f }
) {
    /** Sem nada a fazer: o áudio passa intacto, no volume original. */
    val neutral get() = !enabled || (!normalize && gains.all { it == 0f })

    companion object { const val BANDS = 5 }
}

private val FREQUENCIES = doubleArrayOf(90.0, 230.0, 910.0, 3600.0, 10000.0)
const val CEILING = 0.98f

class Biquad private constructor(
    private val b0: Double, private val b1: Double, private val b2: Double,
    private val a1: Double, private val a2: Double, channels: Int
) {
    private val z1 = DoubleArray(channels)
    private val z2 = DoubleArray(channels)

    fun process(x: Float, ch: Int): Float {
        val y = b0 * x + z1[ch]
        z1[ch] = b1 * x - a1 * y + z2[ch]
        z2[ch] = b2 * x - a2 * y
        return y.toFloat()
    }

    companion object {
        /** Fórmulas RBJ. band 0 = shelf grave, última = shelf agudo, demais = peaking. */
        fun forBand(band: Int, gainDb: Float, sampleRate: Int, channels: Int): Biquad {
            val a = 10.0.pow(gainDb / 40.0)
            val w = 2 * PI * FREQUENCIES[band] / sampleRate
            val c = cos(w)
            val low = band == 0
            val high = band == EqConfig.BANDS - 1
            if (!low && !high) {
                val alpha = sin(w) / 2.0
                val a0 = 1 + alpha / a
                return Biquad((1 + alpha * a) / a0, -2 * c / a0, (1 - alpha * a) / a0,
                    -2 * c / a0, (1 - alpha / a) / a0, channels)
            }
            val k = 2 * sqrt(a) * (sin(w) / 2 * sqrt(2.0))
            val s = if (low) 1.0 else -1.0
            val a0 = (a + 1) + s * (a - 1) * c + k
            return Biquad(
                a * ((a + 1) - s * (a - 1) * c + k) / a0,
                s * 2 * a * ((a - 1) - s * (a + 1) * c) / a0,
                a * ((a + 1) - s * (a - 1) * c - k) / a0,
                -s * 2 * ((a - 1) + s * (a + 1) * c) / a0,
                ((a + 1) + s * (a - 1) * c - k) / a0,
                channels
            )
        }
    }
}

/** EQ -> normalização -> limitador. process() altera um quadro (uma amostra por canal). */
class DspChain(sampleRate: Int, channels: Int, config: EqConfig) {
    private val filters = config.gains.take(EqConfig.BANDS).mapIndexedNotNull { band, db ->
        if (db == 0f || FREQUENCIES[band] >= sampleRate * 0.45) null
        else Biquad.forBand(band, db, sampleRate, channels)
    }
    // reserva metade do maior reforço; o limitador cobre o resto
    private val preamp = 10f.pow(-max(0f, config.gains.maxOrNull() ?: 0f) / 2f / 20f)
    private val normalize = config.normalize

    private val levelRate = 1f / (sampleRate * 1.5f)
    private val gainRate = 1f / (sampleRate * 0.5f)
    private val release = 1f / (sampleRate * 0.2f)
    private var meanSquare = TARGET * TARGET
    private var level = 1f
    private var limiter = 1f

    fun process(frame: FloatArray) {
        var power = 0f
        for (ch in frame.indices) {
            var x = frame[ch] * preamp
            for (f in filters) x = f.process(x, ch)
            frame[ch] = x
            power += x * x
        }
        if (normalize) {
            meanSquare += (power / frame.size - meanSquare) * levelRate
            // silêncio não puxa o ganho para cima
            if (meanSquare > GATE) {
                val wanted = (TARGET / sqrt(meanSquare)).coerceIn(0.5f, 2.8f)
                level += (wanted - level) * gainRate
            }
        }
        var peak = 0f
        for (ch in frame.indices) {
            frame[ch] *= level
            peak = max(peak, abs(frame[ch]))
        }
        limiter += (1f - limiter) * release
        if (peak * limiter > CEILING) limiter = CEILING / peak
        for (ch in frame.indices) frame[ch] *= limiter
    }

    private companion object {
        const val TARGET = 0.2f  // RMS -14 dBFS
        const val GATE = 1e-5f   // -50 dBFS
    }
}

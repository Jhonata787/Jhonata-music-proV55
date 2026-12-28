package com.jhonata.music

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.sin

class DspTest {
    private val rate = 44100

    /** Pico da saída no último meio segundo de um seno. */
    private fun peak(config: EqConfig, hz: Double, amplitude: Float, seconds: Int = 6): Float {
        val chain = DspChain(rate, 2, config)
        val frame = FloatArray(2)
        var out = 0f
        for (i in 0 until rate * seconds) {
            frame.fill((sin(2 * PI * hz * i / rate) * amplitude).toFloat())
            chain.process(frame)
            if (i > rate * seconds - rate / 2) out = max(out, abs(frame[0]))
        }
        return out
    }

    private fun gains(vararg db: Float) = EqConfig(enabled = true, gains = db.toList())

    @Test fun neutralMeansUntouched() {
        assertTrue(EqConfig().neutral)
        assertTrue(EqConfig(enabled = true).neutral)
        assertTrue(EqConfig(enabled = false, normalize = true).neutral)
    }

    @Test fun flatChainKeepsLevel() =
        assertEquals(0.5f, peak(EqConfig(enabled = true), 1000.0, 0.5f), 0.005f)

    @Test fun bassBoostRaisesBassOverTreble() {
        val config = gains(8f, 0f, 0f, 0f, 0f)
        assertTrue(peak(config, 50.0, 0.2f) > 1.8f * peak(config, 5000.0, 0.2f))
    }

    @Test fun neverExceedsCeiling() {
        val config = gains(8f, 8f, 8f, 8f, 8f).copy(normalize = true)
        for (hz in listOf(60.0, 910.0, 10000.0)) assertTrue(peak(config, hz, 1f) <= CEILING + 0.001f)
    }

    @Test fun normalizeLiftsQuietAndLowersLoud() {
        val config = EqConfig(enabled = true, normalize = true)
        assertTrue(peak(config, 1000.0, 0.05f) > 0.1f)
        assertTrue(peak(config, 1000.0, 0.9f) < 0.6f)
    }
}

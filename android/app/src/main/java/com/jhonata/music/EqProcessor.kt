package com.jhonata.music

import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer

/** Liga o DspChain ao pipeline do ExoPlayer (PCM 16 bits). */
@androidx.annotation.OptIn(UnstableApi::class)
class EqProcessor : BaseAudioProcessor() {
    @Volatile var config = EqConfig()

    private var chain: DspChain? = null
    private var chainConfig: EqConfig? = null
    private var chainFormat: AudioProcessor.AudioFormat? = null

    override fun onConfigure(inputAudioFormat: AudioProcessor.AudioFormat): AudioProcessor.AudioFormat {
        if (inputAudioFormat.encoding != C.ENCODING_PCM_16BIT) {
            throw AudioProcessor.UnhandledAudioFormatException(inputAudioFormat)
        }
        return inputAudioFormat
    }

    override fun queueInput(inputBuffer: ByteBuffer) {
        val size = inputBuffer.remaining()
        if (size == 0) return
        val output = replaceOutputBuffer(size)
        val wanted = config
        if (wanted.neutral) {
            output.put(inputBuffer)
        } else {
            val channels = inputAudioFormat.channelCount
            var dsp = chain
            if (dsp == null || wanted != chainConfig || inputAudioFormat != chainFormat) {
                dsp = DspChain(inputAudioFormat.sampleRate, channels, wanted)
                chain = dsp
                chainConfig = wanted
                chainFormat = inputAudioFormat
            }
            val frame = FloatArray(channels)
            while (inputBuffer.remaining() >= channels * 2) {
                for (ch in 0 until channels) frame[ch] = inputBuffer.short / 32768f
                dsp.process(frame)
                for (ch in 0 until channels) output.putShort((frame[ch] * 32767).toInt().toShort())
            }
        }
        output.flip()
    }
}

package com.jhonata.music

import android.content.ComponentName
import android.net.Uri
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import androidx.media3.common.MediaItem
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.TimeUnit

@RunWith(AndroidJUnit4::class)
class BackgroundPlaybackTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context = instrumentation.targetContext

    private fun wav(name: String, seconds: Int): File {
        val rate = 8000
        val data = rate * seconds * 2
        val buffer = ByteBuffer.allocate(44 + data).order(ByteOrder.LITTLE_ENDIAN)
        buffer.put("RIFF".toByteArray()).putInt(36 + data).put("WAVEfmt ".toByteArray())
        buffer.putInt(16).putShort(1).putShort(1).putInt(rate).putInt(rate * 2).putShort(2).putShort(16)
        buffer.put("data".toByteArray()).putInt(data)
        return File(context.cacheDir, name).apply { writeBytes(buffer.array()) }
    }

    private fun item(file: File) = MediaItem.Builder()
        .setMediaId(file.name)
        .setRequestMetadata(MediaItem.RequestMetadata.Builder().setMediaUri(Uri.fromFile(file)).build())
        .build()

    private fun <T : Any> onMain(block: () -> T): T {
        lateinit var result: T
        instrumentation.runOnMainSync { result = block() }
        return result
    }

    private fun shell(command: String): String =
        ParcelFileDescriptor.AutoCloseInputStream(instrumentation.uiAutomation.executeShellCommand(command))
            .bufferedReader().use { it.readText() }

    private fun waitFor(what: String, seconds: Int, condition: () -> Boolean) {
        val end = SystemClock.elapsedRealtime() + seconds * 1000
        while (SystemClock.elapsedRealtime() < end) {
            if (onMain { condition() }) return
            SystemClock.sleep(200)
        }
        throw AssertionError("Tempo esgotado: $what")
    }

    @Test fun playlistContinuesWithoutUiAndWithScreenOff() {
        val files = listOf(wav("a.wav", 12), wav("b.wav", 12))
        val screen = ActivityScenario.launch(MainActivity::class.java)
        val token = SessionToken(context, ComponentName(context, PlaybackService::class.java))
        val controller = MediaController.Builder(context, token)
            .setApplicationLooper(Looper.getMainLooper())
            .buildAsync().get(15, TimeUnit.SECONDS)
        try {
            onMain {
                controller.setMediaItems(files.map(::item))
                controller.prepare()
                controller.play()
            }
            waitFor("começar a tocar", 10) { controller.isPlaying }

            screen.close()
            shell("input keyevent KEYCODE_HOME")
            shell("input keyevent KEYCODE_SLEEP")
            val before = onMain { controller.currentPosition }
            SystemClock.sleep(4000)

            assertTrue("parou com a tela apagada", onMain { controller.isPlaying })
            assertTrue("posição não avançou", onMain { controller.currentPosition } > before + 2000)
            assertTrue("serviço fora do primeiro plano",
                shell("dumpsys activity services ${context.packageName}").contains("isForeground=true"))
            waitFor("passar para a próxima", 20) { controller.currentMediaItemIndex == 1 && controller.isPlaying }
        } finally {
            shell("input keyevent KEYCODE_WAKEUP")
            onMain {
                controller.stop()
                controller.release()
            }
        }
    }
}

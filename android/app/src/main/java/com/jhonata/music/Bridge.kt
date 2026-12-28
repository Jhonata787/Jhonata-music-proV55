package com.jhonata.music

import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.webkit.JavascriptInterface
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import kotlin.math.roundToInt

/** API exposta ao JavaScript como `JMNative`. Chamadas chegam fora da thread principal. */
class Bridge(private val activity: MainActivity) {
    private val context: Context = activity.applicationContext
    private val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager

    // capa da notificação quando a fonte não traz uma
    private val fallbackArt by lazy {
        File(context.filesDir, "default-art.png").also { file ->
            if (!file.exists()) context.resources.openRawResource(R.drawable.ic_foreground)
                .use { input -> file.outputStream().use { input.copyTo(it) } }
        }
    }

    private fun item(json: JSONObject): MediaItem {
        val id = json.getString("id")
        val file = Downloads.audio(context, id)
        val cover = Downloads.cover(context, id)
        // baixada: toca o arquivo, sem tocar na rede
        val local = file.exists()
        val art = if (cover.exists()) Uri.fromFile(cover)
        else json.optString("art").takeIf { it.startsWith("https://") }?.let(Uri::parse) ?: Uri.fromFile(fallbackArt)
        val extras = Bundle().apply {
            putString("track", json.getJSONObject("track").toString())
            putBoolean("local", local)
        }
        return MediaItem.Builder()
            .setMediaId(id)
            .setRequestMetadata(MediaItem.RequestMetadata.Builder()
                .setMediaUri(if (local) Uri.fromFile(file) else Uri.parse(json.getString("url")))
                .build())
            .setMediaMetadata(MediaMetadata.Builder()
                .setTitle(json.optString("title"))
                .setArtist(json.optString("artist"))
                .setAlbumTitle(json.optString("album"))
                .setArtworkUri(art)
                .setExtras(extras)
                .build())
            .build()
    }

    @JavascriptInterface fun ready() = activity.withPlayer { activity.push() }

    @JavascriptInterface fun play(queue: String, index: Int) {
        val array = JSONArray(queue)
        val items = List(array.length()) { item(array.getJSONObject(it)) }
        activity.withPlayer {
            it.setMediaItems(items, index, 0)
            it.prepare()
            it.play()
        }
    }

    @JavascriptInterface fun add(json: String) {
        val item = item(JSONObject(json))
        activity.withPlayer { it.addMediaItem(item) }
    }

    @JavascriptInterface fun removeAt(index: Int) = activity.withPlayer {
        if (index in 0 until it.mediaItemCount && index != it.currentMediaItemIndex) it.removeMediaItem(index)
    }

    @JavascriptInterface fun jump(index: Int) = activity.withPlayer {
        if (index in 0 until it.mediaItemCount) {
            it.seekTo(index, 0)
            it.prepare()
            it.play()
        }
    }

    @JavascriptInterface fun toggle() = activity.withPlayer {
        if (it.playWhenReady && it.playbackState != Player.STATE_ENDED && it.playbackState != Player.STATE_IDLE) {
            it.pause()
        } else {
            if (it.playbackState == Player.STATE_IDLE) it.prepare()
            if (it.playbackState == Player.STATE_ENDED) it.seekTo(0)
            it.play()
        }
    }

    @JavascriptInterface fun next() = activity.withPlayer { it.seekToNext() }
    @JavascriptInterface fun prev() = activity.withPlayer { it.seekToPrevious() }
    @JavascriptInterface fun seek(ms: Double) = activity.withPlayer { it.seekTo(ms.toLong()) }
    @JavascriptInterface fun setShuffle(on: Boolean) = activity.withPlayer { it.shuffleModeEnabled = on }

    @JavascriptInterface fun setRepeat(mode: String) = activity.withPlayer {
        it.repeatMode = when (mode) {
            "all" -> Player.REPEAT_MODE_ALL
            "one" -> Player.REPEAT_MODE_ONE
            else -> Player.REPEAT_MODE_OFF
        }
    }

    // o controle do app é o próprio volume de mídia do Android
    @JavascriptInterface fun setVolume(fraction: Float) {
        val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        audio.setStreamVolume(AudioManager.STREAM_MUSIC, (fraction.coerceIn(0f, 1f) * max).roundToInt(), 0)
    }

    fun volume(): Float = audio.getStreamVolume(AudioManager.STREAM_MUSIC).toFloat() /
        audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)

    @JavascriptInterface fun setAudio(json: String) {
        context.getSharedPreferences(PlaybackService.PREFS, Context.MODE_PRIVATE)
            .edit().putString(PlaybackService.KEY_AUDIO, json).apply()
    }

    @JavascriptInterface fun download(id: String, url: String, alt: String, cover: String, wifiOnly: Boolean) =
        Downloads.start(context, id, url, alt, cover, wifiOnly)

    @JavascriptInterface fun downloadStatus(id: String): String = Downloads.status(context, id).toString()
    @JavascriptInterface fun cancelDownload(id: String) = Downloads.cancel(context, id)
    @JavascriptInterface fun removeDownload(id: String) = Downloads.remove(context, id)

    @JavascriptInterface fun openBatterySettings() {
        activity.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
    }
}

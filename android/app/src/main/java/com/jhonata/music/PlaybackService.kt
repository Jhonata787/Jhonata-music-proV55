package com.jhonata.music

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.os.Handler
import android.os.Looper
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.audio.AudioSink
import androidx.media3.exoplayer.audio.DefaultAudioSink
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import org.json.JSONObject

/** Dono do player: vive sem a Activity e publica a notificação de mídia. */
@androidx.annotation.OptIn(UnstableApi::class)
class PlaybackService : MediaSessionService() {
    private var session: MediaSession? = null
    private lateinit var player: ExoPlayer
    private val equalizer = EqProcessor()
    private val handler = Handler(Looper.getMainLooper())
    private var retries = 0
    private var skips = 0

    private val prefs by lazy { getSharedPreferences(PREFS, Context.MODE_PRIVATE) }
    // referência forte: SharedPreferences guarda os listeners fracamente
    private val prefsListener = SharedPreferences.OnSharedPreferenceChangeListener { _, _ -> applySettings() }

    override fun onCreate() {
        super.onCreate()
        val renderers = object : DefaultRenderersFactory(this) {
            override fun buildAudioSink(
                context: Context, enableFloatOutput: Boolean, enableAudioTrackPlaybackParams: Boolean
            ): AudioSink = DefaultAudioSink.Builder(context).setAudioProcessors(arrayOf(equalizer)).build()
        }
        // mais tentativas de carga para atravessar a troca Wi-Fi/dados
        val sources = DefaultMediaSourceFactory(this)
            .setLoadErrorHandlingPolicy(DefaultLoadErrorHandlingPolicy(8))
        val attributes = AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build()
        player = ExoPlayer.Builder(this, renderers, sources)
            .setAudioAttributes(attributes, true)      // ligações e outros apps: pausa/abaixa
            .setHandleAudioBecomingNoisy(true)         // fone desconectado: pausa
            .setWakeMode(C.WAKE_MODE_NETWORK)          // tela apagada: CPU e Wi-Fi ativos
            .build()
        player.addListener(recovery)

        val open = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        session = MediaSession.Builder(this, player).setSessionActivity(open).setCallback(callback).build()
        prefs.registerOnSharedPreferenceChangeListener(prefsListener)
        applySettings()
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo) = session

    override fun onTaskRemoved(rootIntent: Intent?) {
        // tocando: continua. Pausado ou vazio: encerra.
        if (!player.playWhenReady || player.mediaItemCount == 0) stopSelf()
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        prefs.unregisterOnSharedPreferenceChangeListener(prefsListener)
        player.release()
        session?.release()
        session = null
        super.onDestroy()
    }

    private val callback = object : MediaSession.Callback {
        // a URI não atravessa o controller; só o próprio app pode informar uma
        override fun onAddMediaItems(
            mediaSession: MediaSession,
            controller: MediaSession.ControllerInfo,
            mediaItems: MutableList<MediaItem>
        ): ListenableFuture<MutableList<MediaItem>> {
            val accepted = if (controller.packageName != packageName) mutableListOf() else
                mediaItems.map { it.buildUpon().setUri(it.requestMetadata.mediaUri).build() }.toMutableList()
            return Futures.immediateFuture(accepted)
        }
    }

    private val recovery = object : Player.Listener {
        override fun onPlaybackStateChanged(playbackState: Int) {
            if (playbackState == Player.STATE_READY) { retries = 0; skips = 0 }
        }

        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
            handler.removeCallbacksAndMessages(null)
            retries = 0
        }

        override fun onPlayerError(error: PlaybackException) {
            val network = error.errorCode == PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED ||
                error.errorCode == PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT
            if (network && retries < 5) {
                handler.postDelayed({ player.prepare() }, 2000L shl retries++)
            } else if (player.hasNextMediaItem() && skips++ < 5) {
                player.seekToNextMediaItem()
                player.prepare()
            }
        }
    }

    private fun applySettings() {
        val json = JSONObject(prefs.getString(KEY_AUDIO, null) ?: "{}")
        val gains = json.optJSONArray("gains")
        equalizer.config = EqConfig(
            enabled = json.optBoolean("enabled"),
            normalize = json.optBoolean("normalize"),
            gains = List(EqConfig.BANDS) { gains?.optDouble(it, 0.0)?.toFloat()?.coerceIn(-8f, 8f) ?: 0f }
        )
        player.pauseAtEndOfMediaItems = !json.optBoolean("autoplay", true)
    }

    companion object {
        const val PREFS = "audio"
        const val KEY_AUDIO = "settings"
    }
}

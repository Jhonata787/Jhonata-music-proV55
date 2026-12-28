package com.jhonata.music

import android.annotation.SuppressLint
import android.content.ComponentName
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.media3.common.C
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import androidx.webkit.WebViewAssetLoader
import com.google.common.util.concurrent.ListenableFuture
import org.json.JSONArray
import org.json.JSONObject

/** Só a interface. O áudio pertence ao PlaybackService. */
class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private lateinit var bridge: Bridge
    private var future: ListenableFuture<MediaController>? = null
    private var controller: MediaController? = null
    private val pending = mutableListOf<(MediaController) -> Unit>()
    private val handler = Handler(Looper.getMainLooper())
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    private val picker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        fileCallback?.onReceiveValue(if (uri != null) arrayOf(uri) else emptyArray())
        fileCallback = null
    }

    private val listener = object : Player.Listener {
        override fun onEvents(player: Player, events: Player.Events) = push()
    }

    private val tick = object : Runnable {
        override fun run() {
            controller?.let { js("window.JMTick&&JMTick(${it.currentPosition},${duration(it)},${bridge.volume()})") }
            handler.postDelayed(this, 500)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        volumeControlStream = android.media.AudioManager.STREAM_MUSIC
        bridge = Bridge(this)
        val assets = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            // capas salvas junto dos downloads
            .addPathHandler("/music/", WebViewAssetLoader.InternalStoragePathHandler(this, Downloads.dir(this)))
            .build()

        web = WebView(this).apply {
            setBackgroundColor(Color.BLACK)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            addJavascriptInterface(bridge, "JMNative")
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) =
                    assets.shouldInterceptRequest(request.url)

                // links externos saem para o navegador; a ponte nativa só existe para os assets locais
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    if (request.url.host == HOST) return false
                    if (request.url.scheme == "https" || request.url.scheme == "http") {
                        startActivity(Intent(Intent.ACTION_VIEW, request.url))
                    }
                    return true
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams
                ): Boolean {
                    fileCallback?.onReceiveValue(emptyArray())
                    fileCallback = callback
                    picker.launch("image/*")
                    return true
                }
            }
        }

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            addView(web)
        }
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }
        setContentView(root)
        onBackPressedDispatcher.addCallback(this) {
            if (web.canGoBack()) web.goBack() else moveTaskToBack(true)
        }
        web.loadUrl("https://$HOST/assets/www/index.html")
    }

    override fun onStart() {
        super.onStart()
        val token = SessionToken(this, ComponentName(this, PlaybackService::class.java))
        val connecting = MediaController.Builder(this, token).buildAsync()
        future = connecting
        connecting.addListener({
            if (connecting.isCancelled || future !== connecting) return@addListener
            val ready = connecting.get()
            controller = ready
            ready.addListener(listener)
            pending.forEach { it(ready) }
            pending.clear()
            push()
        }, ContextCompat.getMainExecutor(this))
        handler.post(tick)
    }

    override fun onStop() {
        // soltar o controller não para a música
        handler.removeCallbacks(tick)
        controller?.removeListener(listener)
        controller = null
        future?.let(MediaController::releaseFuture)
        future = null
        super.onStop()
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }

    fun withPlayer(action: (MediaController) -> Unit) = runOnUiThread {
        val ready = controller
        if (ready != null) action(ready) else pending.add(action)
    }

    private fun duration(player: Player) = player.duration.takeIf { it != C.TIME_UNSET } ?: 0

    fun push() {
        val player = controller ?: return
        val queue = JSONArray()
        for (i in 0 until player.mediaItemCount) {
            val track = player.getMediaItemAt(i).mediaMetadata.extras?.getString("track")
            queue.put(JSONObject(track ?: "{}"))
        }
        val state = player.playbackState
        val json = JSONObject()
            .put("queue", queue)
            .put("index", if (player.mediaItemCount == 0) -1 else player.currentMediaItemIndex)
            .put("playing", player.playWhenReady && (state == Player.STATE_READY || state == Player.STATE_BUFFERING))
            .put("loading", state == Player.STATE_BUFFERING)
            .put("local", player.currentMediaItem?.mediaMetadata?.extras?.getBoolean("local") == true)
            .put("shuffle", player.shuffleModeEnabled)
            .put("repeat", when (player.repeatMode) {
                Player.REPEAT_MODE_ALL -> "all"
                Player.REPEAT_MODE_ONE -> "one"
                else -> "off"
            })
            .put("position", player.currentPosition)
            .put("duration", duration(player))
            .put("volume", bridge.volume().toDouble())
        js("window.JMState&&JMState($json)")
    }

    private fun js(code: String) = web.evaluateJavascript(code, null)

    private companion object { const val HOST = "appassets.androidplatform.net" }
}

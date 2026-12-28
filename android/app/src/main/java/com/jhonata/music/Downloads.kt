package com.jhonata.music

import android.content.Context
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkInfo
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/** Arquivos no armazenamento privado do app. Só existe `.audio` se o download terminou. */
object Downloads {
    fun dir(context: Context) = File(context.filesDir, "music").apply { mkdirs() }

    private fun key(id: String) = MessageDigest.getInstance("SHA-1")
        .digest(id.toByteArray()).joinToString("") { "%02x".format(it) }

    fun audio(context: Context, id: String) = File(dir(context), "${key(id)}.audio")
    fun cover(context: Context, id: String) = File(dir(context), "${key(id)}.jpg")
    fun part(context: Context, id: String) = File(dir(context), "${key(id)}.part")
    private fun work(id: String) = "dl-${key(id)}"

    fun start(context: Context, id: String, url: String, alt: String, coverUrl: String, wifiOnly: Boolean) {
        val network = if (wifiOnly) NetworkType.UNMETERED else NetworkType.CONNECTED
        val request = OneTimeWorkRequestBuilder<DownloadWorker>()
            .setInputData(workDataOf("id" to id, "url" to url, "alt" to alt, "cover" to coverUrl))
            .setConstraints(Constraints.Builder().setRequiredNetworkType(network).build())
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(work(id), ExistingWorkPolicy.KEEP, request)
    }

    /** Bloqueante: chamar fora da thread principal. */
    fun status(context: Context, id: String): JSONObject {
        val file = audio(context, id)
        if (file.exists()) {
            val art = cover(context, id)
            return JSONObject().put("state", "done").put("size", file.length())
                .put("cover", if (art.exists()) "https://appassets.androidplatform.net/music/${art.name}" else "")
        }
        val info = WorkManager.getInstance(context).getWorkInfosForUniqueWork(work(id)).get().lastOrNull()
        val state = when (info?.state) {
            WorkInfo.State.ENQUEUED, WorkInfo.State.BLOCKED -> "queued"
            WorkInfo.State.RUNNING -> "running"
            WorkInfo.State.FAILED -> "failed"
            else -> "none"
        }
        return JSONObject()
            .put("state", state)
            .put("pct", info?.progress?.getInt("pct", 0) ?: 0)
            .put("loaded", info?.progress?.getLong("loaded", 0) ?: 0)
            .put("error", info?.outputData?.getString("error") ?: "")
    }

    fun cancel(context: Context, id: String) {
        WorkManager.getInstance(context).cancelUniqueWork(work(id))
        part(context, id).delete()
    }

    fun remove(context: Context, id: String) {
        cancel(context, id)
        audio(context, id).delete()
        cover(context, id).delete()
    }
}

class DownloadWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        val id = inputData.getString("id") ?: return fail("sem identificador")
        val urls = listOf("url", "alt").mapNotNull { inputData.getString(it) }.filter { it.startsWith("https://") }
        val part = Downloads.part(applicationContext, id)
        var error = "endereço inválido"
        var network = false
        for (url in urls) {
            try {
                fetch(url, part)
                if (isStopped) break
                saveCover(id)
                if (!part.renameTo(Downloads.audio(applicationContext, id))) throw IOException("não foi possível salvar")
                return Result.success()
            } catch (e: IOException) {
                error = e.message ?: "conexão falhou"
                network = true
            } catch (e: IllegalStateException) {
                error = e.message ?: "resposta inválida"
            }
        }
        part.delete()
        return if (network && runAttemptCount < 2 && !isStopped) Result.retry() else fail(error)
    }

    private fun fail(message: String) = Result.failure(workDataOf("error" to message))

    private fun open(url: String) = (URL(url).openConnection() as HttpURLConnection).apply {
        connectTimeout = 15_000
        readTimeout = 30_000
    }

    private fun fetch(url: String, target: File) {
        val connection = open(url)
        try {
            val code = connection.responseCode
            check(code == 200) { "o servidor respondeu $code" }
            val type = connection.contentType.orEmpty()
            val total = connection.contentLengthLong
            var loaded = 0L
            var reported = 0L
            connection.inputStream.use { input ->
                target.outputStream().use { output ->
                    val buffer = ByteArray(64 * 1024)
                    while (!isStopped) {
                        val n = input.read(buffer)
                        if (n < 0) break
                        output.write(buffer, 0, n)
                        loaded += n
                        if (loaded - reported >= 256 * 1024) {
                            reported = loaded
                            val pct = if (total > 0) (loaded * 100 / total).toInt().coerceAtMost(99) else 0
                            setProgressAsync(workDataOf("pct" to pct, "loaded" to loaded))
                        }
                    }
                }
            }
            if (isStopped) return
            if (total > 0 && loaded < total) throw IOException("arquivo incompleto")
            check(loaded >= 1024) { "arquivo vazio" }
            val head = ByteArray(16)
            val read = target.inputStream().use { it.read(head) }
            check(isAudio(type, head.copyOf(read.coerceAtLeast(0)))) { "a fonte não devolveu um áudio" }
        } finally {
            connection.disconnect()
        }
    }

    /** Capa é opcional: falha não derruba o download. */
    private fun saveCover(id: String) {
        val url = inputData.getString("cover")?.takeIf { it.startsWith("https://") } ?: return
        val file = Downloads.cover(applicationContext, id)
        try {
            val connection = open(url)
            if (connection.responseCode == 200) {
                connection.inputStream.use { input -> file.outputStream().use { input.copyTo(it) } }
            }
            connection.disconnect()
        } catch (_: IOException) {
            file.delete()
        }
    }
}

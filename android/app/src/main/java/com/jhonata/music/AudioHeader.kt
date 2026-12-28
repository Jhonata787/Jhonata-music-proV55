package com.jhonata.music

/**
 * Decide pelo conteúdo: o Jamendo entrega MP3 rotulado como text/html,
 * então o Content-Type sozinho não serve.
 */
fun isAudio(contentType: String, head: ByteArray): Boolean {
    fun at(offset: Int, magic: String) =
        head.size >= offset + magic.length && magic.indices.all { head[offset + it] == magic[it].code.toByte() }

    if (at(0, "ID3") || at(0, "OggS") || at(0, "fLaC") || at(0, "RIFF") || at(4, "ftyp")) return true
    // quadro MPEG/AAC sem etiqueta
    if (head.size > 1 && head[0] == 0xFF.toByte() && (head[1].toInt() and 0xE0) == 0xE0) return true
    val type = contentType.lowercase()
    val first = head.firstOrNull()?.toInt()?.toChar()
    return (type.startsWith("audio/") || "octet-stream" in type) && first != '<' && first != '{'
}

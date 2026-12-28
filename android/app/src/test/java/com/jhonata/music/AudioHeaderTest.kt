package com.jhonata.music

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AudioHeaderTest {
    @Test fun acceptsMp3LabelledAsHtml() {
        assertTrue(isAudio("text/html; charset=UTF-8", "ID3\u0004\u0000".toByteArray()))
        assertTrue(isAudio("text/html", byteArrayOf(0xFF.toByte(), 0xFB.toByte(), 0, 0)))
    }

    @Test fun rejectsPagesAndErrors() {
        assertFalse(isAudio("text/html", "<!doctype html>".toByteArray()))
        assertFalse(isAudio("application/octet-stream", "{\"error\":1}".toByteArray()))
        assertFalse(isAudio("audio/mpeg", "<html>".toByteArray()))
    }
}

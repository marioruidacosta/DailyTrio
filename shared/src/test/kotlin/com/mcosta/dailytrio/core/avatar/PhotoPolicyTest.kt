package com.mcosta.dailytrio.core.avatar

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PhotoPolicyTest {
    private fun scores(porn: Float = 0f, hentai: Float = 0f, sexy: Float = 0f) =
        mapOf("drawings" to 0f, "hentai" to hentai, "neutral" to 0f, "porn" to porn, "sexy" to sexy)

    @Test
    fun `refuses at the thresholds`() {
        assertTrue(PhotoPolicy.refused(scores(porn = 0.3f, hentai = 0.2f)))
        assertFalse(PhotoPolicy.refused(scores(sexy = 0.69f)))
        assertTrue(PhotoPolicy.refused(scores(sexy = 0.7f)))
    }

    @Test
    fun `accepts a neutral photo`() {
        assertFalse(PhotoPolicy.refused(mapOf("drawings" to 0.05f, "hentai" to 0.01f, "neutral" to 0.93f, "porn" to 0.005f, "sexy" to 0.005f)))
    }

    @Test
    fun `porn and hentai just under the threshold pass`() {
        assertFalse(PhotoPolicy.refused(scores(porn = 0.3f, hentai = 0.19f)))
    }

    @Test
    fun `size limits match the server`() {
        assertEquals(256, PhotoPolicy.SIZE)
        assertEquals(204_800, PhotoPolicy.MAX_BYTES)
    }
}

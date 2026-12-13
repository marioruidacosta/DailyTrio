package com.mcosta.dailytrio.core.avatar

import org.junit.Assert.assertEquals
import org.junit.Test

class AvatarsTest {
    @Test
    fun `24 distinct built-in avatars with ids 1 to 24`() {
        assertEquals((1..24).toList(), BUILTIN_AVATARS.map { it.id })
        // Ignoring the id, no two drawings are the same.
        assertEquals(24, BUILTIN_AVATARS.map { it.copy(id = 0) }.toSet().size)
    }

    @Test
    fun `photo url joins without a double slash`() {
        val path = "/storage/v1/object/public/avatars/u1/avatar.jpg"
        assertEquals("https://x.supabase.co$path", photoUrl("https://x.supabase.co", path))
        assertEquals("https://x.supabase.co$path", photoUrl("https://x.supabase.co/", path))
        assertEquals("https://x.supabase.co$path", photoUrl("https://x.supabase.co/", path.removePrefix("/")))
    }
}

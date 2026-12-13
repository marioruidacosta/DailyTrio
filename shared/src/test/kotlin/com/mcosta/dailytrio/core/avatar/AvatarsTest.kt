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
    fun `avatar public path points into the avatars bucket`() {
        assertEquals("/storage/v1/object/public/avatars/u1/avatar.jpg", avatarPublicPath("u1/avatar.jpg"))
        assertEquals("/storage/v1/object/public/avatars/u1/avatar.jpg?v=1797127624", avatarPublicPath("u1/avatar.jpg", 1797127624))
        assertEquals(
            "https://x.supabase.co/storage/v1/object/public/avatars/u1/avatar.jpg?v=5",
            photoUrl("https://x.supabase.co", avatarPublicPath("u1/avatar.jpg", 5)),
        )
    }

    @Test
    fun `photo url joins without a double slash`() {
        val path = "/storage/v1/object/public/avatars/u1/avatar.jpg"
        assertEquals("https://x.supabase.co$path", photoUrl("https://x.supabase.co", path))
        assertEquals("https://x.supabase.co$path", photoUrl("https://x.supabase.co/", path))
        assertEquals("https://x.supabase.co$path", photoUrl("https://x.supabase.co/", path.removePrefix("/")))
    }
}

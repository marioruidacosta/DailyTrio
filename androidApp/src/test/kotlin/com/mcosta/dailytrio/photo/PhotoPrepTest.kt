package com.mcosta.dailytrio.photo

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import com.mcosta.dailytrio.core.avatar.PhotoPolicy
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class PhotoPrepTest {
    @Test
    fun `prepare gives a 256 square jpeg within the size limit`() {
        val big = Bitmap.createBitmap(2000, 1500, Bitmap.Config.ARGB_8888).apply { eraseColor(Color.rgb(200, 120, 40)) }

        val bytes = prepare(big)

        assertTrue("size ${bytes.size}", bytes.size <= PhotoPolicy.MAX_BYTES)
        val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
        assertEquals("image/jpeg", options.outMimeType)
        assertEquals(256, options.outWidth)
        assertEquals(256, options.outHeight)
    }

    @Test
    fun `encodeJpeg fails when even the lowest quality is too big`() {
        val square = Bitmap.createBitmap(256, 256, Bitmap.Config.ARGB_8888).apply { eraseColor(Color.rgb(10, 200, 90)) }

        assertThrows(PhotoTooLargeException::class.java) { encodeJpeg(square, maxBytes = 10) }
    }

    @Test
    fun `squareThumbnail crops the centre`() {
        val wide = Bitmap.createBitmap(400, 200, Bitmap.Config.ARGB_8888).apply {
            for (x in 0 until 400) for (y in 0 until 200) setPixel(x, y, if (x in 100 until 300) Color.RED else Color.BLUE)
        }

        val square = squareThumbnail(wide, 64)

        assertEquals(64, square.width)
        assertEquals(64, square.height)
        assertEquals(Color.RED, square.getPixel(0, 32))
        assertEquals(Color.RED, square.getPixel(63, 32))
    }

    @Test
    fun `rotate applies the exif orientation`() {
        val wide = Bitmap.createBitmap(30, 10, Bitmap.Config.ARGB_8888)

        val turned = rotated(wide, android.media.ExifInterface.ORIENTATION_ROTATE_90)

        assertEquals(10, turned.width)
        assertEquals(30, turned.height)
    }
}

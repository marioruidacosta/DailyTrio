package com.mcosta.dailytrio.photo

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import com.mcosta.dailytrio.core.avatar.PhotoPolicy
import java.io.ByteArrayOutputStream
import java.io.IOException

private const val FIRST_QUALITY = 90
private const val QUALITY_STEP = 10
private const val LOWEST_QUALITY = 10

/** Centre square crop of [source], scaled to [size] x [size]. */
fun squareThumbnail(source: Bitmap, size: Int = PhotoPolicy.SIZE): Bitmap {
    val side = minOf(source.width, source.height)
    val x = (source.width - side) / 2
    val y = (source.height - side) / 2
    val matrix = Matrix().apply { postScale(size.toFloat() / side, size.toFloat() / side) }
    return Bitmap.createBitmap(source, x, y, side, side, matrix, true)
}

class PhotoTooLargeException : Exception("Photo still over the size limit at the lowest quality")

/**
 * JPEG of an already square [square], quality from 90 down in steps of 10 until it fits [maxBytes].
 * Throws [PhotoTooLargeException] when even the lowest quality does not fit.
 */
fun encodeJpeg(square: Bitmap, maxBytes: Int = PhotoPolicy.MAX_BYTES): ByteArray {
    var quality = FIRST_QUALITY
    while (quality >= LOWEST_QUALITY) {
        val bytes = ByteArrayOutputStream().use { out ->
            square.compress(Bitmap.CompressFormat.JPEG, quality, out)
            out.toByteArray()
        }
        if (bytes.size <= maxBytes) return bytes
        quality -= QUALITY_STEP
    }
    throw PhotoTooLargeException()
}

/** Centre square crop, 256 x 256, JPEG within the size limit. The bitmap must already be upright (see [decodeUpright]). */
fun prepare(bitmap: Bitmap): ByteArray = encodeJpeg(squareThumbnail(bitmap))

/** [bitmap] turned and flipped as the EXIF [orientation] says, so the picture is upright. */
fun rotated(bitmap: Bitmap, orientation: Int): Bitmap {
    val matrix = Matrix()
    when (orientation) {
        ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
        ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
        ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
        ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.postScale(-1f, 1f)
        ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.postScale(1f, -1f)
        ExifInterface.ORIENTATION_TRANSPOSE -> { matrix.postRotate(90f); matrix.postScale(-1f, 1f) }
        ExifInterface.ORIENTATION_TRANSVERSE -> { matrix.postRotate(270f); matrix.postScale(-1f, 1f) }
        else -> return bitmap
    }
    return Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
}

/** Reads the picked image, downsampled to about 512 px on its short side, with the EXIF rotation applied. */
fun decodeUpright(resolver: ContentResolver, uri: Uri): Bitmap {
    fun open() = resolver.openInputStream(uri) ?: throw IOException("Cannot open $uri")
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    open().use { BitmapFactory.decodeStream(it, null, bounds) }
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw IOException("Not an image: $uri")
    var sample = 1
    while (minOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= 512) sample *= 2
    val decoded = open().use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample }) }
        ?: throw IOException("Cannot decode $uri")
    val orientation = open().use {
        ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
    }
    return rotated(decoded, orientation)
}

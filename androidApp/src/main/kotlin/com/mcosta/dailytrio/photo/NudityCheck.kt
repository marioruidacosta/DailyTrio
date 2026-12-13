package com.mcosta.dailytrio.photo

import android.content.Context
import android.graphics.Bitmap
import java.io.FileInputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.channels.FileChannel
import org.tensorflow.lite.Interpreter

/** Scores a picture for nudity. Blocking work: call it off the main thread. */
interface NudityCheck {
    /** Probability per class name: drawings, hentai, neutral, porn, sexy. Throws when the model cannot run. */
    suspend fun scores(bitmap: Bitmap): Map<String, Float>
}

/**
 * GantMan nsfw_model, MobileNetV2 224 (MIT), run with LiteRT. The model loads on first use.
 * Input 1x224x224x3 float RGB in [0,1]; output 1x5 probabilities.
 */
class LiteRtNudityCheck(private val context: Context) : NudityCheck {
    private val lock = Any()
    private var interpreter: Interpreter? = null

    override suspend fun scores(bitmap: Bitmap): Map<String, Float> = synchronized(lock) {
        val model = interpreter ?: Interpreter(loadModel()).also { interpreter = it }
        val output = Array(1) { FloatArray(CLASSES.size) }
        model.run(input(bitmap), output)
        CLASSES.mapIndexed { i, name -> name to output[0][i] }.toMap()
    }

    private fun loadModel(): ByteBuffer {
        // Memory-mapped from the APK (stored uncompressed, see noCompress in build.gradle.kts).
        return context.assets.openFd(MODEL_ASSET).use { fd ->
            FileInputStream(fd.fileDescriptor).use { it.channel.map(FileChannel.MapMode.READ_ONLY, fd.startOffset, fd.declaredLength) }
        }
    }

    private fun input(bitmap: Bitmap): ByteBuffer {
        val scaled = Bitmap.createScaledBitmap(bitmap, SIDE, SIDE, true)
        val pixels = IntArray(SIDE * SIDE)
        scaled.getPixels(pixels, 0, SIDE, 0, 0, SIDE, SIDE)
        val buffer = ByteBuffer.allocateDirect(SIDE * SIDE * 3 * 4).order(ByteOrder.nativeOrder())
        for (p in pixels) {
            buffer.putFloat(((p shr 16) and 0xFF) / 255f)
            buffer.putFloat(((p shr 8) and 0xFF) / 255f)
            buffer.putFloat((p and 0xFF) / 255f)
        }
        buffer.rewind()
        return buffer
    }

    companion object {
        const val MODEL_ASSET = "nsfw.tflite"
        private const val SIDE = 224

        /**
         * Output order, verified: GantMan/nsfw_model release 1.2.0 `mobilenet_v2_140_224/class_labels.txt`
         * (drawings, hentai, neutral, porn, sexy) and `categories` in nsfw_detector/predict.py, which also
         * divides pixels by 255. tools/nsfw/README.md records the check on the converted file.
         */
        val CLASSES = listOf("drawings", "hentai", "neutral", "porn", "sexy")
    }
}

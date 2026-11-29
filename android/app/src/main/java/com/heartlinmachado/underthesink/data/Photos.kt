package com.heartlinmachado.underthesink.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import androidx.exifinterface.media.ExifInterface
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Photos, sized like the web app (apps/web/src/scan/scan.ts): the label is sent to the cloud at most
 * 2560 px on the long edge (JPEG 90); the front is kept as a 360 px card picture and the back label at
 * 1400 px, on this phone only. Turned upright from EXIF first.
 */
object Photos {
    const val UPLOAD_EDGE = 2560
    const val CARD_EDGE = 360
    const val LABEL_EDGE = 1400

    fun upright(bytes: ByteArray): Bitmap {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        // Decode at no more than twice the largest size we need, to save memory on 50 MP photos.
        var sample = 1
        while (max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= UPLOAD_EDGE) sample *= 2
        val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })
            ?: throw IllegalArgumentException("not an image")
        val deg = runCatching {
            ExifInterface(ByteArrayInputStream(bytes)).rotationDegrees
        }.getOrDefault(0)
        if (deg == 0) return bmp
        val m = Matrix().apply { postRotate(deg.toFloat()) }
        return Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
    }

    fun jpeg(src: Bitmap, longEdge: Int, quality: Int): ByteArray {
        val scale = minOf(1f, longEdge.toFloat() / max(src.width, src.height))
        val b = if (scale < 1f) Bitmap.createScaledBitmap(src, (src.width * scale).roundToInt(), (src.height * scale).roundToInt(), true) else src
        return ByteArrayOutputStream().use { b.compress(Bitmap.CompressFormat.JPEG, quality, it); it.toByteArray() }
    }

    /** A saved picture: "asset:samples/x.jpg" (bundled) or an absolute file path. */
    fun load(ctx: Context, ref: String, maxEdge: Int = LABEL_EDGE): Bitmap? = runCatching {
        val bytes = if (ref.startsWith("asset:")) ctx.assets.open(ref.removePrefix("asset:")).use { it.readBytes() } else File(ref).readBytes()
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        var sample = 1
        while (max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= maxEdge) sample *= 2
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })
    }.getOrNull()
}

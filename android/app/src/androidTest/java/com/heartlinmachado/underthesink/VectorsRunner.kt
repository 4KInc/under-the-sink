package com.heartlinmachado.underthesink

import android.os.Bundle
import androidx.test.runner.AndroidJUnitRunner
import java.io.File

/**
 * Copies shared/sink-vectors/vectors.json out of the test APK and points the core's VectorsTest at
 * it (the same `sink.vectors` property the JVM run uses), so every vector also runs on Android.
 */
class VectorsRunner : AndroidJUnitRunner() {
    override fun onCreate(arguments: Bundle?) {
        val out = File(targetContext.cacheDir, "vectors.json")
        context.assets.open("vectors.json").use { i -> out.outputStream().use { i.copyTo(it) } }
        System.setProperty("sink.vectors", out.path)
        super.onCreate(arguments)
    }
}

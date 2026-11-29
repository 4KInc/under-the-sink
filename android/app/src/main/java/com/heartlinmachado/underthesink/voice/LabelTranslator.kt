package com.heartlinmachado.underthesink.voice

import com.google.android.gms.tasks.Task
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.common.model.RemoteModelManager
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.TranslateRemoteModel
import com.google.mlkit.nl.translate.Translation
import com.google.mlkit.nl.translate.TranslatorOptions
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.suspendCancellableCoroutine

/**
 * Printed label lines in the answer language, translated on the phone only (ML Kit on-device
 * translation; the model is downloaded once, then works offline). Only label lines are translated,
 * never the app's own safety sentences (those are hand-written per language). The caller protects
 * numbers, units, phone numbers, codes and chemical names (core translateLine) before this runs.
 */
interface LineTranslator {
    /** Download what [pairs] (from → to) need, if online; never blocks an answer. */
    suspend fun prepare(pairs: Set<Pair<String, String>>)
    /** [text] from → to, or null when that pair isn't ready on this phone. */
    suspend fun translate(text: String, from: String, to: String): String?
}

private suspend fun <T> Task<T>.await(): T = suspendCancellableCoroutine { c ->
    addOnSuccessListener { c.resume(it) }
    addOnFailureListener { c.resumeWithException(it) }
    addOnCanceledListener { c.cancel() }
}

class MlKitTranslator : LineTranslator {
    private fun code(lang: String): String? = TranslateLanguage.fromLanguageTag(lang)

    private suspend fun downloaded(): Set<String> = runCatching {
        RemoteModelManager.getInstance().getDownloadedModels(TranslateRemoteModel::class.java).await().map { it.language }.toSet()
    }.getOrDefault(emptySet())

    private fun client(from: String, to: String) =
        Translation.getClient(TranslatorOptions.Builder().setSourceLanguage(from).setTargetLanguage(to).build())

    override suspend fun prepare(pairs: Set<Pair<String, String>>) {
        for ((from, to) in pairs) {
            val a = code(from) ?: continue
            val b = code(to) ?: continue
            if (a == b) continue
            val t = client(a, b)
            try {
                t.downloadModelIfNeeded(DownloadConditions.Builder().build()).await()
            } catch (_: Exception) {
            } finally {
                t.close()
            }
        }
    }

    override suspend fun translate(text: String, from: String, to: String): String? {
        val a = code(from) ?: return null
        val b = code(to) ?: return null
        val have = downloaded() + TranslateLanguage.ENGLISH
        if (a !in have || b !in have) return null
        val t = client(a, b)
        return try {
            t.translate(text).await().trim().ifEmpty { null }
        } catch (_: Exception) {
            null
        } finally {
            t.close()
        }
    }
}

package com.heartlinmachado.underthesink.ui

/**
 * The two screen lines that differ on Android (the web's name the browser and Chrome). Hand-written
 * per language like the rest of the locale file; screen text only, never safety text.
 */
data class AndroidWords(val phoneSpeech: String, val deviceDownloadable: String)

val ANDROID_WORDS: Map<String, AndroidWords> = mapOf(
    "en" to AndroidWords(
        "Voice uses your phone's speech service",
        "Answers work on this phone, offline, once its built-in model is downloaded.",
    ),
    "es" to AndroidWords(
        "La voz usa el servicio de voz de su teléfono",
        "Las respuestas funcionan en este teléfono, sin conexión, cuando se descargue su modelo integrado.",
    ),
    "nl" to AndroidWords(
        "Spraak gebruikt de spraakdienst van je telefoon",
        "Antwoorden werken op deze telefoon, offline, zodra het ingebouwde model is gedownload.",
    ),
    "fr" to AndroidWords(
        "La voix utilise le service vocal de votre téléphone",
        "Les réponses fonctionnent sur ce téléphone, hors ligne, dès que son modèle intégré est téléchargé.",
    ),
    "de" to AndroidWords(
        "Die Spracheingabe nutzt den Sprachdienst Ihres Telefons",
        "Antworten funktionieren auf diesem Telefon offline, sobald sein integriertes Modell heruntergeladen ist.",
    ),
    "zh" to AndroidWords(
        "语音输入使用手机的语音服务",
        "下载内置模型后，回答可在此手机上离线使用。",
    ),
    "ja" to AndroidWords(
        "音声入力はスマートフォンの音声サービスを使います",
        "内蔵モデルをダウンロードすると、このスマートフォンでオフラインで回答できます。",
    ),
    "hi" to AndroidWords(
        "आवाज़ आपके फ़ोन की स्पीच सेवा का इस्तेमाल करती है",
        "बिल्ट-इन मॉडल डाउनलोड होने पर जवाब इस फ़ोन पर ऑफ़लाइन काम करते हैं।",
    ),
)

fun androidWords(lang: String): AndroidWords = ANDROID_WORDS[lang] ?: ANDROID_WORDS.getValue("en")

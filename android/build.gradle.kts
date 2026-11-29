// Same versions as Panel's Android app (checked 2026-11-25 on Google Maven / Maven Central).
plugins {
    id("com.android.application") version "9.5.2" apply false
    // ML Kit genai-prompt beta5 is compiled with Kotlin 2.4; AGP's built-in Kotlin uses this version.
    id("org.jetbrains.kotlin.android") version "2.4.0" apply false
    id("org.jetbrains.kotlin.jvm") version "2.4.0" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.4.0" apply false
    id("com.google.gms.google-services") version "4.6.0" apply false
}

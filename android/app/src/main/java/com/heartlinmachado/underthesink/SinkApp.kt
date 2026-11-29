package com.heartlinmachado.underthesink

import android.app.Application
import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import com.google.firebase.Firebase
import com.google.firebase.app
import com.google.firebase.appcheck.appCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory
import com.google.firebase.initialize
import com.heartlinmachado.underthesink.ai.RemoteSettings
import com.heartlinmachado.underthesink.ai.SinkAi
import com.heartlinmachado.underthesink.data.ShelfStore
import java.io.File

/**
 * Firebase + App Check and the app's single instances. The judge APK is sideloaded, so Play
 * Integrity can't attest it: it uses the App Check debug provider with one token registered for the
 * judging window (docs/ANDROID.md). The app never logs or stores that token itself.
 */
class SinkApp : Application() {
    lateinit var ai: SinkAi
        private set
    val remote by lazy { RemoteSettings() }
    val store by lazy { ShelfStore(File(filesDir, "shelf")) }

    override fun onCreate() {
        super.onCreate()
        Firebase.initialize(this)
        if (BuildConfig.JUDGE_APPCHECK_TOKEN.isNotEmpty()) useDebugToken(BuildConfig.JUDGE_APPCHECK_TOKEN)
        Firebase.appCheck.installAppCheckProviderFactory(DebugAppCheckProviderFactory.getInstance())
        ai = SinkAi()
    }

    /**
     * The App Check debug provider reads its secret from this SharedPreferences entry
     * (firebase-appcheck-debug 20.1.0); written before the provider is installed. Unlike the
     * string-resource route, this also works in a non-debuggable (release) build.
     */
    private fun useDebugToken(token: String) {
        val key = Firebase.app.persistenceKey
        getSharedPreferences("com.google.firebase.appcheck.debug.store.$key", Context.MODE_PRIVATE)
            .edit().putString("com.google.firebase.appcheck.debug.DEBUG_SECRET", token).commit()
    }

    fun online(): Boolean {
        val cm = getSystemService(ConnectivityManager::class.java) ?: return false
        val caps = cm.getNetworkCapabilities(cm.activeNetwork) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }
}

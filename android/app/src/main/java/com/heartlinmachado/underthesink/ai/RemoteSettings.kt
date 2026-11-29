package com.heartlinmachado.underthesink.ai

import com.google.firebase.Firebase
import com.google.firebase.remoteconfig.remoteConfig
import com.google.firebase.remoteconfig.remoteConfigSettings
import kotlinx.coroutines.tasks.await

/**
 * Remote Config, read only (as on web, apps/web/src/ai/remote.ts): the `sink_cloud_enabled` kill
 * switch, which every cloud AI call checks first. Offline keeps the last value or the default (on).
 */
class RemoteSettings {
    private val rc by lazy {
        Firebase.remoteConfig.apply {
            setConfigSettingsAsync(remoteConfigSettings { minimumFetchIntervalInSeconds = 3600 })
            setDefaultsAsync(mapOf("sink_cloud_enabled" to true))
        }
    }

    suspend fun cloudEnabled(): Boolean = runCatching {
        runCatching { rc.fetchAndActivate().await() }
        rc.getBoolean("sink_cloud_enabled")
    }.getOrDefault(true)
}

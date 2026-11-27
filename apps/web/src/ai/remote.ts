/**
 * Remote Config, read only: the `sink_cloud_enabled` kill switch. Fetched lazily (never on open);
 * offline keeps the last activated value or the default (on). Every cloud AI call checks it first.
 */
import type { FirebaseApp } from "firebase/app";
import { fetchAndActivate, getBoolean, getRemoteConfig } from "firebase/remote-config";

export interface RemoteSettings {
  cloudEnabled(): Promise<boolean>;
}

export function createRemoteSettings(app: FirebaseApp): RemoteSettings {
  let rc: ReturnType<typeof getRemoteConfig> | null = null;
  return {
    async cloudEnabled() {
      try {
        if (!rc) {
          rc = getRemoteConfig(app);
          rc.defaultConfig = { sink_cloud_enabled: true };
          rc.settings.minimumFetchIntervalMillis = 60 * 60 * 1000;
        }
        await fetchAndActivate(rc).catch(() => false); // offline: keep the last known value
        return getBoolean(rc, "sink_cloud_enabled");
      } catch {
        return true; // Remote Config unavailable: the default (on); App Check still guards calls
      }
    },
  };
}

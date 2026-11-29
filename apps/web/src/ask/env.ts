/** The app's real services, wired once (Firebase, on-device AI, kill switch). */
import { isFirstAid, type LabelRecord } from "@sink/core";
import { DeviceAi } from "../ai/availability";
import { createRemoteSettings } from "../ai/remote";
import { bootstrapFirebase } from "../firebase/app";
import { createScanner } from "../scan/scan";
import type { Services } from "../app";
import { askSink, plainAnswer } from "./pipeline";
import { createAskCall } from "./services";

export function createServices(): Services {
  const fb = bootstrapFirebase();
  const device = new DeviceAi();
  const remote = createRemoteSettings(fb.app);
  const env = {
    call: createAskCall(fb, "ask"),
    cloudCall: createAskCall(fb, "askFallback"),
    deviceReady: () => device.isReady,
    online: () => navigator.onLine,
    cloudEnabled: () => remote.cloudEnabled(),
  };
  void device.refresh();
  return {
    // Wait for Chrome's availability check and the model loading (warm-up), so the first question
    // goes to the device instead of the cloud while the device is still getting ready.
    ask: async (q: string, shelf: readonly LabelRecord[], selected: readonly string[] = []) => {
      if (isFirstAid(q)) return askSink(q, shelf, env, {}, selected);
      if (device.current.kind === "checking") await device.refresh().catch(() => undefined);
      // Still loading the on-device model (first time only): answer now from plain code, the same
      // safety core, instead of making the person wait ~10 s.
      if (device.current.kind === "warming") return plainAnswer(q, shelf, "warming", selected);
      const r = await askSink(q, shelf, env, {}, selected);
      // Local console only (no analytics): say why an answer didn't come from the device.
      if (r.path !== "device")
        console.warn(
          `[sink] ask: ${r.path}${r.modelProblem ? `, ${r.modelProblem}` : ""}${r.deviceProblem ? `, device: ${r.deviceProblem}` : ""} (device ${device.current.kind})`,
        );
      return r;
    },
    scan: createScanner(fb, remote),
    device,
    loadSamples: async () => {
      const r = await fetch(`${import.meta.env.BASE_URL}samples/shelves.json`);
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json()) as unknown;
    },
  };
}

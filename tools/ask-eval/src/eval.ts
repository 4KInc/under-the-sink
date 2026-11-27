/**
 * S3 eval page: the app's real Ask pipeline (askSink + Firebase AI Logic PREFER_ON_DEVICE, stall
 * fallback to the cloud behind the kill switch) over shelves the runner passes in.
 */
import { fromRawLabel, type LabelRecord } from "@sink/core";
import { DeviceAi } from "../../../apps/web/src/ai/availability";
import { createRemoteSettings } from "../../../apps/web/src/ai/remote";
import { askSink } from "../../../apps/web/src/ask/pipeline";
import { createAskCall } from "../../../apps/web/src/ask/services";
import { bootstrapFirebase } from "../../../apps/web/src/firebase/app";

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

const status = document.getElementById("status");
device.subscribe((s) => {
  if (status) status.textContent = JSON.stringify(s);
});
document.getElementById("download")?.addEventListener("click", () => void device.download());

const shelves = new Map<string, LabelRecord[]>();

const api = {
  appCheck: fb.appCheckStatus,
  state: async () => (await device.refresh(), device.current),
  current: () => device.current,
  warm: async () => {
    await device.warmUp();
    return device.warmUpMs;
  },
  setShelf(name: string, raws: { id: string; raw: unknown }[]) {
    shelves.set(
      name,
      raws.map((r) => fromRawLabel(r.raw, r.id)),
    );
    return shelves.get(name)?.length ?? 0;
  },
  async ask(question: string, shelf: string) {
    const s = shelves.get(shelf) ?? [];
    return askSink(question, s, env);
  },
};

declare global {
  interface Window {
    evalApi: typeof api;
  }
}
window.evalApi = api;

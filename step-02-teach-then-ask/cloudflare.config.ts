import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "voice-board", // the same in every step, so your address stays the same
    compatibilityDate: "2026-12-17",
    entrypoint,
    workersDev: true,
    previewUrls: false,
    env: { CONNECTOR_KEY: bindings.secret() },
    exports: { Lessons: exports.durableObject({ storage: "sqlite" }) },
  },
});

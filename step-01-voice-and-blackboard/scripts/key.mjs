// Makes the random key in your address, the first time.
// It sits beside the step folders, so every step uses the same address. `cf dev` needs a copy in here.

import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, writeFileSync } from "node:fs";

const shared = new URL("../../.dev.vars", import.meta.url);
if (!existsSync(shared)) writeFileSync(shared, `CONNECTOR_KEY=${randomBytes(18).toString("base64url")}\n`, { mode: 0o600 });
copyFileSync(shared, new URL("../.dev.vars", import.meta.url));

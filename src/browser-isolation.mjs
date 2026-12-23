import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const wrapper = resolve(fileURLToPath(new URL("../scripts/chromium-no-network.sh", import.meta.url)));

export function networkNamespaceAvailable({
  platform = process.platform,
  spawn = spawnSync
} = {}) {
  if (platform !== "linux") return false;
  const result = spawn("unshare", ["--net", "--", "true"], {
    encoding: "utf8",
    timeout: 3000,
    stdio: "ignore"
  });
  return result.status === 0;
}

/**
 * Launch Chromium in a separate Linux network namespace. The Node.js parent
 * retains network access for safeGet; Chromium itself has no network device.
 * Fail closed when the kernel/runtime does not permit an isolated namespace.
 */
export async function launchIsolatedChromium(chromium, {
  platform = process.platform,
  available = networkNamespaceAvailable(),
  env = process.env
} = {}) {
  if (platform !== "linux" || !available) {
    throw new Error("External scanning is disabled: an isolated Linux network namespace is unavailable.");
  }
  return chromium.launch({
    executablePath: wrapper,
    env: { ...env, F2R_CHROMIUM_BINARY: chromium.executablePath() },
    headless: true
  });
}

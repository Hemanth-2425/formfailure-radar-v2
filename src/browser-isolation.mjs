import { spawnSync } from "node:child_process";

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
 * Chromium is launched as the unshare process itself. Playwright's Chromium
 * arguments follow the binary path, so the namespace is applied to the whole
 * browser process tree while the Node parent retains access for safeGet.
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
    executablePath: "unshare",
    args: ["--net", "--", chromium.executablePath()],
    env,
    headless: true
  });
}

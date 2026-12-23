import { validateTargetUrl } from "./url-policy.mjs";
import { scanAuthorisedPage } from "./external-runner.mjs";
import { saveScan } from "./history.mjs";
import { launchIsolatedChromium, networkNamespaceAvailable } from "./browser-isolation.mjs";

export function externalScanCapability(env = process.env, isolationAvailable = networkNamespaceAvailable()) {
  return env.F2R_EXTERNAL_SCAN_ENABLED === "true" && isolationAvailable;
}

export async function validateExternalScanRequest(input, { validate = validateTargetUrl } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("A JSON scan request is required.");
  }
  if (input.authorised !== true) {
    throw new Error("Confirm that you own the target or have written permission to test it.");
  }
  if (typeof input.url !== "string" || input.url.length > 2048) {
    throw new Error("Enter a valid target URL (maximum 2048 characters).");
  }
  if (input.exploreDynamicStates !== undefined && typeof input.exploreDynamicStates !== "boolean") {
    throw new Error("exploreDynamicStates must be a boolean.");
  }
  const checked = await validate(input.url);
  const hostname = checked.hostname.toLowerCase().replace(/\.$/, "");
  return {
    url: checked.url.href,
    allowedHosts: [hostname],
    exploreDynamicStates: input.exploreDynamicStates === true
  };
}

export async function runExternalScan(input, {
  chromium,
  env = process.env,
  isolationAvailable = networkNamespaceAvailable(),
  validate = validateTargetUrl,
  scan = scanAuthorisedPage,
  save = saveScan,
  historyDir
} = {}) {
  if (!externalScanCapability(env, isolationAvailable)) {
    throw new Error("External scanning is disabled because isolated Chromium networking is not available or not enabled.");
  }
  if (!chromium) throw new Error("The browser engine is unavailable.");
  const request = await validateExternalScanRequest(input, { validate });
  const browser = await launchIsolatedChromium(chromium, {
    available: isolationAvailable,
    env
  });
  try {
    const report = await scan({
      browser,
      url: request.url,
      allowedHosts: request.allowedHosts,
      authorised: true,
      exploreDynamicStates: request.exploreDynamicStates
    });
    return historyDir
      ? await save(report, { historyDir })
      : report;
  } finally {
    await browser.close();
  }
}

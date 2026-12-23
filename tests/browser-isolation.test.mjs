import test from "node:test";
import assert from "node:assert/strict";
import { networkNamespaceAvailable } from "../src/browser-isolation.mjs";
import { externalScanCapability, validateExternalScanRequest } from "../src/external-service.mjs";

test("network namespace capability fails closed outside Linux", () => {
  assert.equal(networkNamespaceAvailable({ platform: "win32" }), false);
  assert.equal(networkNamespaceAvailable({ platform: "darwin" }), false);
});

test("network namespace capability requires a successful unshare probe", () => {
  const denied = networkNamespaceAvailable({
    platform: "linux",
    spawn: () => ({ status: 1 })
  });
  const allowed = networkNamespaceAvailable({
    platform: "linux",
    spawn: () => ({ status: 0 })
  });
  assert.equal(denied, false);
  assert.equal(allowed, true);
});

test("external scanning requires explicit enablement and isolation", () => {
  assert.equal(externalScanCapability({}, true), false);
  assert.equal(externalScanCapability({ F2R_EXTERNAL_SCAN_ENABLED: "true" }, false), false);
  assert.equal(externalScanCapability({ F2R_EXTERNAL_SCAN_ENABLED: "true" }, true), true);
});

test("external scan request requires explicit authorisation", async () => {
  await assert.rejects(validateExternalScanRequest({ url: "https://example.com" }), /written permission/);
});

test("external scan request validates target and derives an exact single-host scope", async () => {
  const result = await validateExternalScanRequest({
    url: "https://forms.example/register?campaign=demo",
    authorised: true,
    exploreDynamicStates: true
  }, {
    validate: async input => ({
      url: new URL(input),
      hostname: "forms.example",
      addresses: [{ address: "203.0.113.10", family: 4 }]
    })
  });
  assert.equal(result.url, "https://forms.example/register?campaign=demo");
  assert.deepEqual(result.allowedHosts, ["forms.example"]);
  assert.equal(result.exploreDynamicStates, true);
});

test("external scan request rejects malformed dynamic exploration flags", async () => {
  await assert.rejects(validateExternalScanRequest({
    url: "https://forms.example",
    authorised: true,
    exploreDynamicStates: "yes"
  }, {
    validate: async input => ({ url: new URL(input), hostname: "forms.example" })
  }), /must be a boolean/);
});

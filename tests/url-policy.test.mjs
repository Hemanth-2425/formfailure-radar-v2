import test from "node:test";
import assert from "node:assert/strict";
import { isPublicIp, validateTargetUrl } from "../src/url-policy.mjs";

test("allows public IPv4 and global-unicast IPv6 addresses", () => {
  assert.equal(isPublicIp("8.8.8.8"), true);
  assert.equal(isPublicIp("1.1.1.1"), true);
  assert.equal(isPublicIp("2606:4700:4700::1111"), true);
});

test("blocks private, loopback, link-local, reserved and special IPv6 addresses", () => {
  for (const address of [
    "0.0.0.0", "10.1.2.3", "100.64.0.1", "127.0.0.1",
    "169.254.169.254", "172.16.0.1", "192.168.1.1",
    "192.0.2.10", "198.18.0.1", "224.0.0.1", "240.0.0.1",
    "::", "::1", "fc00::1", "fe80::1", "ff02::1",
    "::ffff:127.0.0.1", "2001:db8::1", "2002::1"
  ]) assert.equal(isPublicIp(address), false, address);
});

test("rejects unsafe URL forms before DNS lookup", async () => {
  for (const url of [
    "file:///etc/passwd", "ftp://example.com", "http://localhost",
    "http://service.local", "http://metadata.internal",
    "http://user:pass@example.com", "http://example.com:8080"
  ]) await assert.rejects(validateTargetUrl(url), Error, url);
});

test("rejects DNS answers if any address is non-public", async () => {
  await assert.rejects(
    validateTargetUrl("https://mixed.example", {
      lookup: async () => [
        { address: "93.184.216.34", family: 4 },
        { address: "10.0.0.8", family: 4 }
      ]
    }),
    /non-public/
  );
});

test("returns the validated address set for a public hostname", async () => {
  const result = await validateTargetUrl("https://public.example/path", {
    lookup: async hostname => {
      assert.equal(hostname, "public.example");
      return [{ address: "93.184.216.34", family: 4 }];
    }
  });
  assert.equal(result.hostname, "public.example");
  assert.equal(result.addresses[0].address, "93.184.216.34");
});

import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";

const IPV4_BLOCKED = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10],
  ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24],
  ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]
];

function ipv4Number(address) {
  return address.split(".").reduce((value, octet) => (value << 8n) | BigInt(octet), 0n);
}

function inIpv4Cidr(address, network, prefix) {
  const shift = 32n - BigInt(prefix);
  return (ipv4Number(address) >> shift) === (ipv4Number(network) >> shift);
}

function ipv6Words(address) {
  const value = address.toLowerCase().split("%")[0];
  if (value.includes(".")) return null;
  const halves = value.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - left.length - right.length;
  if ((halves.length === 1 && missing !== 0) || (halves.length === 2 && missing < 1)) return null;
  const words = [...left, ...Array(missing).fill("0"), ...right];
  if (words.length !== 8 || words.some(word => !/^[0-9a-f]{1,4}$/.test(word))) return null;
  return words.map(word => parseInt(word, 16));
}

function isPublicIpv6(address) {
  const words = ipv6Words(address);
  if (!words) return false;
  // Only global-unicast 2000::/3 is eligible. This rejects unspecified,
  // loopback, link-local, ULA, multicast, IPv4-mapped and translation ranges.
  if (words[0] < 0x2000 || words[0] > 0x3fff) return false;
  // IETF special-purpose block 2001::/23, documentation 2001:db8::/32,
  // 6to4 2002::/16 and documentation 3fff::/20 are not accepted.
  if (words[0] === 0x2001 && words[1] <= 0x01ff) return false;
  if (words[0] === 0x2001 && words[1] === 0x0db8) return false;
  if (words[0] === 0x2002) return false;
  if (words[0] >= 0x3fff && words[0] <= 0x3fff && (words[1] & 0xfff0) === 0) return false;
  return true;
}

export function isPublicIp(address) {
  const family = isIP(address);
  if (family === 4) return !IPV4_BLOCKED.some(([network, prefix]) => inIpv4Cidr(address, network, prefix));
  if (family === 6) return isPublicIpv6(address);
  return false;
}

/**
 * Validate a target before any scanner connection is attempted.
 * This is a policy/preflight check, not a substitute for connecting to the
 * validated IP address (DNS pinning) or enforcing the same policy at every
 * browser request and redirect.
 */
export async function validateTargetUrl(input, { lookup = dnsLookup } = {}) {
  let url;
  try {
    url = new URL(String(input));
  } catch {
    throw new Error("Target must be a valid absolute URL.");
  }
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only HTTP and HTTPS targets are allowed.");
  if (url.username || url.password) throw new Error("URLs containing credentials are not allowed.");
  if (url.port && !["80", "443"].includes(url.port)) throw new Error("Only ports 80 and 443 are allowed.");

  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, "");
  if (!hostname || hostname === "localhost" || hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    throw new Error("Local and internal hostnames are not allowed.");
  }

  const family = isIP(hostname);
  let addresses;
  if (family) {
    addresses = [{ address: hostname, family }];
  } else {
    let resolved;
    try {
      resolved = await lookup(hostname, { all: true, verbatim: true });
    } catch {
      throw new Error("Target hostname could not be safely resolved.");
    }
    addresses = Array.isArray(resolved) ? resolved : [resolved];
  }

  if (!addresses.length || addresses.some(record => !isPublicIp(record.address))) {
    throw new Error("Target resolves to a private, reserved or otherwise non-public IP address.");
  }
  return Object.freeze({
    url,
    hostname,
    addresses: addresses.map(({ address, family: addressFamily }) =>
      Object.freeze({ address, family: addressFamily }))
  });
}

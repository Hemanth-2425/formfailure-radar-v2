import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { validateTargetUrl } from "./url-policy.mjs";

const REDIRECTS = new Set([301, 302, 303, 307, 308]);

function pinnedLookup(address) {
  return (_hostname, options, callback) => {
    if (options?.all) callback(null, [{ address: address.address, family: address.family }]);
    else callback(null, address.address, address.family);
  };
}

function normalizeAllowedHosts(hosts) {
  if (!Array.isArray(hosts) || hosts.length === 0) {
    throw new Error("An explicit authorised host allowlist is required.");
  }
  return new Set(hosts.map(host => String(host).toLowerCase().replace(/\.$/, "")));
}

function assertInScope(url, allowedHosts) {
  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, "");
  if (!allowedHosts.has(hostname)) {
    throw new Error("Target or redirect is outside the authorised host scope.");
  }
}

function requestOnce(url, address, { timeoutMs, maxBytes, requestImpl }) {
  return new Promise((resolve, reject) => {
    const transport = requestImpl ?? (url.protocol === "https:" ? https.request : http.request);
    const hostname = url.hostname.replace(/^\[|\]$/g, "");
    const options = {
      method: "GET",
      agent: false,
      lookup: pinnedLookup(address),
      headers: {
        accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
        "accept-encoding": "identity",
        "user-agent": "FormFailureRadar/0.1 authorised-audit"
      },
      ...(url.protocol === "https:" && !isIP(hostname) ? { servername: hostname } : {})
    };

    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      error ? reject(error) : resolve(value);
    };

    const req = transport(url, options, response => {
      const status = response.statusCode ?? 0;
      const headers = response.headers ?? {};
      if (REDIRECTS.has(status) && headers.location) {
        response.resume?.();
        return finish(null, { status, headers, redirect: headers.location });
      }

      const chunks = [];
      let size = 0;
      response.on("data", chunk => {
        size += chunk.length;
        if (size > maxBytes) {
          req.destroy(new Error("Response exceeded the configured byte limit."));
          return;
        }
        chunks.push(chunk);
      });
      response.on("end", () => finish(null, {
        status,
        headers,
        body: Buffer.concat(chunks)
      }));
      response.on("error", error => finish(error));
    });

    req.on("error", error => finish(error));
    req.setTimeout(timeoutMs, () => req.destroy(new Error("Target request timed out.")));
    req.end();
  });
}

/**
 * Fetch one HTML response without allowing the HTTP client to resolve DNS
 * independently or follow redirects automatically. Every hop is scope-checked,
 * DNS-validated and connected to the selected validated IP address.
 *
 * This is a bounded HTTP fetch primitive, not yet a full browser crawler.
 */
export async function safeGet(input, {
  allowedHosts,
  maxRedirects = 3,
  timeoutMs = 8000,
  maxBytes = 1_000_000,
  validate = validateTargetUrl,
  requestImpl
} = {}) {
  if (!Number.isInteger(maxRedirects) || maxRedirects < 0 || maxRedirects > 5) {
    throw new Error("maxRedirects must be an integer between 0 and 5.");
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30000) {
    throw new Error("timeoutMs must be between 100 and 30000.");
  }
  if (!Number.isInteger(maxBytes) || maxBytes < 1024 || maxBytes > 5_000_000) {
    throw new Error("maxBytes must be between 1024 and 5000000.");
  }

  const scope = normalizeAllowedHosts(allowedHosts);
  let current = new URL(String(input));
  const visited = new Set();
  const hops = [];

  for (let redirectCount = 0; ; redirectCount += 1) {
    if (current.href.includes("\\")) throw new Error("Backslashes are not allowed in target URLs.");
    assertInScope(current, scope);
    if (visited.has(current.href)) throw new Error("Redirect loop detected.");
    visited.add(current.href);

    const validated = await validate(current.href);
    assertInScope(validated.url, scope);
    const address = validated.addresses[0];
    if (!address) throw new Error("No validated destination address is available.");

    const response = await requestOnce(validated.url, address, {
      timeoutMs,
      maxBytes,
      requestImpl
    });

    if (response.redirect) {
      if (redirectCount >= maxRedirects) throw new Error("Redirect limit exceeded.");
      let next;
      try {
        next = new URL(response.redirect, validated.url);
      } catch {
        throw new Error("Redirect contained an invalid Location URL.");
      }
      assertInScope(next, scope);
      hops.push({ status: response.status, from: validated.url.href, to: next.href });
      current = next;
      continue;
    }

    return Object.freeze({
      url: validated.url.href,
      status: response.status,
      headers: response.headers,
      body: response.body,
      redirectHops: hops
    });
  }
}

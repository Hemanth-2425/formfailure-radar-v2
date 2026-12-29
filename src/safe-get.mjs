import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { validateTargetUrl } from "./url-policy.mjs";

const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const FORWARDED_REQUEST_HEADERS = new Set(["accept", "accept-language", "user-agent"]);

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

function safeRequestHeaders(input = {}) {
  const headers = {
    accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
    "accept-encoding": "identity",
    "user-agent": "FormFailureRadar/0.1 authorised-audit"
  };
  for (const [name, value] of Object.entries(input)) {
    const key = name.toLowerCase();
    if (FORWARDED_REQUEST_HEADERS.has(key) && typeof value === "string" && value.length <= 512) {
      headers[key] = value;
    }
  }
  headers["accept-encoding"] = "identity";
  return headers;
}

function requestOnce(url, address, { timeoutMs, maxBytes, requestImpl, requestHeaders }) {
  return new Promise((resolve, reject) => {
    const transport = requestImpl ?? (url.protocol === "https:" ? https.request : http.request);
    const hostname = url.hostname.replace(/^\[|\]$/g, "");
    const options = {
      method: "GET",
      agent: false,
      lookup: pinnedLookup(address),
      headers: safeRequestHeaders(requestHeaders),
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
      if (headers["content-encoding"] && headers["content-encoding"] !== "identity") {
        response.resume?.();
        return finish(new Error("Compressed target responses are not accepted by the safe fetch layer."));
      }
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
 * Bounded GET with exact host scope and DNS-pinned sockets. Redirects are
 * followed manually by default; browser integration can request one hop at a
 * *time* so the browser's next navigation is independently intercepted.
 */
export async function safeGet(input, {
  allowedHosts,
  maxRedirects = 3,
  timeoutMs = 8000,
  maxBytes = 1_000_000,
  followRedirects = true,
  requestHeaders,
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
  if (typeof followRedirects !== "boolean") throw new Error("followRedirects must be a boolean.");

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
      requestImpl,
      requestHeaders
    });

    if (response.redirect) {
      if (!followRedirects) {
        let next;
        try { next = new URL(response.redirect, validated.url); }
        catch { throw new Error("Redirect contained an invalid Location URL."); }
        if (!["http:", "https:"].includes(next.protocol)) {
          throw new Error("Redirect attempted to use a disallowed protocol.");
        }
        assertInScope(next, scope);
        return Object.freeze({
          url: validated.url.href,
          status: response.status,
          headers: response.headers,
          body: Buffer.alloc(0),
          redirectLocation: next.href,
          redirectHops: hops
        });
      }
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

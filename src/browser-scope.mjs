import { safeGet } from "./safe-get.mjs";

const RESPONSE_HEADERS = new Set([
  "content-type", "content-language", "cache-control", "etag",
  "last-modified", "location", "expires"
]);

function safeUrlLabel(input) {
  try {
    const url = new URL(input);
    return url.origin + url.pathname;
  } catch {
    return "[invalid URL]";
  }
}

function browserResponseHeaders(headers = {}) {
  const safe = {};
  for (const [name, value] of Object.entries(headers)) {
    if (RESPONSE_HEADERS.has(name.toLowerCase()) && typeof value === "string") {
      safe[name.toLowerCase()] = value;
    }
  }
  return safe;
}

/**
 * Attach a deny-by-default route handler to a Playwright browser context.
 * Only GET requests to explicitly authorised exact hostnames are fetched.
 * Cookies, Authorization and other browser credentials are never forwarded.
 */
export async function attachScopedBrowserRoutes(context, {
  allowedHosts,
  fetchImpl = safeGet,
  maxBytes = 1_000_000,
  maxRequests = 100,
  maxTotalBytes = 10_000_000,
  timeoutMs = 8000,
  onBlocked = () => {}
} = {}) {
  if (!Array.isArray(allowedHosts) || allowedHosts.length === 0) {
    throw new Error("An explicit authorised host allowlist is required.");
  }
  if (typeof context.routeWebSocket !== "function") {
    throw new Error("This Playwright version cannot enforce WebSocket blocking.");
  }
  if (!Number.isInteger(maxRequests) || maxRequests < 1 || maxRequests > 500) {
    throw new Error("maxRequests must be between 1 and 500.");
  }
  if (!Number.isInteger(maxTotalBytes) || maxTotalBytes < 1024 || maxTotalBytes > 50_000_000) {
    throw new Error("maxTotalBytes must be between 1024 and 50000000.");
  }
  const hosts = new Set(allowedHosts.map(host => String(host).toLowerCase().replace(/\.$/, "")));
  let requestCount = 0;
  let totalBytes = 0;

  await context.route("**/*", async route => {
    const request = route.request();
    const url = request.url();
    let hostname = "";
    try { hostname = new URL(url).hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, ""); }
    catch { onBlocked({ url: safeUrlLabel(url), reason: "invalid-url" }); return route.abort("blockedbyclient"); }

    requestCount += 1;
    if (requestCount > maxRequests) {
      onBlocked({ url: safeUrlLabel(url), reason: "request-count-limit" });
      return route.abort("blockedbyclient");
    }
    if (request.method() !== "GET") {
      onBlocked({ url: safeUrlLabel(url), reason: "non-get-method" });
      return route.abort("blockedbyclient");
    }
    if (!hosts.has(hostname)) {
      onBlocked({ url: safeUrlLabel(url), reason: "outside-authorised-host-scope" });
      return route.abort("blockedbyclient");
    }

    const browserHeaders = request.headers();
    const requestHeaders = {};
    for (const name of ["accept", "accept-language", "user-agent"]) {
      if (typeof browserHeaders[name] === "string") requestHeaders[name] = browserHeaders[name];
    }

    try {
      const response = await fetchImpl(url, {
        allowedHosts,
        maxRedirects: 0,
        followRedirects: false,
        maxBytes,
        timeoutMs,
        requestHeaders
      });
      const body = response.body ?? Buffer.alloc(0);
      if (/attachment/i.test(response.headers?.["content-disposition"] ?? "")) {
        onBlocked({ url: safeUrlLabel(url), reason: "download-blocked" });
        return route.abort("blockedbyclient");
      }
      totalBytes += body.length;
      if (totalBytes > maxTotalBytes) {
        onBlocked({ url: safeUrlLabel(url), reason: "total-response-size-limit" });
        return route.abort("blockedbyclient");
      }
      const headers = browserResponseHeaders(response.headers);
      if (response.redirectLocation) headers.location = response.redirectLocation;
      return route.fulfill({
        status: response.status || 200,
        headers,
        body
      });
    } catch (error) {
      onBlocked({ url: safeUrlLabel(url), reason: "safe-fetch-rejected", message: error.message });
      return route.abort("blockedbyclient");
    }
  });

  await context.routeWebSocket("**/*", socket => socket.close({
    code: 1008,
    reason: "WebSocket connections are disabled during authorised scans."
  }));
}

/**
 * Create a context with service workers disabled and all HTTP requests routed
 * through the strict scoped fetch layer. This is still not an OS-level network
 * sandbox; do not run untrusted browser content on a privileged host.
 */
export async function createScopedBrowserContext(browser, options = {}) {
  const context = await browser.newContext({ serviceWorkers: "block" });
  try {
    await attachScopedBrowserRoutes(context, options);
    return context;
  } catch (error) {
    await context.close();
    throw error;
  }
}

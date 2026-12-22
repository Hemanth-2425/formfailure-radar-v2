import { safeGet } from "./safe-get.mjs";

const RESPONSE_HEADERS = new Set([
  "content-type", "content-language", "cache-control", "etag",
  "last-modified", "location", "expires"
]);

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
  timeoutMs = 8000,
  onBlocked = () => {}
} = {}) {
  if (!Array.isArray(allowedHosts) || allowedHosts.length === 0) {
    throw new Error("An explicit authorised host allowlist is required.");
  }
  const hosts = new Set(allowedHosts.map(host => String(host).toLowerCase().replace(/\.$/, "")));

  await context.route("**/*", async route => {
    const request = route.request();
    const url = request.url();
    let hostname = "";
    try { hostname = new URL(url).hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, ""); }
    catch { onBlocked({ url, reason: "invalid-url" }); return route.abort("blockedbyclient"); }

    if (request.method() !== "GET") {
      onBlocked({ url, reason: "non-get-method" });
      return route.abort("blockedbyclient");
    }
    if (!hosts.has(hostname)) {
      onBlocked({ url, reason: "outside-authorised-host-scope" });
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
      const headers = browserResponseHeaders(response.headers);
      if (response.redirectLocation) headers.location = response.redirectLocation;
      return route.fulfill({
        status: response.status || 200,
        headers,
        body: response.body ?? Buffer.alloc(0)
      });
    } catch (error) {
      onBlocked({ url, reason: "safe-fetch-rejected", message: error.message });
      return route.abort("blockedbyclient");
    }
  });

  if (typeof context.routeWebSocket === "function") {
    await context.routeWebSocket("**/*", socket => socket.close({
      code: 1008,
      reason: "WebSocket connections are disabled during authorised scans."
    }));
  }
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

import test from "node:test";
import assert from "node:assert/strict";
import { attachScopedBrowserRoutes, createScopedBrowserContext } from "../src/browser-scope.mjs";

function fakeRequest({ url, method = "GET", headers = {} }) {
  return { url: () => url, method: () => method, headers: () => headers };
}

function fakeRoute(request) {
  return {
    request: () => request,
    aborted: false,
    fulfilled: null,
    async abort(reason) { this.aborted = reason; },
    async fulfill(response) { this.fulfilled = response; }
  };
}

function fakeContext() {
  return {
    handler: null,
    wsHandler: null,
    async route(pattern, handler) { this.pattern = pattern; this.handler = handler; },
    async routeWebSocket(pattern, handler) { this.wsPattern = pattern; this.wsHandler = handler; },
    async close() { this.closed = true; }
  };
}

test("routes only scoped GET requests through the pinned fetcher without forwarding credentials", async () => {
  const context = fakeContext();
  let received;
  await attachScopedBrowserRoutes(context, {
    allowedHosts: ["forms.example"],
    fetchImpl: async (url, options) => {
      received = { url, options };
      return { status: 200, headers: { "content-type": "text/html", "set-cookie": "secret=1" }, body: Buffer.from("ok") };
    }
  });
  const route = fakeRoute(fakeRequest({
    url: "https://forms.example/form",
    headers: { accept: "text/html", cookie: "session=secret", authorization: "Bearer secret" }
  }));
  await context.handler(route);
  assert.equal(received.url, "https://forms.example/form");
  assert.deepEqual(received.options.allowedHosts, ["forms.example"]);
  assert.equal(received.options.followRedirects, false);
  assert.deepEqual(received.options.requestHeaders, { accept: "text/html" });
  assert.equal(route.fulfilled.status, 200);
  assert.equal(route.fulfilled.headers["content-type"], "text/html");
  assert.equal(route.fulfilled.headers["set-cookie"], undefined);
});

test("blocks non-GET and out-of-scope requests before fetching", async () => {
  const context = fakeContext();
  let calls = 0;
  const blocked = [];
  await attachScopedBrowserRoutes(context, {
    allowedHosts: ["forms.example"],
    fetchImpl: async () => { calls += 1; return { status: 200, headers: {}, body: Buffer.alloc(0) }; },
    onBlocked: item => blocked.push(item)
  });
  const post = fakeRoute(fakeRequest({ url: "https://forms.example/submit", method: "POST" }));
  const foreign = fakeRoute(fakeRequest({ url: "https://evil.example/pixel" }));
  await context.handler(post);
  await context.handler(foreign);
  assert.equal(calls, 0);
  assert.equal(post.aborted, "blockedbyclient");
  assert.equal(foreign.aborted, "blockedbyclient");
  assert.equal(blocked.length, 2);
});

test("preserves redirect location for the browser to request as a separately checked hop", async () => {
  const context = fakeContext();
  await attachScopedBrowserRoutes(context, {
    allowedHosts: ["forms.example"],
    fetchImpl: async () => ({
      status: 302,
      headers: { location: "https://forms.example/next", "set-cookie": "x=y" },
      redirectLocation: "https://forms.example/next",
      body: Buffer.alloc(0)
    })
  });
  const route = fakeRoute(fakeRequest({ url: "https://forms.example/start" }));
  await context.handler(route);
  assert.equal(route.fulfilled.status, 302);
  assert.equal(route.fulfilled.headers.location, "https://forms.example/next");
  assert.equal(route.fulfilled.headers["set-cookie"], undefined);
});

test("blocks a request when the pinned fetcher rejects it", async () => {
  const context = fakeContext();
  const blocked = [];
  await attachScopedBrowserRoutes(context, {
    allowedHosts: ["forms.example"],
    fetchImpl: async () => { throw new Error("private destination"); },
    onBlocked: item => blocked.push(item)
  });
  const route = fakeRoute(fakeRequest({ url: "https://forms.example/resource.js" }));
  await context.handler(route);
  assert.equal(route.aborted, "blockedbyclient");
  assert.equal(blocked[0].reason, "safe-fetch-rejected");
});

test("requires an explicit authorised host allowlist", async () => {
  await assert.rejects(attachScopedBrowserRoutes(fakeContext()), /explicit authorised host allowlist/);
});

test("creates contexts with service workers disabled before installing network routes", async () => {
  const context = fakeContext();
  let contextOptions;
  const browser = {
    async newContext(options) { contextOptions = options; return context; }
  };
  const result = await createScopedBrowserContext(browser, {
    allowedHosts: ["forms.example"],
    fetchImpl: async () => ({ status: 200, headers: {}, body: Buffer.alloc(0) })
  });
  assert.equal(result, context);
  assert.deepEqual(contextOptions, { serviceWorkers: "block" });
  assert.equal(typeof context.handler, "function");
  assert.equal(typeof context.wsHandler, "function");
});

test("closes the context if route installation fails", async () => {
  const context = {
    async close() { this.closed = true; },
    async route() { throw new Error("route install failed"); },
    async routeWebSocket() {}
  };
  const browser = { async newContext() { return context; } };
  await assert.rejects(createScopedBrowserContext(browser, { allowedHosts: ["forms.example"] }), /route install failed/);
  assert.equal(context.closed, true);
});

test("caps request count and cumulative response bytes", async () => {
  const context = fakeContext();
  const blocked = [];
  let calls = 0;
  await attachScopedBrowserRoutes(context, {
    allowedHosts: ["forms.example"],
    maxRequests: 1,
    maxTotalBytes: 1024,
    fetchImpl: async () => {
      calls += 1;
      return { status: 200, headers: {}, body: Buffer.alloc(700) };
    },
    onBlocked: item => blocked.push(item)
  });
  const first = fakeRoute(fakeRequest({ url: "https://forms.example/one" }));
  const second = fakeRoute(fakeRequest({ url: "https://forms.example/two" }));
  await context.handler(first);
  await context.handler(second);
  assert.equal(calls, 1);
  assert.equal(first.fulfilled.status, 200);
  assert.equal(second.aborted, "blockedbyclient");
  assert.equal(blocked[0].reason, "request-count-limit");
});

test("blocks attachment downloads and cumulative response-size overflow", async () => {
  const context = fakeContext();
  const blocked = [];
  await attachScopedBrowserRoutes(context, {
    allowedHosts: ["forms.example"],
    maxTotalBytes: 1024,
    fetchImpl: async url => url.endsWith("/download")
      ? { status: 200, headers: { "content-disposition": "attachment; filename=x.zip" }, body: Buffer.alloc(100) }
      : { status: 200, headers: {}, body: Buffer.alloc(700) },
    onBlocked: item => blocked.push(item)
  });
  const first = fakeRoute(fakeRequest({ url: "https://forms.example/large-a" }));
  const second = fakeRoute(fakeRequest({ url: "https://forms.example/large-b" }));
  const download = fakeRoute(fakeRequest({ url: "https://forms.example/download" }));
  await context.handler(first);
  await context.handler(second);
  await context.handler(download);
  assert.equal(first.fulfilled.status, 200);
  assert.equal(second.aborted, "blockedbyclient");
  assert.equal(download.aborted, "blockedbyclient");
  assert.ok(blocked.some(item => item.reason === "total-response-size-limit"));
  assert.ok(blocked.some(item => item.reason === "download-blocked"));
});

test("fails closed if WebSocket route blocking is unavailable", async () => {
  const context = { async route() {} };
  await assert.rejects(attachScopedBrowserRoutes(context, {
    allowedHosts: ["forms.example"]
  }), /cannot enforce WebSocket blocking/);
});

test("redacts query strings from blocked-request evidence", async () => {
  const context = fakeContext();
  const blocked = [];
  await attachScopedBrowserRoutes(context, {
    allowedHosts: ["forms.example"],
    onBlocked: item => blocked.push(item)
  });
  const route = fakeRoute(fakeRequest({
    url: "https://outside.example/path?access_token=do-not-store"
  }));
  await context.handler(route);
  assert.equal(blocked[0].url, "https://outside.example/path");
  assert.equal(JSON.stringify(blocked).includes("do-not-store"), false);
});

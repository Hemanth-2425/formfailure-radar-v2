import test from "node:test";
import assert from "node:assert/strict";
import { attachScopedBrowserRoutes } from "../src/browser-scope.mjs";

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
    async routeWebSocket(pattern, handler) { this.wsPattern = pattern; this.wsHandler = handler; }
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

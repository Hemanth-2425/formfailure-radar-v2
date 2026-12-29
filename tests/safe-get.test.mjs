import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { safeGet } from "../src/safe-get.mjs";

async function withServer(handler, run) {
  const server = http.createServer(handler);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  try { await run(`http://audit.example:${port}/start`); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

const validateLocalFixture = async input => {
  const url = new URL(input);
  return {
    url,
    hostname: url.hostname,
    addresses: [{ address: "127.0.0.1", family: 4 }]
  };
};

test("pins the socket lookup to the address returned by validation", async () => {
  await withServer((req, res) => {
    res.writeHead(200, { "content-type": "text/html" });
    res.end("<h1>fixture</h1>");
  }, async url => {
    let called = false;
    const requestImpl = (target, options, callback) => {
      assert.equal(target.hostname, "audit.example");
      assert.equal(options.agent, false);
      const originalLookup = options.lookup;
      options.lookup = (hostname, lookupOptions, done) => {
        called = true;
        originalLookup(hostname, lookupOptions, done);
      };
      return http.request(target, options, callback);
    };
    const result = await safeGet(url, {
      allowedHosts: ["audit.example"],
      validate: validateLocalFixture,
      requestImpl
    });
    assert.equal(called, true);
    assert.equal(result.status, 200);
    assert.match(result.body.toString(), /fixture/);
  });
});

test("revalidates and follows only redirects inside the exact authorised host scope", async () => {
  await withServer((req, res) => {
    if (req.url === "/start") {
      res.writeHead(302, { location: "/final" });
      res.end();
    } else {
      res.writeHead(200, { "content-type": "text/html" });
      res.end("done");
    }
  }, async url => {
    let validations = 0;
    const validate = async input => {
      validations += 1;
      return validateLocalFixture(input);
    };
    const result = await safeGet(url, {
      allowedHosts: ["audit.example"],
      validate
    });
    assert.equal(result.status, 200);
    assert.equal(result.body.toString(), "done");
    assert.equal(result.redirectHops.length, 1);
    assert.equal(validations, 2);
  });
});

test("blocks redirects to hosts outside the exact allowlist before connecting", async () => {
  await withServer((req, res) => {
    res.writeHead(302, { location: "http://127.0.0.1/private" });
    res.end();
  }, async url => {
    await assert.rejects(safeGet(url, {
      allowedHosts: ["audit.example"],
      validate: validateLocalFixture
    }), /outside the authorised host scope/);
  });
});

test("requires an explicit exact host allowlist", async () => {
  await assert.rejects(safeGet("https://example.com"), /explicit authorised host allowlist/);
  await assert.rejects(safeGet("https://sub.example.com", {
    allowedHosts: ["example.com"],
    validate: validateLocalFixture
  }), /outside the authorised host scope/);
});

test("enforces redirect count and detects loops", async () => {
  await withServer((req, res) => {
    res.writeHead(302, { location: "/start" });
    res.end();
  }, async url => {
    await assert.rejects(safeGet(url, {
      allowedHosts: ["audit.example"],
      validate: validateLocalFixture
    }), /Redirect loop detected/);
    await assert.rejects(safeGet(url, {
      allowedHosts: ["audit.example"],
      maxRedirects: 0,
      validate: validateLocalFixture
    }), /Redirect limit exceeded/);
  });
});

test("rejects unbounded timeout and response size settings", async () => {
  const opts = { allowedHosts: ["audit.example"], validate: validateLocalFixture };
  await assert.rejects(safeGet("http://audit.example", { ...opts, timeoutMs: 1 }), /timeoutMs/);
  await assert.rejects(safeGet("http://audit.example", { ...opts, maxBytes: 100 }), /maxBytes/);
});

test("rejects redirect targets using non-HTTP protocols in single-hop mode", async () => {
  await withServer((req, res) => {
    res.writeHead(302, { location: "file:///etc/passwd" });
    res.end();
  }, async url => {
    await assert.rejects(safeGet(url, {
      allowedHosts: ["audit.example"],
      followRedirects: false,
      validate: validateLocalFixture
    }), /disallowed protocol/);
  });
});

test("rejects compressed responses rather than passing undecoded bytes to Chromium", async () => {
  await withServer((req, res) => {
    res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" });
    res.end("not actually compressed");
  }, async url => {
    await assert.rejects(safeGet(url, {
      allowedHosts: ["audit.example"],
      validate: validateLocalFixture
    }), /Compressed target responses/);
  });
});

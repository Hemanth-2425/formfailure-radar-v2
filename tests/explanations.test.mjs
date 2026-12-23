import test from "node:test";
import assert from "node:assert/strict";
import { explainFindings } from "../src/explanations.mjs";

const report = {
  findings: [{
    id: "A11Y-NAME-001",
    severity: "high",
    title: "Form control has no accessible name",
    observed: "#email: No associated label was found."
  }]
};

function responseWith(value) {
  return {
    ok: true,
    status: 200,
    async json() {
      return { output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(value) }] }] };
    }
  };
}

test("does not call the AI provider when API configuration is missing", async () => {
  let calls = 0;
  const result = await explainFindings(report, {
    apiKey: "",
    model: "",
    fetchImpl: async () => { calls += 1; }
  });
  assert.equal(result.status, "not-configured");
  assert.equal(calls, 0);
  assert.equal(result.humanReviewRequired, true);
});

test("sends only redacted finding evidence and marks generated output for human review", async () => {
  let request;
  const result = await explainFindings({
    findings: [{
      id: "JS-001",
      severity: "high",
      title: "Script failed",
      observed: "Contact test@example.com. Error at https://forms.example/path?token=secret. Bearer sk-proj-12345678901234567890. JWT eyJ1234567890.abcdefghijk.klmnopqrst"
    }]
  }, {
    apiKey: "test-key",
    model: "test-model",
    fetchImpl: async (url, options) => {
      request = { url, options, body: JSON.parse(options.body) };
      return responseWith({
        explanations: [{
          findingId: "JS-001",
          likelyCause: "A script dependency may not have loaded.",
          whyItMatters: "The form may not complete its intended interaction.",
          nextStep: "Inspect the failing script request in a controlled test.",
          confidence: "medium",
          evidenceQuotes: ["Error at https://forms.example/path"]
        }]
      });
    },
    now: () => "2026-12-22T00:00:00.000Z"
  });
  assert.equal(request.url, "https://api.openai.com/v1/responses");
  assert.equal(request.body.store, false);
  assert.equal(request.body.model, "test-model");
  assert.equal(request.body.text.format.type, "json_schema");
  assert.equal(request.body.text.format.strict, true);
  assert.equal(request.options.headers.authorization, "Bearer test-key");
  assert.equal(request.body.input.includes("test@example.com"), false);
  assert.equal(request.body.input.includes("token=secret"), false);
  assert.equal(request.body.input.includes("sk-proj-12345678901234567890"), false);
  assert.equal(request.body.input.includes("eyJ1234567890.abcdefghijk.klmnopqrst"), false);
  assert.equal(result.status, "needs-human-review");
  assert.equal(result.explanations[0].humanReviewRequired, true);
  assert.equal(result.explanations[0].classification, "AI hypothesis — not a verified fact");
});

test("rejects unknown finding IDs and invented evidence quotes", async () => {
  const base = {
    likelyCause: "A possible issue.",
    whyItMatters: "It may affect users.",
    nextStep: "Inspect the field.",
    confidence: "low"
  };
  await assert.rejects(explainFindings(report, {
    apiKey: "k", model: "m",
    fetchImpl: async () => responseWith({ explanations: [{
      ...base, findingId: "MADE-UP", evidenceQuotes: ["#email"]
    }] })
  }), /unknown or duplicate/);
  await assert.rejects(explainFindings(report, {
    apiKey: "k", model: "m",
    fetchImpl: async () => responseWith({ explanations: [{
      ...base, findingId: "A11Y-NAME-001", evidenceQuotes: ["the model invented this"]
    }] })
  }), /not present in the scan record/);
});

test("rejects non-success API responses and invalid structured JSON", async () => {
  await assert.rejects(explainFindings(report, {
    apiKey: "k", model: "m",
    fetchImpl: async () => ({ ok: false, status: 429 })
  }), /HTTP 429/);
  await assert.rejects(explainFindings(report, {
    apiKey: "k", model: "m",
    fetchImpl: async () => ({
      ok: true, status: 200,
      async json() { return { output_text: "not json" }; }
    })
  }), /invalid JSON/);
});

test("returns no-findings without calling the AI provider", async () => {
  let calls = 0;
  const result = await explainFindings({ findings: [] }, {
    apiKey: "k", model: "m",
    fetchImpl: async () => { calls += 1; }
  });
  assert.equal(result.status, "no-findings");
  assert.equal(calls, 0);
});

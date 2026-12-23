import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compareLatestScans, compareScans, getScan, listScans, saveScan } from "../src/history.mjs";

async function withHistory(run) {
  const historyDir = await mkdtemp(join(tmpdir(), "f2r-history-"));
  try { await run(historyDir); }
  finally { await rm(historyDir, { recursive: true, force: true }); }
}

test("persists immutable scan records and lists safe summary metadata", async () => {
  await withHistory(async historyDir => {
    const first = await saveScan({
      target: "https://forms.example/contact",
      startedAt: "2026-12-22T10:00:00.000Z",
      summary: { findings: 1, checks: 4 }
    }, { historyDir, now: () => "2026-12-22T10:01:00.000Z" });
    const loaded = await getScan(first.scanId, { historyDir });
    const listing = await listScans({ historyDir });
    assert.equal(loaded.scanId, first.scanId);
    assert.equal(loaded.savedAt, "2026-12-22T10:01:00.000Z");
    assert.equal(listing.length, 1);
    assert.equal(listing[0].target, "https://forms.example/contact");
    assert.deepEqual(listing[0].summary, { findings: 1, checks: 4 });
    assert.equal((await readdir(historyDir)).filter(name => name.endsWith(".json")).length, 1);
  });
});

test("rejects path traversal and invalid scan IDs", async () => {
  await withHistory(async historyDir => {
    assert.equal(await getScan("../secrets", { historyDir }), null);
    await assert.rejects(saveScan({ scanId: "../secrets" }, { historyDir }), /Invalid scan ID/);
  });
});

test("compares findings and check state changes without mutating source reports", () => {
  const older = {
    scanId: "old",
    findings: [
      { id: "A11Y-001", title: "Missing label", observed: "#email" },
      { id: "JS-001", title: "Runtime error", observed: "TypeError" }
    ],
    checks: [
      { id: "A11Y", name: "Accessibility", status: "PASS" },
      { id: "JS", name: "Runtime", status: "REVIEW" }
    ]
  };
  const newer = {
    scanId: "new",
    findings: [
      { id: "A11Y-001", title: "Missing label", observed: "#email" },
      { id: "NET-001", title: "Failed request", observed: "/api/data" }
    ],
    checks: [
      { id: "A11Y", name: "Accessibility", status: "FAIL" },
      { id: "JS", name: "Runtime", status: "PASS" }
    ]
  };
  const comparison = compareScans(older, newer);
  assert.equal(comparison.unchangedFindingCount, 1);
  assert.deepEqual(comparison.introducedFindings.map(item => item.id), ["NET-001"]);
  assert.deepEqual(comparison.resolvedFindings.map(item => item.id), ["JS-001"]);
  assert.equal(comparison.checkRegressions[0].id, "A11Y");
  assert.equal(comparison.checkImprovements[0].id, "JS");
  assert.equal(older.findings.length, 2);
});

test("compares the two newest saved scans in timestamp order", async () => {
  await withHistory(async historyDir => {
    await saveScan({ target: "first", findings: [], checks: [] }, {
      historyDir, now: () => "2026-12-22T10:00:00.000Z"
    });
    await saveScan({ target: "second", findings: [{ id: "NEW", title: "New", observed: "x" }], checks: [] }, {
      historyDir, now: () => "2026-12-22T11:00:00.000Z"
    });
    const result = await compareLatestScans({ historyDir });
    assert.equal(result.introducedFindings.length, 1);
    assert.equal(result.introducedFindings[0].id, "NEW");
  });
});

test("returns an empty list when no history exists and validates limits", async () => {
  await withHistory(async historyDir => {
    const empty = join(historyDir, "empty");
    assert.deepEqual(await listScans({ historyDir: empty }), []);
    await assert.rejects(listScans({ historyDir, limit: 500 }), /between 1 and 200/);
  });
});

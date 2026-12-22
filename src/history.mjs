import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_HISTORY_DIR = resolve(fileURLToPath(new URL("../artifacts/history", import.meta.url)));
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function findingKey(item) {
  return [item.id ?? "", item.title ?? "", item.observed ?? ""].join("|");
}

export async function saveScan(report, {
  historyDir = DEFAULT_HISTORY_DIR,
  now = () => new Date().toISOString()
} = {}) {
  const scanId = report.scanId ?? randomUUID();
  if (!UUID_PATTERN.test(scanId)) throw new Error("Invalid scan ID.");
  await mkdir(historyDir, { recursive: true });
  const record = { ...report, scanId, savedAt: now() };
  const destination = resolve(historyDir, scanId + ".json");
  const temporary = destination + "." + randomUUID() + ".tmp";
  await writeFile(temporary, JSON.stringify(record, null, 2), { flag: "wx" });
  await rename(temporary, destination);
  return record;
}

export async function listScans({ historyDir = DEFAULT_HISTORY_DIR, limit = 50 } = {}) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 200) {
    throw new Error("History limit must be between 1 and 200.");
  }
  let names;
  try { names = await readdir(historyDir); }
  catch (error) { if (error.code === "ENOENT") return []; throw error; }

  const records = [];
  for (const name of names.filter(item => item.endsWith(".json"))) {
    const scanId = name.slice(0, -5);
    if (!UUID_PATTERN.test(scanId)) continue;
    try {
      const record = JSON.parse(await readFile(resolve(historyDir, name), "utf8"));
      records.push({
        scanId,
        target: record.target ?? null,
        startedAt: record.startedAt ?? null,
        finishedAt: record.finishedAt ?? null,
        savedAt: record.savedAt ?? null,
        summary: record.summary ?? null
      });
    } catch {
      // A corrupt history record is excluded rather than breaking the dashboard.
    }
  }
  return records.sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt))).slice(0, limit);
}

export async function getScan(scanId, { historyDir = DEFAULT_HISTORY_DIR } = {}) {
  if (!UUID_PATTERN.test(String(scanId))) return null;
  try {
    return JSON.parse(await readFile(resolve(historyDir, scanId + ".json"), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

export function compareScans(older, newer) {
  if (!older || !newer) throw new Error("Two scan reports are required for comparison.");
  const olderFindings = new Map((older.findings ?? []).map(item => [findingKey(item), item]));
  const newerFindings = new Map((newer.findings ?? []).map(item => [findingKey(item), item]));
  const oldChecks = new Map((older.checks ?? []).map(item => [item.id, item]));
  const newChecks = new Map((newer.checks ?? []).map(item => [item.id, item]));

  const checkRegressions = [];
  const checkImprovements = [];
  for (const [id, current] of newChecks) {
    const previous = oldChecks.get(id);
    if (!previous) continue;
    if (previous.status === "PASS" && current.status !== "PASS") {
      checkRegressions.push({ id, name: current.name, previous: previous.status, current: current.status });
    } else if (previous.status !== "PASS" && current.status === "PASS") {
      checkImprovements.push({ id, name: current.name, previous: previous.status, current: current.status });
    }
  }

  return {
    olderScanId: older.scanId ?? null,
    newerScanId: newer.scanId ?? null,
    introducedFindings: [...newerFindings].filter(([key]) => !olderFindings.has(key)).map(([, value]) => value),
    resolvedFindings: [...olderFindings].filter(([key]) => !newerFindings.has(key)).map(([, value]) => value),
    checkRegressions,
    checkImprovements,
    unchangedFindingCount: [...newerFindings.keys()].filter(key => olderFindings.has(key)).length
  };
}

export async function compareLatestScans(options = {}) {
  const history = await listScans({ ...options, limit: 2 });
  if (history.length < 2) return null;
  const [newerMeta, olderMeta] = history;
  const [older, newer] = await Promise.all([
    getScan(olderMeta.scanId, options),
    getScan(newerMeta.scanId, options)
  ]);
  return compareScans(older, newer);
}

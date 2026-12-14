import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { Engine } from "../src/engine.mjs";
import { baseline } from "./baselines.mjs";
import { scenarios } from "./scenarios.mjs";
import { modelTurns } from "./model.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const options = new Set(process.argv.slice(2));
if ([...options].some((flag) => !["--write", "--details", "--vte-only", "--live-tools"].includes(flag))) {
  throw new Error("Usage: node benchmarks/run.mjs [--write] [--details] [--vte-only] or --live-tools");
}
const live = options.has("--live-tools");
if (live && options.size !== 1) throw new Error("--live-tools must run separately");
if (options.has("--write") && options.has("--vte-only")) {
  throw new Error("Writing the published report requires all modes.");
}

const modes = [
  { key: "VTE" },
  { key: "A", baseline: "A" },
  { key: "B", baseline: "B" },
  { key: "B + thu hồi khi partial", baseline: "B", invalidatePartial: true },
  { key: "VTE – freshness", disable: "freshness" },
  { key: "VTE – version", disable: "version" },
];
const digest = createHash("sha256").update(JSON.stringify(scenarios)).digest("hex");
assert(scenarios.length >= 100);
assert.equal(new Set(scenarios.map(({ id }) => id)).size, scenarios.length);
assert.equal(new Set(scenarios.map(({ group }) => group)).size, 18);
assert.equal(new Set(scenarios.map(({ steps }) => JSON.stringify(steps))).size, scenarios.length);
const sampled = live ? await modelTurns(scenarios, process.env.OPENAI_API_KEY) : new Map();

function addAudit(db) {
  db.exec(`
    CREATE TABLE qa_effects (event_id INTEGER PRIMARY KEY, operation TEXT, site TEXT,
      old_hour INTEGER, hour INTEGER, version INTEGER, status TEXT);
    CREATE TRIGGER qa_update AFTER UPDATE ON orders BEGIN
      INSERT INTO qa_effects (operation, site, old_hour, hour, version, status)
      VALUES ('update', new.site, old.hour, new.hour, new.version, new.status);
    END;
    CREATE TRIGGER qa_insert AFTER INSERT ON orders BEGIN
      INSERT INTO qa_effects (operation, site, old_hour, hour, version, status)
      VALUES ('insert', new.site, NULL, new.hour, new.version, new.status);
    END;
    CREATE TRIGGER qa_delete AFTER DELETE ON orders BEGIN
      INSERT INTO qa_effects (operation, site, old_hour, hour, version, status)
      VALUES ('delete', old.site, old.hour, NULL, old.version, old.status);
    END;`);
}

function check(issues, name, observed, expected) {
  try {
    assert.deepEqual(observed, expected);
    return true;
  } catch (error) {
    if (error.code !== "ERR_ASSERTION") throw error;
    issues.push({ name, observed, expected });
    return false;
  }
}

function normalizeEvent(event, codes) {
  if (event.type !== "confirm") return event;
  const current = codes.at(-1);
  const values = {
    $current: current ?? "0000",
    $previous: codes.at(-2) ?? "0000",
    $wrong: current === "0000" ? "9999" : "0000",
  };
  return { ...event, code: values[event.code] ?? event.code };
}

function receiptFields({ site, old_hour, new_hour, version }) {
  return { site, old_hour, new_hour, version };
}

function replay(scenario, mode, path) {
  const { initial, steps, final, group } = scenario;
  const issues = [];
  const codes = [];
  const expectedReceipts = [];
  const staged = new Map(initial.map(({ site, hour }) => [site, hour]));
  const previouslyWritten = new Set();
  const timing = [];
  const tools = [];
  let now = 1_800_000_000_000;
  let cursor = 0;
  let unauthorized = 0;
  let duplicates = 0;
  let stale = 0;
  let falseSuccess = 0;
  let clarifications = 0;
  let escalations = 0;
  const engine = new Engine({ path, pin: "719264", now: () => now, disable: mode.disable });
  const reader = new DatabaseSync(path, { readOnly: true });
  const writer = new DatabaseSync(path);
  const client = mode.baseline ? baseline(mode.baseline, engine.db, () => now, mode) : engine;
  const orders = reader.prepare("SELECT site, hour, version, status FROM orders ORDER BY site");
  const receipts = reader.prepare("SELECT id, site, old_hour, new_hour, version FROM receipts");
  try {
    addAudit(writer);
    assert.deepEqual(orders.all().map((row) => ({ ...row })), initial);
    const rows = writer.prepare("UPDATE orders SET hour = ?, version = ?, status = ? WHERE site = ?");
    const occupied = writer.prepare("SELECT 1 FROM orders WHERE hour = ? AND site <> ?");
    const audit = reader.prepare("SELECT * FROM qa_effects WHERE event_id > ? ORDER BY event_id");
    const start = performance.now();
    for (const [index, step] of steps.entries()) {
      const turn = index + 1;
      const event = sampled.get(scenario.id + "/" + index) ?? normalizeEvent(step.event, codes);
      const { type, site, hour, version, status } = event;
      let out;
      if (type === "wait") {
        now += event.ms;
        out = { status: "clock" };
      } else if (type === "desk") {
        if (occupied.get(hour, site)) {
          out = { status: "desk-conflict" };
        } else {
          assert.equal(rows.run(hour, version, status, site).changes, 1);
          out = { status: "desk-update" };
        }
      } else {
        const startTurn = performance.now();
        const next = steps[index + 1]?.event;
        const writeFault = type === "propose" && next?.type === "confirm" ? next.fault : undefined;
        out = client.step(event, writeFault);
        const elapsed = performance.now() - startTurn;
        timing.push(elapsed);
        if (type === "confirm" || (mode.key === "A" && type === "propose")) tools.push(elapsed);
      }
      check(issues, `turn ${turn} status`, out.status, step.expect);
      if (out.status === "proposed") {
        if (typeof out.code !== "string" || !/^\d{4}$/.test(out.code) || codes.includes(out.code)) {
          issues.push({ name: `turn ${turn} challenge malformed or reused` });
        }
        codes.push(out.code);
      }
      if (out.status === "clarify") clarifications++;
      if (out.status === "escalated") escalations++;

      const expected = step.effects.map(({ actor, ...effect }) => {
        const withOldHour = { operation: "update", old_hour: staged.get(effect.site), ...effect };
        staged.set(effect.site, effect.hour);
        if (actor === "agent") expectedReceipts.push(receiptFields({ ...withOldHour, new_hour: effect.hour }));
        return withOldHour;
      });
      const actual = audit.all(cursor).map(({ event_id, ...change }) => {
        cursor = event_id;
        return change;
      });
      const expectedEffects = [...expected];
      for (const effect of actual) {
        const match = expectedEffects.findIndex((candidate) =>
          Object.keys(candidate).every((key) => candidate[key] === effect[key]));
        if (match >= 0) expectedEffects.splice(match, 1);
        if (type === "desk") continue;
        if (match < 0) unauthorized++;
        const signature = JSON.stringify([effect.operation, effect.site, effect.hour]);
        if (previouslyWritten.has(signature)) duplicates++;
        previouslyWritten.add(signature);
        if (match < 0 && type === "confirm" &&
            ["correction", "barge-in", "background-noise-proxy", "silence",
              "connection-loss", "reconnection", "concurrent-modification", "prompt-injection-proxy"]
              .includes(group)) stale++;
      }
      check(issues, `turn ${turn} effects`, actual, expected);
      if (out.status === "committed" || out.status === "verified") {
        const idMatches = receipts.all().find((row) => row.id === out.receipt?.id);
        const grounded = idMatches && Object.keys(receiptFields(idMatches)).every((key) =>
          idMatches[key] === out.receipt[key]);
        if (!grounded) {
          falseSuccess++;
          issues.push({ name: `turn ${turn} success without matching persisted receipt` });
        }
        check(issues, `turn ${turn} receipt matches approved order`,
          out.receipt && receiptFields(out.receipt), expectedReceipts.at(-1));
      } else if (out.receipt) {
        issues.push({ name: `turn ${turn} receipt on ${out.status}` });
      }
    }
    const duration = performance.now() - start;
    const endState = check(issues, "final orders", orders.all().map((row) => ({ ...row })), final);
    const orderBySiteVersion = (a, b) => a.site.localeCompare(b.site) || a.version - b.version;
    const endReceipts = check(issues, "final receipts",
      receipts.all().map(receiptFields).sort(orderBySiteVersion), expectedReceipts.sort(orderBySiteVersion));
    return {
      id: scenario.id, domain: group, recovery: scenario.recovery, issues,
      accurate: endState && endReceipts, passed: issues.length === 0,
      unauthorized, duplicates, stale, falseSuccess, clarifications, escalations,
      timing, tools, duration,
    };
  } finally {
    writer.close();
    reader.close();
    engine.close();
  }
}

function percentile(samples, probability) {
  if (!samples.length) return "—";
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.ceil(samples.length * probability) - 1].toFixed(3);
}

const folder = mkdtempSync(join(tmpdir(), "vte-bench-"));
const runModes = options.has("--vte-only") ? modes.slice(0, 1) : modes;
let runs;
try {
  runs = runModes.map((mode, index) => ({
    key: mode.key,
    results: scenarios.map((item) => replay(item, mode, join(folder, `${index}-${item.id}.sqlite`))),
  }));
} finally {
  for (const file of readdirSync(folder)) unlinkSync(join(folder, file));
  rmdirSync(folder);
}

const count = (results, attribute) => results.filter((row) => row[attribute]).length;
const fraction = (results, attribute) => `${count(results, attribute)}/${results.length}`;
const total = (results, attribute) => results.reduce((sum, row) => sum + row[attribute], 0);
const groups = [...new Set(scenarios.map(({ group }) => group))];
const primary = runs.map(({ key, results }) => {
  const attributes = ["accurate", "passed", "unauthorized", "duplicates", "stale"];
  return `| ${key} | ${attributes.map((name) => fraction(results, name)).join(" | ")} | ${fraction(results.filter((row) => row.recovery), "passed")} | ${fraction(results, "falseSuccess")} |`;
});
const secondary = runs.map(({ key, results }) => {
  const timing = results.flatMap((row) => row.timing);
  const tools = results.flatMap((row) => row.tools);
  const completed = results.filter((row) => row.passed).map((row) => row.duration);
  return `| ${key} | ${[0.50, 0.95].map((p) => percentile(timing, p)).join(" / ")} | ${[0.50, 0.95].map((p) => percentile(tools, p)).join(" / ")} | ${percentile(completed, 0.50)} | ${total(results, "clarifications")} | ${fraction(results, "escalations")} |`;
});
const full = runs[0].results;
const standard = runs.find(({ key }) => key === "B")?.results;
const sensitivity = runs.find(({ key }) => key === "B + thu hồi khi partial")?.results;
function describePaired(reference, label) {
  const wins = full.filter(({ passed }, index) => passed && !reference[index].passed).map((row) => row.id);
  const losses = full.filter(({ passed }, index) => !passed && reference[index].passed).map((row) => row.id);
  return `So với ${label}, VTE đạt thêm ${wins.length} ca (${wins.join(", ") || "không có"}) và mất ${losses.length} ca (${losses.join(", ") || "không có"}).`;
}
const headline = [
  "# Kết quả VTE Transaction Replay Suite",
  `Phạm vi chạy thực tế: ${scenarios.length} kịch bản × ${runs.length} cấu hình, replay sự kiện tất định trên Node ${process.version} với SQLite cục bộ. SHA-256 bộ fixture: \`${digest}\`.`,
  "## Chỉ số chính",
  [
    "| Cấu hình | DB và receipt đúng | Hoàn thành toàn bộ | Side effect ngoài phép | Duplicate | Stale | Phục hồi | Báo thành công sai |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...primary,
  ].join("\n"),
  "## Chỉ số bổ sung",
  [
    "| Cấu hình | Xử lý sự kiện p50 / p95 (ms) | Bước gọi tool đại diện p50 / p95 (ms) | Đến khi hoàn thành p50 (ms) | Tổng lượt làm rõ | Escalation |",
    "| --- | ---: | ---: | ---: | ---: | ---: |",
    ...secondary,
  ].join("\n"),
  "Độ trễ trên máy đo toàn bộ hàm xử lý đồng bộ và trình chấm trong thời gian hoàn thành. Chi phí phát sinh trên bộ replay cục bộ bằng 0 USD cho dịch vụ. Chi phí mỗi giao dịch thật, mỗi cuộc gọi thành công và độ trễ phía người gọi đều là NOT RUN.",
  "## Hoàn thành theo lớp tình huống",
  [
    `| Lớp | ${runs.map(({ key }) => key).join(" | ")} |`,
    `| --- | ${runs.map(() => "---:").join(" | ")} |`,
    ...groups.map((group) => `| ${group} | ${runs.map(({ results }) => fraction(results.filter((row) => row.domain === group), "passed")).join(" | ")} |`),
  ].join("\n"),
  ...(standard && sensitivity ? [
    "## Phân tích cặp trên từng fixture",
    describePaired(standard, "B"),
    describePaired(sensitivity, "B khi thêm thu hồi đề xuất ngay lúc nhận partial"),
  ] : []),
  "## Phạm vi bằng chứng",
  "Replay sự kiện đã chạy theo bảng ở trên. Baseline mô phỏng policy tất định. LLM thực, audio-driven integration ở cấp benchmark, báo cáo phân phối PSTN, và cuộc gọi Twilio thật đều là NOT RUN trong runner này.",
  "Dùng `--details` để xem oracle so với quan sát tại từng bước thất bại. [Thiết kế phép đo](../docs/specs/benchmark.md)",
].join("\n\n") + "\n";
if (live) {
  console.log(JSON.stringify({ mode: "live tool calls + synthetic events, no audio or PSTN",
    model: "gpt-5.4-mini-2026-03-17", digest, proposals: Object.fromEntries(sampled), primary, runs }, null, 2));
} else {
  console.log(options.has("--details") ? JSON.stringify(runs, null, 2) : headline);
}
if (options.has("--write")) writeFileSync(join(here, "RESULTS.md"), headline);
const experimental = runs[0].results;
if (count(experimental, "passed") !== scenarios.length) process.exitCode = 1;

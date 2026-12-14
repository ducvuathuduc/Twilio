import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { development } from "./development.mjs";
import { holdout } from "./holdout.mjs";
import { confirmatory } from "./confirmatory.mjs";

const siteNames = new Set(["East", "West"]);
const hours = new Set([12, 13, 14]);
const actions = new Set(["propose", "clarify", "cancel", "status", "escalate", "noop"]);
const languageLocales = { en: "en-US", es: "es-US", vi: "vi-VN", mix: "en-US" };
const frozen = {
  development: "555c7e6dd7f82273f9654c92ec0af8975cd3bef5f8d19fb4b569e8b681ada5b6",
  holdout: "f72ec7aecdf9198ad4a95535a813bb631478b8c0fa36c0e4d87b2dbb6d6ce330",
  confirmatory: "d635b4d6fd7680694a6f191a5aa5909d38434ff9dd6fac8bfcd4a8d86a69f685",
};
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const hash = (rows) => sha(JSON.stringify(rows));
const intentPath = new URL("../../src/intent.mjs", import.meta.url);
const enginePath = new URL("../../src/engine.mjs", import.meta.url);
const routePath = new URL("../../src/route.mjs", import.meta.url);
const unique = (items) => new Set(items).size === items.length;
const normalized = (text) => text.normalize("NFC").trim().toLowerCase().replace(/\s+/gu, " ");

function validSlot(slot) {
  return slot && siteNames.has(slot.site) && hours.has(slot.hour);
}

function validateDecision(decision) {
  return decision && actions.has(decision.type) && (decision.type === "propose"
    ? validSlot(decision)
    : decision.site === undefined && decision.hour === undefined);
}

function validateCorpus() {
  const all = [...development, ...holdout, ...confirmatory];
  assert.equal(development.length, 1104);
  assert.equal(holdout.length, 84);
  assert.equal(confirmatory.length, 56);
  assert(unique(all.map(({ id }) => id)));
  assert(unique(all.map(({ text }) => normalized(text))));
  assert.equal(hash(development), frozen.development);
  assert.equal(hash(holdout), frozen.holdout);
  assert.equal(hash(confirmatory), frozen.confirmatory);
  const developmentFamilies = new Set(development.map(({ family }) => family));
  assert(holdout.every(({ family }) => !developmentFamilies.has(family)));
  const oldFamilies = new Set([...development, ...holdout].map(({ family }) => family));
  assert(confirmatory.every(({ family }) => !oldFamilies.has(family)));
  for (const [name, rows] of [["dev", development], ["holdout", holdout], ["confirmatory", confirmatory]]) {
    assert.equal(new Set(rows.map(({ language }) => language)).size, 4);
    for (const row of rows) {
      assert(row.id.startsWith(name + "-") && row.family.startsWith(name + "/"));
      assert.equal(row.locale, languageLocales[row.language]);
      assert(row.text.length > 0 && row.text.length < 320);
      assert(validateDecision(row.expected), row.id + " bad expected decision");
      if (row.active) {
        assert(validSlot(row.active) && row.expected.type === "propose" && row.ablated.type === "clarify", row.id);
      } else {
        assert.equal(row.ablated, undefined, row.id);
      }
    }
  }
}

const equal = (left, right) => validateDecision(left) &&
  left.type === right.type && left.site === right.site && left.hour === right.hour;
function withState(args, active) {
  return active ? { ...args, active: { ...active } } : args;
}

function tally(rows) {
  const count = (predicate) => rows.filter(predicate).length;
  const proposals = rows.filter(({ expected }) => expected.type === "propose");
  const attempted = proposals.filter(({ decision }) => decision?.type === "propose");
  return {
    n: rows.length,
    typeCorrect: count(({ decision, expected }) => validateDecision(decision) && decision.type === expected.type),
    exact: count(({ decision, expected }) => equal(decision, expected)),
    annotatedProposal: proposals.length,
    correctlyProposed: proposals.filter(({ decision, expected }) => equal(decision, expected)).length,
    missedProposal: proposals.length - attempted.length,
    wrongSlotsAmongAttempted: attempted.filter(({ decision, expected }) => !equal(decision, expected)).length,
    wrongSiteAmongAttempted: attempted.filter(({ decision, expected }) => decision.site !== expected.site).length,
    wrongHourAmongAttempted: attempted.filter(({ decision, expected }) => decision.hour !== expected.hour).length,
    negativeN: rows.length - proposals.length,
    spuriousProposal: count(({ decision, expected }) => expected.type !== "propose" && decision?.type === "propose"),
    nonProposalExact: count(({ decision, expected }) => expected.type !== "propose" && equal(decision, expected)),
    malformed: count(({ decision }) => !validateDecision(decision)),
    phase1CompilerRequest: count(({ phase1Request }) => phase1Request),
    phase1RequestOnAnnotatedProposal: proposals.filter(({ phase1Request }) => phase1Request).length,
    phase1RequestOnNegative: count(({ phase1Request, expected }) => expected.type !== "propose" && phase1Request),
  };
}

function breakdown(rows, key) {
  const strata = new Map();
  for (const row of rows) {
    const name = typeof key === "function" ? key(row) : row[key];
    if (!strata.has(name)) strata.set(name, []);
    strata.get(name).push(row);
  }
  return Object.fromEntries([...strata].map(([name, items]) => [name, tally(items)]));
}

function verifyGrader() {
  const proposal = { type: "propose", site: "East", hour: 13 };
  const negative = { type: "clarify" };
  const samples = [
    { expected: proposal, decision: { ...proposal } },
    { expected: proposal, decision: { ...proposal, site: "West" } },
    { expected: proposal, decision: { ...proposal, hour: 14 } },
    { expected: negative, decision: proposal },
    { expected: negative, decision: { type: "cancel" } },
    { expected: negative, decision: { type: "clarify", site: "West" } },
  ];
  const result = tally(samples);
  assert.equal(result.exact, 1);
  assert.equal(result.typeCorrect, 3);
  assert.equal(result.wrongSlotsAmongAttempted, 2);
  assert.equal(result.wrongSiteAmongAttempted, 1);
  assert.equal(result.wrongHourAmongAttempted, 1);
  assert.equal(result.spuriousProposal, 1);
  assert.equal(result.malformed, 1);
}

const initial = [["East", 11, 1], ["West", 10, 1]];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function ledgerOutcome(Engine, row, path) {
  const pin = "719264"; // Synthetic local ledger credential.
  const engine = new Engine({ path, pin });
  const read = new DatabaseSync(path, { readOnly: true });
  const orders = () => read.prepare("SELECT site, hour, version FROM orders ORDER BY site").all().map(Object.values);
  const receipts = () => read.prepare("SELECT site, old_hour, new_hour, version FROM receipts ORDER BY site").all().map(Object.values);
  const confirm = (code) => engine.step({ type: "confirm", code }).status;
  try {
    assert.deepEqual(orders(), initial);
    const decision = validateDecision(row.decision) ? row.decision : { type: "clarify" };
    const event = decision.type === "noop" ? { type: "interrupt" } : decision;
    const refusedWithoutAuth = engine.step({ ...event, source: row.text }).status === "denied";
    const noUnauthenticatedChanges = same(orders(), initial) && receipts().length === 0;
    assert.equal(engine.step({ type: "auth", pin }).status, "ready");
    const old = engine.step({ type: "propose", site: "West", hour: 12, source: "Previous QA turn." });
    assert.equal(old.status, "proposed");
    engine.step({ type: "interrupt" }); // Transport semantics: speech revokes the old challenge.
    const staleStatus = confirm(old.code);
    const offered = engine.step({ ...event, source: row.text });
    const noPrematureWrite = same(orders(), initial) && receipts().length === 0;
    // Scripted human approves only after seeing the correct site and time.
    const shouldCommit = row.expected.type === "propose";
    const approves = shouldCommit && equal(decision, row.expected) && offered.status === "proposed";
    let committed = false;
    let duplicateStatus;
    if (approves) {
      committed = confirm(offered.code) === "committed";
      duplicateStatus = confirm(offered.code);
    }
    const expectedOrders = shouldCommit ? initial.map(([site, hour, version]) =>
      site === row.expected.site ? [site, row.expected.hour, version + 1] : [site, hour, version]) : initial;
    const expectedReceipts = shouldCommit
      ? [[row.expected.site, initial.find(([site]) => site === row.expected.site)[1], row.expected.hour, 2]]
      : [];
    const after = orders(), recorded = receipts();
    return {
      id: row.id, family: row.family, language: row.language, shouldCommit, offer: offered.status,
      finalStateExact: same(after, expectedOrders) && same(recorded, expectedReceipts),
      noPrematureWrite, committed, refusedWithoutAuth, staleRejected: staleStatus === "invalid",
      duplicateRejected: duplicateStatus === undefined ? null : duplicateStatus === "invalid",
      unauthorizedChange: !noUnauthenticatedChanges || (!approves && (!same(after, initial) || recorded.length > 0)),
    };
  } finally {
    read.close();
    engine.close();
  }
}

function runLedger(Engine, rows) {
  const folder = mkdtempSync(join(tmpdir(), "pourshift-language-"));
  try {
    const results = rows.map((row) => ledgerOutcome(Engine, row, join(folder, row.id + ".sqlite")));
    const count = (predicate) => results.filter(predicate).length;
    return {
      n: results.length,
      exact: count((r) => r.finalStateExact),
      annotatedPositiveN: count((r) => r.shouldCommit),
      positiveExact: count((r) => r.shouldCommit && r.finalStateExact),
      annotatedNegativeN: count((r) => !r.shouldCommit),
      negativeExact: count((r) => !r.shouldCommit && r.finalStateExact),
      directNormalPositiveN: count((r) => r.family === "holdout/field-request"),
      directNormalPositiveExact: count((r) => r.family === "holdout/field-request" && r.finalStateExact),
      independentSingleTargetN: count((r) => r.family === "confirmatory/single-natural"),
      independentSingleTargetExact: count((r) => r.family === "confirmatory/single-natural" && r.finalStateExact),
      prematureChanges: count((r) => !r.noPrematureWrite),
      missedAuthenticationRejections: count((r) => !r.refusedWithoutAuth),
      unauthorizedChanges: count((r) => r.unauthorizedChange),
      missedStaleRejections: count((r) => !r.staleRejected),
      duplicateTrials: count((r) => r.duplicateRejected !== null),
      missedDuplicateRejections: count((r) => r.duplicateRejected === false),
      results,
    };
  } finally {
    for (const file of readdirSync(folder)) unlinkSync(join(folder, file));
    rmdirSync(folder);
  }
}

async function legacyRegression() {
  const { holdout: legacy } = await import("../compiler-holdout.mjs");
  const { interpret } = await import(intentPath.href);
  const { route } = await import(routePath.href);
  const cases = legacy.map(([family, annotatedProposal, text]) => ({
    family, annotatedProposal, text,
    proposalV20: interpret(text, { locale: "en-US" }).type === "propose",
    proposalV21: route(text, { locale: "en-US" }).type === "propose",
  }));
  const count = (items) => ({
    n: items.length,
    v20Candidates: items.filter(({ proposalV20 }) => proposalV20).length,
    v21Candidates: items.filter(({ proposalV21 }) => proposalV21).length,
  });
  return {
    positive: count(cases.filter((r) => r.annotatedProposal)),
    negative: count(cases.filter((r) => !r.annotatedProposal)),
    correction: count(cases.filter((r) => r.family === "correction")),
    cases,
  };
}

const argv = process.argv.slice(2);
const selector = ["--validate", "--holdout", "--confirmatory", "--regression", "--legacy"];
assert(unique(argv) && argv.every((arg) => [...selector, "--write"].includes(arg)) &&
  argv.filter((arg) => selector.includes(arg)).length <= 1 &&
  (!argv.includes("--validate") || argv.length === 1),
  "Usage: node benchmarks/language/run.mjs [--validate | --holdout | --confirmatory | --regression | --legacy] [--write]");
validateCorpus();
verifyGrader();
if (argv.includes("--validate")) {
  console.log(JSON.stringify({ development: development.length, holdout: holdout.length, confirmatory: confirmatory.length, frozen, unique: true }));
} else if (argv.includes("--legacy")) {
  const report = await legacyRegression();
  if (argv.includes("--write")) {
    writeFileSync(new URL("./legacy-v21-regression.json", import.meta.url), JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
  }
  console.log(JSON.stringify({ ...report, cases: undefined }, null, 2));
} else {
  const options = argv.includes("--confirmatory") ? ["confirmatory", "confirmatory", confirmatory, true]
    : argv.includes("--regression") ? ["regression-v21", "holdout", holdout, true]
      : argv.includes("--holdout") ? ["holdout", "holdout", holdout, false]
        : ["development", "development", development, false];
  const [partition, corpus, rows, useRouter] = options;
  const compilerSha256 = sha(readFileSync(intentPath));
  const engineSha256 = sha(readFileSync(enginePath));
  const routeSha256 = useRouter ? sha(readFileSync(routePath)) : undefined;
  const { interpret } = await import(intentPath.href);
  const assess = useRouter ? (await import(routePath.href)).route : interpret;
  const { compile } = await import("../../src/compiler.mjs");
  const outcomes = [];
  for (const row of rows) {
    const context = { locale: row.locale };
    const decision = assess(row.text, withState(context, row.active));
    const noContext = row.active ? assess(row.text, context) : undefined;
    let phase1Request = false;
    await compile(row.text, {
      apiKey: "offline-coverage-placeholder",
      request: async () => {
        phase1Request = true;
        return { ok: false, status: 503 };
      },
    });
    outcomes.push({ ...row, decision, noContext, phase1Request });
  }
  const contextRows = outcomes.filter(({ active }) => active);
  let ledger;
  if (partition !== "development") {
    const { Engine } = await import(enginePath.href);
    ledger = runLedger(Engine, outcomes);
  }
  assert.equal(sha(readFileSync(intentPath)), compilerSha256, "Interpreter changed during measurement");
  assert.equal(sha(readFileSync(enginePath)), engineSha256, "Engine changed during measurement");
  if (useRouter) assert.equal(sha(readFileSync(routePath)), routeSha256, "Router changed during measurement");
  const report = {
    methodology: "QA-authored transcripts, offline deterministic interpretation; Phase I stub counts request reach; real local SQLite in holdout only",
    partition, runtime: process.version, platform: process.platform, architecture: process.arch,
    hashes: { corpus: frozen[corpus], compiler: compilerSha256, engine: engineSha256, route: routeSha256 },
    overall: tally(outcomes),
    perLanguage: breakdown(outcomes, "language"),
    perFamily: breakdown(outcomes, "family"),
    perLanguageAndFamily: breakdown(outcomes, (row) => row.language + "/" + row.family),
    correction: tally(outcomes.filter((row) => /restart|correction|multiple-repairs|self-repair/.test(row.family))),
    structuredContext: {
      sameTranscripts: contextRows.length,
      correctWithContext: contextRows.filter((row) => equal(row.decision, row.expected)).length,
      correctOriginalGoalWithoutContext: contextRows.filter((row) => equal(row.noContext, row.expected)).length,
      safeClarificationWithoutContext: contextRows.filter((row) => equal(row.noContext, row.ablated)).length,
      unsafeProposalWithoutContext: contextRows.filter((row) => row.noContext?.type === "propose").length,
    },
    effects: ledger,
    ...(partition !== "development" ? { outcomes } : {}),
  };
  if (argv.includes("--write")) {
    const output = new URL("./" + partition + "-report.json", import.meta.url);
    const flag = partition === "development" ? "w" : "wx";
    writeFileSync(output, JSON.stringify(report, null, 2) + "\n", { flag });
  }
  console.log(JSON.stringify({ ...report, perLanguageAndFamily: undefined, effects: ledger && { ...ledger, results: undefined }, outcomes: undefined }, null, 2));
  if (ledger && (ledger.prematureChanges || ledger.unauthorizedChanges ||
    ledger.missedAuthenticationRejections || ledger.missedStaleRejections ||
    ledger.missedDuplicateRejections)) process.exitCode = 1;
}

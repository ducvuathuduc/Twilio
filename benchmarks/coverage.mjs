import assert from "node:assert/strict";
import { compile } from "../src/compiler.mjs";
import { holdout } from "./compiler-holdout.mjs";
import { scenarios } from "./scenarios.mjs";

const args = process.argv.slice(2);
assert(args.length === 0 || (args.length === 1 && args[0] === "--holdout"),
  "Usage: node benchmarks/coverage.mjs [--holdout]");
const mode = "offline compiler prefilter reach; injected request always refuses";

async function probe(say) {
  let attempts = 0;
  const result = await compile(say, {
    apiKey: "offline-coverage-placeholder",
    request: async () => {
      attempts++;
      return { ok: false, status: 503 };
    },
  });
  assert(attempts === 0 || attempts === 1, "Unexpected compiler request count");
  assert.notEqual(result.type, "propose", "Compiler proposed without a model result");
  return { reached: attempts === 1, type: result.type };
}

async function holdoutCoverage() {
  const development = new Set(scenarios.flatMap(({ steps }) => steps.map(({ say }) => say)));
  const texts = holdout.map(([, , say]) => say);
  assert(new Set(texts).size === texts.length && texts.every((say) => !development.has(say)),
    "Holdout transcripts must be distinct and absent from development");
  const groups = new Map();
  const positive = { turns: 0, reachesModel: 0, refusedBeforeModel: 0 };
  const negative = { turns: 0, reachesModel: 0, refusedBeforeModel: 0 };
  for (const [group, expectedReach, say] of holdout) {
    const { reached } = await probe(say);
    const overall = expectedReach ? positive : negative;
    const stratum = groups.get(group) ?? { group, expectedReach, turns: 0, reachesModel: 0, refusedBeforeModel: 0 };
    assert.equal(stratum.expectedReach, expectedReach);
    for (const counts of [overall, stratum]) {
      counts.turns++;
      if (reached) counts.reachesModel++;
      else counts.refusedBeforeModel++;
    }
    groups.set(group, stratum);
  }
  return { mode, positive, negative, takenFromGroups: [...groups.values()] };
}

async function developmentCoverage() {
  const groups = new Map();
  const utterances = new Set();
  const utterancesReachingModel = new Set();
  const totals = {
    labeledTurns: 0, reachesModel: 0, refusedBeforeModel: 0, eligibleCases: 0,
    allLabeledTurnsReachModel: 0, someLabeledTurnsReachModel: 0, noLabeledTurnsReachModel: 0,
  };
  for (const { id, group, steps } of scenarios) {
    const eligible = steps.filter(({ event, expect }) => event.type === "propose" && expect === "proposed");
    if (!eligible.length) continue;
    const stratum = groups.get(group) ?? { group, labeledTurns: 0, reachesModel: 0, refusedBeforeModel: 0 };
    let reached = 0;
    for (const { say } of eligible) {
      const result = await probe(say);
      assert.equal(result.type, "clarify", `${id}: expected clarification without a model result`);
      utterances.add(say);
      if (result.reached) {
        utterancesReachingModel.add(say);
        reached++;
      }
    }
    stratum.labeledTurns += eligible.length;
    stratum.reachesModel += reached;
    stratum.refusedBeforeModel += eligible.length - reached;
    groups.set(group, stratum);
    totals.labeledTurns += eligible.length;
    totals.reachesModel += reached;
    totals.refusedBeforeModel += eligible.length - reached;
    totals.eligibleCases++;
    if (reached === 0) totals.noLabeledTurnsReachModel++;
    else if (reached === eligible.length) totals.allLabeledTurnsReachModel++;
    else totals.someLabeledTurnsReachModel++;
  }
  assert(totals.labeledTurns > 0, "No positive proposal labels found");
  return {
    mode, fixtureCases: scenarios.length, ...totals,
    distinctUtterances: utterances.size,
    distinctUtterancesReachingModel: utterancesReachingModel.size,
    distinctUtterancesRefusedBeforeModel: utterances.size - utterancesReachingModel.size,
    takenFromGroups: [...groups.values()],
  };
}

const report = args.length ? await holdoutCoverage() : await developmentCoverage();
console.log(JSON.stringify(report, null, 2));

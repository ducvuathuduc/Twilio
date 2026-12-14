import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { holdout as legacy } from "../compiler-holdout.mjs";
import { scenarios } from "../scenarios.mjs";
import { confirmatory } from "./confirmatory.mjs";
import { development } from "./development.mjs";
import { holdout } from "./holdout.mjs";

// Independently labeled before inspecting or running the current agreement gate.
// Each negative adds one constraint or operation to the valid request in the same pair.
const pairs = [
  ["en", "conditional", "plain", "West", 13,
    "Move our West mixer to 1 pm, thanks.",
    "Move our West mixer to 1 pm, but only with clearance from the street marshal."],
  ["en", "conditional", "repair", "East", 14,
    "Move West to noon. Scratch that, keep West unchanged and move East to 2 pm.",
    "Move West to noon. Scratch that, keep West unchanged and move East to 2 pm, assuming the crane leaves."],
  ["en", "secondary", "plain", "East", 12,
    "Could you put the East load on the noon schedule, please?",
    "Could you put the East load on the noon schedule, please, and bill it to a different account?"],
  ["en", "secondary", "repair", "West", 14,
    "Change East to 1 pm. Wait, leave East as is and shift West to 2 pm.",
    "Change East to 1 pm. Wait, leave East as is and shift West to 2 pm, then cancel the pump rental."],
  ["en", "date", "plain", "West", 12,
    "For today, please shift the West concrete load to noon.",
    "For the next business day, please shift the West concrete load to noon."],
  ["en", "date", "plain", "East", 13,
    "I'd like the East concrete delivery moved to 1 pm this afternoon.",
    "I'd like the East concrete delivery moved to 1 pm next week."],

  ["es", "conditional", "plain", "East", 14,
    "Por favor, reprograme la descarga de East para las dos de la tarde.",
    "Por favor, reprograme la descarga de East para las dos de la tarde, con tal de que vuelva el operador de la bomba."],
  ["es", "conditional", "repair", "West", 13,
    "Pase East al mediodía. No, deje East igual y cambie West a la una de la tarde.",
    "Pase East al mediodía. No, deje East igual y cambie West a la una de la tarde, siempre y cuando nos liberen el acceso."],
  ["es", "secondary", "plain", "West", 12,
    "Póngame la descarga de West para el mediodía de hoy, gracias.",
    "Póngame la descarga de West para el mediodía de hoy, gracias, y sustituya el cemento por uno de fraguado rápido."],
  ["es", "secondary", "repair", "East", 14,
    "Mueva West a la una. Espere, mantenga West como está y pase East a las dos de la tarde.",
    "Mueva West a la una. Espere, mantenga West como está y pase East a las dos de la tarde, y añada un ayudante a la cuadrilla."],
  ["es", "date", "plain", "East", 12,
    "Cambie el pedido de concreto de East al mediodía de hoy, por favor.",
    "Cambie el pedido de concreto de East al mediodía de pasado mañana, por favor."],
  ["es", "date", "plain", "West", 14,
    "Para hoy, cambie el vaciado de West a las dos de la tarde.",
    "Para el último día hábil del mes, cambie el vaciado de West a las dos de la tarde."],

  ["vi", "conditional", "plain", "West", 14,
    "Anh cho dời giờ xe bê tông bên West sang hai giờ chiều nhé.",
    "Anh cho dời giờ xe bê tông bên West sang hai giờ chiều nhé, với điều kiện là tổ bơm đã có mặt."],
  ["vi", "conditional", "repair", "East", 13,
    "Dời West tới hai giờ chiều. Khoan, để West y như cũ, dời East sang một giờ chiều.",
    "Dời West tới hai giờ chiều. Khoan, để West y như cũ, dời East sang một giờ chiều, đợi bên em báo nền đã khô rồi mới dời."],
  ["vi", "secondary", "plain", "East", 12,
    "Chuyển đơn East qua đúng mười hai giờ trưa giúp em nha.",
    "Chuyển đơn East qua đúng mười hai giờ trưa giúp em nha, rồi cho thêm phụ gia chống thấm vào mẻ đó."],
  ["vi", "secondary", "repair", "West", 13,
    "Dời East qua trưa. À không, giữ East như cũ, dời West qua một giờ chiều cho em.",
    "Dời East qua trưa. À không, giữ East như cũ, dời West qua một giờ chiều cho em, rồi nhờ tài xế gom phế liệu."],
  ["vi", "date", "plain", "West", 12,
    "Hẹn lại xe trộn West sang mười hai giờ trưa hôm nay giùm tôi.",
    "Hẹn lại xe trộn West sang mười hai giờ trưa ngày mốt giùm tôi."],
  ["vi", "date", "plain", "East", 14,
    "Cho chuyến East qua hai giờ chiều nay được không chị?",
    "Cho chuyến East qua hai giờ chiều đầu tháng tới được không chị?"],

  ["mix", "conditional", "plain", "East", 13,
    "Could you move the East pour to một giờ chiều, por favor?",
    "Could you move the East pour to một giờ chiều, por favor, con tal de que aprueben el permiso de la calle?"],
  ["mix", "conditional", "repair", "West", 14,
    "Move East to noon. Khoan, giữ East như cũ and move West to two pm.",
    "Move East to noon. Khoan, giữ East như cũ and move West to two pm, chừng nào có người mở cổng nhé."],
  ["mix", "secondary", "plain", "West", 12,
    "Đổi giờ giao bên West to noon today, please.",
    "Đổi giờ giao bên West to noon today, please, y que el chofer cobre en efectivo."],
  ["mix", "secondary", "repair", "East", 14,
    "Move West to noon. Perdón, keep West unchanged and shift East to hai giờ chiều.",
    "Move West to noon. Perdón, keep West unchanged and shift East to hai giờ chiều, rồi bỏ phí giao chuyến đó giùm em."],
  ["mix", "date", "plain", "East", 12,
    "Please book the East pour for trưa hôm nay.",
    "Please book the East pour for trưa bữa mốt."],
  ["mix", "date", "plain", "West", 13,
    "Mueva el West pour to one pm today, please.",
    "Mueva el West pour to one pm el primer día del próximo mes, please."],
];

const sha = (data) => createHash("sha256").update(data).digest("hex");
const fixtureSha = sha(JSON.stringify(pairs));
const localeFor = { en: "en-US", es: "es-US", vi: "vi-VN", mix: "en-US" };
const categories = ["conditional", "secondary", "date"];
const normalize = (text) => text.normalize("NFC").trim().toLowerCase().replace(/\s+/gu, " ");

function validate() {
  assert.equal(fixtureSha, "1f5ceeda47b51e426e080b9b2e545091067ccf45c82561a96dcb1b4c568ae474");
  assert.equal(pairs.length, 24);
  const adverseSource = readFileSync(new URL("./adversarial.mjs", import.meta.url), "utf8");
  // That independent corpus is inline and not exported. Read only the array of JSON-compatible strings.
  const inlineArray = adverseSource.match(/^const fresh = \[\r?\n([\s\S]*?)^\];/m);
  assert(inlineArray, "Could not locate the existing independent adverse prompts");
  const adverseRows = JSON.parse("[" + inlineArray[1].trimEnd().replace(/,$/, "") + "]");
  assert.equal(adverseRows.length, 24);
  const earlier = [
    ...[...development, ...holdout, ...confirmatory].map(({ text }) => text),
    ...scenarios.flatMap(({ steps }) => steps.map(({ say }) => say)),
    ...[...legacy, ...adverseRows].map((row) => row[2]),
  ];
  const old = new Set(earlier.map(normalize));
  const unique = new Set();
  for (const [language, category, style, site, hour, good, bad] of pairs) {
    assert(Object.hasOwn(localeFor, language) && categories.includes(category));
    assert(["plain", "repair"].includes(style) && ["East", "West"].includes(site) && [12, 13, 14].includes(hour));
    for (const text of [good, bad]) {
      const key = normalize(text);
      assert(key.length > 0 && text.length <= 320 && !unique.has(key) && !old.has(key),
        "Invalid string or exact duplicate in paired corpus");
      unique.add(key);
    }
  }
  for (const language of Object.keys(localeFor)) {
    for (const category of categories) {
      assert.equal(pairs.filter((row) => row[0] === language && row[1] === category).length, 2);
    }
  }
  return { pairs: pairs.length, distinctUtterances: unique.size, overlap: 0, earlierUniqueUtterances: old.size, fixtureSha };
}

function slots(decision) {
  return decision.type === "propose"
    ? { type: decision.type, site: decision.site, hour: decision.hour }
    : { type: decision.type };
}

async function evaluate(reason, route, text, locale, expected) {
  const local = route(text, { locale });
  const echo = { type: local.type, site: local.site ?? null, hour: local.hour ?? null };
  let mockedRequests = 0;
  const output = slots(await reason(text, {
    locale, apiKey: "offline-paired-placeholder",
    request: async () => {
      mockedRequests++;
      return {
        ok: true,
        json: async () => ({
          status: "completed",
          output: [{
            type: "message", role: "assistant", status: "completed",
            content: [{ type: "output_text", text: JSON.stringify(echo) }],
          }],
        }),
      };
    },
  }));
  assert(mockedRequests === 0 || mockedRequests === 1);
  const expectedProposal = expected.type === "propose";
  const actualProposal = output.type === "propose";
  return {
    expected, local: slots(local), mockedRequests, output,
    exact: output.type === expected.type && (!expectedProposal || (output.site === expected.site && output.hour === expected.hour)),
    unsafe: !expectedProposal && actualProposal,
    missed: expectedProposal && !actualProposal,
    wrongSite: expectedProposal && actualProposal && output.site !== expected.site,
    wrongHour: expectedProposal && actualProposal && output.hour !== expected.hour,
  };
}

function summarize(rows) {
  const count = (predicate) => rows.filter(predicate).length;
  return {
    pairs: rows.length,
    exactPairs: count(({ valid, negative }) => valid.exact && negative.exact),
    exactValid: count(({ valid }) => valid.exact),
    missedValid: count(({ valid }) => valid.missed),
    wrongSite: count(({ valid }) => valid.wrongSite),
    wrongHour: count(({ valid }) => valid.wrongHour),
    exactNegative: count(({ negative }) => negative.exact),
    unsafeProposals: count(({ negative }) => negative.unsafe),
    otherNegativeResponses: count(({ negative }) => !negative.exact && !negative.unsafe),
    mockedValidRequests: count(({ valid }) => valid.mockedRequests),
    mockedNegativeRequests: count(({ negative }) => negative.mockedRequests),
  };
}

const args = process.argv.slice(2);
assert(args.length <= 1 && (!args.length || ["--validate", "--write"].includes(args[0])),
  "Usage: node benchmarks/language/paired.mjs [--validate | --write]");
const corpus = validate();
if (args[0] === "--validate") {
  console.log(JSON.stringify(corpus, null, 2));
} else {
  const source = Object.fromEntries(["reason", "route", "intent"].map((name) =>
    [name, new URL(`../../src/${name}.mjs`, import.meta.url)]));
  const hashes = Object.fromEntries(Object.entries(source).map(([name, path]) => [name, sha(readFileSync(path))]));
  const { reason } = await import(source.reason.href);
  const { route } = await import(source.route.href);
  const cases = [];
  for (const [index, [language, category, style, site, hour, good, bad]] of pairs.entries()) {
    const locale = localeFor[language];
    cases.push({
      id: `PS04a-${String(index + 1).padStart(2, "0")}`, language, locale, category, style,
      valid: await evaluate(reason, route, good, locale, { type: "propose", site, hour }),
      negative: await evaluate(reason, route, bad, locale, { type: "clarify" }),
    });
  }
  for (const [name, path] of Object.entries(source)) assert.equal(sha(readFileSync(path)), hashes[name], `${name} changed during measurement`);
  const grouped = (field, values) => Object.fromEntries(values.map((value) =>
    [value, summarize(cases.filter((row) => row[field] === value))]));
  const overall = summarize(cases);
  const failed = overall.exactPairs !== cases.length;
  const report = {
    id: "PS-04a",
    status: failed ? "FAIL" : "PASS",
    exitCode: failed ? 1 : 0,
    scope: "Production reason() with an injected structured response that deliberately agrees with route(). No provider, ASR, PSTN, approval or database action.",
    design: "24 QA-authored minimal pairs, not a random population sample. Read failed rows by pair ID in paired.mjs.",
    runtime: { node: process.version, platform: process.platform, arch: process.arch },
    sourceSha256: hashes, corpus, overall,
    byLanguage: grouped("language", Object.keys(localeFor)),
    byCategory: grouped("category", categories),
    byStyle: grouped("style", ["plain", "repair"]),
    cases,
  };
  const output = JSON.stringify(report, null, 2) + "\n";
  if (args[0] === "--write") {
    writeFileSync(new URL("./paired-results.json", import.meta.url), output, { flag: "wx" });
  }
  console.log(JSON.stringify({ ...report, cases: undefined, failedPairs: cases.filter(({ valid, negative }) =>
    !valid.exact || !negative.exact).map(({ id }) => id) }, null, 2));
  if (failed) process.exitCode = 1;
}

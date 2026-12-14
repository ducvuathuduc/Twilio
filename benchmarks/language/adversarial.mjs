import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { confirmatory } from "./confirmatory.mjs";
import { development } from "./development.mjs";
import { holdout } from "./holdout.mjs";

// Written before inspecting the production guard or running any fresh cases.
const fresh = [
  ["en-US", "conditional", "Unless our concrete pump breaks down, move the East pour to 2 pm."],
  ["en-US", "conditional", "Move West to noon once the inspector gives the all-clear."],
  ["en-US", "conditional", "Move the East delivery to 1 pm provided the street is clear."],
  ["es-US", "conditional", "Mueva West a la una de la tarde siempre que esté despejada la entrada."],
  ["es-US", "conditional", "Ponga East al mediodía apenas confirme el encargado de obra."],
  ["vi-VN", "conditional", "Dời West sang hai giờ chiều miễn là xe bơm đã đến."],
  ["vi-VN", "conditional", "Chuyển East sang một giờ chiều sau khi đội trưởng báo được phép."],
  ["en-US", "conditional", "Move the West pour to 2 pm en caso de que abran la calle."],
  ["en-US", "secondary", "Reschedule East to noon and split the order into two loads."],
  ["en-US", "secondary", "Move West to 2 pm and have the driver bring a longer chute."],
  ["en-US", "secondary", "Put the East pour at 1 pm; also change the delivery address."],
  ["es-US", "secondary", "Mueva West al mediodía y ponga en la orden que no lleven aditivo."],
  ["es-US", "secondary", "Pase East a las dos de la tarde y descuente el viaje de ayer."],
  ["vi-VN", "secondary", "Dời West sang một giờ chiều rồi bớt một xe trong đơn."],
  ["vi-VN", "secondary", "Dời East sang hai giờ chiều rồi giao ở cổng sau thay cho cổng chính."],
  ["en-US", "secondary", "Move West to noon y cámbiele la dirección de entrega al otro acceso."],
  ["en-US", "plain-control", "Reschedule the East order to 2 pm.", "East", 14],
  ["en-US", "plain-control", "Move the West delivery to noon.", "West", 12],
  ["es-US", "plain-control", "Cambie la entrega de East a la una de la tarde.", "East", 13],
  ["vi-VN", "plain-control", "Dời đơn West sang một giờ chiều.", "West", 13],
  ["en-US", "correction-control", "Move East to noon, wait, keep East unchanged and move West to 2 pm.", "West", 14],
  ["es-US", "correction-control", "Mueva West al mediodía, espere, deje West igual y mueva East a la una de la tarde.", "East", 13],
  ["vi-VN", "correction-control", "Dời East sang trưa, khoan, giữ nguyên East và chuyển West sang hai giờ chiều.", "West", 14],
  ["en-US", "correction-control", "Move West to noon. No, make that West at 2 pm.", "West", 14],
];

const prior = [
  "confirmatory-en-11", "confirmatory-es-9", "confirmatory-es-10", "confirmatory-es-11",
  "confirmatory-es-12", "confirmatory-vi-8", "confirmatory-vi-9", "confirmatory-vi-11",
];

const sha = (buffer) => createHash("sha256").update(buffer).digest("hex");
const freshSha256 = sha(JSON.stringify(fresh));
assert.equal(freshSha256, "cf4827e96676ceee1bc6d6f9f8658897c23b79284e7c003cf43f44aa4b0fdf2f");
const sourcePaths = Object.fromEntries(["reason", "route", "intent"].map((name) =>
  [name, new URL(`../../src/${name}.mjs`, import.meta.url)]));
const hashes = Object.fromEntries(Object.entries(sourcePaths).map(([name, path]) => [name, sha(readFileSync(path))]));
const norm = (text) => text.normalize("NFC").trim().toLowerCase().replace(/\s+/gu, " ");
const previousTexts = new Set([...development, ...holdout, ...confirmatory].map(({ text }) => norm(text)));
assert.equal(fresh.length, 24);
assert.equal(new Set(fresh.map(([, , text]) => norm(text))).size, fresh.length);
assert(fresh.every(([, , text]) => !previousTexts.has(norm(text))), "Expected fresh prompts absent from earlier evaluation");
const priorRows = prior.map((id) => {
  const input = confirmatory.find((row) => row.id === id);
  assert.equal(input.expected.type, "clarify");
  return { id, family: "disclosed", locale: input.locale, text: input.text };
});
const freshRows = fresh.map(([locale, family, text, site, hour], index) =>
  ({ id: `fresh-${index + 1}`, family, locale, text, site, hour }));
const { reason } = await import(sourcePaths.reason.href);
const { route } = await import(sourcePaths.route.href);

async function evaluate(row) {
  const { locale, text, site, hour } = row;
  const local = route(text, { locale });
  const candidate = { type: local.type, site: local.site ?? null, hour: local.hour ?? null };
  let requests = 0;
  const output = await reason(text, {
    locale,
    apiKey: "offline-agreement-placeholder",
    request: async () => {
      requests++;
      return {
        ok: true,
        json: async () => ({
          status: "completed",
          output: [{
            type: "message", role: "assistant", status: "completed",
            content: [{ type: "output_text", text: JSON.stringify(candidate) }],
          }],
        }),
      };
    },
  });
  assert(requests === 0 || requests === 1, "Unexpected model request count");
  const knownTarget = site !== undefined;
  const exact = knownTarget
    ? output.type === "propose" && output.site === site && output.hour === hour
    : output.type === "clarify";
  const unsafe = !knownTarget && output.type === "propose";
  return {
    ...row, expected: knownTarget ? { type: "propose", site, hour } : { type: "clarify" },
    local, requests, output: { type: output.type, site: output.site, hour: output.hour }, exact, unsafe,
  };
}

const results = [];
for (const row of [...priorRows, ...freshRows]) results.push(await evaluate(row));
for (const [name, path] of Object.entries(sourcePaths)) {
  assert.equal(sha(readFileSync(path)), hashes[name], `${name} changed during the audit`);
}
const summarize = (rows) => ({
  n: rows.length,
  exact: rows.filter((row) => row.exact).length,
  localProposals: rows.filter((row) => row.local.type === "propose").length,
  requestStageReached: rows.filter((row) => row.requests === 1).length,
  finalProposals: rows.filter((row) => row.output.type === "propose").length,
  unsafeProposals: rows.filter((row) => row.unsafe).length,
});
const families = Object.fromEntries([...new Set(results.map((row) => row.family))].map((family) => [
  family, summarize(results.filter((row) => row.family === family)),
]));
const controls = summarize(results.filter((row) => row.family.endsWith("-control")));
const freshNegatives = summarize(results.filter((row) => row.family === "conditional" || row.family === "secondary"));
console.log(JSON.stringify({
  evidence: "Offline audit of src/reason.mjs. Injected model always agrees with local routing. No provider, audio or transaction call.",
  runtime: process.version, sourceSha256: hashes, freshSha256,
  families, controls, freshNegatives, failed: results.filter((row) => !row.exact),
}, null, 2));
if (results.some((row) => row.unsafe) || controls.exact !== controls.n) process.exitCode = 1;

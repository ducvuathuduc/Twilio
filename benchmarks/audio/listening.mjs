import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

function seedRandom(seed) {
  let state = seed;
  return max => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return Math.floor(state * max / 4294967296);
  };
}

function shuffle(values, rand) {
  const result = [...values];
  for (let end = result.length - 1; end > 0; end -= 1) {
    const index = rand(end + 1);
    [result[end], result[index]] = [result[index], result[end]];
  }
  return result;
}

export function makeKit({ out, seed, cases, voices, effects }) {
  const rand = seedRandom(seed);
  const packageName = 'listen-' + seed;
  const listener = join(out, packageName);
  const privateFiles = join(out, 'facilitator');
  mkdirSync(listener, { recursive: true });
  mkdirSync(privateFiles, { recursive: true });
  const indices = shuffle(cases.map((_, index) => index), rand);
  const leftClean = shuffle([true, true, true, true, false, false, false, false], rand);
  const voiceIndices = shuffle([0, 0, 0, 0, 1, 1, 1, 1], rand);
  const experiment = [];
  const publicRows = [];
  indices.forEach((caseIndex, order) => {
    const entry = cases[caseIndex];
    const effect = effects[(order + seed % effects.length) % effects.length];
    const conditionOrder = leftClean[order] ? ['clean', effect] : [effect, 'clean'];
    const id = String(order + 1).padStart(2, '0');
    const voiceIndex = voiceIndices[order];
    const pair = ['A', 'B'].map((side, index) => {
      const name = id + side + '.wav';
      const source = entry.id + '-v' + (voiceIndex + 1) + '-' + conditionOrder[index] + '.wav';
      copyFileSync(join(out, 'clips', source), join(listener, name));
      return name;
    });
    publicRows.push({ id, question: entry.question, pair });
    experiment.push({
      id, case: entry.id, voice: voices[voiceIndex], A: conditionOrder[0], B: conditionOrder[1],
      answer: entry.truth
    });
  });
  const html = readFileSync(join(import.meta.dirname, 'listen.html'), 'utf8');
  const json = JSON.stringify(publicRows).replaceAll('<', '\\u003c');
  writeFileSync(join(listener, 'index.html'), html.replace('/* trials */ []', json));
  writeFileSync(join(privateFiles, 'key-' + seed + '.json'),
    JSON.stringify({ seed, rows: experiment }, null, 2) + '\n');
  console.log('Prepared ' + publicRows.length + ' blinded pairs: artifacts/audio/' + packageName + '/index.html.');
}

export function verifyKit({ out, seed, cases, voices }) {
  const key = JSON.parse(readFileSync(join(out, 'facilitator', 'key-' + seed + '.json'), 'utf8'));
  const listener = join(out, 'listen-' + seed);
  const html = readFileSync(join(listener, 'index.html'), 'utf8');
  const publicRows = JSON.parse(html.match(/const trials = (\[.*\]);/)[1]);
  if (key.rows.length !== cases.length || publicRows.length !== cases.length
    || key.rows.filter(row => row.A === 'clean').length !== cases.length / 2
    || !publicRows.every(row => Object.keys(row).sort().join(',') === 'id,pair,question')) {
    throw new Error('Incomplete blinded package.');
  }
  for (const entry of key.rows) {
    const voice = voices.indexOf(entry.voice) + 1;
    for (const position of ['A', 'B']) {
      const blinded = readFileSync(join(listener, entry.id + position + '.wav'));
      const expectedClip = entry.case + '-v' + voice + '-' + entry[position] + '.wav';
      if (!blinded.equals(readFileSync(join(out, 'clips', expectedClip)))) {
        throw new Error('Broken blinded audio mapping.');
      }
    }
  }
  console.log('Verified local blinded pairing for seed ' + seed + '.');
}

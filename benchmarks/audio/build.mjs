import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { makeKit, verifyKit } from './listening.mjs';

const here = import.meta.dirname;
const out = join(here, '../../artifacts/audio');
const stems = join(out, 'stems');
const clips = join(out, 'clips');
const { voices, cases } = JSON.parse(readFileSync(join(here, 'fixtures.json'), 'utf8'));
const effects = ['phone', 'noise', 'fast'];
const sampleRate = 8000;
const sourceRate = 24000;
const bytesPerFrame = 160;
const frameMs = 20;
const jitter = [0, 7, -5, 5, -3, -6, 8, -5];

function command(program, args) {
  return execFileSync(program, args, { windowsHide: true, maxBuffer: 16 * 1024 * 1024, timeout: 120000 });
}

function ffmpeg(...args) {
  return command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', ...args]);
}

function writeJson(path, value) {
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
}

function waveInfo(path) {
  const result = JSON.parse(command('ffprobe', [
    '-v', 'error', '-select_streams', 'a:0', '-show_entries',
    'stream=codec_name,sample_rate,channels,duration', '-of', 'json', path
  ]).toString());
  const codec = result.streams[0];
  return { codec: codec.codec_name, hz: +codec.sample_rate, channels: codec.channels, seconds: +codec.duration };
}

function decodeSamples(path) {
  return ffmpeg('-i', path, '-ar', String(sampleRate), '-ac', '1', '-f', 's16le', '-');
}

function dbRatio(signal, reference) {
  return Number((10 * Math.log10(signal / reference)).toFixed(2));
}

function waveformStats(pcm, baseline = pcm) {
  const comparedSamples = Math.min(pcm.length, baseline.length) / 2;
  let energy = 0;
  let residual = 0;
  let refEnergy = 0;
  let clippedSamples = 0;
  for (let at = 0; at < pcm.length; at += 2) {
    const sample = pcm.readInt16LE(at);
    energy += sample * sample;
    if (Math.abs(sample) >= 32767) clippedSamples += 1;
    if (at < baseline.length) {
      const ref = baseline.readInt16LE(at);
      residual += (sample - ref) ** 2;
      refEnergy += ref * ref;
    }
  }
  return {
    rmsDbfs: dbRatio(energy / (pcm.length / 2), 32768 ** 2),
    clippedSamples, referenceToResidualDb: residual && refEnergy ? dbRatio(refEnergy, residual) : null,
    comparedSamples
  };
}

function synthesize() {
  if (process.platform !== 'win32') throw new Error('Synthesis requires Windows System.Speech desktop voices.');
  for (const path of [out, stems, clips]) mkdirSync(path, { recursive: true });
  const synthesis = [];
  for (const entry of cases) {
    voices.forEach((voice, index) => {
      const title = entry.id + '-v' + (index + 1);
      synthesis.push({ file: title + '-caller.wav', voice, segments: entry.caller });
      if (entry.agent) {
        synthesis.push({ file: title + '-agent.wav', voice: voices[1 - index], segments: entry.agent });
      }
    });
  }
  const manifest = join(stems, 'synthesis.json');
  writeJson(manifest, synthesis);
  try {
    command('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-File',
      join(here, 'speak.ps1'), '-Manifest', manifest, '-Directory', stems]);
  } catch (failure) {
    const diagnostics = failure.stderr?.toString().trim() || failure.message;
    throw new Error('Windows synthesis failed: ' + diagnostics);
  }
}

function cleanClip(entry, title) {
  const caller = join(stems, title + '-caller.wav');
  const clean = join(clips, title + '-clean.wav');
  const encode = ['-ac', '1', '-ar', String(sourceRate), '-c:a', 'pcm_s16le', clean];
  if (entry.agent) {
    const mix = '[0:a]volume=0.6[a];[1:a]adelay=' + entry.callerOffsetMs
      + ',volume=0.6[b];[a][b]amix=inputs=2:duration=longest:normalize=0';
    ffmpeg('-i', join(stems, title + '-agent.wav'), '-i', caller, '-filter_complex', mix, ...encode);
  } else {
    ffmpeg('-i', caller, '-af', 'volume=0.8', ...encode);
  }
  return clean;
}

function generate() {
  synthesize();
  const rows = [];
  for (const [caseOffset, entry] of cases.entries()) {
    for (const [voiceOffset, voice] of voices.entries()) {
      const title = entry.id + '-v' + (voiceOffset + 1);
      const clean = cleanClip(entry, title);
      const baseline = decodeSamples(clean);
      const cleanWave = waveInfo(clean);
      rows.push({
        case: entry.id, voice, variant: 'clean', file: title + '-clean.wav', ...cleanWave,
        ...waveformStats(baseline)
      });
      for (const condition of effects) {
        const tag = title + '-' + condition;
        const phone = join(clips, tag + '.wav');
        const wire = join(clips, tag + '.mulaw');
        const encode = ['-ar', String(sampleRate), '-ac', '1', '-c:a', 'pcm_mulaw', '-f', 'mulaw', wire];
        if (condition === 'noise') {
          const noiseSeed = 8149 + caseOffset * 2 + voiceOffset;
          const noise = 'anoisesrc=r=' + sourceRate + ':a=0.04:c=pink:s=' + noiseSeed;
          ffmpeg('-i', clean, '-f', 'lavfi', '-i', noise, '-filter_complex',
            '[0:a][1:a]amix=inputs=2:duration=first:normalize=0', ...encode);
        } else {
          const tempo = condition === 'fast' ? ['-af', 'atempo=1.18'] : [];
          ffmpeg('-i', clean, ...tempo, ...encode);
        }
        ffmpeg('-f', 'mulaw', '-ar', String(sampleRate), '-ac', '1', '-i', wire, '-c:a', 'pcm_s16le', phone);
        const pcm = decodeSamples(phone);
        const raw = readFileSync(wire);
        rows.push({
          case: entry.id, voice, variant: condition, file: tag + '.wav',
          ...waveInfo(phone), ...waveformStats(pcm, condition === 'fast' ? pcm : baseline),
          wireFile: tag + '.mulaw', wireBytes: raw.length, wireSha256: digest(raw),
          durationRatio: Number((raw.length / sampleRate / cleanWave.seconds).toFixed(4))
        });
      }
    }
  }
  writeJson(join(out, 'measurements.json'), {
    origin: 'Synthetic Windows System.Speech. Local conversion only.',
    ffmpeg: command('ffmpeg', ['-version']).toString().split(/\r?\n/)[0],
    platform: process.platform, node: process.version, rows
  });
  console.log('Generated ' + rows.length + ' WAV presentations, ' + (rows.length / 4 * 3)
    + ' headerless wire files and measurements.json.');
}

function timing() {
  const source = 'barge-in-v1-phone.mulaw';
  const audio = readFileSync(join(clips, source));
  const frameCount = Math.ceil(audio.length / bytesPerFrame);
  const lastPaddingBytes = frameCount * bytesPerFrame - audio.length;
  const frames = [];
  for (let index = 0; index < frameCount; index += 1) {
    const start = index * bytesPerFrame;
    const bytes = Buffer.alloc(bytesPerFrame, 0xff);
    audio.copy(bytes, 0, start, Math.min(start + bytesPerFrame, audio.length));
    frames.push({
      seq: index + 1, startMs: index * frameMs,
      arrivalMs: index * frameMs + jitter[index % jitter.length],
      payload: bytes.toString('base64')
    });
  }
  writeJson(join(out, 'timing-replay.json'), {
    origin: 'Synthetic arrival schedule, not measured from a network. No loss or reorder.',
    codec: 'audio/x-mulaw', sampleRate, channels: 1, bytesPerFrame, frameMs,
    source, sourceBytes: audio.length, lastPaddingBytes, frames
  });
}

function digest(raw) {
  return createHash('sha256').update(raw).digest('hex');
}

function verifyMedia() {
  const { rows } = JSON.parse(readFileSync(join(out, 'measurements.json'), 'utf8'));
  const expected = cases.length * voices.length * (effects.length + 1);
  if (rows.length !== expected || new Set(rows.map(row => row.file)).size !== expected) {
    throw new Error('Unexpected number of presentations.');
  }
  for (const row of rows) {
    const actual = waveInfo(join(clips, row.file));
    if (actual.codec !== 'pcm_s16le' || actual.hz !== (row.variant === 'clean' ? sourceRate : sampleRate)
      || actual.channels !== 1 || actual.seconds !== row.seconds || !row.seconds || row.clippedSamples) {
      throw new Error('Unexpected waveform for ' + row.file);
    }
    if (row.wireFile) {
      const raw = readFileSync(join(clips, row.wireFile));
      if (raw.length !== row.wireBytes || raw.subarray(0, 4).equals(Buffer.from('RIFF'))
        || Math.abs(raw.length / sampleRate - row.seconds) > 0.000126 || digest(raw) !== row.wireSha256) {
        throw new Error('Invalid wire payload for ' + row.file);
      }
      if (row.variant === 'fast' && !(row.durationRatio > 0.78 && row.durationRatio < 0.92)) {
        throw new Error('Unexpected speed perturbation for ' + row.file);
      }
      if (row.variant === 'noise') {
        const phone = rows.find(other => other.case === row.case && other.voice === row.voice && other.variant === 'phone');
        if (!phone || row.wireSha256 === phone.wireSha256 || !(row.referenceToResidualDb < phone.referenceToResidualDb)) {
          throw new Error('Missing noise perturbation for ' + row.file);
        }
      }
    }
  }
  const replay = JSON.parse(readFileSync(join(out, 'timing-replay.json'), 'utf8'));
  const parts = replay.frames.map((frame, index, all) => {
    const bytes = Buffer.from(frame.payload, 'base64');
    if (bytes.length !== bytesPerFrame || frame.seq !== index + 1 || frame.startMs !== index * frameMs
      || (index && all[index - 1].arrivalMs >= frame.arrivalMs)) throw new Error('Invalid replay frame.');
    return bytes;
  });
  const joined = Buffer.concat(parts);
  const source = readFileSync(join(clips, replay.source));
  if (!joined.subarray(0, replay.sourceBytes).equals(source)
    || joined.length - replay.sourceBytes !== replay.lastPaddingBytes
    || !joined.subarray(replay.sourceBytes).every(byte => byte === 0xff)) throw new Error('Broken frame replay.');
  console.log('Verified ' + rows.length + ' WAVs and ' + replay.frames.length + ' replay frames.');
}

const [mode = 'build', seedText = '20261214', ...extra] = process.argv.slice(2);
const seed = Number(seedText);
if (!['build', 'kit', 'verify'].includes(mode) || !/^\d+$/.test(seedText) || !Number.isSafeInteger(seed)
  || seed < 1 || seed > 0xffffffff || extra.length) {
  throw new Error('Usage: node benchmarks/audio/build.mjs [build|kit|verify] [positive uint32 seed]');
}
if (mode === 'build') {
  generate();
  timing();
}
const kit = { out, seed, cases, voices, effects };
if (mode !== 'verify') makeKit(kit);
verifyMedia();
verifyKit(kit);

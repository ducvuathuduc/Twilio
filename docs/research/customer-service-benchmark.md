# Customer service voice regression

## Matched voice runs · 24 December 2026, evening ICT

[Sanitized per-turn results](../evidence/voice/yardline-matched-dec24.json) retain the unsuccessful runs. These are development samples, not a held-out estimate.

* [Turn timing](../../harness/turn-latency.mjs) used a synthetic initial request and an explicit correction to an unapproved West draft. Each utterance used the same input audio with the responsive option off, on, on, off. All eight Lightsail turns yielded the correct proposal with zero receipt writes. From last detected speech to first enqueued audio, the four controls took 1081, 1074, 1097 and 1093 ms. With the option enabled they took 877, 867, 891 and 898 ms. These measurements exclude Twilio transport, caller playback and human ratings. The first local run required inference for all four corrections. After handling separated ASR punctuation, the next local run used no model requests, but its four enabled server timings were 1000–1038 ms.
* Three additional full catalog runs yielded 21, 22 and 24 correct out of 24. The last two both answered the original five misses correctly. Two bike questions fell back in the penultimate run. Each run synthesized fresh speech. The catalog checks cannot establish a reliable success rate for real callers. [Cartesia vocabulary prompting](https://docs.cartesia.ai/use-the-api/stt/keyterms) uses only allowlisted terms present in an assistant's approved questions.
* [Human speech](../../harness/human-speech.mjs) used 16 original recordings plus 18 paired mixes. Every variant used the same foreground gain within a group before conversion to 8 kHz mono µ-law. The nine matching [Google FLEURS](https://huggingface.co/datasets/google/fleurs) prompts had 22/239 token edits clean, 24/239 with a competing speaker and 26/239 with real [DEMAND kitchen noise](https://zenodo.org/records/1227121) at approximately +10 dB foreground RMS. Both datasets use CC BY 4.0. Scores use whitespace/punctuation-delimited NFC tokens, lowercased without number conversion. Vietnamese tokens are not segmented lexical words.
* Separate CC BY-SA 4.0 volunteer subsets from Google OpenSLR gave 4/37 edits in [Irish English](https://www.openslr.org/83/), 2/26 in [Chilean Spanish](https://www.openslr.org/71/) and 2/13 in [Colombian Spanish](https://www.openslr.org/72/). Only one speaker per regional subset. No regional labels for Vietnamese. The human tuples in the evidence are ID, condition, status, edits, reference tokens and SHA-256 of the telephone input.
* In a separate local packet replay with mock recognition, 34/34 clips interrupted queued playback. Four kitchen mixes cleared over 100 ms before estimated speech onset. Five turns reached the 12-second input cap. The gateway now discards those overlong turns and asks for a shorter request after quiet instead of terminating the session. Playback tuples are ID, condition, estimated onset ms, clear ms and overrun. These observations do not measure how soon the user stopped hearing audio.
* Repeating the first 200 ms at the estimated onset twice produced 13 edits in 186 reference tokens over eight completed cases. A ninth case failed, and a single separate retry timed out. These edits model an onset restart and do not represent naturally occurring stuttering.

### Paired vendor comparison

Vapi and Retell are unmeasured. The local licensed packet is in `artifacts/human-wave` with attribution, transcripts and checksums. Run `node harness/human-speech.mjs --manifest inputs.json --matched` to verify all 34 inputs without accessing a provider. A paid Yardline run replaces `--manifest` with `--live` and requires an unused output name. [The comparison tool](../../harness/compare-speech.mjs) creates blank score sheets with `node harness/compare-speech.mjs Vapi vapi-input.json` or `node harness/compare-speech.mjs Retell retell-input.json`. Feed only the identified audio to each system using the same codec, languages and settings. Record each returned transcript under `hypothesis` with status `ok`, or mark a transport failure `provider_error`. Score offline with `node harness/compare-speech.mjs score vapi-input.json`. Unrun or unmatched clips are rejected. The scorer does not initiate calls or implement vendor transport. Keep local credentials and transcripts outside Git.

## Earlier baseline

Run `node --test tests/customer-service.test.mjs`. The 24 December 2026 run used Node 22.23.5 with two invented businesses, an authenticated FAQ session, local phrase matching enabled and a replacement for the optional semantic matcher that always abstains. The test contains its transcripts and expected answers. It made zero calls to speech or model providers.

| Check | Observed | Layer |
| --- | --- | --- |
| Breakfast, guest parking and bike puncture questions in English, Vietnamese and Spanish | 9/9 correct saved replies | Authenticated FAQ session given a transcript |
| Uncertainty, compound requests, another business, unsupported qualification, booking, lost transcript and injected instructions | 9/9 configured fallbacks | Authenticated FAQ session with the abstaining matcher |
| Written stutters, regional wording, code-switching and slang | English 0/3 correct, Vietnamese 0/3, Spanish 0/3. All 9 used the configured fallback | Local phrase matching and exact lookup |
| Caller abandons breakfast or parking and issues a new question during pending lookup | 3/3 corrected replies. All 3 superseded lookups aborted and returned no stale reply | Injected interrupt or partial events |
| Quiet synthetic line noise while a reply is queued, then strong frames and a quiet tail | Noise alone produced zero recognition starts and zero clears. Strong frames caused one clear and one correct saved reply after the stub recognizer supplied its transcript | 8 kHz μ-law frame handling with stubbed STT and TTS |

The runner passed 25/25 tests and subtests. The difficult-wording probe tests that failures use the configured fallback and logs task success separately. Its green status includes nine unsuccessful answers. `KnowledgeSession` currently defaults to `en-US`, so the Vietnamese and Spanish results cover saved text answers. This run leaves language detection, pronunciation, held-out dialect generalization, intelligibility in crowd noise, acoustic stuttering, overlapping speakers, live semantic matching and PSTN behavior unmeasured.

## Follow-up on the same probes

After preserving Unicode and repairing word restarts, English improved from 0/3 to 1/3. Vietnamese and Spanish remained at 0/3. All eight remaining failures used the fallback. This is an in-sample comparison. The private Studio launch now pins one language per grant. It does not infer a caller's language. Approved answers and greetings stay in their original language.

The opt-in [live probe](../../harness/customer-service-voice.mjs) reads the first approved sample question from each of 12 industry and language combinations. It compares clean 8 kHz speech with a copy that loses 20 ms every 400 ms. Each pair shares one synthesized source. Run with explicit provider authorization and a fresh output name using `node --env-file=.env.local harness/customer-service-voice.mjs --live new-results.json`. Only aggregate measurements and per-case outcomes go to the ignored artifacts directory. The daily offline test never invokes this paid probe.

## Live provider check · December 24

[Per-case outcomes](../evidence/voice/customer-service-1224.json) cover retail returns, parcel tracking, hotel services and bicycle repair. Cartesia Sonic generated the synthetic prompts. Ink 2 transcribed English and Spanish. Ink Preview transcribed Vietnamese. This is a provider loopback using the Yardline matcher. It bypasses Twilio, handset permissions and real callers.

| Build | English | Vietnamese | Spanish | Fallbacks | Incorrect answers observed |
| --- | --- | --- | --- | --- | --- |
| Initial | 8/8 | 8/8 | 8/8 | 0 | 0 |
| With qualification checks | 8/8 | 4/8 | 7/8 | 5 | 0 |

The initial matcher could confuse repeated place names and strip unknown conditions such as an expired return. The deployed matcher preserves those distinctions and abstains on unknown qualifiers. Observed fallbacks affected both Vietnamese retail and parcel variants and clean Spanish retail. Each run synthesized fresh audio, so the score difference cannot be attributed solely to the code change. The five misses still count as unsuccessful calls. Only the first run invoked the optional model (four requests). No provider recordings were stored.

## Next controlled comparison

Use the same consented utterance for each system within a trial. Include unfamiliar names, multiple speakers, an interrupted correction and recovery after a dropped connection. Separate unsafe answers from unanswered questions. Measure time to the first correct audible response at the receiving end and successful completion without repeating context. For higher-risk actions, check the actual external record, including duplicates after reconnect. Keep the scripted prompts separate from the held-out human evaluation.

## What competitor documentation establishes

| Platform | Documented controls |
| --- | --- |
| Vapi | Automatic language detection depends on the transcriber and its mode. Denoising can use Krisp or experimental Fourier filtering. Interruption settings cover detection thresholds and acknowledgement phrases. [Multilingual support](https://docs.vapi.ai/customization/multilingual) · [Background speech denoising](https://docs.vapi.ai/documentation/assistants/conversation-behavior/background-speech-denoising) · [Voice pipeline](https://docs.vapi.ai/customization/voice-pipeline-configuration) |
| Retell AI | Agent settings expose interruption sensitivity and backchanneling. Background voice cancellation can reduce background speech and may also distort the intended speaker. [Basic settings](https://docs.retellai.com/build/single-multi-prompt/configure-basic-settings) · [Background speech and noise](https://docs.retellai.com/build/handle-background-noise) |
| ElevenLabs Agents | Conversation flow settings expose interruption and turn-taking controls. [Conversation flow](https://elevenlabs.io/docs/eleven-agents/customization/conversation-flow) |

These are configuration features. Comparative answer accuracy and interruption performance remain unmeasured. A matched evaluation requires the same approved answers and negative cases for every system, the same consented recordings across clean, noisy and overlapping conditions, and fixed vendor configurations. Score the correct answer, unsafe answer and fallback separately. For interrupted turns, record whether stale audio escaped and time from the correction to the first correct audio. Score ASR on the recordings independently so transcript errors and FAQ matching errors are distinguishable.

## December 24 · Extended timing, real speech and playback

[Measured outcomes and clip credits](../evidence/voice/yardline-cadence.json) cover separate experiments. The provider check used the staging host's region and production runtime code on a private, temporary practice desk. No PSTN leg, microphone recording, real order, employee or CRM task was involved.

### Dispatch timing

The [timing runner](../../harness/turn-latency.mjs) in extended mode synthesizes two English commands with Cartesia and replays each 16 times in packet time. The correction starts with a pending unapproved proposal. The sequence places four controls around three groups of four optimized trials per command. This repeats two clips and measures timing variation, not language breadth. The local command requires provider authorization and a fresh filename, for example `node --env-file=.env.local harness/turn-latency.mjs --live timing-dec24.json --extended`.

| Last detected voice to first chunk enqueued | Controls | Optimized |
| --- | ---: | ---: |
| Below 800 ms | 0/8 | 24/24 |
| Nearest-rank p50 | 1073 ms | 574 ms |
| Nearest-rank p95 | 1116 ms | 667 ms |
| Slowest | 1116 ms | 677 ms |

All 32 proposals were correct with no inference calls to the intent model. Optimization combines opening a TTS connection during speech with a [manual recognition flush](https://docs.cartesia.ai/use-the-api/stt/compare-endpoints) during a quiet period. A flush alone cannot approve anything. On resumed speech the adapter forwards held silence and the continuation on the same stream. The first transcript and a subsequent correction both survived a separate live two-part provider check. The STT tail measures remaining wait at the end of the turn. It can be zero when recognition finished earlier. The first enqueued audio can contain silence. Neither this metric nor a timer based on the end of an input file measures the listener's experience.

### Interruptions and accessible pacing

Run `node harness/caller-replay.mjs` with the source-checked local fixtures under artifacts/human-wave and artifacts/natural-stutter. The [packet replay](../../harness/caller-replay.mjs) checks real recorded inputs with mock recognition and virtual time. Using the same 100 ms early-clear tolerance, kitchen playback clears improved from four early cases to zero in nine pairs. Three Spanish clips still clear 47–59 ms early and three kitchen clips with estimated onset zero now take 300 ms. All 34 clips clear playback. Protected approvals are revoked immediately on detected activity, even when playback continues through likely rumble. A code heard after revocation is unusable. With trailing silence included, six of 34 clips reached the bounded 12-second limit. The handler drops the turn rather than authorizing a partial suffix.

Five spontaneous excerpts from the [AMI Meeting Corpus](https://groups.inf.ed.ac.uk/ami/download/) (AMI Consortium, Carletta et al., 2005, CC BY 4.0) include pauses and repetitions by two speakers. Three split into two turns at 600 ms, and all five remained intact at 1500 ms. Ink 2 produced five token edits across 69 reference tokens on separate whole-clip recognition. The sample does not have clinical stuttering annotations. The [CDLI speech dataset](https://huggingface.co/datasets/cdli/rwandan_english_nonstandard_speech_v1.0) requires approved access. Authenticated FAQ callers can press #3 to toggle longer pauses and #4 for slower replies in English, Vietnamese and Spanish.

### Regional Vietnamese and voice delivery

Six real, short Vietnamese recordings were replayed through both recognition models at 8 kHz mono µ-law. The three Northern pronunciations are credited to Grenouille vert and Vutuan202, Wikimedia Commons, CC BY-SA 3.0. The three Southern excerpts are U.S. Foreign Service Institute scripted dialogue from 1967. The evidence includes source URLs, processing notes and attribution. Ink Preview returned 2/14 edits on Northern transcripts and 5/25 on Southern. Ink Whisper returned 9/14 and 5/25. The vocabulary and recording conditions differ. These results cannot rank regions. No verified Central Vietnamese clips were available.

The shorter standard English dispatcher introduction lasted 6.00 s versus 6.96 s in a single paired test with Savannah. Public practice still uses its separate disclosures. Accelerating synthesis offered no consistent benefit, so the default pace and original approval code reading remain unchanged. No human preference panel was run.

## December 25 · Quick commands and regional phrasing

The earlier staging run completed 36/36 correct synthetic proposals with no intent model calls. Temporary SSH access was removed. Among 24 accelerated English trials, two returned signal under 500 ms. Nearest-rank p50/p95 from last detected speech to first signal were 522/549 ms versus 644/682 ms across eight concurrent-build controls. Two Vietnamese trials took 940/954 ms versus 936/1227 ms in controls. The [runner](../../harness/turn-latency.mjs) repeats the same synthesized phrases, so this cannot characterize handset latency or caller diversity. Raw local evidence lives in the ignored artifacts/yardline-staging/latency-quick2.json file.

The kitchen replay moved the three residual 300 ms clears to 380, 380 and 400 ms for estimated speech starts of 350, 347 and 359 ms. Approval invalidation remained immediate. The other 31 playback clear times were unchanged.

Offline follow-up added scoped Vietnamese meal-time questions with ambiguity and qualification controls. The previous difficult-wording exercise went from 1/9 to 2/9 saved replies. The remaining seven used fallback. This is in-sample transcript evidence. Unlike [Vapi language detection](https://docs.vapi.ai/customization/multilingual), this local change only matches words against approved answers. The new matcher is local only. Next check Vietnamese recognition and endpoint timing separately.

## Eight-industry evaluation · 25 December 2026

Run [the service suite](../../harness/service-eval.mjs) with `node harness/service-eval.mjs`. It tests eight industries in three languages across five scenarios in each of two lookup modes. In each mode, 24 saved questions and 24 interrupted corrections completed correctly, while 48 unsupported or cross-business questions used the configured fallback. All 24 new paraphrases also fell back with the abstaining model stub. They count as unanswered questions. The independent examples are now regression data. Do not copy them into training samples.

In the separate paid [speech probe](../../harness/customer-service-voice.mjs), 45/48 paired samples returned the intended answer and three fell back. Vietnamese retail missed on clean audio. Spanish education and home services missed with dropouts. No wrong saved answer was observed. This small test used one synthesized question per template and two audio conditions. It did not exercise a phone network or a human conversation. The raw local report is in `artifacts/industry-8-real.json`.

## 26 December · Multilingual support and duration tests

[Customer support duties](https://www.bls.gov/ooh/office-and-administrative-support/customer-service-representatives.htm) informed the complaint, escalation and account information examples. The browser suggests a category and requires a separate submission. No account data is disclosed by the guidance handler. A phone transfer requires its own verified route and caller confirmation. [OWASP LLM01](https://genai.owasp.org/llmrisk/llm01-prompt-injection/) informed the negative tests for untrusted instructions, output shape and privilege separation. The tests cover known examples and cannot rule out new input patterns.

The [offline replay](../../harness/long-care.mjs) exercised 24 sessions of 35 seconds and three of 22 minutes, 80 virtual minutes in total. The 384 scripted turns yielded 96 approved answers, 192 guidance responses, 48 fallbacks and 48 stale replies suppressed after interruptions. These are virtual 20 ms packets from eight recorded excerpts, with scripted recognition and stubbed playback. The longer run uses a test-only override of 64 turns. The deployed phone line remains bounded to 180 seconds and the application defaults to 16 turns.

The [paid telecom probe](../../harness/live-care.mjs) used Cartesia with synthetic Vietnamese speech and a local FAQ session. Run only with authorization via node --env-file=.env.local harness/live-care.mjs --live new-name.json. On 26 December five of five intents matched in 53.979 seconds. Last detected speech to enqueue was 1394, 1018, 1026, 946 and 1173 ms in order. The test sends no Twilio call, reads no customer record and makes no business write. It does not assess human listening quality. Local evidence is under artifacts/telecom-dec26.json and artifacts/long-care.json.

Acceptance for each new workflow requires tenant isolation, no action before confirmation, a negative example, independent state verification and separate measurements of fallback, wrong answers and correct answers. Retest long-call memory and disconnection recovery on a dedicated provider environment before increasing the public duration cap.

## Vietnamese speech checkpoints · 26 December

Use node --env-file=.env.local harness/live-industries.mjs --live new-results.json --paired --prepared only with speech authorization after preparing the public stock clips. This uses one synthesized input per industry, replays the same input for both conditions, and alternates order. It is a service loopback. The optimized condition includes early endpoint detection, preconnection and prepared audio where available. Measure both time to enqueue and routing correctness. Exclude fallback replies from successes without excluding them from the denominator. Refer to [Cartesia streaming semantics](https://docs.cartesia.ai/use-the-api/stt/compare-endpoints).

A request for staff was previously missed when Vietnamese recognition separated a final punctuation mark or changed a polite ending. The matching rule now trims after punctuation removal and accepts two additional closing particles only after a complete request. Negated and conditional utterances may not trigger that route. A second flush is bounded to an authenticated Vietnamese read-only session after a short resumption. Acknowledgment and input byte offsets must agree. The original long-pause option remains authoritative.

[Staging evidence for eight industries](../evidence/voice/yardline-care-8-vi.json) records the December 26 paired replay. All times are from last detected voice to first enqueued audio. Five of eight optimized turns were both correct and under 500 ms. The failures to meet the combined goal were retail at 603 ms, automotive at 770 ms and telecom at 705 ms with a fallback. The telecom control also fell back. Three new local file-based complaint probes routed correctly. They did not reproduce the failing audio and cannot establish its cause. The optimized server run preloaded public speech only in the isolated test process.

## English disfluency and noise · December 26

The [speech repair study](https://aclanthology.org/P04-1005/) motivates distinguishing a filled pause from a correction. [Deepgram’s engineering article](https://deepgram.com/blog/filler-words-speech-to-text-verbatim-vs-clean-output) explains the difference between verbatim and cleaned output. The English FAQ matcher uses a small set of bounded normalization rules. It accepts a unique approved wording only. It preserves a changed object, negation and policy qualifications. This does not diagnose speech conditions.

The [RNNoise paper](https://arxiv.org/abs/1709.08243) describes full-band enhancement. Twilio supplies [8 kHz mu-law frames](https://www.twilio.com/docs/voice/media-streams/websocket-messages). The implementation uses a [SpeexDSP WASM wrapper](https://github.com/sapphi-red/speex-preprocess-wasm) and 160-sample frames with optional SPEECH_DENOISE=speex. Each turn owns an isolated filter. A failure falls back to unchanged frames. Detection and authorization run first. Never delay invalidating authorization to wait for noise filtering. [LiveKit's documentation](https://docs.livekit.io/transport/media/noise-cancellation/) distinguishes background suppression and voice isolation. Do not equate this filter with speaker separation.

Across 27 licensed speech variants, aligned median SI-SDR improved from 10.23 to 13.48 dB with kitchen noise and from 9.69 to 9.91 dB with another speaker. The DSP adds a frame of delay. Recognition must be scored independently. The [paired runner](../../harness/english-noise.mjs) requires provider authorization and the local corpus. Its switch is off by default.

The public practice library now includes restaurant reservations, electronics repair and heating/cooling visits. Guidance reflects common support workflows described by [OpenTable](https://help.opentable.com/s/article/What-can-a-restaurant-help-me-with?language=en_US), [Apple Repair](https://support.apple.com/repair) and [Carrier](https://www.carrier.com/us/en/residential/hvac-resources/air-conditioners/ac-repair/). A template gives illustrative policies. It cannot authorize a refund, diagnose equipment, or change a real appointment.

## 26 December · English-first support checks

Verified [new evidence](../evidence/voice/service-english-vi-dec26.json) on the staging host with matched audio within each pair. Optimized response enqueue times were 403 ms for retail, 321 for logistics, 401 for bike repair, 402 for automotive, 481 for education, 362 for telecom, 360 for hotel and 361 for home services. All eight returned the intended outcome. Each result covers one synthesized phrase with prepared speech available. This is neither a tail latency estimate nor a measurement at the customer's telephone.

English recognition results are adverse. The stock control returned 4 token edits on 73 clean reference tokens, 5 with competing speech and 3 with kitchen noise. The SpeexDSP variant yielded 6, 13 and 7 respectively. Retain native browser noise control and keep server-side Speex disabled by default. Kitchen signal improvement alone did not translate to fewer transcription errors.

In a separate informal English probe, restaurant, hotel and device repair questions matched. The bike and air conditioning questions fell back, and the unsupported Sunday request was refused. Further synthetic audio exposed space-separated punctuation, an apostrophe split and a repeated opening. New regression tests exercise those transcripts including a Sunday and a free-service negative. These local text results do not prove generalization to real speakers.

## 29 December · English field audit

The [offline runner](../../harness/english-field.mjs) fixes 132 English scenarios across 11 industries. Its exact-answer path returned 86 correct answers or guidance messages, 22 intended refusals and 24 unresolved questions. The separate [topic confirmation tests](../../tests/topic-clarification.test.mjs) recovered 14 of 22 slang questions after complete playback and explicit affirmation. A clarification is a question and does not authorize a service action.

The earlier [Cartesia audio protocol](../../harness/english-audio.mjs) completed two runs on the same text labels with independent synthesized inputs. Before changes, 88 of 132 were correct, including 22 appropriate refusals. On retest 95 were correct, 14 were relevant clarification offers and 23 were unexpected fallbacks. All 22 interruption cases cleared queued audio. This does not prove the clarification was heard. The subsequent playback guard requires an exact matching mark before accepting a spoken yes. The audio runs predate this additional guard.

The [FFmpeg comparison](../../harness/noise-comparison.mjs) measured 22, 14 and 40 token edits on clean, kitchen and competing-speech conditions respectively, 239 reference tokens each. Historical controls had 22, 26 and 24 edits. The 25 ms filter delay and adverse competing speech outcome argue against global activation. English controls were repeated within the experiment. Other languages used earlier recordings with identical input hashes.

## English field replay on 29 December

Use the original baseline with `node --env-file=.env.local harness/english-audio.mjs --live new-report.json --prepared --follow-up --misses=english-132-retest-dec26.json` after paid inference approval. Omit the misses flag for a full run. The selected case IDs retain their original voice indices. The input audio is synthesized anew. The baseline hash identifies the selection. A simulated playback mark and a synthesized affirmative reply exercise the second turn. The runner retains a nonzero exit code for any first-turn miss even when the follow-up resolves it.

In the first 132-case replay, 109 first replies were correct, 21 were relevant clarification questions and two fell back. A later run had 108 correct, 22 clarifications resolved and two fallbacks (retail and HVAC). The latter run measured 609 ms median and 858 ms p95 to the first outbound signal, excluding network playout. The dedicated historical miss set subsequently returned 15 direct replies and 22 correct answers after confirmation across 37 cases. A separate HVAC probe reproduced inconsistent recognition of a split acronym. These are independent synthetic trials. The benchmark does not establish a sustained success rate or handset latency.

The final full replay on commit `6ac9f9c` returned 110 correct first responses (including expected refusals) and 22 relevant clarifications, all resolved after a simulated mark and a synthesized confirmation. The strict first-turn check still exits 1. All 22 interruption trials cleared playback. The first signal reached the local outbound queue in under 500 ms on 32/132 trials, with median 607 ms and p95 789 ms. The prior baseline measured 779 ms and 971 ms respectively. These results include prepared stock audio and newly synthesized inputs, so the timing change cannot be attributed to endpointing alone. No handset measurement was available.

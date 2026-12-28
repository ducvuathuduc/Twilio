# Vapi workspace reference for Yardline

Reviewed December 24, 2026. Reviewed 48 distinct Vapi desktop captures from Mobbin searches and eight flows. The flow review covers opening the screens, creating a number or key, creating a squad and configuring a handoff. The layout findings come from the images. The reviewed Vapi workspace uses a dark theme. Yardline uses its own light console, wordmark, copy and dispatch roles. Measurements below exclude Mobbin's footer and describe the reference, in screenshot pixels.

## Phone Numbers

| State | Reference and observed interaction | Yardline behavior |
|---|---|---|
| Empty or add | Empty state explains how numbers connect to assistants. Create opens a chooser for provisioned numbers, provider imports or SIP. After submission a new row shows activation status. [Create flow](https://mobbin.com/flows/823a10dd-c71f-4660-b1a8-c26824f714bb) | List the authenticated Twilio account's existing voice-capable numbers and give an actionable empty or credential-error state. The account's Twilio Console handles buying or releasing numbers. |
| Browse and select | Global rail 318 px and number list 356 px at 1920 px wide. Search sits above the list. Selected row shows a number and provider label. Detail title and save action form a roughly 110 px header. [Number settings](https://mobbin.com/screens/5ea9eb1c-22c7-46e5-b362-e0aa8d7c1a8a) | Reuse Yardline navigation. Use a searchable number list and a responsive detail panel with the assigned routing and readback. |
| Route inbound | Details include a friendly name, provider and server settings. Inbound settings contain assistant, squad, workflow and fallback fields. Auth settings are grouped separately. [Server and inbound settings](https://mobbin.com/screens/c35da323-43e9-44f6-b318-1b99f2ae8ee7) | Show the route Twilio reports, the proposed Yardline signed callback and whether they match. Retain account-scoped ownership checks and give the operator the current target before any bind action. A TwiML Application or SIP trunk can take precedence. [Twilio IncomingPhoneNumber](https://www.twilio.com/docs/phone-numbers/api/incomingphonenumber-resource) |
| Outbound | Single-call and CSV batch options sit in a separate panel, with assignment selectors and make or schedule actions. [Outbound panel](https://mobbin.com/screens/887707d6-8084-4fff-ab21-0123bd8c7a2f) | Inbound testing is the contest path. Single-outbound, scheduled and bulk campaigns need separate consent, spend and abuse controls. |

Mobbin showed the provider chooser. Vapi's guide documents the subsequent Twilio import form, which takes an E.164 number, Account SID, Auth Token, label and optional SMS toggle. Yardline's private console can read the server's configured account and display its numbers without passing the Auth Token through the UI. [Vapi import guide](https://docs.vapi.ai/phone-numbers/import-twilio/)

## API Keys

The reference uses a single main column. At 1920 px wide, a roughly 66 px header sits above a centered column 1137 px wide. Server and client credentials have separate section headers and add actions. Rows show names, masked values and right-aligned actions. The client key flow has a name form, origin and assistant restrictions, then a success screen with a copy action. [Keys index](https://mobbin.com/screens/2643a442-d170-4d50-9d50-7a06046c8027) · [Create key flow](https://mobbin.com/flows/c82410df-faf1-48d9-a258-a2e7561e4020)

For Yardline, list each Twilio credential's name and key SID, create with a descriptive name, show the issued secret once, and give revoke its own confirmation. Keep the gateway Auth Token separate from the generated API key. Twilio Standard keys are server credentials. Restricted keys are a separate key type with resource permissions. The console should label the type it issues, avoid showing secrets in lists, and omit the Vapi browser-origin controls unless Yardline implements a separate short-lived browser credential. [Twilio API authentication](https://www.twilio.com/docs/usage/requests-to-twilio) · [Twilio restricted keys](https://www.twilio.com/docs/iam/api-keys/restricted-api-keys)

## Squads and handoffs

| State | Mobbin evidence | Yardline behavior |
|---|---|---|
| Index and creation | The empty state has one focused creation action. The dialog asks for a squad name and first assistant. Existing squads show member count and dates. [Squad index](https://mobbin.com/screens/0ef3ed7b-83c6-4fab-a22c-f1c113d4324c) · [Creation flow](https://mobbin.com/flows/f3c957d6-3e68-42a2-921a-18c8e103405c) | Open a ready-mix dispatch squad with explicit specialist roles. Keep the entry role visible when inspecting it. |
| Inspect the squad | Title, call and save controls sit above the canvas. A start node anchors the flow. Cards show the assistant and handoff tools. The configuration pane occupies up to roughly 812 px of the 1920 px capture. [Squad configuration](https://mobbin.com/screens/f28d3fea-0c60-46c7-91b4-4e921d4576b0) | Use a Yardline routing map and a role inspector. Display scope, typed inputs and outputs, configured routes and server-backed active state. Stack the map and inspector on narrow screens. |
| Configure a handoff | Pick a second assistant, connect source and destination, inspect the edge, choose what context to pass, optionally define variable extraction and save. Draft and saved states are distinct. [Handoff flow](https://mobbin.com/flows/ecfaaada-8da3-4515-b028-2ff03127461e) | Separate scheduling, read-only delivery lookup and receipt recovery. Pass only the fields a destination needs. Keep permission, pending approval and ledger commit in the authoritative transaction state. Give handoff an observable redacted event. |

Vapi supports routing between specialized assistants on one call and selects the message history and variables made available after each handoff. Yardline's equivalent should preserve the same voice session while switching the eligible route and tools. Test correction and stale approval across the handoff, with an untouched neighbor order and an exact receipt after a dropped line. [Vapi Squads](https://docs.vapi.ai/squads) · [Context and variables](https://docs.vapi.ai/squads/handoff/context-and-variables)

## Other visible workspace gaps

For the local monitoring screens, the [rules list](https://mobbin.com/screens/1965682c-0c4e-4146-a0fb-864ad2eabf2d), [issue summary](https://mobbin.com/screens/9afecd03-c74c-41b9-b1f3-a4eee7089c21) and [notification states](https://mobbin.com/screens/11c47656-18e9-43f0-9856-95d86f3b465a) informed the tabs, filters, status labels and detail dialog. Local rules evaluate measured timing and failure events. The in-app inbox sends no outbound messages.

The local workspace update adapts [organization settings](https://mobbin.com/screens/730db7ad-8fd3-4d20-9434-bb35732a746e), [member roles](https://mobbin.com/screens/eea02e6a-006f-4a3e-86ee-3a1c275c60c4) and [access activity](https://mobbin.com/screens/d7c848ea-9078-46ef-b2b8-444f98b56256) to a local token directory. No invitations are emailed. The [latency view](https://mobbin.com/screens/3cafda24-5720-467a-a94a-bfeeba0a6ed3) informed the stacked bar, stage values and individual reply breakdown. Yardline measures server-side stages without storing recordings.

The routing update uses [number assignment](https://mobbin.com/screens/5ea9eb1c-22c7-46e5-b362-e0aa8d7c1a8a), [squad selection](https://mobbin.com/screens/c35da323-43e9-44f6-b318-1b99f2ae8ee7) and [transfer destination](https://mobbin.com/screens/3b5a674a-174c-4ee5-bb67-4c6543ba449e) as controls references. The operator pins a published revision. A separate deployment step protects the live line. The Activity view adapts [call filters](https://mobbin.com/screens/be0791a6-20e6-478f-8c7e-a9de61dd3d98), [details](https://mobbin.com/screens/b8729b4f-d389-40a9-b865-6937d66f6afe), [metrics](https://mobbin.com/screens/cfa4fd8b-49f3-44e3-ab78-b671cacb9364) and [provider cards](https://mobbin.com/screens/f89613a7-c22c-4482-b0bc-a4827d3b9c69) for the current local studio session. No recording or raw transcript is stored there.

The second Mobbin pass covered the [empty library](https://mobbin.com/screens/b2f78e0b-08a6-4794-ae56-37683b4ea7a0), [selected file](https://mobbin.com/screens/cb22f69f-9724-4166-9a64-b36608f71e00), [copy feedback](https://mobbin.com/screens/e48497ec-4f29-4e1b-8977-c113ed9e908f), [upload completion](https://mobbin.com/screens/4cd8e40f-70f8-4c6b-8d98-0043c573ea40) and [upload progress](https://mobbin.com/screens/bfd65f9b-8162-4d65-b595-af14d2af47ce). The private Files view combines a searchable list, upload target and selected document inspector. It accepts structured CSV and JSON and previews changes before writing a new revision. The editor keeps its draft separate from the version being tested. The 170 ms control transitions and 180 ms entry reveal are Yardline choices. Still images cannot establish original timing.

The [Vapi query tool](https://docs.vapi.ai/knowledge-base/using-query-tool), [Vapi versioning](https://docs.vapi.ai/assistants/versioning) and [ElevenLabs knowledge base](https://elevenlabs.io/docs/eleven-agents/customization/knowledge-base) informed retrieval and restoration. Yardline selects an approved answer within a single profile. There is no unstructured PDF index, crawler or multi-tenant document service. The API key manager also checks its local record of issued keys before allowing revocation.

Compared the observed navigation and selected screens with the existing public workspace routes and private operator console before this iteration.

| Surface | Existing Yardline behavior | Remaining functionality for parity in scope |
|---|---|---|
| [Assistants](https://mobbin.com/screens/f6b03c24-1c95-4e8f-b8c9-1260b1583121) | Eight settings tabs and tab-local voice presets. The local handset can use a selected voice. | Persistent release versions, permissions and rollback for runtime configuration. |
| [Composer](https://mobbin.com/flows/2324f10f-5ab8-412b-be37-80998cabc376) | Scripted chat and simulator. | Tool-backed debugging with recorded inputs and outputs. Composer can also trigger outbound actions, which requires separate authorization. |
| [Test suites and runs](https://mobbin.com/screens/93519d78-a057-4a5d-8f66-02d9368a7c98) | Thirty deterministic cases, replay and JSON export. | Persistent run history with version, pass/fail, reason and a path to the failing call evidence. |
| [Notifiers](https://mobbin.com/screens/8d3be7ad-4bb5-4c0e-a5b5-ae77de8a8f17) | Monitors threshold recorded synthesis samples. | Route a verified live alert to an approved destination with deduplication, delivery status and suppression. |
| [Organization Settings](https://mobbin.com/screens/ff6fbd82-67c6-4ec3-92b6-59b7d0fc2104) and [Members](https://mobbin.com/screens/fc3fb8ff-2f3d-47a6-ab0b-f78031f5825e) | One private operator token and one synthetic desk. | Tenant boundaries, own identities and roles, invitations, provider credential rotation and audit. |
| [Compliance controls](https://mobbin.com/screens/ff96dbc5-35c7-43a1-ad3b-79caa51cc0b4) | Safeguards documentation and guarded write protocol. | Formal retention, consent and role controls matched to the actual deployment, plus policy tests before making any compliance claims. |

Existing route coverage also includes Tools, Voice Library, Workflows, Evaluations, Issues, Boards, Call Logs, Chat Logs, Session Logs and Structured Outputs. These public routes operate on sample data. Replay, receipts and the dispatch desk remain specific to Yardline's handoff and recovery case. [Prior Mobbin comparison](competitors.md#yardline--tham-chiếu-vapi-nền-sáng) · [Private operator contract](../../operations/console.md)

## Private workspace additions · 25 December 2026

[Boards](https://mobbin.com/screens/e8d3fb29-0c4f-4e29-ba89-f42905003c85), [Metrics](https://mobbin.com/screens/fbd362c9-f7fe-46a4-a8cf-bc676e25ffdc), [Issues](https://mobbin.com/screens/9afecd03-c74c-41b9-b1f3-a4eee7089c21) and [Assistants](https://mobbin.com/screens/f6b03c24-1c95-4e8f-b8c9-1260b1583121) informed the dashboard, compact status counts, filter controls and editor hierarchy. Yardline keeps a light palette. Service cases and the multilingual template picker are Yardline-specific workflows. The Mobbin searches are targeted samples and do not establish full UI parity.

## Tools and staff handoff

The [Vapi Tools library](https://mobbin.com/screens/c5a2dce1-f1ff-442c-b441-55facbfa957c), [assistant controls](https://mobbin.com/screens/e67af54c-84e2-49fc-bfc6-bf33861d67de) and [handoff settings](https://mobbin.com/screens/1aa306d7-1f46-47e3-81e7-e53bf9428fc3) informed the searchable tool list, readiness filters and configuration links. The private operator reviews schedule changes and refund requests on the case itself. The inbound browser phone uses a separate scoped credential.

## 25 December · Studio navigation and delivery

The Mobbin [handoff sequence](https://mobbin.com/flows/ecfaaada-8da3-4515-b028-2ff03127461e) and [tool creation sequence](https://mobbin.com/flows/73b99367-e803-4f7b-b4df-5f795da821c3) provide static screen states. The private Studio uses a compact navigation rail, searchable actions, split tool details and an assistant section bar. The light theme, local Inter font and Yardline identity remain deliberate choices. The squad graph adds zoom, expansion and selection transitions. Frame timing, proprietary typeface and exact visual identity are unverified.

Eight cold Edge contexts per build at 1512 × 945, with 45 ms emulated latency and 500,000 bytes/s download, opened the private management page with the Tools fragment. Median load event fell from 947.55 to 260 ms. Median elapsed time through synthetic login and first visible tool fell from 1253.35 to 572.9 ms. Startup requests fell from 31 to 5 and transferred bytes from 315265 to 47181. Median post-GC JavaScript heap at unlock fell from 875156 to 794932 bytes. This is not browser RSS, a public homepage measurement or voice latency. The Tools test used a temporary loopback workspace. Results include lazy view loading, compression and font preload. Raw traces are in the ignored local artifacts/yardline-checks/perf-before.json and perf-final.json.

## 26 December · Monochrome Studio

New private views include [Composer](https://mobbin.com/screens/263ee526-4e19-4751-ba0e-f932b876b244), [Voice Library](https://mobbin.com/screens/f3261806-6c72-4292-90c4-ab29c7bb8949), [Evals](https://mobbin.com/screens/de2ecd9a-738a-4333-b90b-3ce43a12ed14), Chat Logs, Session Logs and [Structured Outputs](https://mobbin.com/screens/618fdc52-9dcf-4b63-810b-6d767fba804e). Mobbin provided web screenshots. An iOS search did not yield a Vapi reference. Composer uses local approved responses, without arbitrary tool execution. Its thread text stays in the open view. Chat Logs contains only recent outcome metadata. Session Logs uses browser call counters. Structured Outputs downloads selected approved case fields rather than unrestricted model extraction. The design uses local Inter and Manrope with monochrome controls. Exact mobile, font and motion parity remains unverified.

## Workflows · 26 December

The [Vapi Workflows web reference](https://mobbin.com/screens/f7a20299-95b1-49c0-936c-12d4584c107e) informed a monochrome routing preview. The private Studio now has 25 navigable views. Workflows uses the saved assistant and an authenticated local Composer request. It displays approved FAQ, service guidance or fallback. It cannot publish arbitrary executable steps. No iOS reference was verified.

## Quality Analytics and Vietnamese voice QA

Quality Analytics combines the current workspace's recent browser calls, offline evaluations and service case summaries. Filters change the sampled population. A passed fixture is independent of a completed service action. The page follows the [Vapi Metrics](https://mobbin.com/screens/fbd362c9-f7fe-46a4-a8cf-bc676e25ffdc) and [Call Logs](https://mobbin.com/screens/fe07a1db-3fb1-45ed-ba5e-54aecdc9aed7) web references, adapted to Yardline's light mint controls. Desktop and mobile navigation were checked on 26 routes.

## Studio comparison on 29 December

Compared [Assistants](https://mobbin.com/screens/f6b03c24-1c95-4e8f-b8c9-1260b1583121) and the Metrics reference above with the private Studio. Adjusted the assistant picker, voice controls and tool detail navigation. Connections and Privacy bring the total to 28 routes. Browser checks at 1512 and 390 pixels cover navigation and overflow. The mobile layout is a Yardline adaptation. No native Vapi iOS capture was available for a pixel comparison.

## Call review

[Call detail](https://mobbin.com/screens/007a4823-5c3d-4016-b2d1-8637a49cb015) and [Logs](https://mobbin.com/screens/d7c848ea-9078-46ef-b2b8-444f98b56256) informed the inspector in Call logs. Overview, Timeline and Latency use local browser events. Filters separate session, speech and service events. The timeline keeps at most 100 events per call, including the terminal event. No recordings or transcript text are added. The comparison covered desktop and a 390-pixel Yardline adaptation.

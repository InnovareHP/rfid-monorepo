# Aircall integration plan

Status: draft, not started. Source docs: https://developer.aircall.io/

## Goal

1. An org owner connects Aircall with an API ID and token.
2. Only once connected, the owner links each member to their Aircall user. Aircall line assignment itself stays in Aircall.
3. Linked members call from inside our app using Aircall's embedded Workspace, so the UI is Aircall's own.
4. After every call, a prompt asks whether the caller consented and whether to save the recording. Only "yes" downloads the MP3 into our S3.

## Aircall building blocks we use

| Need | Aircall feature |
| --- | --- |
| Dialer UI | `aircall-everywhere` v2 SDK (`AircallWorkspace`), an iframe of `workspace.aircall.io`. v1 (Phone) is deprecated. |
| Click to call | `workspace.send('dial_number', { phone_number })` |
| Call lifecycle in the browser | events `outgoing_call {from,to,call_id}`, `incoming_call {from,to,call_id}`, `outgoing_answered`, `call_end_ringtone {answer_status,call_id}`, `call_ended {duration,call_id}` |
| Source of truth after the call | webhook `call.ended` (about 30s after hang-up), `call.comm_assets_generated` when the recording is ready |
| Recording file | `call.recording` (valid 1h), `call.recording_short_url` (valid 3h) |
| Declined consent | `POST /v1/calls/:id/pause_recording` during the call, `DELETE /v1/calls/:id/recording` after |
| Accounts | `GET /v1/users` and `GET /v1/numbers` (number has a read-only `users` list), `GET /v1/numbers/:id` |
| Recording on/off per line | `live_recording_activated` on the Number, set via `PUT /v1/numbers/:id` |
| Webhook setup | `POST /v1/webhooks { custom_name, url, events }`, response carries `webhook.token` |
| Limits | 120 requests per minute per company |

Aircall has no API to assign a user to a number. Line assignment is done by the Aircall admin in the Aircall dashboard; we only read it.

## Phase 0 - prerequisites (no code)

- Signed BAA with Aircall and the plan that covers HIPAA. Recordings are PHI.
- Legal sign-off on consent wording and the default when consent is unknown (two-party consent states).
- Aircall test account with recording enabled on one line.
- Approve one new dependency: `aircall-everywhere` (official SDK; the alternative is reimplementing its postMessage protocol by hand).
- Confirm against a live payload: exact event name `call.comm_assets_generated`, where the webhook token appears in the body, retry behaviour.

## Phase 1 - connection (apps/api)

Schema, new file `prisma/models/aircall.prisma`, schema `board_schema`:

```prisma
model AircallIntegration {
  id               String   @id @default(uuid())
  createdAt        DateTime @default(now()) @db.Timestamptz(3)
  updatedAt        DateTime @updatedAt @db.Timestamptz(3)
  organizationId   String   @unique
  apiId            String   // encrypted
  apiToken         String   // encrypted
  webhookId        Int
  webhookTokenHash String   @unique
  connectedBy      String
}
```

Module `src/api/aircall/` (module, controller, service, `dto/`), client in `src/lib/aircall/aircall.ts` (Basic auth fetch wrapper, rate-limit aware).

Endpoints, owner only:
- `POST /api/aircall/connect { apiId, apiToken }` - validate with a cheap authenticated call, create the webhook for `call.ended` and `call.comm_assets_generated`, store encrypted credentials and the hashed webhook token.
- `DELETE /api/aircall/connect` - delete the webhook in Aircall, delete the row and all user links.
- `GET /api/aircall/status` - connected or not, never returns credentials.

Frontend: new Aircall card on the existing `integrations` page (`components/integrations/`).

## Phase 2 - member to Aircall user linking

Visible only when the org is connected.

```prisma
model AircallUserLink {
  id             String @id @default(uuid())
  organizationId String
  userId         String // our user
  aircallUserId  Int
  @@unique([organizationId, userId])
  @@unique([organizationId, aircallUserId])
}
```

- `GET /api/aircall/users` - Aircall users with their lines (from `GET /v1/numbers`), plus our members and the current links. Auto-suggest matches by email.
- `PUT /api/aircall/links { userId, aircallUserId | null }` - owner only.
- `GET /api/aircall/me` - whether the current member is linked; drives whether the dialer renders at all.
- Settings table: member, Aircall user dropdown, the lines they have in Aircall (read only), plus a warning on lines where recording is off.

## Phase 3 - embedded dialer (apps/fe)

- `hooks/use-aircall-workspace.ts` - creates one `AircallWorkspace` instance, loaded lazily with `await import()`, exposes `dial(phone, recordId)` and the event stream.
- `components/aircall/dialer-dock.tsx` - collapsible panel mounted once in `_team.tsx`, so a call survives route changes. Rendered only when the org is connected and `/aircall/me` says linked. Size preset `big` (666x376) on desktop; full-width sheet on mobile.
- The agent signs in inside the iframe with their own Aircall account (Aircall's login, not ours).
- PHONE cells in `reusable-table/editable-cell.tsx` get a call button when the dialer is available: `dial(value, recordId)`.
- On `outgoing_call` the FE posts `POST /api/aircall/calls { callId, recordId }` so outbound calls link to the record without phone matching.
- On `incoming_call` the FE posts `{ callId }` only; the backend matches `from` to a record later.

## Phase 4 - consent prompt

On `call_ended`, the dock opens a shadcn `Dialog` with a react-hook-form + Zod form:

- Record (prefilled for outbound, a picker for inbound when the backend found none or several)
- Caller consented to recording: Yes / No
- Save recording to this record: enabled only when consent is Yes
- Optional note

Submit `POST /api/aircall/calls/:callId/decision`. If the agent closes it, the call stays in a "pending decision" list on the follow-ups page until decided or expired.

Optional, during the call: a "Caller declined" button calls `pause_recording` immediately so nothing is recorded from that point.

## Phase 5 - webhook and recording pipeline (apps/api)

```prisma
enum CallConsent { PENDING GRANTED DECLINED }

model CallLog {
  id               String      @id @default(uuid())
  createdAt        DateTime    @default(now()) @db.Timestamptz(3)
  organizationId   String
  aircallCallId    BigInt      @unique
  recordId         String?
  activityId       String?     @unique
  handledBy        String?     // our user, via AircallUserLink
  direction        String
  phoneNumber      String      // encrypted
  answered         Boolean
  durationSec      Int
  consent          CallConsent @default(PENDING)
  recordingKey     String?     // S3 key
  decidedAt        DateTime?   @db.Timestamptz(3)
}
```

- `POST /api/aircall/webhook` - public, no session. Hash the body token, find the integration, reject on mismatch (timing-safe), upsert `CallLog` by `aircallCallId`, enqueue, return 200. Nothing else inline.
- New queue `AIRCALL` in `queue.constants.ts`, processor `aircall.processor.ts`:
  1. Fetch `GET /v1/calls/:id` with the org's credentials (fresh signed URL, and proof the call belongs to that account).
  2. No `recordId` yet: normalize `raw_digits` to E.164 and match PHONE values in the org.
  3. `consent = PENDING`: re-enqueue with backoff; give up at about 2.5h (short URL window) and treat as DECLINED.
  4. `GRANTED`: stream the MP3 to `org/<orgId>/calls/<callId>.mp3` in `S3_UPLOADS_BUCKET` with SSE, set `recordingKey`.
  5. `DECLINED`: `DELETE /v1/calls/:id/recording` in Aircall, store nothing.
  6. Always create or update an `Activity` of type `CALL` on the record and write the audit entry.
- The decision endpoint validates the call belongs to the org (`CallLog.organizationId`) and the record belongs to the org before accepting a browser-sent `recordId`.

Phone matching: `FieldValue.value` is encrypted with a random IV, so add a keyed blind index for PHONE values (E.164 then HMAC, same approach as `recordNameHash`) plus a backfill script. Without it each webhook decrypts every phone value in the org.

## Phase 6 - playback

- `GET /api/aircall/calls/:id/recording` - org-scoped, role-gated, returns a 5-minute presigned S3 URL, audited.
- Activity tab (`components/master-list/activity-tab.tsx`) shows CALL entries with direction, duration, agent, consent badge and an `<audio>` player when a recording exists.
- Deleting a record or an owner "delete recording" action removes the S3 object.

## Phase 7 - verification

- `pnpm build:api`, `pnpm build:fe`, `pnpm lint`.
- Integration test for webhook token rejection, cross-org call id rejection, idempotent duplicate webhook.
- Manual pass on the Aircall test account: outbound from a record, inbound matched, inbound unmatched, consent yes, consent no (recording gone in Aircall), prompt dismissed until expiry.
- `security-auditor` agent over the diff (PHI, tenancy, webhook).

## Decisions (2026-11-30)

1. Owner and admin (`isOrgAdmin`) connect Aircall and link members. `admission_manager` no longer exists; it was migrated to admin.
2. Prompt never answered: discard the recording.
3. Inbound calls with no matching record: drop.
4. Recordings are kept for the life of the record (no retention sweep).
5. `aircall-everywhere` dependency approved.

## Progress

- Phases 1 and 2 built: credentials reuse `OrgIntegration` (provider `aircall`, encrypted `apiId:apiToken`), `AircallUserLink` table, `/api/aircall/{integration,users,links,me}`, Phone tab on the Integrations page.
- Webhook registration moved to phase 5, so Aircall never posts to an endpoint that does not exist yet.
- Migration `add_aircall_user_links` is written but not applied.
- Phase 3 built: `AircallProvider` in `_team.tsx`, floating `AircallPanel`, `PhoneCallButton` on PHONE cells in every module table, `toE164` in `packages/shared`. Call-to-record linking (`outgoing_call` to API) moves to phase 4 with the prompt, since it needs the `CallLog` table.
- Phases 4 to 6 built, with one change: no webhook. The prompt creates the `CallLog` and queues a job that polls `GET /v1/calls/:id` (8 exponential retries from 30s, about 2h). That removes the public endpoint, token storage and webhook registration, and an unanswered prompt discards by default because nothing is written. Calls made outside our app are not logged.
- Inbound matching decrypts the org's PHONE values per lookup (`AircallCallService.matchRecords`). Add a blind index if orgs grow large.
- Migration `add_aircall_call_logs` is written but not applied.
- Aircall is gated behind the per-organization `aircall` feature flag (`Organization.featureFlags`), switched by super admins on the support admin organization page. Off by default for every plan. Migration `add_org_feature_flags` is written but not applied.

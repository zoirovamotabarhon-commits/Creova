# CREOVA Autonomous Content System

## Implementation progress — 2026-12-19

- Added the authenticated Content Studio UI and the RLS-protected `content_items` table.
- Added RSS topic discovery from BBC World, DW, and Al Jazeera. The endpoint compares candidate headlines against up to 100 saved content topics and flags likely duplicates. This is a duplicate-risk heuristic, not fact verification.
- Added a disabled-by-default `content-ai-draft` adapter supporting OpenAI and Anthropic/Claude. It requires an explicit server-side feature flag, provider selection, model name, and provider secret. No provider key or feature flag has been enabled.
- Added YouTube OAuth start/callback/status/disconnect and owner-confirmed upload functions. OAuth token storage is service-role-only and encrypted. Upload is private-only and capped at 128 MiB.
- Chat remains out of scope and was not modified.
- YouTube connection is not active until the owner configures Google OAuth secrets. No video upload has been tested.
- No automatic recurring scheduler is active. No paid AI call, coin debit, or public upload has occurred.


Status: architecture baseline; implementation not yet enabled.
Date: 2026-12-19
Target branch: main

## Product goal

Make CREOVA the single control plane for planning, producing, reviewing, and publishing channel content. End users remain inside CREOVA; external AI/video services are backend adapters and are never exposed as required user-facing destinations.

## Non-negotiable operating rules

- Do not read, modify, migrate, or otherwise touch Chat tables, policies, functions, or UI.
- Do not debit coins, trigger a generation, call a paid inference API, rent GPU capacity, upgrade hosting, or enable a paid provider without explicit owner approval.
- Do not publish, schedule, or upload to YouTube without an explicit per-video confirmation from the owner.
- Keep provider credentials server-side only. Never put secrets or refresh tokens in the mobile app or source control.
- Do not add Hugging Face back into the active generation path.
- A publishing workflow must reuse an already completed, owner-owned MP4; it must not silently start video generation.
- Preserve CREOVA watermarking on exported videos.

## Proposed architecture

1. **Orchestrator** — a server-side workflow/state machine that coordinates each content job and records durable state, retries, idempotency keys, and audit events.
2. **Topic research** — collects candidate topics from approved public sources, stores source URLs and timestamps, checks at least two independent sources for factual claims, and compares against the channel's published-topic archive to reduce repetition.
3. **Editorial/LLM adapter** — provider-independent interface for research synthesis, Uzbek script drafting, title/description/tags, subtitle text, and thumbnail briefs. Claude/GPT or another model may be configured later, but no provider is activated by this architecture document.
4. **Media pipeline** — voice, visuals, captions, and renderer are separate adapters. The existing renderer is post-production only; it is not an AI video inference GPU. A video-generation provider or self-hosted GPU is a separate capability and must remain disabled until selected and approved.
5. **Quality and safety review** — validates source independence, language, duration, subtitle timing, audio/video presence, watermark, and duplicate-topic risk. Uncertain claims are marked or excluded.
6. **YouTube connector** — OAuth connection, secure server-side token storage, resumable upload, metadata, privacy selection, and explicit final confirmation. Default privacy is private.
7. **Observability** — job status, errors, retry reason, provider/cost attribution, and audit trail without logging tokens or private content unnecessarily.

## Content job state model

idea -> researching -> script_ready -> awaiting_review -> media_pending -> rendering -> quality_check -> ready_to_publish -> uploading -> uploaded

Terminal or recovery states: rejected, cancelled, failed, needs_owner_action.

No state transition may implicitly charge coins or publish a video. Any paid generation action requires a separate owner-approved feature gate and cost disclosure.

## First delivery phases

### Phase 0 — free, read-only audit and foundations
- Inventory existing channel, video, renderer, storage, and scheduling code.
- Verify the current main branch and CI status.
- Identify existing free data sources and integrations; do not invoke credit-consuming vidIQ research.
- Define schemas/contracts and tests without touching Chat.

### Phase 1 — editorial automation without video generation
- Topic inbox, source ledger, duplicate-topic check, script and metadata drafts.
- Human review screen and exportable production brief.
- No paid LLM API calls; use only explicitly available free/local capability, otherwise leave the task as a draft requiring owner action.

### Phase 2 — production using approved resources
- Connect the renderer to already available assets and voice/visual sources.
- Keep video inference disabled until a provider or owned GPU is explicitly chosen.
- Test using existing sample assets only; no coin debit or paid inference.

### Phase 3 — YouTube connection and controlled publishing
- Implement OAuth authorization-code flow and encrypted server-side token storage.
- Require explicit per-video upload confirmation and privacy choice.
- Start private; never auto-publish or auto-schedule without separate explicit approval.

### Phase 4 — supervised recurring automation
- Add a daily/weekly scheduler only after all prior phases pass acceptance tests.
- Initially create drafts and notify the owner; publishing remains approval-gated.
- Add retry limits, duplicate prevention, quota controls, and a kill switch.

## Current verified blockers

- The repository readiness review found no YouTube OAuth/upload implementation in the app source.
- Google Cloud project/OAuth client credentials and YouTube API configuration are not supplied in the project.
- The current renderer merges and post-processes media; it does not provide AI video inference.
- The long-form Video Studio enqueue path is currently deliberately shut down; no new jobs or coin charges should be created through it.
- The existing Gemini video-generation function has a paid-generation feature gate and must not be enabled or called for tests without explicit approval.
- Therefore, full end-to-end automatic video production and publishing is not currently available.

## Acceptance criteria

- Chat remains byte-for-byte/functionally untouched by this work.
- No coins are debited in free-only tests.
- No paid provider or GPU is called or enabled without explicit approval.
- Every factual script has at least two independent source records; source provenance is retained.
- Duplicate-topic check consults the channel archive.
- All videos pass technical checks and include the CREOVA watermark.
- YouTube upload is owner-confirmed, resumable, idempotent, and private by default.
- A failed or ambiguous upload never creates an automatic duplicate.
- CI and targeted tests pass before deployment; deploy only after review.
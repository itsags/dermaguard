# DermaGuard implementation status — 2026-11-09

Current setup and release checklist: [PRODUCTION_SETUP.md](PRODUCTION_SETUP.md).

The production entry is frontend/src/ConnectedApp.tsx. Authenticated users load frontend/src/production/ProductionStudio.tsx; the approved studio layout is adapted by studio.js with no prototype scripts or seeded clinical results. Legacy App/ReferenceUi are retained as reference, not the production entry.

Implemented: Supabase auth calls and Google sign-in, recovery entry, logout; profile save and avatar storage; 1–3 dated photos tied to private cases; scan API with ownership and binary image validation; chronological tracking; dated history and reports; PDF endpoint and browser printing; optional consent-based text chat in English/Tamil/Tanglish with persistent quota; device speech; location-based map/provider search. No clinical classifier or wound detector is active.

Verified locally: production frontend build, eight frontend tests including studio integration and mobile refresh behavior, nineteen backend tests. Local frontend and API health return HTTP 200. Backend tests mock database/provider boundaries; these do not prove hosted account isolation or provider delivery.

## Live college demo — 2026-11-13

The public frontend is [dermaguard-ai.netlify.app](https://dermaguard-ai.netlify.app), with the API at [dermaguard-psi.vercel.app](https://dermaguard-psi.vercel.app). The new frontend returned HTTP 200 and the API accepted its origin. The user confirmed sign-in, scan saving and PDF downloads before the rename. Repeat those checks on the new domain, including email confirmation/password reset and profile saving. Groq multilingual responses were verified locally. The migration and row security were confirmed in Supabase dashboard screenshots.

Before inviting broader use, verify with two test accounts that history, photos and reports remain private. Define how users can delete their records and how interrupted uploads are cleaned up. Review usage limits, recovery and error monitoring. Confirm the previously exposed Supabase server key has been revoked and the replacement works in Vercel.

The one-epoch HAM10000 research run finished. Its exported results cover 1,120 held-out lesions, with 64.0% accuracy, 0.4195 macro F1, and melanoma recall of 43/92 (46.7%). The split manifest had no overlapping lesion IDs. Patient-level independence and performance on phone photos or wounds remain unverified. The public API saves photo records and generates PDFs. It has no model inference step. See [model evaluation](MODEL_EVALUATION.md).

Remaining release risks: clinical image inference and scope rejection unavailable; standard-font API PDF Tamil rendering limited (browser print preserves Unicode); public clinic data availability; interrupted upload cleanup/retention; live auth, browser and mobile end-to-end verification; production monitoring, privacy and clinical review.

The existing observation interface has owner-scoped scan deletion and interrupted-upload cleanup. Account deletion is not implemented. Cleanup preserves files when a save may have committed despite a connection failure.

## Vision workstation release — 2026-11-25

Scan Studio and Health Reports now mount React views in the authenticated shell. The Express `/api/v1/scans/analyze` function validates ownership and image bytes, invokes configurable Gemini Vision with structured output, and updates the same private scan record. It shares the persistent per-user quota with chat. Missing keys and provider failures produce explicit retry errors; no clinical heuristic fallback is used. Reports include image-specific descriptive morphology, patient context, follow-up guidance and limitations. The physical diameter and diagnostic confidence remain uncalibrated, and a suggested region is not a validated heatmap. See [vision deployment setup](VISION_SETUP.md).

Deployment and a real provider smoke test require the server-only Gemini key. Local mocked endpoint tests do not establish clinical accuracy or hosted provider availability. The one-epoch HAM10000 research artifact remains separate from this Gemini review flow.

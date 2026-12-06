# Scan Studio and Health Reports

The authenticated application mounts React ScanStudioView and HealthReportView into its existing workstation shell. Dashboard, accounts, nearby care and progression records retain their existing connections. The clinical views use Tailwind, Lucide and institutional print styles.

## Deployment

Install frontend dependencies with `npm ci --prefix frontend` and Express dependencies with `npm ci` in the repository root. Keep the Vercel project rooted at this repository: `vercel.json` routes `/api/v1/scans/analyze` to the Express function, and existing requests to Python. Deploy both frontend and backend changes together.

Set these **server-only Vercel environment variables**:

- `GEMINI_API_KEY`: a Google AI Studio key from the intended free-tier project. Never put this in a `VITE_` variable or frontend file.
- `GEMINI_MODEL=gemini-3.5-flash-lite` (configurable; provider model availability and quotas apply).
- Existing `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- `ALLOWED_ORIGINS`: comma-separated frontend origins, including the deployed Netlify site.

Existing Supabase migrations, private photo bucket and `consume_chat_quota` function are reused; no new table is needed. Vision and chat share the persistent per-user quota. There is no alternative paid provider or synthetic diagnostic fallback. Quotas from a billing-enabled Gemini project can incur its configured charges: use the intended free-tier project.

For local development run the existing Python backend, `npm run dev:vision` in the repository root (loads `backend/.env`), and the frontend Vite server. Its development proxy sends analysis requests to Express; set `VITE_API_URL` to the local Python origin for other requests.

## Data flow

Upload → browser JPEG resize (max 1024px, quality .85) → existing private storage and owner-validated scan record → authenticated Express analysis request → ownership, actual raster, pixel-count and byte validation → verify the image matches the saved photo → persistent quota → Gemini structured JSON → server schema validation → update the same scan record → refresh history and report selection. Retry keeps the same saved record within the session. Changing inputs starts a new evaluation.

The Express route accepts `{scanId,imageBase64,presetType,bodySite,title,description,symptoms}` and returns `{data: scanRecord}` with HTTP 201 after persistence, or 200 for an already analyzed record. Service errors are explicit, leaving the saved photo available for retry.

## Interpretation boundaries

Reports contain descriptive image-specific morphology, patient context, review priority, limitations and follow-up guidance. They do not claim confirmed cancer diagnoses, validated risk probabilities or HAM10000 benchmark performance. Gemini is the actual engine; the separately trained one-epoch Keras research model is not run by this endpoint.

Diameter stays null without a physical scale. Single-photo evolution is patient-reported, not a measured change. The optional outline is a Gemini-suggested region, not Grad-CAM, validated segmentation or a heatmap. Capture and condition preset controls are removed. Users upload their own photo and supply the location, description and symptoms. The review overlay appears only after a successful analysis. Temporary provider 502/503/504 failures retry the same Gemini model once; quota failures do not retry or use a paid fallback.

Health Reports displays an individual stored result and patient profile. Print / Save PDF invokes the iframe document print flow with navigation removed. The prior server PDF endpoint remains available for legacy observation records and is not used by the new print button.

## Checks

`npm test` covers Express authentication, cross-account access, raster rejection, quota/provider failures, malformed output and saved provenance. `npm --prefix frontend run test` covers existing workflows plus the new view controls and individual-report data. `npm --prefix frontend run build` checks TypeScript and production bundling. A real provider request and deployed routing must also be checked after the server key is configured; mock tests do not validate clinical performance.

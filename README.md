# CloudWise

## 1. Project Overview

- **Project Name:** CloudWise
- **Name:** Uday Chauhan
- **Roll Number:** 2503201001254
- **Problem Chosen:** 2 - CloudWise
- **Summary:** Cloud cost advisor comparing IaaS, PaaS, SaaS, and on-premise with 24-hour elasticity simulation.

---

## 2. System Parameters

All ABES Cloud Hackathon 2026 (Problem 2) pricing, capacity, and autoscaling constants live in a single source of truth: [`src/config/cloudwise.config.ts`](src/config/cloudwise.config.ts).

| Category | Parameter | Value |
| --- | --- | --- |
| Autoscaling | `targetUtilization` | `0.7` (70%) |
| Autoscaling | `minInstances` | `1` |
| Autoscaling | `scaleUpDelayHours` | `1` hour |
| Billing | `monthHours` | `720` hours (30 days) |
| Billing | `storagePerGbMonth` | `₹2` / GB / month |
| Billing | `transferOutPerGb` | `₹5` / GB outbound |
| IaaS — VM Small | `hourlyRate` / `capacityRps` | `₹4/hr`, `100 req/s` |
| IaaS — VM Medium | `hourlyRate` / `capacityRps` | `₹8/hr`, `200 req/s` |
| IaaS — VM Large | `hourlyRate` / `capacityRps` | `₹16/hr`, `400 req/s` |
| IaaS — Reserved | `discountMultiplier` / `commitmentHours` | `0.6×` on-demand for `720h` |
| PaaS | `hourlyRate` / `capacityRps` | `₹6/hr`, `150 req/s` |
| SaaS | `perUserPerMonth` | `₹150` / user / month |
| On-Premise | `capexTotal` / `amortizationMonths` | `₹2,40,000` over `36` months (`₹6,666.67/mo`) |
| On-Premise | `monthlyOpex` / `capacityRps` | `₹3,000/mo`, `400 req/s` |

---

## 3. Technical Architecture

Architecture diagram reference: `docs/architecture.png` *(add exported diagram PNG to `docs/architecture.png` before final submission)*.

| Layer | Technology | Where It Runs | Service Model | Why This Model |
| --- | --- | --- | --- | --- |
| Frontend | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4, Recharts | Vercel Edge/CDN & Serverless | **PaaS** | Zero server/OS management, instant previews, and automatic global static asset scaling |
| Backend / API | Next.js Route Handlers (`src/app/api/**`) | Vercel Serverless Functions (Node.js runtime) | **PaaS** | Scales on demand per HTTP request with no idle VM billing or patching overhead |
| Database | PostgreSQL (`pg` pool, parameterized queries, `JSONB`) | Neon Serverless Postgres | **PaaS** | Managed Postgres with idempotent schema creation, SSL, and scale-to-zero free tier |
| Storage & Persistence | Saved scenario inputs/results stored as `JSONB` in `scenarios` table; static assets bundled in deployment | Neon Postgres & Vercel CDN | **PaaS** | Eliminates separate object-storage setup and keeps shareable scenarios atomic with zero extra services |
| Optional AI Parsing | Hugging Face Inference Router (`HUGGINGFACE_API_KEY`) with deterministic local fallback | External API / Local Fallback | **SaaS** | Optional managed inference API; falls back deterministically when no key is set so the app never fails |

```mermaid
flowchart LR
  User["User / Judge Browser"] --> CDN["Vercel CDN / Next.js UI (PaaS)"]
  CDN --> Pages["Pages: /, /compare, /how-we-decide, /scenario/[id]"]
  Pages --> API["Next.js API Route Handlers (PaaS)"]
  API --> Health["GET /api/health (rewrite: /health)"]
  API --> Estimate["POST /api/estimate (runEstimation)"]
  API --> Scenarios["GET/POST /api/scenarios & GET/DELETE /api/scenarios/[id]"]
  API --> Parse["POST /api/parse-workload"]
  Estimate --> Engine["src/lib/estimator.ts + cloudwise.config.ts"]
  Scenarios --> DB["Neon Serverless Postgres (PaaS)"]
  Parse --> HF["Hugging Face Router API (Optional SaaS)"]
  Parse --> Fallback["Deterministic Keyword/Preset Parser"]
```

---

## 4. Proof of Zero Cost

Every service used in CloudWise operates strictly within its free tier:

| Service | Plan Used | Cost | Purpose |
| --- | --- | --- | --- |
| GitHub | Free | ₹0 | Source code hosting and version control |
| Vercel | Hobby (Free) | ₹0 | Next.js hosting, previews, and serverless API routes |
| Neon | Free Tier | ₹0 | Serverless PostgreSQL storage for saved scenarios |
| Hugging Face *(optional)* | Free Inference Tier | ₹0 | Optional plain-English workload parsing (deterministic fallback works with no account) |

**Zero-Cost Confirmation:** I explicitly confirm that **no credit or debit card was entered** and **no paid or pay-as-you-go plan was started** on any cloud, database, hosting, or AI service used for this project.

---

## 5. Scaling to 800 Users

When **800 concurrent students** hit CloudWise or a simulated campus portal simultaneously:

1. **Simulated workload impact (using `cloudwise.config.ts`):**
   - Assuming ~`0.5 req/s` per active student during an exam/result surge (`400 req/s` peak):
     - **VM Small** (`100 req/s × 0.7 = 70 safe req/s`): needs `ceil(400 / 70) = 6` VMs (`₹24/hr`).
     - **VM Medium** (`200 req/s × 0.7 = 140 safe req/s`): needs `ceil(400 / 140) = 3` VMs (`₹24/hr`).
     - **VM Large** (`400 req/s × 0.7 = 280 safe req/s`): needs `ceil(400 / 280) = 2` VMs (`₹32/hr`).
     - **PaaS** (`150 req/s × 0.7 = 105 safe req/s`): needs `ceil(400 / 105) = 4` units (`₹24/hr`).
   - On the **CloudWise app itself**, `runEstimation` is pure CPU math (< 1 ms) and runs client-side for live edits, so viewing and tweaking scenarios does not hammer the database.

2. **What fails first:**
   - **Database connection exhaustion:** Each serverless invocation can open its own Postgres pool (`max: 10` in `src/lib/db.ts`). Under 800 concurrent `/api/scenarios` requests, direct Postgres connections hit Neon's connection limit before CPU saturates.
   - **Serverless cold starts & concurrency bursts:** Sudden bursts trigger many parallel Vercel function cold starts, increasing p95 latency on `/api/scenarios`.
   - **Optional AI rate limits:** Calling `POST /api/parse-workload` simultaneously can exhaust Hugging Face free-tier quotas (mitigated automatically because it falls back deterministically without returning HTTP 500).

3. **How elasticity handles it:**
   - The autoscaling rule `needed = max(minInstances, ceil(rps / (capacityRps * targetUtilization)))` keeps 30% headroom at `targetUtilization = 0.7`.
   - Because of `scaleUpDelayHours = 1`, a sudden jump from quiet hours to 800 concurrent users creates **SLA breach hours** during the first hour until scaled instances finish booting; scale-down is immediate once traffic drops.
   - **Production mitigations:** Use Neon's pooled connection string (`-pooler` endpoint / PgBouncer), cache read-only scenario views at the CDN edge, pre-warm capacity before known exam windows, and apply CloudWise's **Mixed Reserved + On-Demand** optimizer so baseline student load is always ready at `0.6×` cost while bursts scale elastically.

---

## 6. Setup and API

### Local Setup

```bash
git clone https://github.com/udaychauhan001/cloudwise.git
cd cloudwise
npm install
# Create .env.local with the variables listed below
npm run dev
```

Verify type-checking, linting, and production build:

```bash
npx tsc --noEmit
npm run lint
npm run build
```

### Environment Variables

No `.env.example` file is currently committed in the repository. Create a local `.env.local` using the variable names referenced by the codebase:

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | For saving/loading scenarios | Neon / PostgreSQL connection string used by `src/lib/db.ts` |
| `HUGGINGFACE_API_KEY` | Optional | Enables Hugging Face Inference Router in `/api/parse-workload` (falls back deterministically when unset) |
| `HUGGINGFACE_MODEL` | Optional | Override default model (`Qwen/Qwen2.5-7B-Instruct`) |
| `HUGGINGFACE_MODEL_URL` | Optional | Override default router URL (`https://router.huggingface.co/v1/chat/completions`) |
| `VERCEL_GIT_COMMIT_SHA` | Auto-set on Vercel | Used by `/api/health` to emit the 7-char commit SHA (`"local"` fallback) |
| `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` | Optional fallback | Secondary SHA source for `/api/health` |

### API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` *(alias: `/health`)* | Returns `{ "roll_no": "2503201001254", "problem": 2, "commit": "<7-char sha or 'local'>" }` |
| `POST` | `/api/estimate` | Validates `ScenarioInput` JSON (`400` on invalid input) and returns full `EstimationResult` breakdown |
| `GET` | `/api/scenarios` | Lists saved scenarios from Postgres (`?limit=`, max 200; returns `503` if `DATABASE_URL` is unset) |
| `POST` | `/api/scenarios` | Validates, estimates, saves to `scenarios` table with idempotent `ensureSchema()`, returns `201` with `{ id, url: "/scenario/{id}", scenario }` |
| `GET` | `/api/scenarios/[id]` | Fetches one saved scenario by ID (`400` invalid ID, `404` missing, `503` DB unset) |
| `DELETE` | `/api/scenarios/[id]` | Deletes one saved scenario by ID (`404` missing, `503` DB unset) |
| `POST` | `/api/parse-workload` | Parses plain-English workload text via optional Hugging Face API with deterministic keyword/preset fallback (never returns `500`) |

---

## 7. Important Links

- **Live Demo:** `https://<your-vercel-domain>.vercel.app` *(replace after deployment)*
- **Health Check:** `https://<your-vercel-domain>.vercel.app/health` *(replace after deployment)*
- **GitHub Repository:** https://github.com/udaychauhan001/cloudwise
- **Demo Video:** `https://<your-demo-video-link>` *(replace after recording)*

---

## 8. Declaration

I, **Uday Chauhan** (Roll No: **2503201001254**), hereby declare that this project (**CloudWise**, ABES Cloud Hackathon 2026 — Problem 2) is my **individual work**.

**AI Tool Usage Declaration:** I explicitly declare that I used **Antigravity** (AI coding assistant) during development to assist with scaffolding Next.js App Router code, TypeScript types, API routes, UI components, estimation logic verification, and documentation. I reviewed, verified, and take full responsibility for all submitted code, calculations, and architecture decisions.

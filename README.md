# DentalFlow AI

[![CI on main](https://github.com/Rohanc0412/DentalFlow_AI/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Rohanc0412/DentalFlow_AI/actions/workflows/ci.yml)

DentalFlow AI is a local portfolio project for running the administrative side of two fictional dental clinics. It connects appointment booking, intake, document review and clinic-policy questions so patients and staff can work from the same clinic-scoped records.

**Fictional demonstration. Use synthetic information only. Clinical use is prohibited.**

## What you can try

- **Patient** — Book, reschedule or cancel a visit, submit versioned intake, upload a supporting file, ask a policy question with citations, and check the notification inbox.
- **Staff** — Manage schedules and clinic patients, review submitted intake, correct or approve AI extraction, publish policy documents, run a work queue and inspect operational metrics.
- **Administrator** — Use the clinic operations tools and audit feed, and issue scoped invitations for elevated roles.

The project tests whether these workflows can share one full-stack application while keeping clinic data isolated, protecting scheduling under concurrency, and keeping a human responsible for extraction approval.

## Architecture

```mermaid
flowchart LR
  UI["Vue / Nuxt 3 portals"] --> API["TypeScript Nitro REST APIs"]
  API --> AUTH["Supabase Auth"]
  API --> DB["PostgreSQL + RLS + pgvector"]
  API --> STORE["Private Supabase Storage"]
  DB --> RT["Authorized Supabase Realtime"]
  RT --> UI
  DB --> JOBS["Local Supabase Edge workers"]
  JOBS --> MOCK["Mock extraction, embeddings and email"]
  API --> MOCK
  JOBS -. "Optional integration" .-> AI["OpenAI / Claude"]
  API -. "Optional integration" .-> AI
  JOBS -. "Optional integration" .-> AWS["AWS Lambda → SESv2"]
  CI["GitHub Actions"] --> TEST["Quality, security, database and browser checks"]
```

Nuxt UI and Tailwind power the Vue interface. Zod validates inputs and typed contracts. PostgreSQL handles clinic-scoped queries, half-open booking constraints and transactional outbox writes. Vitest, Playwright, axe and pgTAP verify different parts of the stack.

**Extraction** moves a private upload through a leased background job, structured validation and a staff approval or correction. **The assistant** searches published clinic policies with vector and keyword retrieval, fuses ranked results and validates versioned citations. **Notifications** use a database outbox and a mock dispatcher locally. The optional AWS path invokes a TypeScript Lambda packaged with SAM and distinguishes SES acceptance from confirmed delivery.

[Architecture and workflow diagrams](docs/architecture.md) · [Technology stack](docs/technology-stack.md) · [Database](docs/database-model.md) · [API reference](docs/api-reference.md) · [Security review](docs/security-audit.md)

## Screenshots

![Patient assistant with a citation for a fictional policy](docs/assets/screenshots/assistant-citations.jpg)

![Staff overview with fictional clinic operations](docs/assets/screenshots/staff-dashboard.jpg)

See the [application gallery](docs/screenshots.md) for the redesigned patient portal, staff workspace,
and mobile navigation with synthetic records. The [UI modernization notes](docs/ui-modernization.md)
describe the shared layouts, presentation components, and accessibility checks.

## Local setup from a fresh clone

Install Git, Node using [the repository version](.node-version), npm and Docker Desktop in Linux container mode. Supabase CLI and Playwright are locked npm dependencies.

```powershell
git clone https://github.com/Rohanc0412/DentalFlow_AI.git
Set-Location DentalFlow_AI
npm ci
Copy-Item .env.example .env
```

Create the local Edge worker settings, start Supabase, and add the local keys to `.env` using the [PowerShell setup guide](docs/local-setup.md). Then run `npm run dev` and open <http://127.0.0.1:3000>. Use `npm.cmd` and `npx.cmd` if PowerShell blocks the corresponding `.ps1` shims.

The demo starts in mock mode. To use the OpenAI API and Claude for extraction and the patient assistant, follow the [live provider setup](docs/local-setup.md#enable-openai-and-claude-locally).

| Fictional Harbor Dental account | Email                       | Local seed password suffix |
| ------------------------------- | --------------------------- | -------------------------- |
| Patient                         | `patient.a@example.invalid` | 1                          |
| Staff                           | `staff.a@example.invalid`   | 2                          |
| Administrator                   | `admin.a@example.invalid`   | 3                          |

Append the digit to `LocalDemo!20000000-0000-4000-8000-00000000000`. The setup guide includes Mesa accounts for the tenant isolation demonstration.

## Verify and demonstrate

```powershell
npm run format:check
npm run lint
npm run typecheck
npm run test
npm run build
npx --no-install supabase test db
```

Run integration and Playwright on a disposable stack with its worker settings. The [setup guide](docs/local-setup.md) includes coverage, browser, accessibility, audit and AWS package checks. The badge reports the published GitHub branch. The [recorded CI run](https://github.com/Rohanc0412/DentalFlow_AI/actions/runs/49179615697) and [final verification report](docs/final-verification.md) identify the evidence and scope of each run.

[Demo workflow and spoken scripts](docs/demo-guide.md) · [Interview questions](docs/interview-preparation.md) · [Code walkthrough](docs/source-code-walkthrough.md) · [Design decisions](docs/architecture-decisions.md) · [Resume and portfolio copy](docs/portfolio-summary.md)

## Status and limitations

The implemented application runs locally with real local Auth, Postgres, Storage and Realtime, plus deterministic mock AI and notification adapters. Cloud deployment and comparative benchmarking are deferred. Live provider behavior, model quality at scale, delivery and distributed performance require separate evidence. Future work includes labeled evaluations, a controlled hosted demo and approved SES delivery verification. See the [implementation tracker](docs/implementation-status.md) and [evaluation scope](docs/evaluation.md).

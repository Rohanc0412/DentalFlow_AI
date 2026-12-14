# Resume and portfolio copy

Use DentalFlow AI in a **Projects** section. All descriptions refer to a personal portfolio demonstration built for fictional dental clinics.

**Title** — DentalFlow AI | Multi-clinic dental operations and applied AI

**One line** — Built a local portfolio application that connects booking, digital intake, document review, clinic-policy answers and staff operations across two fictional clinics.

**Stack** — Nuxt 3, Vue, TypeScript, Supabase, PostgreSQL, pgvector, OpenAI and Claude adapters, AWS Lambda and SESv2, Vitest, Playwright, pgTAP and GitHub Actions.

## AI/ML engineering

- Built an asynchronous document extraction pipeline with typed OpenAI and Claude adapters, structured validation and deterministic mocks for reproducible testing. [Extraction orchestration](../supabase/functions/_shared/extraction.service.ts)
- Implemented clinic-scoped policy retrieval with pgvector, PostgreSQL full-text search and reciprocal rank fusion, returning versioned citations or abstaining when evidence is insufficient. [Retrieval and grounding](assistant.md)
- Preserved original extraction output and recorded staff corrections and approvals as separate revisions, with tests for role boundaries and background job leases. [Review workflow](extraction-review.md)

## Full-stack software engineering

- Built Nuxt 3 patient and staff workflows using TypeScript, Nitro REST APIs and Supabase Auth, with database memberships, RLS and composite foreign keys enforcing clinic isolation. [Auth](authentication.md) · [Database](database-model.md)
- Enforced appointment conflict prevention with PostgreSQL exclusion constraints and transactional booking/outbox writes, and surfaced committed changes through authorized Realtime updates. [Scheduling](appointments.md)
- Built staff work queues and clinic-local dashboards, plus an AWS SAM notification worker and GitHub Actions verification spanning unit, SQL, integration and Chromium workflows. [Staff operations](staff-operations.md) · [AWS](notifications.md) · [CI](ci-cd.md)

## Applied LLM engineering

- Routed extraction and grounded answer requests through typed provider adapters with eligibility-based OpenAI/Claude fallback and explicit model budgets. [Extraction](extraction-review.md) · [Generation](../server/services/grounded-answer.service.ts)
- Built a publication workflow for chunked policy text and embeddings, combining vector and keyword ranks before source-constrained generation. [Assistant](assistant.md)
- Validated citation IDs and publication revisions against authorized retrieval context, handled insufficient evidence and exercised the workflows with mock providers and browser tests. [Grounding service](../server/services/grounded-answer.service.ts) · [Browser tests](../tests/e2e/grounded-assistant.spec.ts)

## GitHub description

Local multi-clinic dental operations demo with Nuxt 3, Supabase, human-reviewed AI extraction, hybrid policy search and a transactional notification outbox.

Suggested repository topics include `nuxt`, `vue`, `typescript`, `supabase`, `postgresql`, `pgvector`, `rag`, `aws-lambda`, `playwright` and `github-actions`. The README and evidence are suitable for portfolio review. Repository settings, publication terms and any contribution policy are owner decisions.

## LinkedIn Projects

DentalFlow AI is a local portfolio project for two fictional dental clinics. I built patient booking, intake and private uploads alongside staff review, tasks and analytics. The AI workflows include structured extraction with human approval and a clinic-policy assistant with versioned citations. Nuxt, TypeScript and Supabase power the application, with AWS Lambda/SAM integration for notifications and automated verification in GitHub Actions. The demo uses synthetic records and mock providers.

## Personal portfolio website

Dental offices coordinate scheduling, intake and follow-up across several administrative steps. DentalFlow AI models those steps in one fictional multi-clinic application. Patients book and manage visits, submit intake and ask clinic-policy questions. Staff review source documents and proposed extractions, publish policy content, and track work and operational metrics.

The implementation uses Nuxt 3, TypeScript, Supabase/PostgreSQL and pgvector. Database membership, RLS and private Storage protect the synthetic workflows. Background document and notification jobs use leased claims, and the optional AWS Lambda integration models SES submission. Local unit, SQL, integration and Chromium tests run with mock providers. Comparative benchmarking and cloud deployment are deferred.

## Interview introduction

“I built DentalFlow AI as a portfolio project to connect dental appointment booking, intake and staff follow-up. The local demo uses fictional clinics and mock AI and email. I can show how PostgreSQL prevents overlapping visits, how staff verify extracted fields, and how the assistant cites the clinic policy it used.”

[Verification and claims review](final-verification.md) · [Spoken demo scripts](demo-guide.md)

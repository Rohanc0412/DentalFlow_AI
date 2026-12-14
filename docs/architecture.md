# System architecture

The browser uses Vue pages and components, while Nitro validates requests, resolves the authenticated session and delegates to TypeScript services. Supabase is local in the portfolio environment. Optional live services appear as dashed connections. [Runtime settings](local-setup.md) · [API contracts](api-reference.md)

```mermaid
flowchart LR
  subgraph Local
    UI["Patient, staff and admin Vue portals"]
    N["Nuxt 3 / TypeScript / Nitro REST"]
    A["Supabase Auth"]
    P["Postgres / RLS / pgvector / FTS"]
    S["Supabase private Storage"]
    R["Supabase private Realtime"]
    E["Supabase Edge Functions / Deno"]
    M["Mock extraction, embeddings, answers and email"]
    UI --> N
    N --> A
    N --> P
    N --> S
    N --> E
    P --> R --> N
    E --> P
    E --> S
    E --> M
    N --> M
  end
  N -.-> O["OpenAI / Claude adapters"]
  E -.-> O
  E -.-> L["AWS Lambda SAM template"]
  L -.-> SES["Amazon SESv2"]
  CI["GitHub Actions"] --> Check["Disposable stack and build"]
```

## Authentication and tenant isolation

```mermaid
flowchart LR
  U["Viewer"] --> A["Supabase Auth verifies session"]
  A --> N["Nitro resolves requested clinic and role"]
  N --> M["Database clinic membership"]
  M --> P["Patient: own records"]
  M --> S["Staff: clinic workflows"]
  M --> B["Administrator: clinic roles and audit"]
  P --> R["RLS / authorized RPCs"]
  S --> R
  B --> R
  R --> D["Appointments, intake, file metadata and other scoped resources"]
```

Public signup creates a patient membership. Invitation acceptance is a protected change. Route middleware supports navigation, while authenticated database operations enforce visibility again and composite keys stop cross-clinic references. [Auth details](authentication.md) · [API authorization matrix](api-security.md)

## Booking

```mermaid
sequenceDiagram
  actor Patient
  participant Nitro
  participant Postgres
  participant Staff as Staff via private Realtime
  Patient->>Nitro: List slots and request booking
  Nitro->>Nitro: Validate input and clinic membership
  Nitro->>Postgres: Call booking RPC with clinic, provider, service and start
  Postgres->>Postgres: Recheck availability and derive service duration
  alt Overlap with an active appointment
    Postgres-->>Nitro: Exclusion violation
    Nitro-->>Patient: HTTP 409
  else Commit
    Postgres->>Postgres: Insert appointment and notification outbox in one transaction
    Postgres-->>Nitro: Appointment ID
    Nitro-->>Patient: HTTP 201
    Postgres-->>Staff: Authorized refresh signal
  end
```

[Scheduling and statuses](appointments.md)

## Extraction and review

```mermaid
flowchart LR
  U["Patient upload"] --> V["Validate content, signature and size"]
  V --> S["Private Storage"]
  V --> J["Document metadata and job"]
  J --> W["process-document claims lease"]
  S --> W
  W --> M["Deterministic local mock"]
  W -.-> O["OpenAI extraction"]
  O -. "Eligible failure" .-> C["Claude fallback"]
  M --> Z["Schema validation"]
  O -.-> Z
  C -.-> Z
  Z --> P["Persist original + create review task"]
  P --> H["Authorized staff review"]
  H --> A["Approve, correct or request follow-up"]
```

[Storage and jobs](documents.md) · [Extraction and review](extraction-review.md)

## Grounded assistant

```mermaid
flowchart LR
  D["Staff policy draft"] --> C["Chunk by section with bounded overlap"]
  C --> E["Mock or OpenAI embedding"]
  E --> P["Versioned chunks, pgvector and full-text index"]
  P --> V["Publish current ingested version"]
  Q["Patient policy question"] --> S["Clinical and urgency checks, scope and quota"]
  S --> B["Embed query"]
  B --> X["Same-clinic vector rank"]
  S --> Y["Same-clinic keyword rank"]
  V --> X
  V --> Y
  X --> F["Reciprocal Rank Fusion"]
  Y --> F
  F --> G["Bounded context for mock or live answer"]
  G --> A["Validate citation IDs, versions and evidence"]
  A --> O["Cited answer or abstention and assistance"]
```

[Policy ingestion and retrieval contracts](assistant.md)

## Notifications

```mermaid
flowchart LR
  A["Appointment / intake event"] --> O["Transactional notification outbox"]
  O --> C["Dispatch worker atomically claims due jobs"]
  I["Local authenticated invocation"] --> C
  H["Optional Supabase Cron + Vault configuration"] -.-> C
  C --> V["Check appointment revision, template and recipient"]
  V --> M["Local mock"]
  V -.-> L["AWS Lambda with allowlisted templates and recipients"]
  L -.-> S["SESv2 submission"]
  M --> R["Persist outcome with lease fence"]
  S -.-> R
  R --> Q["Retry eligible failures with bounded backoff"]
  Q --> O
  R --> T["Accepted, delivered, uncertain or terminal state"]
```

The in-app notification inbox is separate from transport acceptance. Confirmed delivery requires separate evidence. Supabase schedules dispatch in the optional hosted configuration. [Notification implementation and recovery](notifications.md)

## CI

```mermaid
flowchart LR
  P["Push or PR targeting main / manual dispatch"] --> A["GitHub Actions"]
  A --> Q["Application, security and workers"]
  A --> B["Disposable Supabase and browser"]
  Q --> F["Lockfile, format, lint, strict types"]
  Q --> T["Vitest and coverage"]
  Q --> S["Gitleaks, npm and Deno audit"]
  Q --> C["Nuxt build, Edge checks, SAM package"]
  B --> D["Migrations, pgTAP, generated types"]
  B --> I["Authenticated integration"]
  B --> E["Playwright, axe and mock Edge runtime"]
  C --> R["Reports and required checks"]
  E --> R
```

[CI workflow and recorded runs](ci-cd.md) · [Final verification](final-verification.md)

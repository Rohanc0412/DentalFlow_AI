# DentalFlow AI database model

The current schema has 23 application tables in `public` and one in `private`. Supabase manages `auth.users`, `auth.identities`, Storage and Realtime. Use the version-controlled [migrations](../supabase/migrations/) for constraints and policies and the [generated types](../types/database.types.ts) for application row and RPC types. The private rate-limit table sits outside the generated public surface.

## Identity, scheduling and patient records

```mermaid
erDiagram
  auth_users ||--o| profiles : identifies
  profiles ||--o{ clinic_memberships : holds
  clinics ||--o{ clinic_memberships : grants
  clinics ||--o{ clinic_invitations : issues
  clinic_memberships ||--o{ clinic_invitations : creates
  clinics ||--o{ patients : registers
  clinic_memberships |o--o| patients : claims
  clinic_memberships ||--o| providers : identifies
  clinics ||--o{ services : offers
  providers ||--o{ availability : provides
  patients ||--o{ appointments : attends
  providers ||--o{ appointments : serves
  services ||--o{ appointments : classifies
  appointments ||--o{ intake_forms : versions
  intake_forms ||--o| intake_review_notes : holds
  patients ||--o{ documents : owns
  documents ||--o{ document_jobs : queues
  documents ||--o| ai_extractions : yields
  document_jobs ||--o{ ai_extractions : records
  ai_extractions ||--o{ extraction_reviews : receives
  clinics ||--o{ extraction_usage : meters
```

## Clinic operations and knowledge

```mermaid
erDiagram
  clinics ||--o{ tasks : owns
  clinic_memberships |o--o{ tasks : receives
  patients |o--o{ tasks : concerns
  appointments |o--o{ tasks : triggers
  documents |o--o{ tasks : relates
  intake_forms |o--o| tasks : triggers
  ai_extractions |o--o| tasks : triggers
  clinics ||--o{ knowledge_documents : owns
  knowledge_documents ||--o{ knowledge_chunks : contains
  clinics ||--o{ assistant_usage : meters
  profiles ||--o{ assistant_usage : requests
  clinic_memberships ||--o{ notifications : receives
  appointments |o--o{ notifications : triggers
  appointments |o--o{ notification_jobs : queues
  clinics ||--o{ audit_logs : owns
  clinic_memberships |o--o{ audit_logs : acts
  auth_users ||--o{ api_rate_limits : bounds
```

These diagrams emphasize workflow relationships. The table below lists each physical foreign key. Names without a schema are in `public`.

| Table                     | Responsibility                                            | Primary key                 | Foreign keys                                                                                                                                                                                                                                                                                                                                                                                                                 | Additional unique constraints                                              |
| ------------------------- | --------------------------------------------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `clinics`                 | Tenant name and IANA timezone.                            | `(id)`                      | —                                                                                                                                                                                                                                                                                                                                                                                                                            | —                                                                          |
| `profiles`                | Application identity linked to Supabase Auth.             | `(id)`                      | `(id) → auth.users(id)`                                                                                                                                                                                                                                                                                                                                                                                                      | —                                                                          |
| `clinic_memberships`      | Clinic role for a user.                                   | `(clinic_id, user_id)`      | `(user_id) → profiles(id)`, `(clinic_id) → clinics(id)`                                                                                                                                                                                                                                                                                                                                                                      | —                                                                          |
| `patients`                | Clinic patient record, optionally claimed by a user.      | `(id)`                      | `(clinic_id, user_id) → clinic_memberships(clinic_id, user_id)`, `(clinic_id) → clinics(id)`                                                                                                                                                                                                                                                                                                                                 | `(clinic_id, id)`, `(clinic_id, user_id)`                                  |
| `providers`               | Schedulable clinic member.                                | `(id)`                      | `(clinic_id, user_id) → clinic_memberships(clinic_id, user_id)`                                                                                                                                                                                                                                                                                                                                                              | `(clinic_id, id)`, `(clinic_id, user_id)`                                  |
| `services`                | Clinic catalog with duration and active flag.             | `(id)`                      | `(clinic_id) → clinics(id)`                                                                                                                                                                                                                                                                                                                                                                                                  | `(clinic_id, id)`, `(clinic_id, name)`                                     |
| `availability`            | Provider work windows.                                    | `(id)`                      | `(clinic_id, provider_id) → providers(clinic_id, id)`                                                                                                                                                                                                                                                                                                                                                                        | `(clinic_id, provider_id, starts_at, ends_at)`                             |
| `appointments`            | Patient visits with provider, service and UTC times.      | `(id)`                      | `(clinic_id, patient_id) → patients(clinic_id, id)`, `(clinic_id, provider_id) → providers(clinic_id, id)`, `(clinic_id, service_id) → services(clinic_id, id)`                                                                                                                                                                                                                                                              | `(clinic_id, id)`, `(clinic_id, id, patient_id)`                           |
| `intake_forms`            | Versioned draft and submitted intake.                     | `(id)`                      | `(clinic_id, appointment_id, patient_id) → appointments(clinic_id, id, patient_id)`                                                                                                                                                                                                                                                                                                                                          | `(clinic_id, appointment_id, version)`, `(clinic_id, id)`                  |
| `intake_review_notes`     | Staff-only note for an intake version.                    | `(intake_form_id)`          | `(clinic_id, intake_form_id) → intake_forms(clinic_id, id)`                                                                                                                                                                                                                                                                                                                                                                  | —                                                                          |
| `documents`               | Private object metadata and upload state.                 | `(id)`                      | `(clinic_id, patient_id) → patients(clinic_id, id)`                                                                                                                                                                                                                                                                                                                                                                          | `(clinic_id, patient_id, upload_key)`, `(clinic_id, id)`, `(storage_path)` |
| `document_jobs`           | Extraction work, claims and retry state.                  | `(id)`                      | `(clinic_id, document_id) → documents(clinic_id, id)`                                                                                                                                                                                                                                                                                                                                                                        | `(clinic_id, document_id, id)`, `(idempotency_key)`                        |
| `ai_extractions`          | Original structured output and review state.              | `(id)`                      | `(clinic_id, reviewed_by) → clinic_memberships(clinic_id, user_id)`, `(clinic_id, document_id) → documents(clinic_id, id)`, `(clinic_id, document_id, document_job_id) → document_jobs(clinic_id, document_id, id)`                                                                                                                                                                                                          | `(clinic_id, id)`, `(clinic_id, document_id)`                              |
| `extraction_reviews`      | Revisioned staff decisions and corrections.               | `(extraction_id, revision)` | `(clinic_id, reviewer_id) → clinic_memberships(clinic_id, user_id)`, `(clinic_id, extraction_id) → ai_extractions(clinic_id, id)`                                                                                                                                                                                                                                                                                            | —                                                                          |
| `extraction_usage`        | Provider call counts and budget accounting.               | `(id)`                      | `(clinic_id) → clinics(id)`                                                                                                                                                                                                                                                                                                                                                                                                  | —                                                                          |
| `tasks`                   | Administrative work, assignment and workflow links.       | `(id)`                      | `(clinic_id) → clinics(id)`, `(clinic_id, assigned_to) → clinic_memberships(clinic_id, user_id)`, `(clinic_id, document_id) → documents(clinic_id, id)`, `(clinic_id, patient_id) → patients(clinic_id, id)`, `(clinic_id, appointment_id, patient_id) → appointments(clinic_id, id, patient_id)`, `(clinic_id, extraction_id) → ai_extractions(clinic_id, id)`, `(clinic_id, intake_form_id) → intake_forms(clinic_id, id)` | `(extraction_id)`, `(clinic_id, source_key)`, `(intake_form_id)`           |
| `knowledge_documents`     | Versioned policy drafts, ingestion and publication state. | `(id)`                      | `(clinic_id) → clinics(id)`                                                                                                                                                                                                                                                                                                                                                                                                  | `(clinic_id, id)`                                                          |
| `knowledge_chunks`        | Source passages, embedding and indexed keyword terms.     | `(id)`                      | `(clinic_id, document_id) → knowledge_documents(clinic_id, id)`                                                                                                                                                                                                                                                                                                                                                              | `(clinic_id, document_id, chunk_index)`                                    |
| `assistant_usage`         | Per-actor requests, ingestion and budget reservations.    | `(id)`                      | `(actor_id) → profiles(id)`, `(clinic_id) → clinics(id)`                                                                                                                                                                                                                                                                                                                                                                     | —                                                                          |
| `notifications`           | Patient-facing inbox events.                              | `(id)`                      | `(clinic_id, user_id) → clinic_memberships(clinic_id, user_id)`, `(clinic_id, appointment_id) → appointments(clinic_id, id)`                                                                                                                                                                                                                                                                                                 | `(idempotency_key)`                                                        |
| `notification_jobs`       | Delivery attempts, outbox and reminder revisions.         | `(id)`                      | `(clinic_id, appointment_id) → appointments(clinic_id, id)`                                                                                                                                                                                                                                                                                                                                                                  | `(idempotency_key)`                                                        |
| `audit_logs`              | Clinic audit event metadata.                              | `(id)`                      | `(clinic_id, actor_id) → clinic_memberships(clinic_id, user_id)`, `(clinic_id) → clinics(id)`                                                                                                                                                                                                                                                                                                                                | —                                                                          |
| `clinic_invitations`      | Scoped staff or admin invitation grants.                  | `(id)`                      | `(clinic_id, created_by) → clinic_memberships(clinic_id, user_id)`, `(clinic_id) → clinics(id)`                                                                                                                                                                                                                                                                                                                              | —                                                                          |
| `private.api_rate_limits` | Private request windows keyed by user and operation.      | `(user_id, scope)`          | `(user_id) → auth.users(id)`                                                                                                                                                                                                                                                                                                                                                                                                 | —                                                                          |

The pending invitation index restricts the pending clinic/email pair. The partial active document job index restricts one active job per document. The `appointments` GiST exclusion constraint rejects overlapping half-open `tstzrange(starts_at, ends_at, '[)')` values for the same provider in `scheduled`, `confirmed` or `checked_in`. Terminal appointments release the slot. The scheduling RPC validates the clinic, availability and service duration before inserting the appointment and outbox records in one transaction.

## Policies, indexes and lifecycle

- **RLS.** `memberships_read`, `profiles_read` and `clinics_read` scope identity visibility. `patients_read`, `appointments_read`, `intake_forms_read` and `documents_read` combine clinic scope with role or patient ownership. `intake_review_notes_staff_read`, `ai_extractions_read`, `extraction_reviews_read` and `tasks_read` grant appropriate staff visibility. `notifications_read` restricts the inbox to its owner. `audit_logs_read` and `invitations_read` scope administrative access. Knowledge reads are limited by role and current publication, with additional citation scope checks. Protected RPCs enforce state changes. Job and usage tables have no regular client read policies. Storage buckets are private and Realtime authorization is topic-scoped. [Authorization matrix](api-security.md)
- **Read and job indexes.** Appointment indexes cover clinic/date, clinic/provider/date and clinic/patient/date. Intake has clinic/status/date indexing. Tasks index clinic/status/due, assignee and patient. Due jobs and expired leases have separate partial indexes for both worker queues. Unread notifications have their own index.
- **Document jobs.** Upload registers metadata and creates a job with an idempotency key. Claims lease rows with a fencing value. Finishing persists validated extraction and a review task together. Eligible failures retry within bounds, and expired leases can be reclaimed. Staff review writes a separate revision. [Document workflow](documents.md) · [Extraction workflow](extraction-review.md)
- **Notification outbox.** Booking and relevant state changes enqueue events or invalidate stale reminders transactionally. Dispatch claims due rows, rechecks the appointment revision and settles the claim conditionally. Accepted transport, confirmed delivery, bounded retry, uncertainty and terminal failure are distinct outcomes. [Notification workflow](notifications.md)
- **Knowledge.** Chunks carry document version, embedding model and `vector(1536)` embeddings, plus a GIN keyword index and a clinic/model index. Current code uses cosine distance over an authorized candidate set and full-text rank, with reciprocal rank fusion in the server. The schema has no ANN vector index. [Retrieval workflow](assistant.md)

## Verify the local database

1. Open the repository in VS Code with `code .`. Start Docker Desktop with the Linux engine. In the
   VS Code PowerShell terminal, run `npm.cmd ci` and `npx.cmd --no-install supabase start`.
2. Confirm that the CLI is pointing at the Docker database before using reset. The command below
   prints only selected connection details.

   ```powershell
   $localStatus = npx.cmd --no-install supabase status --output json 2>$null | ConvertFrom-Json
   $database = [uri]$localStatus.DB_URL
   $localStatus | Select-Object API_URL, STUDIO_URL
   $database | Select-Object Host, Port
   docker exec supabase_db_dentalflow-ai pg_isready -U postgres
   ```

   Expect database host `127.0.0.1`, port `54322`, and an accepting Docker database. Reset replaces
   local data. In a disposable local stack, run `npx.cmd --no-install supabase db reset --local`
   and check that the CLI reports `Target: local stack (127.0.0.1:54322)`.

3. Open [local Supabase Studio](http://127.0.0.1:54323). In Table Editor, choose the `public` schema.
   Inspect both job tables, the four appointments, and the two fictional clinics. Open Database →
   Schema Visualizer for the foreign keys. Check the appointment relationships to patients,
   providers, and services, and the two job relationships to documents and appointments.
4. Use Studio's SQL Editor to inspect the fixture counts and the required indexes.

   ```sql
   select
     c.name,
     c.timezone,
     (select count(*) from public.clinic_memberships m where m.clinic_id = c.id) as memberships,
     (select count(*) from public.patients p where p.clinic_id = c.id) as patients,
     (select count(*) from public.providers p where p.clinic_id = c.id) as providers,
     (select count(*) from public.appointments a where a.clinic_id = c.id) as appointments,
     (select count(*) from public.tasks t where t.clinic_id = c.id) as tasks
   from public.clinics c
   order by c.name;

   select tablename, indexname, indexdef
   from pg_indexes
   where schemaname = 'public'
     and tablename in ('appointments', 'clinic_memberships', 'tasks',
       'document_jobs', 'notification_jobs')
   order by tablename, indexname;
   ```

   Expect three memberships, two patients, one provider, two appointments, and one task per clinic.
   The appointment indexes include `prevent_overlapping_appointments`.

5. From PowerShell, run the rollback-based database tests and compare a fresh type generation with
   the repository file.

   ```powershell
   npx.cmd --no-install supabase test db --local
   $generated = npx.cmd --no-install supabase gen types typescript --local
   if ($LASTEXITCODE -ne 0) { throw 'Type generation failed' }
   $expectedTypes = (Get-Content -Raw -Encoding UTF8 types/database.types.ts) -replace "`r`n", "`n"
   if ($expectedTypes -cne (($generated -join "`n") + "`n")) { throw 'Database types differ' }
   npm.cmd run typecheck
   ```

6. Follow the [README environment setup](../README.md#local-setup-from-a-fresh-clone), then run
   `npm.cmd run dev` and open [the app](http://127.0.0.1:3000). Check that the DentalFlow AI home page
   and synthetic-data notice render. Run `npm.cmd run test:e2e` with port 3000 free to repeat the
   automated Chromium check.

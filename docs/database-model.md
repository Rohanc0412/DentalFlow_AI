# DentalFlow AI database model

This schema is for fictional data and local demonstration use. It covers Milestone 02's 18 public
tables. Supabase Auth owns `auth.users` and `auth.identities`.

## Identity, scheduling, and patient records

```mermaid
erDiagram
  auth_users ||--o| profiles : identifies
  profiles ||--o{ clinic_memberships : holds
  clinics ||--o{ clinic_memberships : grants
  clinics ||--o{ patients : registers
  clinic_memberships |o--o| patients : claims
  clinic_memberships ||--o| providers : identifies
  clinics ||--o{ services : offers
  providers ||--o{ availability : provides
  patients ||--o{ appointments : attends
  providers ||--o{ appointments : treats_at
  services ||--o{ appointments : classifies
  appointments ||--o{ intake_forms : has_versions
  patients ||--o{ documents : owns
  documents ||--o{ document_jobs : queues
  documents ||--o| ai_extractions : has_result
```

## Clinic operations and knowledge

```mermaid
erDiagram
  clinics ||--o{ tasks : owns
  clinic_memberships |o--o{ tasks : receives
  clinics ||--o{ knowledge_documents : owns
  knowledge_documents ||--o{ knowledge_chunks : contains
  clinic_memberships ||--o{ notifications : receives
  appointments ||--o{ notification_jobs : queues
  clinics ||--o{ audit_logs : owns
  clinic_memberships |o--o{ audit_logs : acts_in
```

Clinic-owned rows carry `clinic_id`. Composite foreign keys prevent appointments, documents, jobs,
chunks, and other dependent records from pointing across clinics. Intake versions reference the
appointment and its patient in the same key. A patient may be unclaimed. Tasks may be unassigned, and
audit entries can represent system actions with a null actor. Audit entity IDs refer to different
record types and are interpreted together with the action.

Timestamp columns use `timestamptz`. The local database reports UTC, and clinics store their IANA
timezone for display and future slot generation. The GiST exclusion constraint rejects overlapping
`scheduled`, `confirmed`, and `checked_in` appointments for the same provider, including concurrent
writes. Half-open intervals allow adjacent appointments. Terminal states release the slot. The
booking workflow will enforce working windows, service duration, and authorized transitions in
Milestone 04.

Enum types define statuses. Intake forms have a unique version per appointment. Each document may
have one active job and one extraction, with the original result stored separately from corrections.
Document jobs and notification jobs have unique idempotency keys and partial indexes for due work.
Notification statuses distinguish acceptance, delivery, and uncertain outcomes. The nullable
knowledge embedding column uses `real[]` initially. Milestone 08 will add pgvector and migrate the
column to the selected dimensions.

All application tables have RLS enabled and have their client privileges revoked until Milestone 03
adds role policies and grants. The local Studio uses administrative access. Fixture emails use the
reserved `example.invalid` domain and fixture passwords are derived locally from fixed user IDs with
salted hashes. Load the seed only in local development.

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

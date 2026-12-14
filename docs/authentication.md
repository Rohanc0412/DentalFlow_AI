# Authentication and clinic access

DentalFlow AI uses fictional accounts and clinics. Use the local stack for the verification below.

## Access and provisioning

- Public registration verifies the email with Supabase Auth. A database trigger creates a profile,
  clinic membership, and patient record when the signup supplies a valid clinic and display name.
  The membership always starts as `patient`. The public clinic directory returns only clinic IDs
  and names.
- Clinic membership determines access at each request. Within each clinic an account has one role.
  An account with memberships in several clinics can switch between its authorized portals.
- A clinic administrator creates a staff or administrator invitation for a verified email address.
  The administrator shares the generated link. The recipient signs in with that email and accepts
  within three days. An invitation can also add a membership to an account from a different
  clinic. It gives that account no authority over its existing clinic.
- The invitation database functions recheck the actor, recipient, expiration, and allowed role.
  Creating a replacement invalidates the previous link. Acceptance consumes the link and writes
  the membership and audit event in one transaction. Audit events contain actor, clinic, action,
  entity ID, and timestamp.
- Nitro verifies the authenticated user with Supabase and keeps the app session in HTTP-only
  cookies. Cookie-authenticated writes check their origin and validate bounded bodies with Zod.
  Middleware handles routing. Each protected API and database policy checks access independently.
  Signing out clears the app session and revokes its refresh session. Supabase access tokens have
  a one-hour lifetime. Password reset signs the account out of its existing sessions.
- The browser calls Nitro for the current workflows. The Nuxt configuration skips the Supabase
  browser plugin so these workflows do not ship or initialize an unused client.

## Permission matrix

All reads in this table require a verified account and membership in the applicable clinic, apart
from reading one's own profile. Empty privileges are enforced by missing table grants or RLS.
Direct inserts, updates, and deletes on all application tables are closed. Registration and
invitations use narrowly granted operations.

| Data                                                                          | Patient                      | Staff                                        | Administrator                            |
| ----------------------------------------------------------------------------- | ---------------------------- | -------------------------------------------- | ---------------------------------------- |
| Clinic, providers, availability, services                                     | Own clinics, active services | Own clinics                                  | Administered clinics                     |
| Profiles and memberships                                                      | Own profile and memberships  | Clinic members' profiles and own memberships | Clinic members' profiles and memberships |
| Patients, appointments, intake, document metadata and private patient objects | Own records                  | Clinic records                               | Clinic records                           |
| AI extractions and tasks                                                      | —                            | Clinic records                               | Clinic records                           |
| Knowledge documents and chunks                                                | Published clinic content     | Published clinic content                     | Published and draft clinic content       |
| In-app notifications                                                          | Own                          | Own                                          | Own                                      |
| Invitations and audit logs                                                    | —                            | —                                            | Administered clinics                     |
| Document and notification jobs                                                | —                            | —                                            | —                                        |

The patient-object policy matches a private object to a readable document record. Buckets, uploads,
knowledge objects, workflow mutations, and job execution arrive in their respective milestones.

## Run locally

1. Open the repository with `code .`. Start Docker Desktop with its Linux engine. From a PowerShell
   terminal in VS Code, start the stack and install the locked dependencies.

   ```powershell
   npm.cmd ci
   npx.cmd --no-install supabase start
   ```

   If the stack was already running from Milestone 02, run
   `npx.cmd --no-install supabase stop` and then `npx.cmd --no-install supabase start` to load the new
   Auth configuration. Check the database endpoint before a disposable local reset.

   ```powershell
   $status = npx.cmd --no-install supabase status --output json 2>$null | ConvertFrom-Json
   ([uri]$status.DB_URL) | Format-List Host, Port
   docker exec supabase_db_dentalflow-ai pg_isready -U postgres
   ```

   Expect `127.0.0.1:54322` and an accepting Docker database. Run
   `npx.cmd --no-install supabase db reset --local` only when resetting disposable local data.
   Configure the ignored `.env` as in the [README](../README.md#local-setup-from-a-fresh-clone)
   and run `npm.cmd run dev`.

2. Open the [application](http://127.0.0.1:3000), [Supabase Studio](http://127.0.0.1:54323), and the
   [local email inbox](http://127.0.0.1:54324). Use the application URL exactly as shown so Auth links
   and app cookies use the same host.

3. Try the seeded accounts. Each email ends in `@example.invalid`. For a local account password,
   concatenate `LocalDemo!` with the user UUID `20000000-0000-4000-8000-00000000000N`, replacing
   `N` with the number in the table. These are reproducible local test fixtures.

   | Email prefix | Clinic                  | Portal                    | N   |
   | ------------ | ----------------------- | ------------------------- | --- |
   | `patient.a`  | Fictional Harbor Dental | Patient                   | 1   |
   | `staff.a`    | Fictional Harbor Dental | Staff                     | 2   |
   | `admin.a`    | Fictional Harbor Dental | Administration            | 3   |
   | `patient.b`  | Fictional Mesa Dental   | Patient                   | 4   |
   | `staff.b`    | Fictional Mesa Dental   | Staff                     | 5   |
   | `admin.b`    | Fictional Mesa Dental   | Administration            | 6   |
   | `unassigned` | —                       | Clinic access unavailable | 7   |

## Manual browser and Studio checks

1. From the home page, choose **Register as a patient**. Enter a new synthetic email such as
   `manual-check@example.test`, select Harbor, enter a fictional name, and enter a password.
   The form shows a confirmation notice. Attempt to sign in first and expect a verification
   message. In the local inbox, open **Confirm your DentalFlow AI email**, follow its link, and
   click **Confirm email**. Expect the patient portal. Reload it to verify session persistence.
2. Sign out in the portal. Expect the sign-in page. Type `/patient/dashboard` directly in the
   address bar and expect a sign-in redirect. Sign in with an incorrect password and check that the
   error leaves you on the form.
3. Open **Forgot password?**, submit the same synthetic email, and open the recovery link in the
   local inbox. Save a new password. Expect to return to sign-in, with the old password rejected
   and the new password accepted.
4. Verify roles by signing in with a patient, a staff member, an administrator, and the unassigned
   account. Expect the corresponding portal and clinic, or **Clinic access unavailable** for
   the unassigned account. As a Harbor patient, open `/admin/dashboard` and then
   `/patient/dashboard?clinic=10000000-0000-4000-8000-000000000002`. Both should show the
   access-unavailable page.
   To check the API with the same patient session, run the following in the browser console.
   Harbor's patient endpoint returns `200`. The Mesa endpoint returns `403`.

   ```javascript
   await fetch(
     '/api/clinics/10000000-0000-4000-8000-000000000001/patients/30000000-0000-4000-8000-000000000001',
   ).then((response) => response.status)
   await fetch(
     '/api/clinics/10000000-0000-4000-8000-000000000002/patients/30000000-0000-4000-8000-000000000003',
   ).then((response) => response.status)
   ```

5. In a separate browser session, sign in as Harbor admin. Choose **Create invitation** for the
   new synthetic user with the staff role. Open the displayed link in the user's signed-in browser
   and accept it. Expect the Harbor staff portal if Harbor is the first membership. Use the portal
   links to verify all memberships that apply. An invitation opened under another address
   returns an unavailable message. Reopening an accepted link also returns unavailable.
6. In Studio's SQL Editor, run the queries below. All public application tables should show
   `rowsecurity = true`. The policy output should include scoped reads and the Storage patient
   object policy. Studio SQL runs as an administrator, so use the pgTAP or browser tests to
   verify that client access follows these policies.

   ```sql
   select tablename, rowsecurity
   from pg_tables
   where schemaname = 'public'
   order by tablename;

   select schemaname, tablename, policyname, roles, cmd
   from pg_policies
   where schemaname = 'public' or (schemaname = 'storage' and tablename = 'objects')
   order by schemaname, tablename, policyname;

   select clinic_id, actor_id, action, entity_id, created_at
   from public.audit_logs
   where action in ('clinic_invitation_issued', 'clinic_membership_granted')
   order by created_at desc;
   ```

   After step 5, the audit query should show an issuance and a membership grant in Harbor, with
   the issuing administrator as actor. The records contain no recipient email or link.

## Automated checks and review

Run `npx.cmd --no-install supabase test db --local` for rollback-based integrity and access
tests. They switch between anonymous and authenticated database roles with fixture identities.
Run `npm.cmd run test:e2e` with port 3000 free. Chromium exercises real login and logout,
direct routes and APIs, the local inbox, invitations, password recovery, and session behavior.
The suite uses local-only Docker access for verification and cleanup of generated records.

The commands and results are recorded in the [implementation tracker](implementation-status.md).
The manual steps above provide an independent browser and Studio review.
